# yumatanemura.com

## 必要なもの

- SBCL と Quicklisp。ビルドツールは ASDF システム `yumatanemura-com`（`yumatanemura-com.asd`）で、ParenScript を依存として読み込む
- Node.js >= 24（`package.json` の `engines`。CI は Node 24 / Ubuntu 24.04）
- npm と Playwright の Firefox（`npm ci`、`npx playwright install firefox`。CI は `--with-deps firefox`）

Quicklisp は `~/quicklisp/setup.lisp` にある前提。`build.lisp` は Quicklisp と ASDF を読み込み、ParenScript が未導入なら取得してから ASDF システムをロードする。
Quicklisp dist は `2026-11-29`（ParenScript `parenscript-20250622-git`）に固定し、CI も同じ dist をインストールして CL テストでバージョンを確認する。固定バージョンは `versions.lock` を参照。
確認済みのローカル環境は SBCL 2.6.11 / Node v26.15.1。CI の Ubuntu 24.04 は apt の SBCL 2.2.9 を使う。

```sh
npm ci
npx playwright install firefox
```

## 開発

```sh
make run
```

`http://localhost:8080` で確認する。ポートは `make run PORT=8090` で変えられる。

シーンには WebGL2 が必要。非対応環境ではフォールバックメッセージを表示し、本文はそのまま読める。

## ビルド

```sh
make build
```

`public/scene.js` と `public/boot.js` を生成する。コミット対象の生成物なので、`src/` を変更したら実行する。
`npm run build` は生成 JS の構文チェックのみを行う。

ビルドツールの構成:

- `yumatanemura-com.asd`: ASDF システム定義（ParenScript に依存）
- `build.lisp`: Quicklisp と ASDF を読み込むブートストラップ
- `src/build-package.lisp`: ビルド用パッケージ `yumatanemura-com.build`
- `src/cover-uniforms.lisp`: About カバーシェーダーの uniform テーブルと生成ヘルパー
- `src/shader-parts.lisp`: GLSL スニペットと `glsl` マクロ
- `src/build-macros.lisp`: コンパイル時マクロ `cover-settings-form` と cover uniform 生成マクロ
- `src/build.lisp`: ソース一覧と `bundle-source`

`src/*.lisp` の ParenScript ソースは ASDF の CL コンポーネントではなく、`bundle-source` が `ps-compile-file` で順にコンパイルする。
`release.lisp` と `src/main.lisp` は `yumatanemura-com.build` の `bundle-source` とソース一覧を使う。

## テスト

```sh
make test
```

`make build` の後に SBCL のテストと Node のテストを実行する。Node が無い環境では失敗する（スキップしない）。
SBCL 側では `tests/build.lisp` がテスト用バンドルを生成し、`tests/cl-tests.lisp` が ASDF システム、ソース一覧、`bundle-source` の決定性、`public/scene.js`・`public/boot.js` との一致、マクロ展開、`glsl` ヘルパー、cover uniform テーブルからの生成一貫性、固定した Quicklisp dist / ParenScript バージョンを確認する。
`tests/wall-layout.js` の wall fixture は `public/index.html` から自動生成されるため、手動での重複管理は不要。

`tests/browser.js` は Playwright Firefox でローカルの `public/` を配信してスモークテストする。
`public/media` にファイルがあればローカルファイルを、無ければ本番 R2 の URL を使う。
CSP、404、WebGL2 シーンの描画などを確認する。

## 作品を追加する

1. WebP を書き出す。ファイル名は `[ab]-YYYYMMDD-NN.webp`（例: `a-20250101-01.webp`）、最大辺 720px。
2. `public/media/` に置く。このディレクトリはローカル専用（Git 無視、Worker へのデプロイからも除外）。
3. `public/index.html` に `<figure class="media__piece media__piece--<拡張子なしの名前>">` を追加する。
   画像は `src="https://media.yumatanemura.com/<名前>"`、`width`・`height`、`loading="lazy"`、`decoding="async"`、`alt` を付け、必要に応じて figure に `data-size` / `data-affinity` を付ける。
   サイズや affinity のメタデータも必要に応じて更新する。テストは HTML を直接読むので wall fixture を別途編集しなくてよい。
4. R2 にアップロードする。`R2_BUCKET` はバケット名を明示する。

   ```sh
   R2_BUCKET=<bucket> make upload-media
   R2_BUCKET=<bucket> make upload-media FILES="a-20250101-01.webp"
   ```

   `scripts/upload-media.sh` は `npx wrangler r2 object put ... --remote` で、`Content-Type: image/webp` と `Cache-Control: public, max-age=31536000, immutable` を付けてアップロードする。引数にはファイル名（`public/media/` 内を解決）またはパスを渡せる。
5. 既存の R2 オブジェクトには immutable なキャッシュヘッダーがまだ付いていない。再アップロードするか、Cloudflare の Cache Rule で `public, max-age=31536000, immutable` を適用する。
6. 同じ名前の画像は上書きしない（immutable キャッシュのため）。差し替えるなら新しい名前にするかキャッシュをパージする。
7. アップロード後、R2 の URL が 200 と `Content-Type: image/webp`、`Cache-Control` を返すことを確認する。

## デプロイ

```sh
R2_BUCKET=<bucket> make upload-media   # 新しい画像がある場合、先にアップロード
make deploy
```

`make deploy` は `make test` を実行してから `npx wrangler deploy` で `public/` を Cloudflare Workers（Static Assets、`wrangler.jsonc`）に配信する。
Cloudflare の認証（`npx wrangler login` や `CLOUDFLARE_API_TOKEN`）が必要。
`public/.assetsignore` により `public/media/` と `.DS_Store` は Worker にアップロードされない。
`public/_headers` が CSP などのセキュリティヘッダーを設定し、`wrangler.jsonc` の `not_found_handling` と `public/404.html` が 404 を返す。

## ライセンス

`LICENSE` を参照。All rights reserved（無断利用不可）。
