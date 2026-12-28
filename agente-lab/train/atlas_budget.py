"""Offline token budget for paired visual studies. No torch, weights or optimizer."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path

from continue_lora import encode_ordered, sha
from train import training_sequence


def validate(rows):
    if len(rows) != 16 or len({row["id"] for row in rows}) != 16 or len({row["prompt"] for row in rows}) != 16:
        raise ValueError("expected 16 distinct requests")
    for family in {row["family"] for row in rows}:
        distribution = Counter((r["kind"], r["lang"]) for r in rows if r["family"] == family)
        if distribution != Counter((k, lang) for k in ["write", "repair"] for lang in ["pt", "en"]):
            raise ValueError(family)


def budget(rows, encoders):
    validate(rows)
    pairs = encode_ordered(rows, *encoders)
    lookup = {r["id"]: r for r in rows}
    for name, prompt, answer in pairs:
        ids, labels = training_sequence(prompt, answer, 1300)
        if labels != [-100]*len(prompt)+answer or answer[-1] != 151645 or len(answer)>600:
            raise ValueError(name)
        row = lookup[name]
        if any(encode(row["prompt"]+row["answer"]) != ids for encode in encoders):
            raise ValueError("token boundary: "+name)
    return dict(order=[p[0] for p in pairs],
                tokenSha256=hashlib.sha256(json.dumps(pairs).encode()).hexdigest(),
                tokens=sum(len(p)+len(a) for _,p,a in pairs),
                labels=sum(len(a) for _,p,a in pairs),
                maxTotal=max(len(p)+len(a) for _,p,a in pairs),
                maxAnswer=max(len(a) for _,p,a in pairs))


def main():
    from tokenizers import Tokenizer
    parser = argparse.ArgumentParser()
    parser.add_argument("--tokenizers", nargs=2, type=Path, required=True)
    parser.add_argument("--data", type=Path, default=Path("runs/atlas"))
    args = parser.parse_args()
    def encoder(path):
        tokenizer = Tokenizer.from_file(str(path))
        return lambda s: tokenizer.encode(s, add_special_tokens=False).ids
    encoders = list(map(encoder, args.tokenizers))
    report = dict(seed=1, tokenizerSha256=list(map(sha, args.tokenizers)))
    for fmt in ("named", "tuple"):
        path = args.data/(fmt+".json")
        report[fmt] = dict(dataSha256=sha(path), **budget(json.loads(path.read_text()), encoders))
    if report["named"]["order"] != report["tuple"]["order"]:
        raise ValueError("different order")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
