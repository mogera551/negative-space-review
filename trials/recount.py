#!/usr/bin/env python3
"""trials/ にある最終の台帳を数え直す。

使い方: python3 trials/recount.py  (リポジトリの根から)

試行ごとに列の名前と値の書き方が違うので、試行ごとに読み方を決めている。
当たりは、食い違い、文書内の食い違い、未決の 3 つで数える(CLAUDE.md の決まり)。
初期の試行(04、Hono)の記録は「食い違いか未決」を当たりと呼んでいたので、
その数も別に出す。
"""
import collections
import csv
import os
import re

HIT = {"食い違い", "文書内の食い違い", "未決"}
HIT_OLD = {"食い違い", "未決"}
BASE = os.path.dirname(os.path.abspath(__file__))


def tsv(path):
    with open(os.path.join(BASE, path), encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f, delimiter="\t"))


def md_table(path, section_source=False):
    """Markdown の表を辞書の列にする。section_source なら、見出しの名前を出どころにする。"""
    rows, header, source = [], None, None
    for line in open(os.path.join(BASE, path), encoding="utf-8"):
        line = line.rstrip("\n")
        m = re.match(r"^## [A-Z] (.+?)[((]\d+ 行", line)
        if m:
            source, header = m.group(1), None
            continue
        if not line.startswith("| "):
            header = None if not line.strip() else header
            continue
        cells = [c.strip() for c in line.strip().strip("|").split(" | ")]
        if header is None:
            header = cells
            continue
        if set(cells[0]) <= {"-", " "}:
            continue
        r = dict(zip(header, cells))
        if section_source:
            r["出どころ"] = source
        rows.append(r)
    return rows


def report(name, rows, src, verdict, fixed=lambda r: True, silent=None):
    fx = [r for r in rows if fixed(r)]
    ad = [r for r in rows if not fixed(r)]
    print(f"## {name}")
    print(f"行: {len(rows)}(固定した行 {len(fx)}、足した行 {len(ad)})")
    c = collections.Counter(r[verdict] for r in fx)
    print("固定した行の判定: " + "、".join(f"{k} {v}" for k, v in c.most_common()))
    h = sum(r[verdict] in HIT for r in fx)
    ho = sum(r[verdict] in HIT_OLD for r in fx)
    print(f"当たり: {h}/{len(fx)}(食い違いか未決だけなら {ho})")
    if silent:
        s = [r for r in fx if silent(r)]
        print(f"初期分類で黙っている行: {len(s)}/{len(fx)}")
    by = collections.defaultdict(list)
    for r in fx:
        by[r[src]].append(r)
    print("出どころ別の当たり: " + "、".join(
        f"{k} {sum(r[verdict] in HIT for r in v)}/{len(v)}" for k, v in by.items()))
    if ad:
        print(f"足した行の当たり: {sum(r[verdict] in HIT for r in ad)}/{len(ad)}")
    print()


def main():
    rows = tsv("04-ami-voice/ledger-final.tsv")
    report("04 ami-voice", rows, "出どころ", "照合の結果",
           fixed=lambda r: r["出どころ"] != "照合中",
           silent=lambda r: r["照合の結果"] in {"未決", "実装だけ", "外部文書でも決まらず"})
    print("(04 の記録の「黙っている行」は、照合の結果が未決、実装だけ、外部文書でも決まらず、の行を数えている)\n")

    rows = tsv("05-a2ui/ledger-final.tsv")
    report("05 a2ui", rows, "出どころ", "照合後の判定",
           fixed=lambda r: not r["出どころ"].startswith("通信路"),
           silent=lambda r: r["固定時の分類"] == "黙っている")

    rows = tsv("06-wc-bindable-protocol/ledger-final.tsv")
    report("06 wc-bindable-protocol", rows, "出どころ", "照合後の判定",
           silent=lambda r: r["固定時の分類"] == "黙っている")

    rows = tsv("07-solid2/ledger-final.tsv")
    report("07 Solid 2.0", rows, "出どころ", "判定",
           fixed=lambda r: r["出どころ"] not in {"待ち(相手側)", "2 つの実装"},
           silent=lambda r: r["根拠"] == "なし")
    print("(07 の「黙っている行」は根拠が「なし」の行。「割れ」2 行と「未定と明記」1 行は含めない)\n")

    rows = tsv("09-vite8/ledger-final.tsv")
    report("09 Vite 8.4", rows, "出どころ", "判定",
           fixed=lambda r: r["出どころ"] != "待ち(相手側)",
           silent=lambda r: r["根拠"] != "あり")

    rows = tsv("10-tc39-await-dictionary/ledger-final.tsv")
    report("10 Await Dictionary", rows, "出どころ", "判定",
           fixed=lambda r: r["出どころ"] not in {"照合で追加"},
           silent=lambda r: r["根拠"] != "あり")

    rows = tsv("11-void/ledger-final.tsv")
    report("11 void", rows, "出どころ", "判定",
           fixed=lambda r: not r["追加の段階"] and r["出どころ"] != "実装から",
           silent=lambda r: r["初期分類"] == "黙っている")
    print("(11 は practice/ のテンプレートの列で書いた最初の試行。practice/scripts/tally.py と同じ数になる)\n")

    rows = tsv("12-wildflower/ledger-final.tsv")
    report("12 WildflowerJS", rows, "出どころ", "判定",
           fixed=lambda r: not r["追加の段階"] and r["出どころ"] != "実装から",
           silent=lambda r: r["初期分類"] == "黙っている")

    rows = tsv("13-vue/ledger-final.tsv")
    report("13 Vue", rows, "出どころ", "判定",
           fixed=lambda r: not r["追加の段階"] and r["出どころ"] != "実装から",
           silent=lambda r: r["初期分類"] == "黙っている")

    rows = tsv("14-nextjs/ledger-final.tsv")
    report("14 Next.js", rows, "出どころ", "判定",
           fixed=lambda r: not r["追加の段階"] and r["出どころ"] != "実装から",
           silent=lambda r: r["初期分類"] == "黙っている")

    rows = tsv("15-astro/ledger-final.tsv")
    report("15 Astro", rows, "出どころ", "判定",
           fixed=lambda r: not r["追加の段階"] and r["出どころ"] != "実装から",
           silent=lambda r: r["初期分類"] == "黙っている")
    print("(15 は台帳を作る担当と照合する担当を別のサブエージェントにした。対照試験の数は 15-astro/record.md にある)\n")

    rows = tsv("16-graphql/ledger-final.tsv")
    report("16 GraphQL", rows, "出どころ", "判定",
           fixed=lambda r: not r["追加の段階"] and r["出どころ"] != "実装から",
           silent=lambda r: r["初期分類"] == "黙っている")
    print("(16 は 15 と同じ分け方で、両群の持ち時間をそろえた。対照試験の数は 16-graphql/record.md にある)\n")

    rows = tsv("17-remix/ledger-final.tsv")
    report("17 Remix", rows, "出どころ", "判定",
           fixed=lambda r: not r["追加の段階"] and r["出どころ"] != "実装から",
           silent=lambda r: r["初期分類"] == "黙っている")
    print("(17 は 16 と同じ分け方で、L1 の実測に合わせて L2 の持ち時間を先に決めた。対照試験の数は 17-remix/record.md にある)\n")

    rows = tsv("18-threejs/ledger-final.tsv")
    report("18 Three.js", rows, "出どころ", "判定",
           fixed=lambda r: not r["追加の段階"] and r["出どころ"] != "実装から",
           silent=lambda r: r["初期分類"] == "黙っている")
    print("(18 は 17 と同じ分け方で、どの担当も CLAUDE.md を読み込まない形で動かした。対照試験の数は 18-threejs/record.md にある)\n")

    rows = tsv("20-jotai/ledger-final.tsv")
    report("20 Jotai", rows, "出どころ", "判定",
           fixed=lambda r: not r["追加の段階"] and r["出どころ"] != "実装から",
           silent=lambda r: r["初期分類"] == "黙っている")
    print("(20 は 18 と同じ分け方で、担当の起動を 3 回まで継ぎ足した。伏せた行は観測だけを外し、判定は残している。対照試験の数は 20-jotai/record.md にある)\n")

    rows = tsv("21-spinel/ledger-final.tsv")
    report("21 Spinel", rows, "出どころ", "判定",
           fixed=lambda r: not r["追加の段階"] and r["出どころ"] != "実装から",
           silent=lambda r: r["初期分類"] == "黙っている")
    print("(21 は 20 と同じ分け方。判定は「見ていない」を含む。伏せた行は観測などを外し、判定は残している。対照試験の数は 21-spinel/record.md にある)\n")

    rows = md_table("csbc-webauthn/rows-repo.md")
    report("webauthn", rows, "出どころ", "判定",
           fixed=lambda r: not r["ID"].startswith("E-"),
           silent=lambda r: r["固定時"] == "黙")
    print("(webauthn は対象のリポジトリ側の全行 rows-repo.md で数える。rows.md と ID、判定、項目はすべて同じ)\n")

    rows = md_table("csbc-auth0/rows.md")
    report("auth0", rows, "出どころ", "判定", silent=lambda r: r["固定時"].startswith("黙"))

    rows = md_table("csbc-feature-flags/rows.md")
    report("feature-flags", rows, "出どころ", "判定", fixed=lambda r: r["出どころ"] != "実装から")

    rows = md_table("csbc-lambda/rows.md")
    report("lambda", rows, "出どころ", "判定",
           fixed=lambda r: not r["ID"].startswith("I-"),
           silent=lambda r: r["SPEC"] == "黙")
    print("(lambda の判定「対象なし」は機能がない行で、照合の途中で足した判定。当たりに数えない)\n")

    rows = md_table("csbc-s3-uploader/rows.md")
    report("s3-uploader", rows, "出どころ", "判定",
           fixed=lambda r: not r["ID"].startswith("X"),
           silent=lambda r: r["固定時"] == "黙")
    print("(s3-uploader の固定時は「黙」108、「根拠」45、「文書内で食い違う」1)\n")

    rows = md_table("csbc-stripe/rows.md", section_source=True)
    for r in rows:
        # 判定に重さが「未決(高)」の形で付いているので外す。「文書内」は略記
        v = re.sub(r"[((].*[))]$", "", r["判定"])
        r["判定"] = "文書内の食い違い" if v == "文書内" else v
    report("stripe", rows, "出どころ", "判定",
           fixed=lambda r: r["出どころ"] != "実装を読んで足した行",
           silent=lambda r: r["固定時"] == "仕様未定義")
    print("(stripe の判定は重さのかっこを外して数える。黙っている行は固定時の分類が「仕様未定義」の行)\n")


if __name__ == "__main__":
    main()
