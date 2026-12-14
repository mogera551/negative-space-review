#!/usr/bin/env python3
"""台帳(TSV)を集計する。

使い方: python3 tally.py ledger-final.tsv

列は practice/templates/ledger.tsv と同じ名前を使う。
数える決まりは CLAUDE.md の「判定」と「出どころ」に従う。
- 当たりは、食い違い、文書内の食い違い、未決の 3 つ。検査なしは数えない。
- 割合は行で数え、高と中は項目で数える。
- 照合の後で足した行(追加の段階が空でない行)と、出どころ「実装から」の行は、
  固定した行と分けて数える。
"""
import collections
import csv
import sys

VERDICTS = [
    "文書どおり", "実装だけ", "未決", "食い違い", "文書内の食い違い",
    "ほかの文書だけ", "検査なし", "見ていない",
]
HITS = {"食い違い", "文書内の食い違い", "未決"}
SOURCES = ["自由", "待ち", "相手側", "値", "入力の構造", "否定形の言い切り", "コールバック", "実装から"]
REQUIRED = ["id", "出どころ", "初期分類", "追加の段階", "判定", "確かめ方", "項目", "重さ"]


def pct(n, d):
    return f"{n}/{d}({n * 100 // d}%)" if d else f"{n}/0"


def main(path):
    with open(path, encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f, delimiter="\t"))
    if not rows:
        sys.exit("行がない")
    missing = [c for c in REQUIRED if c not in rows[0]]
    if missing:
        sys.exit("列がない: " + "、".join(missing))

    errors = []
    ids = collections.Counter(r["id"] for r in rows)
    for i, n in ids.items():
        if n > 1:
            errors.append(f"id が重複している: {i}")
    for r in rows:
        if r["判定"] not in VERDICTS:
            errors.append(f"{r['id']}: 判定が 8 つのどれでもない「{r['判定']}」")
        if r["出どころ"] not in SOURCES:
            errors.append(f"{r['id']}: 出どころが 8 つのどれでもない「{r['出どころ']}」")
        if r["重さ"] and not r["項目"]:
            errors.append(f"{r['id']}: 重さがあるのに項目がない")
    if errors:
        print("\n".join(errors))
        sys.exit(1)

    fixed = [r for r in rows if not r["追加の段階"] and r["出どころ"] != "実装から"]
    added = [r for r in rows if r not in fixed]

    def block(title, rs):
        print(f"## {title}({len(rs)} 行)")
        hit = sum(r["判定"] in HITS for r in rs)
        print(f"当たり: {pct(hit, len(rs))}")
        c = collections.Counter(r["判定"] for r in rs)
        print("判定: " + "、".join(f"{v} {c[v]}" for v in VERDICTS if c[v]))
        print()
        print("| 出どころ | 行 | 当たり |")
        print("|---|---|---|")
        for s in SOURCES:
            srs = [r for r in rs if r["出どころ"] == s]
            if srs:
                print(f"| {s} | {len(srs)} | {pct(sum(r['判定'] in HITS for r in srs), len(srs))} |")
        print()
        m = collections.defaultdict(list)
        for r in rs:
            m[r["確かめ方"] or "(空)"].append(r)
        print("| 確かめ方 | 行 | 当たり |")
        print("|---|---|---|")
        for k, v in m.items():
            print(f"| {k} | {len(v)} | {pct(sum(r['判定'] in HITS for r in v), len(v))} |")
        print()

    block("固定した行", fixed)
    if added:
        block("照合の後で足した行と、実装から", added)

    silent = [r for r in fixed if r["初期分類"] == "黙っている"]
    print(f"## 黙っている行: {pct(len(silent), len(fixed))}")
    c = collections.Counter(r["判定"] for r in silent)
    print("行き先: " + "、".join(f"{v} {c[v]}" for v in VERDICTS if c[v]))
    grounded = [r for r in fixed if r["初期分類"] == "根拠あり"]
    off = sum(r["判定"] in {"食い違い", "文書内の食い違い"} for r in grounded)
    print(f"根拠ありの行のうち、文書と違った行: {pct(off, len(grounded))}")
    flipped = [r["id"] for r in grounded if r["判定"] in {"未決", "実装だけ", "ほかの文書だけ"}]
    print(f"根拠ありとして固定したが、照合で黙っている側の判定になった行: {len(flipped)}"
          + (f"({'、'.join(flipped)})" if flipped else ""))
    print()

    items = {}
    for r in rows:
        if r["項目"]:
            w = items.setdefault(r["項目"], r["重さ"])
            if r["重さ"] and w and r["重さ"] != w:
                print(f"注意: 項目 {r['項目']} に重さが 2 つある({w} と {r['重さ']})")
            if not w and r["重さ"]:
                items[r["項目"]] = r["重さ"]
    c = collections.Counter(items.values())
    print(f"## 項目: {len(items)} 個(高 {c['高']}、中 {c['中']}、低 {c['低']}、重さなし {c['']})")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
