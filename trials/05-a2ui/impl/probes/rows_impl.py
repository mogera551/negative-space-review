import csv, collections, hashlib
SRC='/mnt/project-files/branch-ledger-trial-a2ui/ledger-final.tsv'
led=list(csv.reader(open(SRC,encoding='utf-8'),delimiter='\t'))
EX='実行(TS、Python)+読(Dart、Swift)'; EX2='実行(TS、Python)'; RD='読んだ'; CF='適合試験の記述と通過'
# id: (判定, 確かめ方, 分かったこと)
V={
'F-02':('そろっている',EX2,'キーが 2 つ、キーなし、知らないキーは、どのモードでも VALIDATION_FAILED'),
'F-03':('そろっている',EX2,'version なしと 2.0 は VALIDATION_FAILED'),
'F-05':('そろっている',EX,'同じ surfaceId の createSurface は INTEGRITY_ERROR(Surface already exists)'),
'F-06':('そろっている',EX,'消した後の作り直しは通り、データモデルは空から始まる。「寿命を通して一意」を守らせる実装はない'),
'F-07':('そろっている',EX,'createSurface のない更新は INTEGRITY_ERROR(Surface not found)。持ち主の概念は中核ライブラリにない(V-06)'),
'F-09':('そろっている',EX2,'CATALOG_NOT_FOUND。本文にないコード'),
'F-10':('そろっている',EX2,'知らない catalogId は CATALOG_NOT_FOUND。本文にないコード'),
'F-11':('割れている',EX2+'+読(Dart)','theme つきの createSurface: TypeScript は設定なしと relaxed で theme を落として作る。Dart も同じ(読んだ)。Python はどのモードでも拒否。対応する適合試験は Python が走らせない群にある'),
'F-12':('そろっている',EX,'同じ id が 2 回は、どのモードでも INTEGRITY_ERROR'),
'F-13':('守りがない',EX,'根を配列や文字列にする更新は 4 つとも通す。その後の報告(surfaces の値が配列)は renderer_data_model.json に通らない。null は空のオブジェクトになる'),
'F-14':('そろっている',EX,'INTEGRITY_ERROR(Surface not found)'),
'F-15':('そろっている',EX,'INTEGRITY_ERROR(Surface not found)'),
'F-16':('そろっている',EX,'ないサーフェスの削除は何もしない'),
'F-17':('そろっている',EX2,'設定なしと relaxed は通す。strict は VALIDATION_FAILED'),
'F-18':('割れている',EX,'守りは 2 段ある(受け取り時の検査、描画前の解決で CYCLIC_REFERENCE の仮の節)。既定が割れる: TypeScript、Python、Dart は設定なしで輪を受け入れる。Swift の既定は relaxed で、メッセージごと拒否する(読んだ)'),
'F-19':('そろっている',EX2,'2 つの親が同じ子を参照する一覧は、どのモードでも通る'),
'F-21':('割れている',EX,'設定なしのとき、TypeScript は user-card と 1st_item を拒否、Python は通す。Dart と Swift は拒否(読んだ)。strict では全部が拒否'),
'F-24':('そろっている',EX,'途中が文字列のパスは DATA_ERROR。親がなければ作る'),
'F-25':('そろっている',EX,'null を書くと要素は null になり長さは変わらない。範囲外の書き込みは null で埋める。添字は 10000 まで。/items/- は DATA_ERROR。本文には今も書かれていない'),
'F-26':('そろっている',EX,'/ と空文字は根。// と末尾の / はまとめて根や親と同じ。updateDataModel の相対パスは VALIDATION_FAILED。~1 は使える。空のキーは指せない'),
'F-35':('守りがない',CF+'+読(TS、Python)','押すたびに action を 1 つ送る。通し番号も重複よけもない'),
'F-36':('そろっている',CF,'severity が error のときだけ無効にする。warning と info は知らせるだけ。画面側の適合試験で、Python と Dart の中核は走らせない'),
'F-37':('そろっている',EX2+'+'+CF,'文字列を返す関数の condition は受け取り時には通る。評価時は決まった規則で真偽に直す'),
'F-46':('そろっている',EX,'設定なしでは 4 つとも受け入れてエージェントに回す(本文の側)。strict では拒否する(スキーマの側)。両方をモードとして持つ'),
'F-48':('守りがない',RD+'(エージェント SDK)','エージェント SDK に送り直しの仕組みも上限もない。アプリに任されている'),
'W-01':('守りがない',EX2,'設定なしでは root のない一覧を受け入れ、そのまま待つ。期限はない。strict は INTEGRITY_ERROR(Missing root)'),
'W-04':('そろっている',EX2,'ない子への参照は、設定なしと relaxed で通り、strict で INTEGRITY_ERROR'),
'W-06':('そろっている',CF+'+読(TS、Python、Dart のエージェント SDK)','エージェント SDK 3 つが既定 30 秒で TIMEOUT。Swift にエージェント SDK はない'),
'W-07':('守りがない',RD,'プロトコルに取り消しのメッセージはない。SDK の取り消しは手元の待ちを捨てるだけで、レンダラーは関数を走らせ続ける。レンダラー側の実行に期限はない(4 つとも)。遅れた応答は捨てる'),
'W-09':('そろっている',CF,'2 回目の応答と知らない id の応答は無視する'),
'W-11':('守りがない',RD+'(TS)','送り直しは新しい id になる。レンダラーは届いた呼び出しを id で重複よけしない'),
'W-13':('そろっている',CF,'30 秒で TIMEOUT'),
'W-14':('そろっている',RD+'(4 つ)+'+CF,'callAgentFunction の既定の期限は 4 つとも 30 秒。0 以下で無効にできる'),
'W-17':('そろっている',CF,'時間切れの後の応答は無視する'),
'W-18':('そろっている',CF,'無視する'),
'W-19':('そろっている',CF+'+読(TS)','答えは呼び出しと引数の組ごとに持つ。引数が変われば別の呼び出しになり、古い答えは古い組にだけ入る'),
'W-20':('そろっている',EX,'deleteSurface で、そのサーフェスの待ちを CANCELLED にする'),
'W-21':('そろっている',CF,'待っている間の check は失敗として扱わない'),
'W-22':('そろっている',CF,'同じ呼び出しは 1 つの要求を共有し、答えをサーフェスに覚える。間引きはない'),
'W-23':('そろっている',RD+'(TS、Python)','サーフェスごとに 256 件まで。古い順に捨てる。時間では捨てない'),
'V-04':('守りがない',EX,'作り直しは通る。削除で待ちの呼び出しは取り消す。古い画面からの action を見分ける値はない'),
'V-06':('守りがない',RD,'中核ライブラリに持ち主の概念はない。エージェント SDK は、ほかのエージェントが作ったサーフェスへの更新を許す設定(assumeUnknownSurfaces)を持つ'),
'V-11':('守りがない',RD+'(TS、Python)','データモデルに版がない。後から書いたほうが残る'),
'V-17':('そろっている',RD,'id は UUID などの乱数で作る。待ちの表は向きごとに別。同じ id が待ち中なら DUPLICATE'),
'T-01':('守りがない',RD+'(Python ADK)','待ちの呼び出しはメモリ上だけ。知らない id の応答は無視され、元の呼び出しは 30 秒で時間切れになる'),
'T-08':('守りがない',RD,'閉じたことをエージェントに知らせるメッセージはなく、SDK も送らない'),
}
# conformance coverage (judged from case names and descriptions)
Y=set('F-02 F-05 F-08 F-11 F-17 F-22 F-27 F-30 F-31 F-32 F-38 F-39 F-54 W-04 W-05 W-08 W-13 W-15 W-16 W-29 V-07 V-12 V-16 V-27 '
      'F-07 F-09 F-10 F-12 F-13 F-18 F-19 F-20 F-23 F-24 F-25 F-35 F-36 F-37 F-42 F-44 F-45 F-55 '
      'W-01 W-06 W-07 W-09 W-14 W-17 W-18 W-19 W-20 W-21 W-22 W-23 '
      'V-01 V-03 V-04 V-05 V-06 V-21 V-22 V-25 '
      'F-03 F-06 F-21 F-26 F-46 F-14 F-15 F-16 F-53 F-47 F-52 F-28'.split())
out=[['ID','出どころ','場所','ずらした条件','仕様だけの判定','仕様だけの重み','実装の判定','確かめ方','適合試験が扱う','実装で分かったこと']]
cnt=collections.Counter(); byj=collections.defaultdict(collections.Counter); cov=collections.defaultdict(lambda:[0,0])
for r in led[1:]:
    v=V.get(r[0],('見ていない','',''))
    c='はい' if r[0] in Y else 'いいえ'
    out.append([r[0],r[1],r[2],r[3],r[6],r[7],v[0],v[1],c,v[2]])
    cnt[v[0]]+=1; byj[(r[6],r[7] or '-')][v[0]]+=1
    cov[r[6]][0]+= (c=='はい'); cov[r[6]][1]+=1
    if not r[0].startswith('T-'):
        cov[r[6]+'(T を除く)'][0]+= (c=='はい'); cov[r[6]+'(T を除く)'][1]+=1
p='/mnt/project-files/branch-ledger-trial-a2ui/impl/ledger-impl.tsv'
with open(p,'w',encoding='utf-8',newline='') as f: csv.writer(f,delimiter='\t',lineterminator='\n').writerows(out)
print(len(out)-1,'rows',dict(cnt))
for k in sorted(byj): print(k,dict(byj[k]))
for k in cov: print('coverage',k,cov[k], '%.0f%%'%(100*cov[k][0]/cov[k][1]))
mid=[o for o in out[1:] if o[5] in('高','中')]
c2=collections.Counter((o[4],o[6]) for o in mid); print('中以上',len(mid),dict(c2))
print(hashlib.sha256(open(p,'rb').read()).hexdigest())
