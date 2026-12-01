#!/usr/bin/env bash
# macOS 双击入口：在访达里双击本文件，会打开终端并运行笔记导入向导。
# 若系统提示无法打开，右键选择「打开」，或执行：chmod +x IMPORT-NOTES.command import-notes.sh

cd "$(dirname "$0")" || exit 1
./import-notes.sh "$@"
status=$?

echo
if [ "$status" -ne 0 ]; then
  echo "（命令以状态码 $status 结束，上方是错误信息）"
fi
read -r -p "按回车键关闭此窗口..." _ || true
