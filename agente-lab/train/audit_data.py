"""Read-only census of the historical lab mixes. Requires Git history. No model loading."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import random
import re
import subprocess

from train import prepare_splits

SOURCES = {"v8": "eb6fa7c54795e3ae0a3e2ecd09048f6dc1c186da",
           "v10": "ecad16ecd972faeb56d0e033002a1850965e6ecd",
           "main": "517c55fc68156cb12f98d4b3c0d47f176e517819"}
THEMES = {
    "flat": "fill split cells stripes slant noise",
    "geometry": "disc ring rect frame side wheel metric",
    "field": "glow lerp uv mirror plot wave",
    "time": "tick move bounce fall swing fade slide tickshape movepat",
    "layers": "over layers pair inshape gradshape",
}
THEME = {"v_"+name: group for group, names in THEMES.items() for name in names.split()}


def solution(row):
    prefix = row["prompt"].rsplit("<|im_start|>assistant\n```rust\n", 1)[1]
    return re.sub(r"\s+|//[^\n]*", "", prefix + row["answer"].split("```")[0])


def question(row):
    return row["prompt"].split("<|im_start|>user\n")[-1].split("\nIt is a")[0]


def structure(row):
    return re.sub(r"[0-9]+", "#", solution(row))


def overlap(rows, held):
    def hits(key):
        values = {key(r) for r in held}
        return sum(key(r) in values for r in rows)
    return dict(count=len(rows), source=hits(lambda r: r["id"].removeprefix("real:")),
                family=hits(lambda r: r["id"].removeprefix("real:").split(":")[0]),
                brief=hits(question), answer=hits(solution), structure=hits(structure))


def census(name, tokenizer=None):
    data = subprocess.check_output(["git", "show", SOURCES[name]+":agente-lab/data/out/examples.jsonl"],
                                   cwd=Path(__file__).parent)
    all_rows = [json.loads(line) for line in data.splitlines()]
    splits = prepare_splits(all_rows, write_copies=1, compose=-1, repairs=250,
                            real_repairs=250 if name == "v10" else 0)
    rows = splits["train"]
    random.shuffle(rows)
    held = splits["check_variants"]
    print(name, hashlib.sha256(data).hexdigest(), len(all_rows), len(rows), len(held))
    print("selected repairs", overlap([r for r in rows if r.get("real")], held))
    print("available repairs", overlap([r for r in all_rows if r.get("real")], held))
    print("non-variant checks vs train", overlap(splits["check"], rows))
    print("variant checks vs train", overlap(held, rows))
    real = [r for r in rows if r.get("real")]
    if real:
        print("selected composition repairs", overlap([r for r in real if r["seed"] == "r_compose"], held))
    by_answer = {solution(r): r["id"] for r in held}
    print("repair matches", [(r["id"], by_answer[solution(r)]) for r in all_rows
                             if r.get("real") and solution(r) in by_answer])
    if name == "main":
        simulated = prepare_splits(all_rows, write_copies=1, compose=-1, repairs=250, real_repairs=250)
        print("hypothetical 250", overlap([r for r in simulated["train"] if r.get("real")], held))
    if name != "v8":
        return
    print("solutions", len(set(map(solution, rows))), "ids", len({r["id"] for r in rows}))
    print("openings", Counter(question(r).split()[0] for r in rows))
    variants = [r for r in rows if r.get("variant")]
    rgb = [re.findall(r"\((\d+), (\d+), (\d+)\)", question(r)) for r in variants]
    colors = Counter(col for matches in rgb for col in matches)
    print("literal triples", sum(map(bool, rgb)), colors.total(), len(colors), colors.most_common(5))
    print("themes", Counter(THEME[r["seed"]] for r in variants))
    if tokenizer:
        from tokenizers import Tokenizer
        tok = Tokenizer.from_file(str(tokenizer))
        def ids(text):
            return tok.encode(text, add_special_tokens=False).ids
        pairs = [(ids(r["prompt"]), ids(r["answer"])) for r in rows]
        sizes = [len(p)+len(a) for p, a in pairs]
        print("tokens", hashlib.sha256(json.dumps(pairs).encode()).hexdigest(),
              sum(sizes), max(sizes), sum(n > 1100 for n in sizes))
        print("joint differs", sum(p+a != ids(r["prompt"]+r["answer"]) for r, (p,a) in zip(rows, pairs)))
        print("ends", Counter(a[-1] for _, a in pairs))
        labels = Counter()
        for r, (_, a) in zip(rows, pairs):
            category = THEME[r["seed"]] if r.get("variant") else (
                "tile" if "fn frame(" in r["prompt"] else "fn", r.get("stage", "write"))
            labels[category] += len(a)
        print("labels", labels.total(), labels)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--tokenizer", type=Path, help="local tokenizer.json for optional v8 counts")
    options = parser.parse_args()
    for version in SOURCES:
        census(version, options.tokenizer)
