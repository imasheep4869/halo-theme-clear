#!/usr/bin/env bash
# 在默认浏览器打开本地前台 / Console 后台 / 主题设置分组。
# 用法：
#   ./open.sh                  前台首页
#   ./open.sh console          主题管理页（Console）
#   ./open.sh background       背景图设置
#   ./open.sh profile          头像与名片设置
#   ./open.sh layout           布局设置
#   ./open.sh help             查看全部参数
# 分组参数：general background profile appearance layout footer seo
set -euo pipefail

BASE="http://localhost:8090"
THEME="theme-qingjian"

if ! python3 -c "import urllib.request; urllib.request.urlopen('${BASE}/actuator/health', timeout=3)" 2>/dev/null; then
  echo "✗ Halo 未运行，请先执行 ./run.sh"
  exit 1
fi

ARG="${1:-front}"
case "$ARG" in
  front|home)
    URL="${BASE}/" ;;
  console|theme)
    URL="${BASE}/console/theme?theme=${THEME}" ;;
  general|background|profile|appearance|layout|footer|seo)
    URL="${BASE}/console/theme/settings/${ARG}?theme=${THEME}" ;;
  -h|--help|help)
    echo "用法: ./open.sh [参数]"
    echo "  front(默认)  前台首页"
    echo "  console      主题管理页（外观 → 主题）"
    echo "  general      基础设置"
    echo "  background   背景图"
    echo "  profile      头像与名片"
    echo "  appearance   外观"
    echo "  layout       布局"
    echo "  footer       页脚"
    echo "  seo          SEO"
    echo "首次进入 Console 需登录：admin / Clear@dev2026"
    exit 0 ;;
  *)
    echo "✗ 未知参数: ${ARG}（用 ./open.sh help 查看可用参数）"
    exit 1 ;;
esac

echo "==> 正在打开: ${URL}"
if command -v open >/dev/null 2>&1; then
  open "$URL"
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL"
else
  echo "未找到 open / xdg-open，请手动复制上面的地址到浏览器"
fi
