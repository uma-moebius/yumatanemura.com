# yumatanemura.com

## 開発環境

- SBCL
- Quicklisp
- ParenScript（Quicklisp が初回ビルド時に導入）
- Node（任意。JS テストのみ）

`make` を使う。Nix と just は不要。

## セットアップ

SBCL と Quicklisp を入れる。Quicklisp は `~/quicklisp/setup.lisp` にある前提。
ParenScript は `build.lisp` が `ql:quickload` するので、初回ビルド時に Quicklisp が取得する。

## 開発

```sh
make run
```

`http://localhost:8080` で確認する。ポートを変える場合は `make run PORT=8090`。

## ビルド

```sh
make build
```

`public/scene.js` を生成する。`public/scene.js` はコミット対象の生成物なので、変更をコミットする前に必ず実行する。

## テスト

```sh
make test
```

Node が無い場合、JS テストはスキップされる。CI を追加したら、そこで実行する。

## CI

GitHub Actions で `make test` と `npm run build` を実行する。Node はランナーに標準で入っているため、ローカルに Node がなくても JS テストを検証できる。

## デプロイ

`public/` を Cloudflare Workers が配信する。
`package.json` の `build` は `public/scene.js` の構文チェックのみで、CL のビルドは行わない。
