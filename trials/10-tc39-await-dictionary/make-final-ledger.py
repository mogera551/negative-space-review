# Trial 10: final ledger. Reads ledger-before-collation.tsv (fixed) and adds the collation columns.
# Judgments follow predictions.md step 5. Observations come from probes/ (3 implementations) and test262 runs.
import csv, collections, hashlib, os
HERE = os.path.dirname(os.path.abspath(__file__))
rows = list(csv.DictReader(open(os.path.join(HERE, 'ledger-before-collation.tsv'), encoding='utf-8'), delimiter='\t'))

# --- judgments that are not 文書どおり ---
J = {
 'S-18': '食い違い', 'F-45': '食い違い',          # es-shims and core-js: functions are constructors and have .prototype
 'F-41': '文書内の食い違い',                       # README type: result has key then with the awaited value; spec adopts it
 'F-49': '実装だけ', 'F-63': '実装だけ',
 'O-05': 'ほかの文書だけ',
 'F-38': '文書どおり', 'W-07': '文書どおり',
}
# --- my fixation-time reading was wrong (spec and all 3 implementations agree with each other) ---
MISREAD = {
 'V-03': '固定時は「0 にならない」。then が onFulfilled の後に onRejected も呼ぶと、拒否の後で remaining が 0 になり resolve も呼ばれる(独自の構築子で見える)',
 'S-14': '固定時は「ctor.resolve の中と Invoke の中で読む」。Promise では Invoke が読むのは包んだ promise の then なので、getter は 1 回だけ',
}
# --- implementations disagree (error messages are not counted) ---
DIS = {
 'S-18': 'es-shims と core-js は Promise.allKeyed を構築子にできて prototype を持つ。engine262 は仕様どおり',
 'F-45': 'es-shims と core-js の要素関数は構築子で prototype を持つ。engine262 は仕様どおり',
 'F-63': 'polyfill 2 つは内側の呼び出しが RangeError で拒否され、外側は {a:1}。engine262 はホストの Node のスタックがあふれてプロセスごと落ちる',
}
# --- test262 coverage (あり = a test aims at this question for allKeyed or allSettledKeyed) ---
T262 = {
 'F-01':'ctx-non-ctor','F-02':'capability-executor-not-callable','F-03':'capability-executor-not-callable','F-04':'invoke-resolve-get-error-reject',
 'F-05':'resolve-not-callable-reject-with-typeerror, resolve-missing-reject-with-typeerror','F-07':'arg-not-object-reject','F-12':'ownkeys-throws','F-14':'symbol-keys',
 'F-15':'non-enumerable-properties-ignored, -only','F-16':'getownproperty-throws','F-17':'getownproperty-returns-undefined','F-18':'getownproperty-not-enumerable',
 'F-22':'get-value-throws-reject','F-23':'invoke-resolve-error-reject','F-25':'invoke-then-error-reject, -get-error-reject, -not-callable-reject',
 'F-26':'resolve-before-loop-exit','F-27':'resolve-from-same-thenable','F-29':'reject-from-same-thenable(settled)','F-30':'reject-from-same-thenable(settled)',
 'F-31':'reject-first','F-33':'resolve-before-loop-exit','F-34':'resolves-empty-object','F-35':'resolves-empty-object','F-37':'result-property-descriptors',
 'F-39':'result-property-descriptors','F-40':'invoke-resolve-get-once','F-43':'resolved-all-*(settled)','F-44':'resolved-all-*(settled)',
 'F-45':'resolve-element-function-properties, element-function-properties','F-47':'capability-resolve-throws-reject','F-59':'prototype-keys-ignored',
 'F-66':'key-order-preserved','F-67':'reject-first, -second, -last','W-01':'resolved-all-fulfilled, key-order-preserved','W-02':'reject-*','W-03':'resolved-all-mixed, -rejected',
 'W-06':'resolve-from-same-thenable','V-02':'resolve-from-same-thenable','V-06':'resolve-before-loop-exit','S-01':'arg-not-object-reject','S-02':'arg-not-object-reject',
 'S-03':'arg-not-object-reject, -bigint','S-04':'arg-not-object-reject','S-06':'arg-is-function','S-12':'(多くのテストが 1 キー)','S-14':'invoke-then-get-error-reject',
 'S-17':'ctx-ctor-constructed, invoke-resolve-custom','S-18':'length, name, prop-desc, not-a-constructor, proto, extensible','N-01':'arg-is-function','N-02':'resolve-before-loop-exit',
 'N-03':'capability-executor-not-callable','O-01':'reject-first','I-04':'key-order-preserved','I-07':'symbol-keys',
}
# --- how it was checked ---
READ_ONLY = {'F-38','W-07'}
T262_ONLY = {'F-15','F-16','F-59'}
# --- intent (added after collation): 説明あり / 類推 / なし ---
INTENT_EXPLAINED = {
 'F-14':'README の Q&A(シンボルも入れる)','I-07':'README の Q&A','F-15':'README の Q&A(自分の列挙できるキー)','F-59':'README の Q&A','F-26':'spec の注記(行儀の悪い thenable)',
 'F-33':'spec の注記','N-02':'spec の注記','F-20':'提案の issue #32(Get を 2 回、残した)','F-66':'提案の issue #29 と 7ff8dd5','F-27':'提案の issue #29','O-03':'提案の issue #29',
}
INTENT_NONE = {
 'F-41':'キー "then" で結果が乗っ取られる。説明なし','W-08':'同上','I-09':'同上','S-13':'undefined の値を残す。Iterator.zipKeyed は飛ばすが、README は zipKeyed の形に従うと言う',
 'F-53':'promise を渡すと待たずに {}。説明なし','F-54':'Map を渡すと黙って {}。説明なし','N-01':'型の確かめはオブジェクトかだけ。説明なし','F-22':'README は未処理の拒否を防ぐと言うが、getter が投げると後のキーは購読されない(Promise.all と同じ)',
 'F-49':'上限なし','F-63':'仕様の外','O-05':'ホスト定義',
}
# --- observations (short) ---
OBS = {
 'F-41':'3 実装とも、then が関数に解決すると結果を thenable として扱う。({then: r => r("hijacked")}) は "hijacked" で解決、何も呼ばない then なら永久に未決着。allSettledKeyed は値が {status,value} なので起きない',
 'S-18':'test262 の not-a-constructor が polyfill 2 つで落ちる','F-45':'test262 の要素関数の形のテストが polyfill 2 つで落ちる',
 'V-03':'独自の構築子で reject "late" の後に resolve {a:1,b:2} が呼ばれる。Promise.all と同じ仕組み','S-14':'getter の読み出しは 1 回',
 'F-49':'10^6 キーで polyfill は 2〜3 秒、engine262 は 10^5 キーで 44 秒。どれも完了','F-63':'DIS を参照','O-05':'3 実装ともホストが未処理の拒否を 1 件報告',
 'F-22':'後のキーの拒否はホストに未処理として報告される(3 実装とも。Promise.all で反復子が投げる場合も同じ)','O-04':'2 つ目の拒否は報告されない(3 実装とも)',
 'S-13':'{u: undefined, n: null} がそのまま入る','F-53':'{} で解決','F-54':'{} で解決','W-08':'F-41 と同じ','I-09':'3 実装とも同じ',
 'F-56':'TDZ の束縛があると ReferenceError で拒否(3 実装とも)','F-10':'TypeError は allKeyed の realm のもの(3 実装とも)','F-70':'{status} は呼んだ側の realm の Object.prototype、結果は null プロトタイプ',
}
out = []
for r in rows:
    i = r['id']
    j = J.get(i, '文書どおり')
    if r['根拠'] == 'なし' and i not in J: j = '未決'
    how = '読んだだけ' if i in READ_ONLY else ('test262' if i in T262_ONLY else '実行(3 実装)')
    intent = '説明あり' if i in INTENT_EXPLAINED else ('なし' if i in INTENT_NONE else '類推')
    note = INTENT_EXPLAINED.get(i) or INTENT_NONE.get(i) or ''
    out.append(dict(r, 判定=j, 当たり='当たり' if j in ('食い違い','文書内の食い違い','未決') else '',
        固定時の読み違い=MISREAD.get(i,''), test262=('あり' if i in T262 else 'なし'), test262のテスト=T262.get(i,''),
        実装どうしの食い違い=DIS.get(i,''), 確かめ方=how, 観測=OBS.get(i,'固定時の答えどおり(3 実装が一致)' if i not in READ_ONLY else ''),
        意図の根拠_事後=intent, 意図のメモ=note))
# rows added during collation (not counted in the fixed ledger)
added = [
 dict(id='R-01', 出どころ='照合で追加', 場所='要素関数の最後の手順', 条項='Return ? Call(resultCapability.[[Resolve]], ...)', 否定側の問い='最後の要素関数が返す値は何か(外から呼ぶと見える)',
      根拠='あり', 判定='食い違い', 当たり='(追加行)', test262='なし', 実装どうしの食い違い='core-js は undefined、es-shims と engine262 は仕様どおり resolve の戻り値(42)。ecma262#4108(open、2026-11-28)によると V8、SpiderMonkey、JSC は Promise.all でも undefined',
      確かめ方='実行(3 実装)', 観測='probes/probe4.js', 意図の根拠_事後='なし', 意図のメモ='既知(ecma262#4108)。台帳には throw の問い(F-48)はあったが、戻り値の問いはなかった'),
]
cols = list(out[0].keys())
with open(os.path.join(HERE, 'ledger-final.tsv'), 'w', encoding='utf-8', newline='') as f:
    w = csv.DictWriter(f, fieldnames=cols, delimiter='\t', extrasaction='ignore'); w.writeheader()
    for r in out + added: w.writerow({k: r.get(k, '') for k in cols})
# --- summary ---
S = []
step1 = [r for r in out if not r['id'].startswith(('O-','I-'))]
S.append(f'行数: 手順 1 の台帳 {len(step1)}、相手側と 2 つの実装を足して {len(out)}、照合で追加 {len(added)}(数えない)')
nogrnd1 = [r['id'] for r in step1 if r['根拠']=='なし']; nogrnd = [r['id'] for r in out if r['根拠']=='なし']
S.append(f'黙っている行(固定時に根拠なし): 手順 1 で {len(nogrnd1)}/{len(step1)} = {100*len(nogrnd1)/len(step1):.1f}% {nogrnd1}。全体で {len(nogrnd)}/{len(out)}')
c = collections.Counter(r['判定'] for r in out); S.append('判定: ' + '、'.join(f'{k} {v}' for k,v in c.most_common()))
hits = [r for r in out if r['当たり']=='当たり']; S.append(f'当たり: {len(hits)}/{len(out)} = {100*len(hits)/len(out):.1f}% ' + str([(r["id"], r["判定"], r["印"]) for r in hits]))
src = collections.defaultdict(lambda: [0,0])
for r in out: src[r['出どころ']][1]+=1; src[r['出どころ']][0]+= r['当たり']=='当たり'
S.append('出どころ別の当たり: ' + '、'.join(f'{k} {a}/{b}' for k,(a,b) in src.items()))
tag = collections.defaultdict(lambda: [0,0])
for r in out:
    for t in (r['印'] or '').split():
        tag[t][1]+=1; tag[t][0]+= r['当たり']=='当たり'
S.append('印別の当たり: ' + '、'.join(f'{k} {a}/{b}' for k,(a,b) in sorted(tag.items())) + f'。印なしの行 {sum(1 for r in out if not r["印"])}、うち当たり {sum(1 for r in hits if not r["印"])}')
g = [r for r in out if r['根拠']=='あり']; gt = [r for r in g if r['test262']=='あり']
S.append(f'test262: 根拠ありの {len(g)} 行のうちテストあり {len(gt)} = {100*len(gt)/len(g):.1f}%。当たりの行でテストあり {sum(1 for r in hits if r["test262"]=="あり")}/{len(hits)}')
S.append(f'実装どうしの食い違い: {[r["id"] for r in out if r["実装どうしの食い違い"]]}(エラーの文言の違いは数えない)。追加行 R-01 も食い違い')
S.append(f'固定時の読み違い: {[r["id"] for r in out if r["固定時の読み違い"]]}')
S.append(f'確かめ方: ' + '、'.join(f'{k} {v}' for k,v in collections.Counter(r["確かめ方"] for r in out).items()))
S.append(f'意図の根拠(事後): ' + '、'.join(f'{k} {v}' for k,v in collections.Counter(r["意図の根拠_事後"] for r in out).items()))
S.append('test262 の実行: es-shims 85/89、core-js 85/89(同じ 4 件: allKeyed と allSettledKeyed の not-a-constructor と要素関数の形)、engine262 89/89')
S.append('逆向き: Stage 2.7(2026-03-08)以後の spec の変更で規範に関わるのは 7ff8dd5(#29、要素関数がループの変数を捕まえていた)だけ。台帳に F-66、F-27、O-03 の問いあり。#32(Get を 2 回)は F-20 にあり。ecma262#4108(要素関数の戻り値)は台帳になかった')
open(os.path.join(HERE, 'summary.txt'), 'w', encoding='utf-8').write('\n'.join(S) + '\n')
print('\n'.join(S))
