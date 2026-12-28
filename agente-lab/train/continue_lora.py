"""Continue the two local #39 adapters on one verified curriculum, one CPU process per base."""
import argparse
import hashlib
import json
from pathlib import Path
import random
import time


def prepare(rows, encode_a, encode_b):
    if (len(rows) != 16 or len({r["id"] for r in rows}) != 16 or len({r["prompt"] for r in rows}) != 16
            or sum(r["kind"] == "write" for r in rows) != 8
            or sum(r["kind"] == "repair" and r.get("stage") == "compile" for r in rows) != 4
            or sum(r["kind"] == "repair" and r.get("stage") in ("test", "wrong") for r in rows) != 4):
        raise ValueError("invalid curriculum")
    return encode_ordered(rows, encode_a, encode_b)


def encode_ordered(rows, encode_a, encode_b):
    order = list(rows)
    random.Random(1).shuffle(order)
    pairs = []
    for row in order:
        def encode(fn):
            return [list(fn(row[k])) for k in ("prompt", "answer")]
        prompt, answer = encode(encode_a)
        if [prompt, answer] != encode(encode_b) or not answer or len(prompt)+len(answer)>1300:
            raise ValueError(row["id"])
        pairs.append([row["id"], prompt, answer])
    return pairs


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def training_rate(arm):
    if arm not in ("standard", "low"):
        raise ValueError(arm)
    return 0.000005 if arm == "low" else 0.00002


def main():
    import torch
    from peft import PeftModel
    from transformers import AutoModelForCausalLM, AutoTokenizer
    parser = argparse.ArgumentParser()
    parser.add_argument("--bases", nargs=2, required=True, type=Path)
    parser.add_argument("--adapter", required=True, type=Path)
    parser.add_argument("--index", required=True, type=int, choices=[0, 1])
    parser.add_argument("--data", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--arm", choices=["standard", "low"], default="standard")
    args = parser.parse_args()
    torch.set_num_threads(2)
    torch.manual_seed(1)
    rows = json.loads(args.data.read_text())
    tokenizers = [AutoTokenizer.from_pretrained(path, local_files_only=True) for path in args.bases]
    def encoder(tok):
        return lambda s: tok(s, add_special_tokens=False).input_ids
    pairs = prepare(rows, *map(encoder, tokenizers))
    base = args.bases[args.index]
    log = dict(data=sha(args.data), base=sha(base/"model.safetensors"),
               parent=sha(args.adapter/"adapter_model.safetensors"), order=[p[0] for p in pairs],
               tokenHash=hashlib.sha256(json.dumps(pairs).encode()).hexdigest(),
               tokens=sum(len(p)+len(a) for _,p,a in pairs), labels=sum(len(a) for _,_,a in pairs),
               seed=1, lr=training_rate(args.arm), steps=[])
    raw = AutoModelForCausalLM.from_pretrained(base, local_files_only=True, use_safetensors=True, dtype=torch.float32)
    model = PeftModel.from_pretrained(raw, args.adapter, is_trainable=True, local_files_only=True)
    model.config.use_cache = False
    model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
    model.train()
    params = [p for p in model.parameters() if p.requires_grad]
    log["trainable"] = sum(p.numel() for p in params)
    if log["trainable"] != [8798208, 10092544][args.index]:
        raise ValueError("unexpected adapter")
    opt = torch.optim.AdamW(params, lr=log["lr"], weight_decay=0)
    args.out.mkdir(parents=True, exist_ok=False)
    start = time.monotonic()
    for step, (_,prompt,answer) in enumerate(pairs, 1):
        opt.zero_grad()
        loss = model(input_ids=torch.tensor([prompt+answer]), labels=torch.tensor([[-100]*len(prompt)+answer])).loss
        loss.backward()
        torch.nn.utils.clip_grad_norm_(params, 1.0, error_if_nonfinite=True)
        opt.step()
        log["steps"].append(dict(step=step, loss=round(loss.item(),6), seconds=round(time.monotonic()-start,2)))
        print(log["steps"][-1], flush=True)
        if step in (8,16):
            target = args.out/("half" if step==8 else "adapter")
            model.save_pretrained(target)
            log[target.name] = sha(target/"adapter_model.safetensors")
            (args.out/"log.json").write_text(json.dumps(log, indent=2)+"\n")


if __name__ == "__main__":
    main()
