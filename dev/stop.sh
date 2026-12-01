#!/usr/bin/env bash
# 停止本地 Halo 开发服务器（按端口 8090 查找进程）
set -euo pipefail

# 只匹配 LISTEN 状态，避免把其它 App 遗留的 CLOSED 本地连接对应进程误杀
PIDS="$(lsof -tnP -iTCP:8090 -sTCP:LISTEN 2>/dev/null || true)"
if [ -z "$PIDS" ]; then
  echo "端口 8090 上没有正在运行的 Halo"
  exit 0
fi

echo "==> 停止进程: $PIDS"
echo "$PIDS" | xargs kill
sleep 1
if lsof -tnP -iTCP:8090 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "  进程未退出，强制终止..."
  echo "$PIDS" | xargs kill -9
fi
echo "✓ 已停止"
