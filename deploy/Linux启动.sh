#!/usr/bin/env bash
set -eu
here=$(cd -- "$(dirname -- "$0")" && pwd)
if ! command -v node >/dev/null 2>&1; then
  echo "请先安装 Node.js 24 或更高版本，再运行本脚本。" >&2
  exit 1
fi
exec node "$here/runtime/scripts/start-all.mjs" "$@"
