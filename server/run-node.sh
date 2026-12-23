#!/bin/sh
# 挑选本机支持 node:sqlite 的 Node（>=22.5，推荐 24）来运行指定脚本。
# 之所以需要：PATH 上的 node 可能是 v20，没有内置 SQLite；而 ~/.nvm 里装了 v24。
# 可用环境变量 NODE 指定具体 node 可执行文件。
set -eu

check_node() {
  cand="$1"
  [ -n "$cand" ] || return 1
  if [ -x "$cand" ]; then
    "$cand" -e "require('node:sqlite')" >/dev/null 2>&1
    return $?
  fi
  command -v "$cand" >/dev/null 2>&1 || return 1
  "$cand" -e "require('node:sqlite')" >/dev/null 2>&1
}

NODE_BIN=""
for cand in "${NODE:-}" "$(command -v node 2>/dev/null || true)" \
            "$HOME"/.nvm/versions/node/v24*/bin/node \
            "$HOME"/.nvm/versions/node/v23*/bin/node \
            "$HOME"/.nvm/versions/node/v22*/bin/node; do
  [ -n "$cand" ] || continue
  if check_node "$cand"; then
    NODE_BIN="$cand"
    break
  fi
done

if [ -z "$NODE_BIN" ]; then
  echo "未找到支持 node:sqlite 的 Node（需要 >=22.5，推荐 24）。" >&2
  echo "请安装 Node 24，或设置 NODE=/path/to/node 后重试。" >&2
  exit 1
fi

ENV_ARGS=""
if [ -f .env ]; then
  exec "$NODE_BIN" --disable-warning=ExperimentalWarning --env-file-if-exists=.env "$@"
fi
exec "$NODE_BIN" --disable-warning=ExperimentalWarning "$@"
