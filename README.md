# yumatanemura.com

## 開発環境

- SBCL
- Quicklisp
- ParenScript
- Node（任意。JS テストのみ）

`make` を使う。

## 表示要件

シーンには WebGL2 が必要。非対応の場合はシーンの代わりにフォールバックメッセージを表示し、本文はそのまま読める。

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

`public/scene.js` と `public/boot.js` を生成する。コミット対象の生成物なので、`src/` を変更したら実行する。

## テスト

```sh
make test
```

JS テストを実行する。Node が無い場合はスキップされる。CI でも実行する。

## デプロイ

`public/` を Cloudflare Workers が配信する。
