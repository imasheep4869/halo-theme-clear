#!/usr/bin/env bash
# 实时查看 Halo 日志（用于对后台调试、排查模板错误）
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
LOG="$HERE/workdir/logs/halo.log"

if [ ! -f "$LOG" ]; then
  echo "✗ 未找到日志: $LOG"
  echo "  确认 Halo 已通过 ./run.sh 启动过"
  exit 1
fi

echo "==> 实时日志: $LOG （Ctrl+C 退出）"
exec tail -f "$LOG"
