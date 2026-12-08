#!/usr/bin/env bash
# 清简 Clear 主题本地开发环境一键准备
# 作用：下载 Halo、创建独立工作目录、关闭模板缓存、把主题源码挂进 Halo
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
THEME_DIR="$(dirname "$HERE")"
CACHE="$HERE/.cache"
WORKDIR="$HERE/workdir"
JAR="$CACHE/halo.jar"
HALO_VERSION="2.27.3"
JAR_URL="https://github.com/halo-dev/halo/releases/download/v${HALO_VERSION}/halo-${HALO_VERSION}.jar"

echo "==> 检查 Java（Halo 2.x 需要 Java 17+，推荐 21 LTS）"
java -version 2>&1 | head -3 || { echo "✗ 未检测到 Java，请先安装 JDK 21"; exit 1; }

echo
echo "==> 准备 Halo jar"
mkdir -p "$CACHE"
if [ -f "$JAR" ] && [ -s "$JAR" ]; then
  echo "  已存在: $JAR"
else
  echo "  下载 Halo ${HALO_VERSION}（约 128MB，仅首次）..."
  curl -L --fail --progress-bar "$JAR_URL" -o "$JAR"
  echo "  ✓ 下载完成"
fi

echo
echo "==> 准备工作目录 $WORKDIR"
mkdir -p "$WORKDIR/themes" "$WORKDIR/logs"

CONFIG="$WORKDIR/application.yaml"
if [ -f "$CONFIG" ]; then
  echo "  配置文件已存在，保留原样: $CONFIG"
else
  cat > "$CONFIG" <<'YAML'
# 清简 Clear 主题开发配置（由 dev/setup.sh 生成）
server:
  port: 8090

spring:
  # 核心：关闭 Thymeleaf 缓存，改模板后刷新浏览器即可生效
  thymeleaf:
    cache: false

# 需要排查模板错误时，取消下面注释可提高日志详细度
# logging:
#   level:
#     org.thymeleaf: DEBUG
#     run.halo.app: DEBUG
YAML
  echo "  ✓ 已生成配置（Thymeleaf 缓存已关闭）"
fi

echo
echo "==> 挂载主题到 Halo"
LINK="$WORKDIR/themes/theme-qingjian"
if [ -L "$LINK" ]; then
  echo "  软链接已存在，更新指向..."
  ln -sfn "$THEME_DIR" "$LINK"
elif [ -d "$LINK" ]; then
  echo "  ⚠ $LINK 是真实目录（不是软链接），跳过"
  echo "    如需改为软链接，请先手动移走该目录后重跑 setup"
else
  ln -s "$THEME_DIR" "$LINK"
fi
echo "  ✓ $LINK -> $THEME_DIR"

echo
echo "========== 准备完成 =========="
echo "启动开发服务器:  cd dev && ./run.sh"
echo "访问首页:        http://localhost:8090"
echo "访问 Console:    http://localhost:8090/console"
echo "首次需完成安装向导，并在「主题」中安装启用 theme-qingjian"
echo "详细指南:        dev/README.md"
