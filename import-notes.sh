#!/usr/bin/env bash
# 清简 Clear 主题：Markdown 笔记导入一键入口
#
# 用法：
#   ./import-notes.sh                     交互选择笔记目录
#   ./import-notes.sh ~/Obsidian/我的库    直接指定目录
#   ./import-notes.sh ~/Obsidian/我的库 --yes   跳过确认直接导入
#
# 这是 sync/sync-api.js 的友好包装：先预演，再确认，最后导入。
# 站点地址与令牌读取 sync/.halo-config.json（由 dev/setup-sync.sh 生成）。

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SYNC="${ROOT}/sync"
CFG="${SYNC}/.halo-config.json"
YES=0

bold() { printf "\033[1m%s\033[0m\n" "$*"; }
info() { printf "  %s\n" "$*"; }
die()  { printf "\n\033[31m✗ %s\033[0m\n\n" "$*"; exit 1; }

DIR=""
for arg in "$@"; do
  case "${arg}" in
    --yes|-y) YES=1 ;;
    --help|-h)
      bold "用法"
      info "./import-notes.sh [笔记目录] [--yes]"
      info "不带目录时会询问；也可以把文件夹直接拖进终端窗口。"
      exit 0 ;;
    *) DIR="${arg}" ;;
  esac
done

bold "清简 Clear · Markdown 笔记导入"
info "项目目录：${ROOT}"
echo

# ---- 环境自检 ----
command -v node >/dev/null 2>&1 || die "未找到 node，请先安装 Node.js 22 或更高版本。"
[ -d "${SYNC}/node_modules/gray-matter" ] || die "缺少依赖，请执行：cd \"${SYNC}\" && npm install"
[ -f "${CFG}" ] || die "缺少站点配置，请执行：cd \"${ROOT}/dev\" && ./setup-sync.sh"

SITE="$(/usr/bin/python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("url",""))' "${CFG}" 2>/dev/null || true)"
[ -n "${SITE}" ] || die "配置里没有 url，请检查 ${CFG}"

if ! /usr/bin/curl -s -o /dev/null --max-time 4 "${SITE}" ; then
  die "站点 ${SITE} 无法访问。请先启动本地站：cd \"${ROOT}/dev\" && ./run.sh"
fi
info "已连接站点：${SITE}"

# ---- 选择笔记目录 ----
if [ -z "${DIR}" ]; then
  echo
  bold "要导入哪个文件夹里的 Markdown 笔记？"
  info "可以直接把文件夹拖进这个窗口，或输入完整路径；直接回车使用内置示例。"
  printf "路径 [回车=./examples]: "
  read -r DIR || true
fi

# 去掉拖拽路径带来的首尾引号和尾随空格
DIR="${DIR%\"}"; DIR="${DIR#\"}"
DIR="${DIR%\'}"; DIR="${DIR#\'}"
DIR="$(printf '%s' "${DIR}" | /usr/bin/sed 's/[[:space:]]*$//')"
[ -n "${DIR}" ] || DIR="${SYNC}/examples"
DIR="${DIR/#\~/${HOME}}"

[ -d "${DIR}" ] || die "目录不存在：${DIR}"
DIR="$(cd "${DIR}" && pwd)"   # 转绝对路径，避免脚本切换到 sync/ 后相对路径失效
COUNT="$(/usr/bin/find "${DIR}" -maxdepth 3 -type f -name '*.md' | /usr/bin/wc -l | /usr/bin/tr -d ' ')"
[ "${COUNT}" -gt 0 ] || die "在 ${DIR} 下没有找到 .md 文件。"

echo
info "笔记目录：${DIR}（找到 ${COUNT} 个 .md 文件）"
echo

# ---- 第一步：预演 ----
bold "① 预演（不会写入站点）"
cd "${SYNC}"
node sync-api.js "${DIR}" --dry-run || die "预演失败，已中止，站点未被修改。"

# ---- 第二步：确认并导入 ----
if [ "${YES}" -eq 0 ]; then
  echo
  printf "确认按以上结果正式导入？[y/N]: "
  read -r ans || true
  case "${ans}" in
    y|Y|yes|YES) ;;
    *) echo; bold "已取消，站点未被修改。"; exit 0 ;;
  esac
fi

echo
bold "② 正式导入"
node sync-api.js "${DIR}" --force || die "导入未完成，请查看上方错误信息。"

echo
bold "✓ 完成"
info "打开 ${SITE} 查看文章（若没显示，刷新一下页面）。"
info "控制台文章列表：${SITE}/console/posts"
echo
