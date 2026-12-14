import csv, hashlib, collections, io

SRC = "/mnt/project-files/branch-ledger-trial-wc-bindable/ledger-before-collation.tsv"
DST = "/mnt/project-files/branch-ledger-trial-wc-bindable/ledger-final.tsv"

rows = list(csv.reader(open(SRC, encoding="utf-8"), delimiter="\t"))
head, rows = rows[0], rows[1:]
assert len(rows) == 172

# --- 照合 A: モデルとの照合 ---------------------------------------------------
CHECK = "モデルが検査する"
WIT = "モデルが検査する(証人だけ)"
INM = "モデルにあるが検査しない"
OUT = "モデルの外"

model = {
 # 不変条件か時相の性質が答えを縛る
 "F-18": (CHECK, "settledAtMostOnce。規則を外した keepsSettledEntry で破れる。証人 replyComesTooLate"),
 "F-27": (CHECK, "convergesAtRest。sendsUpdatesDuringSnapshot で破れる"),
 "F-37": (CHECK, "openCallsAreCovered、nothingBeforeBaseline。証人 callIsRejectedByRefusedSync"),
 "F-39": (CHECK, "absentBeforeFirstSync、cacheSurvivesFailure。appliesEarlyUpdate で破れる"),
 "F-45": (CHECK, "convergesAtRest。keepsUnreportedProperty で破れる。証人 resyncRemovesProperty"),
 "F-48": (CHECK, "settledAtMostOnce、openCallsAreCovered(disposes と transportCloses のどの順でも)"),
 "F-52": (CHECK, "close としてモデルにある。openCallsAreCovered。send が投げること自体と、その呼び出しだけ拒否する MAY は外"),
 "F-56": (CHECK, "SyncProcessing からの disposes。openCallsAreCovered、nothingBeforeBaseline"),
 "F-57": (CHECK, "absentBeforeFirstSync"),
 "F-72": (CHECK, "withoutSyncTimeout で everyCallSettles が破れる(期限を外せない理由)"),
 "F-77": (CHECK, "legacyProducerAppliesNothing、nothingBeforeBaseline。証人 legacyProducerIsRefused"),
 "W-01": (CHECK, "everyCallSettles。withoutSyncTimeout で破れる"),
 "W-02": (CHECK, "refusesSync。openCallsAreCovered(すぐに、という時間は外)"),
 "W-04": (CHECK, "transportCloses。openCallsAreCovered。証人 callIsRejectedByTerminalFailure(拒否の順は外)"),
 "W-07": (CHECK, "everyCallSettles。証人 callTimesOutWhileSent"),
 "W-08": (CHECK, "everyCallSettles の唯一の例外 openWithoutDeadline として明示"),
 "W-13": (CHECK, "settledAtMostOnce。証人 callIsAborted、replyComesTooLate"),
 "W-14": (CHECK, "tablesMatchPhases(期限で抜けたものは送られない)。時間の起点は外(時計がない)"),
 "W-15": (CHECK, "openCallsAreCovered、nothingBeforeBaseline"),
 "W-16": (CHECK, "openCallsAreCovered。証人 queuedSetIsLost"),
 "W-19": (CHECK, "証人 commandOutlivesItsShell。openCallsAreCovered(consumer 側の決着)"),
 "W-24": (CHECK, "convergesAtRest。losesFramesTowardConsumer で破れる"),
 "W-25": (CHECK, "sync 要求が答えられない実行は everyCallSettles に含まれる(時間の起点は外)"),
 "V-01": (CHECK, "convergesAtRest、bindAgreesWithCache(再生の直前か直後かは見分けない、とモデルに注記)"),
 "V-06": (CHECK, "convergesAtRest(INITIAL_CORE に Absent、その後の変更)"),
 "V-08": (CHECK, "settledAtMostOnce"),
 "V-11": (CHECK, "settledAtMostOnce、tablesMatchPhases"),
 "V-12": (CHECK, "callerOrder(SyncProcessing の間の呼び出し)。send の中からの再入は外"),
 "V-18": (CHECK, "legacyProducerAppliesNothing(再接続のたびに baseline を選び直す)"),
 # 証人だけ
 "F-04": (WIT, "証人 callIsRejectedByThrow。不変条件は答えを縛らない"),
 "F-42": (WIT, "証人 callIsRejectedByMalformedReply。どのフィールドが不正かは外"),
 "W-10": (WIT, "証人 callIsRejectedByMalformedReply。不変条件は答えを縛らない"),
 "V-05": (WIT, "証人 getterFailureKeepsCache。convergesAtRest は読み取り失敗のある実行を除外"),
 # モデルにあるが検査しない
 "F-01": (INM, "TransientFailure での呼び出しと上りの欠落はある。set が投げないことを縛る性質はない"),
 "F-17": (INM, "aborts と callTimesOut が同じ状態で両方起こりうる。どちらになるかは縛らない(1 回だけ、は縛る)"),
 "F-23": (INM, "不正な CallFrame に throw を返す遷移はある。答えを縛る性質はない"),
 "F-31": (INM, "shellGone で running を空にする。走り切ること、返事を送らないことは縛らない"),
 "F-36": (INM, "不正な UpdateFrame を落とす遷移はある。convergesAtRest は「不正なフレームがない実行」に限っているので、落ちた後の食い違いは検査の外"),
 "F-51": (INM, "Constructed での close として注記にある。構築が投げること(API)は縛らない"),
 "W-17": (INM, "commandSettles は起きなくてよい。producer 側の期限や保留の表は縛らない(consumer 側は W-07、W-08)"),
 "W-21": (INM, "shellFinishesSnapshot は起きなくてよい。consumer 側は sync の期限で終わるが、producer 側の出口とバッファは縛らない"),
 "W-23": (INM, "outageEnds は起きなくてよい。隠してよい長さは縛らない(時計がない)"),
 "W-27": (INM, "SyncProcessing の間フレームはチャネルで待つ。待つ数の上限は縛らない"),
 "V-15": (INM, "syncTimesOut は PreSync でしか起きない。古いタイマーが残る場合は表せない"),
 "V-25": (INM, "スナップショット作成中の close(shellGone)はある。答えを縛る性質はない"),
}

# --- 照合 B: 実装とテスト -------------------------------------------------------
# 判定、確かめ方、重さ(文書だけ)、重さ(今の実装)、メモ
DOC = "文書どおり"; UND = "未決"; DIS = "食い違い"; IMP = "実装だけ"; NS = "見ていない"
RUN = "実行"; READ = "読んだ"; TEST = "既存テスト"
verdict = {
 "F-13": (DIS, RUN, "低", "中", "timeoutMs が 2,147,483,648 以上だと 1〜2 ミリ秒で WC_BINDABLE_TIMEOUT(setTimeout の上限)。syncTimeoutMs は上限で丸めているのに、呼び出しごとの timeoutMs は丸めていない。本文に上限の記述なし"),
 "F-14": (IMP, RUN, "", "", "2,147,483,647 ms(約 24.8 日)に丸める。本文に上限の記述なし"),
 "F-74": (DIS, RUN, "低", "低", "本文は「64 より下げてはならない」。実装は maxDepth に 1 以上の整数を受け付け、32 にすると深さ 40 の update を落とす。README の API の表は 64 未満が仕様に反すると書くが、同じ README の「Starting-point values」の表は 32 を勧める"),
 "F-36": (UND, RUN, "中", "中", "固定時は根拠あり。照合で根拠が半分と分かった。本文は「受け側が落とす」「規則で落とすものは失われたに当たらない」までを決め、返事は期限、sync は syncTimeoutMs と getterFailures という出口を書くが、update の出口を書かない(実装定義の表も update を挙げない)。送る側は SHOULD だけ。実行: Core の値を 1.2 MB にすると、consumer 側の transport が warn を 1 行出して落とし、proxy は Active のまま古い値を返し続ける。producer 側にログなし"),
 "F-06": (IMP, RUN, "", "", "then の取得が投げても throw を返す"),
 "F-15": (IMP, RUN, "", "", "null、文字列、数は省略と同じ扱い"),
 "F-16": (UND, RUN, "低", "低", "addEventListener のない signal はコードのない TypeError で拒否。aborted: true のオブジェクトは ABORTED。INVALID_ACK_OPTIONS に当たるかが本文にない"),
 "F-17": (UND, READ, "低", "低", "先に走ったハンドラーのコードになる"),
 "F-46": (UND, READ, "低", "低", "本文が「定めない」と明記。実装にも合図なし"),
 "F-47": (UND, READ, "低", "低", "本文が「定めない」と明記。実装にも状態を読む手段なし。参照 transport ではアプリがソケットを持つので、ソケットの close を自分で見られる"),
 "F-50": (UND, RUN, "低", "低", "受け付けて、同じ transport に 2 通目の sync を送る。send が投げなければ syncTimeoutMs まで待つ"),
 "F-58": (IMP, RUN, "", "", "undefined を返す"),
 "F-59": (IMP, RUN, "", "", "input への代入は set になる。property への代入と未宣言の名前は投げる"),
 "F-62": (IMP, RUN, "", "", "検証と同時に写しを作る。キューにいる間の書き換えは届かない"),
 "F-63": (IMP, READ, "", "", "ためる時点で写しを作る"),
 "F-68": (IMP, READ, "", "", "maxPreOpenQueue(既定 1,024 件)で send が投げる"),
 "F-69": (IMP, RUN, "", "", "transport の dispose はソケットを閉じない(README に「The socket is yours」)。consumer が dispose しても shell は生き続け、update を送り続ける。アプリがソケットを閉じると shell が終わる"),
 "F-73": (IMP, RUN, "", "", "正の整数だけ。Infinity は不可(maxPendingInvocations は Infinity を受け付ける)"),
 "F-75": (UND, NS, "低", "", "本文が「この版では未決」と明記。applier の実装は見ていない"),
 "F-76": (UND, READ, "低", "低", "consumer は構築時の写しを使う。shell は宣言を参照のまま持ち、指紋とスナップショットは同期のたびに今の宣言から作る(購読と input の検査は構築時のまま)"),
 "W-12": (UND, RUN, "低", "低", "Core が setter の中で同期にイベントを出すと update が先、後から出すと return が先"),
 "W-21": (UND, READ, "低", "低", "参照実装は同期に読むので起きない。非同期に読む実装では、consumer の期限が切れても、transport が close を伝えない限り shell は残る(F-69)"),
 "W-23": (UND, READ, "低", "低", "参照 transport は障害を隠さない"),
 "W-27": (UND, READ, "低", "低", "参照実装は同期に処理するので、保留は同期の間だけ"),
 "W-30": (UND, NS, "低", "", "applier の実装は見ていない"),
 "V-07": (UND, RUN, "低", "低", "キャッシュ、bind のコールバック、transport が渡した値が同じオブジェクト。コールバックが書き換えると proxy の値が変わる"),
 "V-16": (IMP, RUN, "", "", "世代番号で無視する"),
 "V-22": (UND, READ, "低", "低", "set の id は保留の表に入らない(同期で終わるため)"),
 "V-23": (UND, READ, "低", "低", "後から書いたほうが残る"),
 "S-09": (IMP, RUN, "", "", "throw の本文に入れる name は引用して切り詰める(30 万文字の name で本文 130 文字)"),
 "S-16": (IMP, RUN, "", "", "別 realm の配列とオブジェクトは INVALID_JSON_VALUE で拒否"),
 "F-64": (NS, NS, "", "", "参照実装に producer 側の期限がない"),
 "F-78": (NS, NS, "", "", "binding applier は範囲の外"),
 "W-26": (NS, NS, "", "", "参照実装に認証待ちの保留がない"),
 "V-21": (NS, NS, "", "", "参照実装に producer 側の期限がない"),
}
# 文書どおりの行の確かめ方
ran = set("W-03 F-43 F-02 F-09 F-11 F-32 F-35 F-44 F-57 F-61 F-72 W-18 S-01 S-02 S-03 S-04 S-06 S-07 S-08 S-10 S-13 S-14 S-15 S-17 S-18 S-19 S-20 S-21 S-22 S-26 S-27 S-28 S-29 S-33 S-35".split())
tested = set("F-77 F-60 F-01 F-19 F-65 W-24 S-11 S-12 S-23 S-24 S-25 S-32".split())
notes_doc = {
 "F-35": "参照実装は値を外さない(MAY)。1.2 MB の値があると、接続のたびに WC_BINDABLE_SYNC_TIMEOUT になる。実装定義の表に記載あり",
 "W-18": "保留の上限まで決着しないコマンドがたまると、以後の cmd はすべて断られる。空くのは transport が終わるとき(producer 側の期限は任意で、参照実装にはない)",
 "S-10": "proxy は重複した名前の宣言を受け付ける(指紋は重複を除く、と本文にある)",
 "F-61": "shell は受け付ける(断ってよい、は MAY)",
 "F-26": "参照実装はもう一度答える(作成中なら 1 通でまとめる)",
 "F-25": "参照実装は閉じない(MAY)",
}
vector = {  # 適合ベクタの題名から付けた対応(題名だけ。中身は当たりの行と主な行だけ読んだ)
 "F-01": "34", "F-02": "40", "F-03": "9", "F-07": "42", "F-12": "30", "F-18": "18", "F-19": "59", "F-20": "46", "F-21": "21", "F-22": "21",
 "F-23": "41", "F-27": "49", "F-30": "49", "F-31": "49", "F-34": "43", "F-36": "60(落とす所まで)、53(禁じている状態)", "F-37": "23", "F-38": "47", "F-39": "47",
 "F-42": "24", "F-43": "35", "F-44": "37", "F-45": "29", "F-48": "48", "F-53": "51", "F-54": "55", "F-57": "5", "F-60": "15、20", "F-72": "44",
 "F-77": "10", "F-13": "50(起点だけ)", "W-01": "44", "W-02": "23", "W-07": "18", "W-14": "50", "W-15": "10", "W-16": "17", "W-24": "53",
 "V-04": "27", "V-05": "31", "V-08": "18", "V-12": "51", "V-13": "55", "V-14": "55", "S-01": "22", "S-02": "54", "S-07": "20",
 "S-11": "45", "S-12": "45", "S-14": "7", "S-15": "7", "S-23": "7", "S-25": "7", "S-32": "60", "S-36": "25、41",
}

out_head = head + ["モデルとの照合", "モデルの根拠", "照合後の判定", "確かめ方", "重さ(文書だけ)", "重さ(今の実装)", "適合ベクタ(題名からの対応)", "メモ"]
final = []
for r in rows:
    rid = r[0]
    m, why = model.get(rid, (OUT, ""))
    if rid in verdict:
        v, how, w1, w2, memo = verdict[rid]
    else:
        v = DOC
        how = RUN if rid in ran else (TEST if rid in tested else READ)
        w1 = w2 = ""
        memo = notes_doc.get(rid, "")
    final.append(r + [m, why, v, how, w1, w2, vector.get(rid, ""), memo])

with open(DST, "w", encoding="utf-8", newline="") as f:
    w = csv.writer(f, delimiter="\t", lineterminator="\n")
    w.writerow(out_head)
    w.writerows(final)
print("sha256", hashlib.sha256(open(DST, "rb").read()).hexdigest())

# --- 集計 ---------------------------------------------------------------------
def grp(m):
    return "検査する" if m.startswith("モデルが検査する") else ("あるが検査しない" if m == INM else "外")
HIT = {UND, DIS, "文書内の食い違い"}
C = collections.Counter
print("判定", C(x[8] for x in final))
print("固定時", C(x[4] for x in final))
print("モデル", C(x[6] for x in final))
src = lambda x: x[1]
for key, name in ((src, "出どころ"), (lambda x: grp(x[6]), "モデル")):
    tot = C(key(x) for x in final); hit = C(key(x) for x in final if x[8] in HIT)
    print(name, {k: f"{hit[k]}/{tot[k]} ({100*hit[k]/tot[k]:.1f}%)" for k in tot})
print("当たり", sum(1 for x in final if x[8] in HIT), [x[0] for x in final if x[8] in HIT])
print("出どころ×モデル", {s: dict(C(grp(x[6]) for x in final if x[1] == s)) for s in ["自由", "待ち", "値", "構造"]})
print("固定時の分類×判定", C((x[4], x[8]) for x in final))
print("確かめ方", C(x[9] for x in final))
print("黙っている×モデル", C(grp(x[6]) for x in final if x[4] == "黙っている"))
print("重さ(文書)", C(x[10] for x in final if x[8] in HIT), "重さ(実装)", C(x[11] for x in final if x[8] in HIT))
print("食い違い×モデル", [(x[0], grp(x[6])) for x in final if x[8] == DIS])
print("実装だけ×モデル", C(grp(x[6]) for x in final if x[8] == IMP))
