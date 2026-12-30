#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

if [ -z "${R2_BUCKET:-}" ]; then
  echo "R2_BUCKET is not set: export R2_BUCKET=<bucket-name>" >&2
  exit 1
fi

resolve() {
  arg=$1
  name=${arg##*/}
  case "$name" in
    [ab]-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]-[0-9][0-9].webp) ;;
    *)
      echo "invalid media filename: $arg (expected [ab]-YYYYMMDD-NN.webp)" >&2
      exit 1
      ;;
  esac
  if [ -f "$arg" ]; then
    printf '%s\n' "$arg"
  elif [ -f "public/media/$name" ]; then
    printf '%s\n' "public/media/$name"
  else
    echo "file not found: $arg" >&2
    exit 1
  fi
}

upload() {
  path=$(resolve "$1")
  name=${path##*/}
  echo "uploading $name to $R2_BUCKET" >&2
  npx wrangler r2 object put "$R2_BUCKET/$name" \
    --file "$path" \
    --content-type "image/webp" \
    --cache-control "public, max-age=31536000, immutable" \
    --remote
}

if [ "$#" -gt 0 ]; then
  for arg in "$@"; do
    upload "$arg"
  done
else
  found=0
  for path in public/media/*.webp; do
    [ -f "$path" ] || continue
    upload "$path"
    found=1
  done
  if [ "$found" -eq 0 ]; then
    echo "no media files found: public/media/*.webp" >&2
    exit 1
  fi
fi
