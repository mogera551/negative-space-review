# 既存のテストの結果

- コマンド: `make -j24 test`(コンテナ spinel21-test、イメージ spinel21:base、root で実行)
- 時間: 2026-12-17 10:05:42〜10:49:23 UTC(43 分 41 秒)
- 結果: Tests: 12620 pass, 1 fail, 0 error。ほかの C 側のテスト(check-stores-test から load-graph-test まで)はすべて pass。
- 落ちた 1 件: pkg.tmpdir.tmpdir_expand_usable(packages/tmpdir/test/tmpdir_expand_usable.rb)。期待は true、true、true で、実際は false、true、false。
- 原因の確かめ: テストは `File.chmod(0o500, dir)` で書けなくしたフォルダを前提にする。root は権限の印を無視して書ける。条件を 1 つだけ変えて、同じイメージで root(uid 0)と uid 1000 で動かした。
  - uid 0: false、true、false(テストの実行と同じ)
  - uid 1000: true、true、true(期待どおり)
- 結論: 落ちたのは、コンテナの中で root として動かした環境のためで、実装の誤りではない。
