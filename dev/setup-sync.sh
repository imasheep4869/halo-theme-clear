#!/usr/bin/env bash
# 为本地开发站自动创建「个人访问令牌」并写好笔记同步配置。
# 仅作用于 dev/workdir 这个独立测试站，与生产站点无关。
set -euo pipefail

BASE="http://localhost:8090"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CFG="$ROOT/sync/.halo-config.json"
USERNAME="admin"
PASSWORD='Clear@dev2026'

echo "==> 检查本地 Halo（${BASE}）"
if ! curl -s -o /dev/null "${BASE}/actuator/health"; then
  echo "✗ 本地 Halo 未运行，请先执行 ./run.sh"
  exit 1
fi

python3 - "$BASE" "$CFG" "$USERNAME" "$PASSWORD" <<'PY'
import sys, re, base64, os, json, urllib.request, urllib.error, urllib.parse, http.cookiejar

base, cfg_path, username, password = sys.argv[1:5]
cj = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))

# 1) 登录页取公钥与 CSRF（登录页密码用 RSA 加密传输）
html = op.open(base + "/login?language=zh-CN", timeout=15).read().decode("utf-8", "replace")
pub = re.search(r'const publicKey = "([^"]+)"', html).group(1).replace("\\/", "/")
csrf = re.search(r'name="_csrf" value="([^"]+)"', html).group(1)

# 2) 纯标准库解析 X.509 公钥并做 PKCS#1 v1.5 加密
der = base64.b64decode(pub)
def read_len(b, i):
    l = b[i]; i += 1
    if l & 0x80:
        n = l & 0x7f; l = int.from_bytes(b[i:i+n], "big"); i += n
    return l, i
def read_tlv(b, i):
    t = b[i]; i += 1
    l, i = read_len(b, i)
    return t, b[i:i+l], i + l
_, spki, _ = read_tlv(der, 0)
i = 0
_, _, i = read_tlv(spki, i)
_, bitstr, i = read_tlv(spki, i)
_, pk, _ = read_tlv(bitstr[1:], 0)
j = 0
_, nb, j = read_tlv(pk, j)
_, eb, j = read_tlv(pk, j)
n, e = int.from_bytes(nb, "big"), int.from_bytes(eb, "big")
msg = password.encode()
klen = (n.bit_length() + 7) // 8
ps = bytearray()
while len(ps) < klen - len(msg) - 3:
    r = os.urandom(1)
    if r[0]: ps.append(r[0])
em = b"\x00\x02" + bytes(ps) + b"\x00" + msg
enc = base64.b64encode(pow(int.from_bytes(em, "big"), e, n).to_bytes(klen, "big")).decode()

data = urllib.parse.urlencode({
    "_csrf": csrf, "username": username, "password": enc, "remember-me": "true",
}).encode()
op.open(urllib.request.Request(base + "/login", data=data, headers={
    "Content-Type": "application/x-www-form-urlencoded", "Referer": base + "/login",
}), timeout=20)
op.open(base + "/apis/api.console.halo.run/v1alpha1/users/-", timeout=10)
print("  ✓ 已登录本地站")

xsrf = next((c.value for c in cj if c.name == "XSRF-TOKEN"), "")
PAT_API = "/apis/uc.api.security.halo.run/v1alpha1/personalaccesstokens"

def call(method, path, body=None):
    req = urllib.request.Request(base + path,
        data=json.dumps(body).encode() if body is not None else (b"" if method in ("PUT", "DELETE") else None),
        method=method,
        headers={"Content-Type": "application/json", "Accept": "application/json",
                 "X-XSRF-TOKEN": xsrf})
    try:
        with op.open(req, timeout=15) as r:
            text = r.read().decode("utf-8", "replace")
            return r.status, (json.loads(text) if text.strip() else None)
    except urllib.error.HTTPError as ex:
        return ex.code, ex.read().decode("utf-8", "replace")[:300]

# 3) 记录旧令牌（稍后再删，避免创建失败时把正在用的令牌一起弄失效）
st, listing = call("GET", PAT_API)
old_names = []
if st == 200 and listing:
    items = listing if isinstance(listing, list) else listing.get("items", [])
    old_names = [t.get("metadata", {}).get("name", "") for t in items
                 if t.get("metadata", {}).get("name", "").startswith("clear-")]

# 4) 用唯一名字新建令牌：关键是 spec.roles（不是 scopes），super-role 才有完整 API 权限。
#    删除是异步的，若复用刚删掉的名字会返回 400，所以每次用随机名。
import secrets
new_name = "clear-sync-" + secrets.token_hex(4)
body = {
    "apiVersion": "security.halo.run/v1alpha1", "kind": "PersonalAccessToken",
    "metadata": {"name": new_name},
    "spec": {"name": new_name, "description": "清简 Clear 本地笔记同步",
             "roles": ["super-role"], "scopes": [],
             "expiresAt": "2030-01-01T00:00:00Z"},
}
st, result = call("POST", PAT_API, body)
if st != 200 or not isinstance(result, dict):
    print("  ✗ 创建令牌失败，HTTP", st, str(result)[:200])
    sys.exit(1)
token = result["metadata"]["annotations"]["security.halo.run/access-token"]

# 5) 验证令牌确实能读写文章接口
req = urllib.request.Request(base + "/apis/api.console.halo.run/v1alpha1/posts",
    headers={"Authorization": "Bearer " + token, "Accept": "application/json"})
try:
    with urllib.request.urlopen(req, timeout=10) as r:
        if r.status != 200: raise RuntimeError("HTTP " + str(r.status))
except Exception as ex:
    print("  ✗ 令牌权限校验失败:", ex)
    sys.exit(1)

import os as _os
with open(cfg_path, "w") as f:
    json.dump({"url": base, "token": token}, f, ensure_ascii=False, indent=2)
_os.chmod(cfg_path, 0o600)
print("  ✓ 令牌已创建并通过权限校验")
print("  ✓ 已写入", cfg_path, "（权限 600）")

# 6) 最后清理旧令牌，保持站点整洁；失败不影响新配置
removed = 0
for name in old_names:
    if name and name != new_name:
        s, _ = call("DELETE", PAT_API + "/" + name)
        if s in (200, 204): removed += 1
if removed:
    print("  ✓ 已清理", removed, "个旧令牌")
PY

echo ""
echo "==> 完成。现在可以同步笔记了："
echo "    cd $ROOT/sync"
echo "    node sync-api.js ./examples --dry-run     # 先预览"
echo "    node sync-api.js ./examples --force       # 正式导入示例笔记"
echo "    node sync-api.js ~/你的笔记库 --force      # 导入自己的 Obsidian / Typora 笔记"
