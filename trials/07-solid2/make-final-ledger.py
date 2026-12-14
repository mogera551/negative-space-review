# 試行 7: 固定した台帳(ledger-before-collation.tsv)に判定を付けて ledger-final.tsv を作り、集計を出す。
# 判定: D 文書どおり / X 食い違い / M 文書内の食い違い / U 未決 / I 実装だけ / O ほかの文書だけ / N 見ていない
# 確かめ方: 実行(確認用テスト)、文書(ほかの文書を読んだ)、形(API の形から)、—(見ていない)
import csv, sys, collections
V = {}
def put(verdict, how, ids, item="", note=""):
    for i in ids.split():
        assert i not in V, i
        V[i] = (verdict, how, item, note)
N = "N"
# ---- 自由 ----
put("O","実行+文書","F-01", note="08: 診断は本番ビルドで外れる。本番では書き込みが通る")
put("N","—","F-02 F-06 F-07 F-14 F-16 F-17 F-19 F-21 F-26 F-35 F-37 F-38 F-41 F-42 F-45 F-48 F-57 F-58 F-59 F-61 F-62 F-65 F-71 F-72 F-73 F-76 F-80 F-82")
put("D","実行","F-03 F-08 F-23 F-47 F-54 F-74")
put("O","実行+文書","F-04", note="08: 100,000 回で例外(dev だけ)。本番は歯止めなし")
put("O","実行+文書","F-05", note="CHEATSHEET:753 は memo、effect の前半、本体。実行: createEffect の後半と tracked effect は書ける。render effect の後半は dev で例外")
put("U","実行","F-09", item="U-2", note="effect の後半からは 08 が no-op と決める。memo や本体からは文書なし。実行: 通るが、その flush で走る effect の後半が呼び出し元の owner の下で走る")
put("I","実行","F-10", note="投げる前の書き込みは適用され、例外は呼び出し元に届く")
put("O","実行+文書","F-11", note="RULES F-2。flush では解けない")
put("I","実行","F-12", note="次の microtask で走る")
put("O","実行+文書","F-13", note="08 ON_FLUSH_IN_OWNED_SCOPE(警告)。走る")
put("I","実行","F-15", note="残りも入れ子も走る。flush() は例外を投げない(例外は別の経路で未処理として報告されたと見られる)")
put("O","実行+文書","F-18", note="08: dev は例外(境界がなければ停止)。本番は黙って受け入れる")
put("I","実行","F-20", note="黙って無視する")
put("I","実行","F-22", note="同じ tick の中は使い回し、flush の後は計算し直す")
put("M","実行","F-24", item="M-1", note="unobserved は呼ばれるが、memo は捨てられず cleanup も走らない。例の「resources cleaned up」は動きと合わない")
put("I","実行","F-25", note="一度も購読されなければ呼ばれない。0 に戻るたびに呼ばれる")
put("D","実行","F-27", note="初回は作成時に同期、更新は flush の後。2 つの文は別の時点を指していた")
put("O","実行+文書","F-28 F-30", note="RULES D-38")
put("I","実行","F-29", note="cleanup を呼ばなければ次の実行の前に走る。依存が変われば立ち直る")
put("O","実行+文書","F-31 F-33 F-34 F-39 F-40", note="08 の診断")
put("I","実行","F-32", note="次の microtask で走る")
put("I","実行","F-36", note="2 回目は何もしない")
put("O","実行+文書","F-43 F-44", note="CHEATSHEET:436 value={undefined} はプロバイダなしと同じ")
put("U","実行","F-46", item="U-4", note="dev は既定値があっても例外。本番は既定値を返す。文書なし")
put("I","実行","F-49 F-50")
put("O","実行+文書","F-51 F-52 F-53 F-55 F-56 F-66 F-67 F-68", note="RULES D-6、D-22、D-23、D-41、D-42、08")
put("O","文書","F-60 F-63 F-64 F-70", note="RULES D-9、D-12、D-14、D-16、D-17。F-63 は 4 本では未定、規則集が後で決めた")
put("I","実行","F-69", note="dev は例外、本番は通る")
put("O","実行+文書","F-75", note="08 REACTIVE_WRITE_IN_OWNED_SCOPE(dev)")
put("U","実行","F-77", item="U-3", note="内部の TypeError(it.next is not a function)。検査なし")
put("I","実行","F-78", note="呼び出し元の Promise は拒否される")
put("O","実行+文書","F-79 F-83 F-84", note="RULES F-11、D-31、D-33、D-34、08")
put("I","実行","F-81")
# ---- 待ち ----
put("O","実行+文書","W-01 W-02 W-18 W-19 W-32 W-34", note="RULES D-38、D-41、F-2、D-33、SPEC A27、08")
put("D","実行","W-03 W-07 W-17 W-24 W-25")
put("U","実行+形","W-04", item="U-6", note="期限も打ち切りもない。文書なし")
put("I","実行","W-05 W-06 W-08 W-10 W-11 W-12 W-13 W-14 W-22 W-28 W-31 W-33")
put("O","文書","W-09 W-20 W-29", note="08 SILENT_HOLD、LONG_HOLD(dev で知らせるだけ)、RULES D-38")
put("N","—","W-15 W-16 W-21 W-26 W-30 W-35 W-36")
put("U","形","W-23 W-27", item="U-6", note="timeout も signal も受け取らない(until にはある)")
# ---- 値 ----
put("M","実行","V-01", item="M-2", note="01:111「戻る前に適用され、すぐ読める」と 01:115「一緒に保留」。実行では保留が勝つ(RULES F-2)")
put("I","実行","V-02 V-13 V-18")
put("N","—","V-03 V-06 V-10 V-11 V-12 V-14 V-16 V-20 V-21 V-23 V-24")
put("O","実行+文書","V-04 V-07 V-17 V-19", note="RULES D-22、D-33。V-17 は dev で FLUSH_IN_ACTION")
put("D","実行","V-05 V-08 V-09")
put("O","文書","V-15 V-22", note="RULES D-38、D-34")
# ---- 構造 ----
put("I","実行","S-01 S-02 S-03 S-04 S-05 S-06 S-09 S-12 S-13 S-15 S-16 S-17 S-19 S-20")
put("N","—","S-07 S-10 S-22")
put("O","実行+文書","S-08 S-18", note="08 INVALID_AFFECTS_TARGET、INVALID_REFRESH_TARGET(dev だけ)")
put("U","実行","S-11", item="U-1", note="2^31 ms 以上と Infinity は 1〜3 ms で TimeoutError。NaN、負、0 はすぐ TimeoutError。検査なし、文書なし")
put("U","実行","S-14", item="U-3", note="プリミティブの seed は内部の TypeError(Invalid value used as weak map key)")
put("U","実行","S-21", item="U-3", note="error だけのバンドルや数値は作成時に通り、最初の flush で TypeError、反応系が止まる")
# ---- 待ち(相手側) ----
put("U","実行","P-03 P-07", item="U-5", note="実行で再現。指針はどの文書にもない")
put("U","文書","P-01 P-02 P-04 P-08 P-13", item="U-5", note="指針はどの文書にもない")
put("N","—","P-05 P-06 P-09 P-10 P-11 P-12")
# ---- 2 つの実装 ----
put("X","実行","T-01", item="X-1", note="memo の中では書いた直後に新しい値が読める。01:90 と RULES F-10 は flush まで見えないと言う")
put("I","実行","T-02 T-04 T-05", note="T-02 新しい値を返す。T-04 render effect が先、あとは作成順。T-05 計算し直さない")
put("O","実行+文書","T-03 T-06 T-07 T-08", note="RULES F-10、F-9、D-8")

NAME = {"D":"文書どおり","X":"食い違い","M":"文書内の食い違い","U":"未決","I":"実装だけ","O":"ほかの文書だけ","N":"見ていない"}
rows = list(csv.reader(open("ledger-before-collation.tsv"), delimiter="\t"))
head, body = rows[0], rows[1:]
missing = [r[0] for r in body if r[0] not in V]; extra = set(V) - {r[0] for r in body}
assert not missing and not extra, (missing, extra)
with open("ledger-final.tsv", "w", newline="") as f:
    w = csv.writer(f, delimiter="\t"); w.writerow(head + ["判定","確かめ方","項目","メモ"])
    for r in body:
        v = V[r[0]]; w.writerow(r + [NAME[v[0]], v[1], v[2], v[3]])
HIT = set("XMU")
src = collections.OrderedDict()
for r in body:
    s = r[1]; v = V[r[0]][0]; g = r[4]
    d = src.setdefault(s, collections.Counter()); d["行"] += 1; d[v] += 1
    if v in HIT: d["当たり"] += 1
    if g != "あり": d["黙"] += 1
    if g != "あり" and v == "O": d["黙O"] += 1
    if g != "あり" and v == "I": d["黙I"] += 1
print("出どころ\t行\t" + "\t".join(NAME[k] for k in "DXMUION") + "\t当たり\t率")
tot = collections.Counter()
for s, d in src.items():
    print(s, d["行"], *[d[k] for k in "DXMUION"], d["当たり"], f'{100*d["当たり"]/d["行"]:.1f}%', sep="\t"); tot.update(d)
print("計", tot["行"], *[tot[k] for k in "DXMUION"], tot["当たり"], f'{100*tot["当たり"]/tot["行"]:.1f}%', sep="\t")
step1 = [r for r in body if r[0][0] in "FWVS"]
s1 = collections.Counter(V[r[0]][0] for r in step1); sil = [r for r in step1 if r[4] == "なし"]
sc = collections.Counter(V[r[0]][0] for r in sil)
print("手順 1 の台帳", len(step1), dict(s1), "当たり", sum(s1[k] for k in HIT))
print("根拠なしの行", len(sil), {NAME[k]: sc[k] for k in sc})
gr = [r for r in body if r[4] == "あり"]; gc = collections.Counter(V[r[0]][0] for r in gr)
print("根拠ありの行", len(gr), {NAME[k]: gc[k] for k in gc})
how = collections.Counter(V[r[0]][1] for r in body); print("確かめ方", dict(how))
items = collections.defaultdict(list)
for r in body:
    if V[r[0]][2]: items[V[r[0]][2]].append(r[0])
for k in sorted(items): print(k, " ".join(items[k]))
