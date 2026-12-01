#!/usr/bin/env bash
# 启动本地 Halo 开发服务器（前台运行，Ctrl+C 停止）
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
JAR="$HERE/.cache/halo.jar"
WORKDIR="$HERE/workdir"

if [ ! -f "$JAR" ]; then
  echo "✗ 未找到 Halo jar，请先运行 ./setup.sh"
  exit 1
fi
if [ ! -f "$WORKDIR/application.yaml" ]; then
  echo "✗ 未找到工作目录配置，请先运行 ./setup.sh"
  exit 1
fi

# 只统计处于 LISTEN 状态的进程；CLOSED/TIME_WAIT 等残留连接不算占用，
# 否则会把其它 App 遗留的本地连接误判为占用，导致无法启动。
if lsof -nP -iTCP:8090 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "⚠ 端口 8090 已被占用。若是你之前启动的 Halo，请先 ./stop.sh"
  echo "  占用进程："
  lsof -nP -iTCP:8090 -sTCP:LISTEN | head -5
  exit 1
fi

echo "==> 启动 Halo（工作目录: ${WORKDIR}）"
echo "    首页 http://localhost:8090  Console http://localhost:8090/console"
echo "    Thymeleaf 缓存已关闭，改模板后刷新浏览器即可生效"
echo "    按 Ctrl+C 停止"
echo
exec java -jar "$JAR" \
  --spring.config.additional-location="file:$WORKDIR/application.yaml" \
  --halo.work-dir="$WORKDIR"
