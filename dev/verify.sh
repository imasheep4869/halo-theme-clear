#!/usr/bin/env bash
# 端到端渲染测试：逐个访问前台页面，验证清简 Clear 模板真实渲染、无模板异常。
# 用法：./verify.sh   （需先 ./run.sh 启动 Halo）
# 特点：纯本地、只读、无需登录；路由从公开页面自动发现，站点有没有数据都能跑。
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
BASE="http://localhost:8090"
LOG="$HERE/workdir/logs/halo.log"

if ! command -v python3 >/dev/null 2>&1; then
  echo "✗ 需要 python3（macOS / Linux 自带）"
  exit 1
fi

if ! python3 -c "import urllib.request; urllib.request.urlopen('${BASE}/actuator/health', timeout=3)" 2>/dev/null; then
  echo "✗ Halo 未就绪，请先运行 ./run.sh 并等待启动完成"
  exit 1
fi

python3 - "$BASE" "$LOG" "$HERE/.." <<'PY'
import sys, re, os, json
import urllib.request, urllib.error

base, log, root = sys.argv[1], sys.argv[2], sys.argv[3]
ERROR_PAT = re.compile(
    r"TemplateInputException|TemplateProcessingException|SpelEvaluationException"
    r"|EL\d{4}E|Whitelabel|500 Server Error|Internal Server Error", re.I)
CLEAR_MARKS = ('class="sidebar"', "main-content", "theme-qingjian", "清简 Clear")


def get(path, timeout=12):
    req = urllib.request.Request(base + path,
                                 headers={"User-Agent": "Mozilla/5.0 (clear-verify)"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")
    except Exception:
        return 0, ""


# 记录测试前的日志位置，用于判断「本次测试有没有新抛异常」
before = os.path.getsize(log) if os.path.exists(log) else 0

# --- 从公开页面自动发现真实存在的内容路由，无需登录、无需硬编码测试数据 ---
def links_from(path, pattern):
    code, body = get(path)
    if code != 200:
        return []
    return list(dict.fromkeys(re.findall(pattern, body)))[:5]


fixed = ["/", "/archives", "/categories", "/tags", "/authors/admin"]
cat_paths = links_from("/categories", r'href="(/categories/[A-Za-z0-9_\-%]+)"')
tag_paths = links_from("/tags", r'href="(/tags/[A-Za-z0-9_\-%]+)"')
post_paths = links_from("/archives", r'href="(/archives/[A-Za-z0-9_\-%]+)"')

paths = [(p, 200) for p in fixed + cat_paths + tag_paths + post_paths]
paths.append(("/__clear_verify_404__", 404))   # 期望 404，验证错误页不崩

print("=== 清简 Clear 本地端到端渲染测试 ===")
print(f"站点: {base}")
print(f"发现: 分类 {len(cat_paths)} 个 / 标签 {len(tag_paths)} 个 / 文章 {len(post_paths)} 篇")

failures = []
contract_errors = []

# 页面布局契约静态自检（Halo 2.26.0+；缺失会让插件前台页面退回 Halo 内置布局）
layout_path = os.path.join(root, "templates", "layout.html")
contract = re.compile(
    r'th:fragment\s*=\s*(["\'])\s*html\s*\(\s*head\s*,\s*content\s*\)\s*\1')
if not os.path.exists(layout_path):
    print("布局契约: ✗ 缺少 templates/layout.html")
    contract_errors.append("缺少 templates/layout.html")
elif not contract.search(open(layout_path, encoding="utf-8").read()):
    print("布局契约: ✗ 未声明 html(head, content) 片段")
    contract_errors.append("layout.html 片段签名不符合契约")
else:
    print("布局契约: ✓ 已声明 html(head, content) 片段")

if not post_paths:
    print("提示: 站点暂无文章，文章详情页未覆盖 —— 建议在 Console 建一篇文章再跑一次")
print()
print(f"{'结果':<6}{'HTTP':<6}{'路由':<40}{'大小':>9}  说明")
print("-" * 84)
for path, expect in paths:
    code, body = get(path)
    is_404_case = expect == 404
    clear = any(m in body for m in CLEAR_MARKS)
    err = bool(ERROR_PAT.search(body))

    reasons = []
    if code != expect:
        reasons.append(f"期望 {expect}")
    if not is_404_case and not clear:
        reasons.append("未识别到清简 Clear 模板特征")
    if err and not is_404_case:
        reasons.append("页面含模板错误痕迹")
    # 文章页额外检查正文确实被渲染出来
    if path.startswith("/archives/") and code == 200:
        if "<article" not in body and "post-content" not in body:
            reasons.append("文章正文结构缺失")

    ok = not reasons
    if not ok:
        failures.append((path, code, "; ".join(reasons)))
    note = "OK" if ok else "; ".join(reasons)
    print(f"{'✓' if ok else '✗':<6}{code:<6}{path:<40}{len(body):>7}B  {note}")

# --- 检查本次测试期间日志是否新增模板异常 ---
new_errors = []
if os.path.exists(log):
    with open(log, "rb") as f:
        f.seek(before)
        tail = f.read().decode("utf-8", "replace")
    new_errors = [l for l in tail.splitlines()
                  if re.search(r"TemplateInputException|TemplateProcessingException"
                               r"|SpelEvaluationException|EL\d{4}E", l)]

print("-" * 84)
print(f"页面: {len(paths) - len(failures)}/{len(paths)} 通过"
      f" | 布局契约: {'✓' if not contract_errors else '✗'}"
      f" | 本次新增模板异常: {len(new_errors)} 条")
for line in new_errors[:5]:
    print("  ! " + line.strip()[:150])

if failures or contract_errors:
    print("\n失败明细:")
    for path, code, reason in failures:
        print(f"  {path}  HTTP {code}  {reason}")
    for reason in contract_errors:
        print(f"  templates/layout.html  {reason}")

ok = not failures and not contract_errors and not new_errors
print("\n结论: " + ("✓ 全部通过，主题可正常发布" if ok
                   else "✗ 存在问题，详见 ./log.sh 或 dev/workdir/logs/halo.log"))
sys.exit(0 if ok else 1)
PY
