"""First fine-tuning of the agent's base model, on CPU: LoRA by backpropagation over the examples of
data/out/examples.jsonl (data/examples.mjs). The loss counts only the answer, never the prompt.

    python train/train.py --out runs/v1 [--epochs 1] [--lr 1e-4] [--rank 16] [--limit N] [--device cpu|mps|cuda]

Writes the adapter, a merged model ready for llama.cpp's convert_hf_to_gguf.py, and log.json with
the loss on seeds kept out of training, before and after. A checkpoint is written every --save-every
steps (and on Ctrl+C); the same command with --resume continues from it. Needs torch, transformers and peft.
"""
import argparse, hashlib, json, os, random, time
from pathlib import Path

BASE = "Qwen/Qwen2.5-Coder-0.5B-Instruct"
MODULES = ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]


def build_parser():
    parser = argparse.ArgumentParser()
    parser.add_argument("--local-base", type=Path, help="offline Hugging Face snapshot with one safetensors file")
    parser.add_argument("--adapter-only", action="store_true", help="skip the redundant merged checkpoint")
    parser.add_argument("--skip-held-loss", action="store_true", help="omit diagnostic passes for local timing probes")
    parser.add_argument("--recompute", action="store_true", help="trade CPU for lower activation memory")
    parser.add_argument("--examples", default="data/out/examples.jsonl")
    parser.add_argument("--out", required=True)
    parser.add_argument("--epochs", type=int, default=1)
    parser.add_argument("--lr", type=float, default=1e-4)
    parser.add_argument("--rank", type=int, default=16)
    parser.add_argument("--max-tokens", type=int, default=1100)
    parser.add_argument("--limit", type=int, default=0, help="stop after this many steps (a smoke run)")
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--device", default="cpu", help="cpu (the measured path), mps (Apple Silicon) or cuda")
    parser.add_argument("--save-every", type=int, default=25, help="write a checkpoint every this many steps (0 = never)")
    parser.add_argument("--resume", action="store_true", help="continue from the checkpoint in --out, with the same options")
    parser.add_argument("--stop-at", type=int, default=0, help="stop after this step as Ctrl+C would (to try --resume)")
    parser.add_argument("--stop-after", type=int, default=0, help="pause as Ctrl+C would once this session has trained this many seconds (exit code 3)")
    parser.add_argument("--threads", type=int, default=0, help="CPU threads (0 = what torch chooses)")
    parser.add_argument("--compose", type=int, default=0, help="use only the first N composed pictures (data/compose.mjs); 0 = all, -1 = none")
    parser.add_argument("--per-template", type=int, default=0, help="use only the first N variants of each recipe template (0 = all); 14 is what v5 to v10 were trained with")
    parser.add_argument("--write-copies", type=int, default=3, help="how many times a seed's write example is seen")
    parser.add_argument("--repairs", type=int, default=0, help="keep at most this many repair examples (0 = all that the sampling keeps)")
    parser.add_argument("--real-repairs", type=int, default=0, help="how many of the repairs are real mistakes (selfrepair.mjs) instead of mutations: at most this many, all there are if fewer (-1 = all); the rest of --repairs are mutations")
    return parser


def is_held_variant(row):
    return bool(row.get("variant") and int(row["id"].split(":")[1]) % 7 == 6)


def prepare_splits(
    all_rows,
    *,
    seed=1,
    per_template=0,
    write_copies=3,
    compose=0,
    repairs=0,
    real_repairs=0,
):
    random.seed(seed)
    # Reparos reais ficam separados para não alterar a mistura padrão sem --real-repairs.
    real = [r for r in all_rows if r.get("real")]
    rows = [r for r in all_rows if not r.get("real")]
    if per_template:
        rows = [r for r in rows if not r.get("variant") or r["seed"] == "v_compose" or int(r["id"].split(":")[1]) < per_template]
    seeds = sorted({r["seed"] for r in rows if not r.get("variant")})
    held = set(seeds[5::11])

    def copies(r):
        if r.get("variant"):
            return 1
        if r["kind"] == "write":
            return write_copies
        if r.get("autofix") in ("sure", "maybe"):
            return 1 if random.random() < 1 / 3 else 0
        if r.get("stage") == "test":
            return 1 if random.random() < 1 / 2 else 0
        return 1

    train = [r for r in rows if r["seed"] not in held and not is_held_variant(r) for _ in range(copies(r))]
    if compose:
        kept = {r["id"] for r in [r for r in train if r["seed"] == "v_compose"][:max(compose, 0)]}
        train = [r for r in train if r["seed"] != "v_compose" or r["id"] in kept]
    if repairs:
        repair_rows = [r for r in train if r["kind"] == "repair"]
        random.shuffle(repair_rows)
        train = [r for r in train if r["kind"] != "repair"] + repair_rows[:repairs]
    if real_repairs:
        # Gerador próprio mantém inalteradas as escolhas aleatórias do restante da execução.
        picked = sorted(real, key=lambda r: r["id"])
        random.Random(seed).shuffle(picked)
        picked = picked[:len(picked) if real_repairs < 0 else real_repairs]
        if repairs:
            picked = picked[:repairs]
            mutations = [r for r in train if r["kind"] == "repair"][:repairs - len(picked)]
            train = [r for r in train if r["kind"] != "repair"] + mutations
        train += picked
    check = [r for r in rows if r["seed"] in held and (r["kind"] == "write" or r.get("autofix") in ("none", "other"))]
    check_variants = [r for r in rows if is_held_variant(r)]
    return {"train": train, "check": check, "check_variants": check_variants, "held": held}


def local_identity(root, examples):
    # O caminho local não identifica uma versão e não deve ir para o relatório.
    paths = [root / f for f in ("model.safetensors", "config.json", "tokenizer.json", "tokenizer_config.json")]
    hashes = []
    for path in [*paths, Path(examples)]:
        with path.open("rb") as handle:
            hashes.append(hashlib.file_digest(handle, "sha256").hexdigest())
    return ":".join(hashes)


def read_examples(path):
    digest = hashlib.sha256()
    rows = []
    with Path(path).open("rb") as handle:
        for line in handle:
            digest.update(line)
            rows.append(json.loads(line))
    return rows, digest.hexdigest()


def remote_identity(base, revision, examples_sha256):
    return json.dumps([base, revision, examples_sha256])


def training_sequence(prompt, answer, max_tokens):
    ids = (prompt + answer)[-max_tokens:]
    labels = ([-100] * len(prompt) + answer)[-len(ids):]
    return ids, labels


def checkpoint_key(base, *, rank, lr, epochs, max_tokens, seed, order_ids):
    return hashlib.sha256(
        json.dumps([base, rank, lr, epochs, max_tokens, seed, order_ids]).encode()
    ).hexdigest()


def main(argv=None):
    import torch
    from peft import LoraConfig, get_peft_model
    from transformers import AutoModelForCausalLM, AutoTokenizer

    args = build_parser().parse_args(argv)
    if args.threads:
        torch.set_num_threads(args.threads)
    device = torch.device(args.device)
    torch.manual_seed(args.seed)

    raw_rows, examples_sha256 = read_examples(args.examples)
    splits = prepare_splits(
        raw_rows,
        seed=args.seed,
        per_template=args.per_template,
        write_copies=args.write_copies,
        compose=args.compose,
        repairs=args.repairs,
        real_repairs=args.real_repairs,
    )
    train, check, check_variants, held = (
        splits["train"],
        splits["check"],
        splits["check_variants"],
        splits["held"],
    )

    base = args.local_base or BASE
    if args.local_base:
        identity = local_identity(base, args.examples)
        source = {"local_files_only": True}
    else:
        source = {"revision": os.environ.get("BASE_REVISION") or None}
    tok = AutoTokenizer.from_pretrained(base, **source)
    if args.local_base:
        source["use_safetensors"] = True

    def encode(r):
        prompt = tok(r["prompt"], add_special_tokens=False).input_ids
        answer = tok(r["answer"], add_special_tokens=False).input_ids
        ids, labels = training_sequence(prompt, answer, args.max_tokens)
        return torch.tensor([ids], device=device), torch.tensor([labels], device=device)

    model = AutoModelForCausalLM.from_pretrained(base, dtype=torch.float32, **source)
    if not args.local_base:
        revision = getattr(model.config, "_commit_hash", None) or source["revision"]
        identity = remote_identity(base, revision, examples_sha256)
    model = get_peft_model(model, LoraConfig(r=args.rank, lora_alpha=2 * args.rank, lora_dropout=0.05, target_modules=MODULES, task_type="CAUSAL_LM"))
    if args.recompute:
        model.config.use_cache = False
        model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
    model.to(device)
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)

    def held_loss(rows=None):
        rows = check if rows is None else rows
        model.eval()
        total = 0.0
        with torch.no_grad():
            for r in rows:
                ids, labels = encode(r)
                total += model(input_ids=ids, labels=labels).loss.item()
        model.train()
        return total / max(1, len(rows))

    # A ordem inteira da execução é decidida antes do primeiro passo para permitir retomada exata.
    order = []
    for _ in range(args.epochs):
        random.shuffle(train)
        order += train
    steps = len(order)
    out = Path(args.out)
    ckpt = out / "checkpoint.pt"
    key = checkpoint_key(
        identity + (":recompute" if args.recompute else "") + (":skip-held" if args.skip_held_loss else ""),
        rank=args.rank,
        lr=args.lr,
        epochs=args.epochs,
        max_tokens=args.max_tokens,
        seed=args.seed,
        order_ids=[r["id"] for r in order],
    )
    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=args.lr, weight_decay=0.0)
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1.0, (s + 1) / 20) * max(0.05, 1 - s / steps))
    adapter = lambda: {n: p.detach().cpu() for n, p in model.named_parameters() if p.requires_grad}

    log = {"base": identity if args.local_base else BASE, "rank": args.rank, "lr": args.lr, "epochs": args.epochs, "trainable": trainable,
           "examples": len(train), "variants": sum(1 for r in train if r.get("variant")), "composed": sum(1 for r in train if r["seed"] == "v_compose"), "repairs": sum(1 for r in train if r["kind"] == "repair"), "realRepairs": sum(1 for r in train if r.get("real")), "heldVariants": len(check_variants), "heldSeeds": sorted(held), "heldExamples": len(check), "device": args.device, "threads": torch.get_num_threads(), "steps": []}
    if args.local_base:
        log.update(modelType=model.config.model_type, recompute=args.recompute, skipHeldLoss=args.skip_held_loss,
                   orderSha256=hashlib.sha256(json.dumps([r["id"] for r in order]).encode()).hexdigest())
    step = 0
    running = None
    spent = 0.0
    if not args.local_base:
        log["remoteIdentity"] = identity
    if args.resume:
        if not ckpt.exists():
            raise SystemExit(f"--resume: there is no checkpoint in {out}")
        saved = torch.load(ckpt, map_location="cpu", weights_only=False)
        if saved["key"] != key:
            raise SystemExit("--resume: the checkpoint identity differs (base, examples, options or format); use the same command, or start again without --resume")
        with torch.no_grad():
            for n, p in model.named_parameters():
                if p.requires_grad:
                    p.copy_(saved["adapter"][n])
        opt.load_state_dict(saved["opt"])
        sched.load_state_dict(saved["sched"])
        torch.set_rng_state(saved["rng"])
        step, running, spent, log = saved["step"], saved["running"], saved["seconds"], saved["log"]
        log["resumed"] = log.get("resumed", []) + [step]
        print(f"continuing from step {step}/{steps}", flush=True)
    else:
        print(json.dumps({k: v for k, v in log.items() if k != "steps"}), flush=True)
    if not args.resume and not args.skip_held_loss:
        log["heldBefore"] = held_loss()
        log["heldVariantsBefore"] = held_loss(check_variants)
        print("held-out loss before", round(log["heldBefore"], 4), "variants", round(log["heldVariantsBefore"], 4), flush=True)

    start = time.time()

    def save():
        out.mkdir(parents=True, exist_ok=True)
        tmp = out / "checkpoint.pt.tmp"
        torch.save({"key": key, "step": step, "running": running, "seconds": spent + time.time() - start, "log": log,
                    "adapter": adapter(), "opt": opt.state_dict(), "sched": sched.state_dict(), "rng": torch.get_rng_state()}, tmp)
        os.replace(tmp, ckpt)

    model.train()
    last = min(steps, args.limit) if args.limit else steps
    paused = False
    try:
        while step < last:
            ids, labels = encode(order[step])
            loss = model(input_ids=ids, labels=labels).loss
            loss.backward()
            torch.nn.utils.clip_grad_norm_([p for p in model.parameters() if p.requires_grad], 1.0)
            opt.step(); sched.step(); opt.zero_grad()
            step += 1
            running = loss.item() if running is None else 0.95 * running + 0.05 * loss.item()
            if step % 20 == 0 or step == 1 or step == args.stop_at or (args.local_base and step <= 5):
                log["steps"].append({"step": step, "loss": round(running, 4), "seconds": round(spent + time.time() - start)})
                print(f"step {step}/{steps} loss {running:.4f} {spent + time.time() - start:.0f} s", flush=True)
            if args.save_every and step % args.save_every == 0 and step < last:
                save()
            if step == args.stop_at:
                raise KeyboardInterrupt
            if args.stop_after and step < last and time.time() - start >= args.stop_after:
                paused = True
                raise KeyboardInterrupt
    except KeyboardInterrupt:
        opt.zero_grad()
        save()
        if args.local_base:
            (out / "progress.json").write_text(json.dumps(log, indent=2) + "\n")
        print(f"stopped at step {step}/{steps}; the same command with --resume continues", flush=True)
        raise SystemExit(3 if paused else 1)

    if not args.skip_held_loss:
        log["heldAfter"] = held_loss()
        log["heldVariantsAfter"] = held_loss(check_variants)
        print("held-out loss after", round(log["heldAfter"], 4), "variants", round(log["heldVariantsAfter"], 4), flush=True)
    out.mkdir(parents=True, exist_ok=True)
    log["seconds"] = round(spent + time.time() - start)
    model.save_pretrained(out / "adapter")
    if not args.adapter_only:
        merged = model.merge_and_unload().to("cpu")
        merged.save_pretrained(out / "merged")
        tok.save_pretrained(out / "merged")
    (out / "log.json").write_text(json.dumps(log, indent="\t") + "\n")
    ckpt.unlink(missing_ok=True)
    print("written to", out)


if __name__ == "__main__":
    main()
