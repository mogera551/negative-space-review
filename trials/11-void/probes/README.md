# 確認用のコード

- `app/`: 確認用の void アプリの元。void のリポジトリ(v1.15.0)の `playground/` の下に `nsr-probe/` として置き、`playground/react-pages/node_modules` を写して動かしました。Node 向けは、`void.config.ts` を `target: 'node'` にした写しを `nsr-probe-node/` に作り、`@hono/node-server` を足しました。
- `probe-http.sh`、`probe-pages.sh`、`probe-sse.sh`: 要求を送って、状態コード、主なヘッダー、本文の頭を出します。`B=http://localhost:ポート` で相手を変えます(開発 5199、preview 5299、Node 5399)。
- `client.mjs`、`client-ctrl.mjs`: Playwright でブラウザーの側の行を動かします(開発サーバー)。
- `struct2.sh`: ルートのファイル構成を 1 つずつ変えて Node 向けにビルドし、どのファイルが答えるかを見ます。
- `obs/`: 出力。`*-dev-*` は開発、`*-prod-*` は preview、`*-node-*` は Node 向けの本番ビルドです。`controls.txt` は中の項目の対照です。

高の 2 項目(A-1、A-9)に関わる部分は、コードからも出力からも外しました。スクリプトは作業したときの絶対パスを含みます。
