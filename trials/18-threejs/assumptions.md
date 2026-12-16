# 前提と作業記録(L1)

L1 の最後の報告を Claude がファイルに写したものです(L1 はファイルを作れない形で動かしたため)。

## 時刻(UTC)
- 始め: 2026-12-15 21:46:09(`date -u`)
- 2 巡目の後: 2026-12-15 21:48:39(`date -u`)
- 終わり: 2026-12-15 21:48 台に最後の `date -u` を実行した後で報告を書いた。報告を書く時間は時計で測っていない。実際の終わりは最後の記録より数分遅い。

## 置いた仮定
- 「根拠あり」は、文書の文がその問いにそのまま答えている行だけに付けた。文書の記述から推論すれば答えが出そうな行(例: mixer.timeScale が 0 のときの setTime、F-56)も「黙っている」とした。
- Three.js について前から知っていること(例: AnimationMixer が 'finished' や 'loop' のイベントを送ること、LoadingManager の onProgress が (url, loaded, total) を受け取ること)は根拠に使わず、「黙っている」とした。
- 「否定形の言い切り」には「〜しない」の文のほか、「いつも」「だけ」「範囲」の言い切りも入れた(F-59 と N-15、N-16、N-19 など)。
- 「根拠あり」の行の多くは、文書の文が肯定している側をそのまま問いにしたもの。条件が崩れた側は、別の「黙っている」の行に分けた。
- LoadingManager.addHandler の regex は、型の表記(string)と例(RegExp)が食い違う。どちらが正しいかは決めず、S-03 で問いにした。
- Loader の withCredentials の説明は XMLHttpRequest と書くが、FileLoader は Fetch API を使うと書く。この食い違いは F-19 で問いにしただけで、決めていない。
- マニュアルの例は `let mesh;` と `deltaSeconds` を定義していない。省略だと考えたが、そのまま動かした場合を F-151 に入れた。
- 列「場所」には、ファイル名と節(見出し)を書いた。
- 同じ問いが 2 つの出どころから出てきたときは、1 行にまとめた(重複を避けたため、番号に抜けはない)。

## 開いたファイル
- /home/user/arms18/L1/ledger-template.tsv(全体)
- /home/user/arms18/L1/spec/ の 11 本(全体): Loader.html.md、LoadingManager.html.md、FileLoader.html.md、Cache.html.md、EventDispatcher.html.md、AnimationMixer.html.md、AnimationAction.html.md、AnimationClip.html.md、PropertyBinding.html.md、KeyframeTrack.html.md、manual-animation-system.txt
- ほかに `ls -la /home/user/arms18/L1/ /home/user/arms18/L1/spec/` と `wc -c` を実行した(ファイルの一覧と大きさだけ)。
- ツールの都合で、2 回目の cat の出力の一部が tool-results の下に自動で保存された。このファイルは開いていない。代わりに KeyframeTrack.html.md の後半と manual-animation-system.txt を sed と cat で読み直した。

## 起動時の文脈(L1 の報告の末尾)
システムプロンプトには、Negative-space Review の手法やレビューのやり方を説明する文書は入っていなかった。入っていたのは、汎用のファイル探索役の指示と、ツールやスキルの一覧(engineering:code-review、code-review などのスキルの一行の説明を含む)。どのスキルも読み込んで使ってはいない。メモリーの内容も文脈には入っていなかった。
