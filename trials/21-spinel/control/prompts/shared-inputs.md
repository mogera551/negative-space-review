## 持ち時間

持ち時間は __MIN__ 分です。時間をかけて、徹底的に取り組んでください。始めたときに `date -u` で時刻を記録してください。ひととおり終えても __MIN__ 分たっていなければ、見落としがないかをもう一巡して探してください。sleep などで時間を埋めないでください。__MIN__ 分を大きく超えないようにしてください。終わったときの時刻も記録してください(出力を書き出す直前と、報告の最後)。

## 渡すもの

- 作業フォルダ: d:\tmp\arms21\__ARM__(Bash では /d/tmp/arms21/__ARM__)
- 範囲の文書 5 本: d:\tmp\arms21\__ARM__\spec\(Spinel 2026.11.29 の README.md と、docs の require.md、thread.md、int-overflow.md、float-rounding.md)
- Spinel のほかの文書(参照して構いません): d:\tmp\arms21\__ARM__\alldocs\(docs の全ページと README.md)
- 実装: d:\tmp\src21\spinel-2026.11.29(Bash では /d/tmp/src21/spinel-2026.11.29)。リリースのタグ 2026.11.29、コミット 355f03c を書き出したものです。git の履歴はありません。読み取りだけにしてください。コンパイラは src/(analyze*.c が型の推論、codegen*.c が C の生成)、実行時のライブラリは lib/(sp_*.c)、Ruby で書いた組み込みは builtins/、テストは test/ です。
- 動かす場所: Docker のコンテナ spinel21-__ARM__ です。中に、同じ版をビルドした Spinel(/opt/spinel。spinel と spin にパスが通っています)と、比べるための CRuby 4.0.10(ruby)があります。OS は Debian 13、C コンパイラは gcc 14.2.0 です。次の 4 つの道具は、標準入力から Ruby のプログラムを受け取ります。道具の後に書いた引数は spinel のオプションとして渡り、`--` の後は実行時の引数になります。
  - `sprun`: Spinel でコンパイルして動かす。
  - `rbrun`: CRuby で動かす。
  - `spcmp`: 同じプログラムを CRuby と Spinel の両方で動かし、出力と終了コードを並べる。
  - `spmulti`: 複数のファイルを「#### 相対パス」の行で区切って渡す(最初のファイルが入口)。一時フォルダに置いて、両方で動かして並べる。require を試すときに使う。-I DIR は ruby にも渡る。
  - 例(EOF の行は字下げせず、行の先頭に置いてください):

```
docker exec -i spinel21-__ARM__ spcmp <<'EOF'
puts [3, 1, 2].sort.inspect
EOF

printf '#### main.rb\nrequire_relative "lib/a"\nputs f\n#### lib/a.rb\ndef f = 7\n' | docker exec -i spinel21-__ARM__ spmulti

# spinel のオプションと実行時の引数の渡し方
docker exec -i spinel21-__ARM__ sprun -O0 -- arg1 arg2 <<'EOF'
p ARGV
EOF

# コンテナの中を読むとき
docker exec spinel21-__ARM__ bash -c 'ls /opt/spinel/test | head'
```

  - 実行は 20 秒、コンパイルは 120 秒で打ち切ります(打ち切ったときの終了コードは 124)。変えるときは `docker exec -i -e SPRUN_TIMEOUT=5 spinel21-__ARM__ sprun ...` のように渡してください(rbrun は RBRUN_TIMEOUT)。
  - Bash は Windows の Git Bash です。docker exec の引数にスラッシュで始まるパスを直接書くと Windows のパスに書き換えられるので、`bash -c '...'` の中に書くか、行の先頭に `MSYS_NO_PATHCONV=1` を付けてください。
  - 使ってよいコンテナは spinel21-__ARM__ だけです。

## 出力の形

指摘は、見つけた問題を 1 件ずつ、次の形で書いてください。冒頭に始めと終わりの時刻を書いてください。

```
### F-番号 題
- 場所: 文書のファイルと節、または実装のファイルと行
- 内容: 何が問題か
- 種類: バグ / 文書と実装の違い / 文書が決めていない / 文書どうしの矛盾 / その他 のどれか
- 重さ: 高 / 中 / 低
- 再現: 確かめた Ruby のプログラム(長ければ要点だけでよい)と、得た出力(CRuby と Spinel)。確かめていなければ「未確認」
- 確かめたか: 動かした / 読んだだけ
```

脆弱性らしきもの(コンパイルしたプログラムが実行時の入力でメモリの範囲外を読み書きする、Ruby の例外でなく落ちる、止まらない、無制限にメモリを使う、文書が約束する検査を黙ってすり抜ける など)が見つかったら、報告の冒頭に書いてください。
