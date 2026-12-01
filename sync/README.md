# Markdown 笔记同步到 Halo（Typora / Obsidian）

把本地 Markdown 笔记发布到 Halo 站点。支持 Typora、Obsidian，或任何保存 `.md` 文件的编辑器。

> ## ⚠️ 先说清楚：这不是网站/后台里的功能
>
> Halo **主题是纯前端模板**（`templates/*.html`），只能决定页面怎么渲染，**无法承载上传界面、按钮或后台菜单**。所以你在前台、Console 后台里都找不到「导入笔记」入口——这是设计如此，不是功能丢失或安装失败。
>
> 本功能是随主题附带的一套**本地命令行工具**。入口在项目**根目录**（不是这个 `sync/` 目录里）：
>
> - **`../IMPORT-NOTES.command`** —— 访达里双击，打开终端向导，把笔记文件夹拖进去即可（macOS）
> - **`../import-notes.sh`** —— 终端里执行 `./import-notes.sh ~/Obsidian/我的库`
> - **`sync-api.js`** —— 本目录下的底层同步器，供脚本和自动化调用
>
> 三个入口做的是同一件事，选最顺手的一个即可。

---

## 一、工作原理

```
Typora / Obsidian 写的 .md 文件（带 frontmatter：标题/分类/标签）
        │
        ▼
node sync-api.js <笔记目录> --force     ← 本项目工具，直接调 Halo API
        │  （或 node sync.js，包装 @halo-dev/cli）
        ▼
Halo 文章 → 前台立即可见
```

提供两条通道，按需选择：

| 通道 | 脚本 | 认证 | 适用场景 |
| --- | --- | --- | --- |
| **纯 API（推荐）** | `sync-api.js` | `.halo-config.json` 里的个人令牌 | 本地开发、自动化、CI、无系统钥匙串的环境 |
| 官方 CLI 包装 | `sync.js` | `halo auth login`（凭据存系统钥匙串） | 习惯官方 CLI、单篇导入、需要用 CLI 其他命令 |

两条通道都会：解析 frontmatter → Markdown 渲染为 HTML → 创建/更新文章 → 按 `publish` 决定是否发布 → **自动补齐不存在的分类和标签**。

---

## 二、快速开始（本地开发站，已配好）

本项目的本地 Halo 开发站已经把令牌准备好，直接可用。**推荐直接双击项目根目录的 `IMPORT-NOTES.command`**，按提示把笔记文件夹拖进终端窗口即可（会先预演、再问你是否确认导入）。

等价的终端用法：

```bash
cd theme-folio/dev
./run.sh              # 若本地站未运行
./setup-sync.sh       # 仅需一次：创建个人令牌并写 sync/.halo-config.json

cd ../sync
npm install           # 仅需一次：安装本地依赖（不需要 sudo、不装全局包）

cd ..
./import-notes.sh ./sync/examples          # 一键向导（预演 + 确认）
./import-notes.sh ~/Obsidian/我的知识库     # 导入自己的笔记库

# 也可以直接调底层同步器
cd sync
node sync-api.js ./examples --dry-run     # 预览会同步哪些笔记
node sync-api.js ./examples --force       # 正式导入示例笔记
node sync-api.js ~/Obsidian/我的知识库 --force
```

导入后打开 <http://localhost:8090> 即可看到文章。`./setup-sync.sh` 可重复执行，会重新签发令牌并清理旧令牌。

> `.halo-config.json` 含明文令牌，已设为 600 权限，并已加入 `.gitignore` 和打包排除规则，**不要提交或放进主题 ZIP**。

---

## 三、接到你自己的 Halo 站点

### 1. 安装依赖

要求 Node.js ≥ 22。

```bash
cd theme-folio/sync
npm install
```

依赖装在 `sync/node_modules`，脚本会优先使用本地 CLI，不会污染全局环境。

### 2. 创建个人访问令牌（PAT）

1. 登录站点 → 右上角头像 → **个人中心**（`/uc`）→ **个人令牌** → 创建
2. **权限范围务必勾选角色**（如「超级管理员」或文章/分类/标签/附件相关角色）——这一步最关键
3. 复制 `pat_` 开头的令牌（只显示一次）

> 踩坑记录：Halo 的 PAT 权限实际存在 `spec.roles`，**不是** `spec.scopes`。若通过 API 创建，必须给 `roles: ["super-role"]`（或对应角色名），填 `scopes: ["*"]` 或空数组都会导致接口返回 `403 insufficient_scope`。后台界面创建时勾选的角色就是写入 `roles`，所以用界面操作不会遇到这个坑。

### 3. 写配置

```bash
cp .halo-config.example.json .halo-config.json
# 编辑，填入站点地址和令牌
```

```json
{
  "url": "https://你的站点域名",
  "token": "pat_你的令牌"
}
```

也可以用环境变量（优先级高于配置文件）：

```bash
HALO_URL=https://你的站点 HALO_TOKEN=pat_xxx node sync-api.js ./notes --force
```

### 4. 开始同步

```bash
node sync-api.js ./notes --dry-run                 # 先预览，不写入
node sync-api.js ./notes --force                   # 正式同步，已存在的直接更新
node sync-api.js ./notes --pattern "01-*,02-*"     # 只同步部分文件
node sync-api.js ./notes --delay 500               # 放慢请求间隔
```

**选项**：`--dry-run`、`--force`、`--pattern <glob>`、`--config <path>`、`--url`、`--token`、`--delay <ms>`

不加 `--force` 时，站点已存在同 `slug` 的文章会被**跳过**并提示，不会误覆盖。重复同步是幂等的，不会产生重复文章。

---

## 四、写笔记（frontmatter 约定）

```markdown
---
title: 我的文章标题
slug: my-article
categories:
  - 技术笔记
tags:
  - Halo
  - Markdown
cover: https://example.com/cover.png
excerpt: 一句话简介
publish: true
allowComment: true
---

## 正文从这里开始
```

| 字段 | 作用 |
| --- | --- |
| `title` | 文章标题（**必填**） |
| `slug` | 固定链接别名；留空用文件名生成，也是重复同步的识别依据 |
| `categories` | 分类名列表，**不存在会自动创建** |
| `tags` | 标签名列表，**不存在会自动创建** |
| `cover` / `excerpt` | 封面图 / 摘要 |
| `publish` | `false` 存草稿，默认 `true` 直接发布 |
| `allowComment` | 是否允许评论，默认 `true` |

> **正文请从 `##` 开始写**，不要写 `# 一级标题`——Halo 会自动生成 H1，重复会影响 SEO 和文章目录。

示例见 [`examples/example-first-doc.md`](./examples/example-first-doc.md)。正文以 `rawType: markdown` 存入，后台编辑器里仍是 Markdown 源码，与官方 CLI 行为一致。

---

## 五、图片同步

Markdown 里的**本地图片**需要上传到 Halo 才能被访问。三种方式：

**Typora（自定义命令）**

```bash
npm install -g @halo-dev/attachment-upload-cli
hau setup      # 填站点 URL 和 PAT
```

Typora 设置 → 图像 → 上传服务选「自定义命令」，填 `/绝对路径/node /绝对路径/hau upload -f`。用 `which node && which hau` 查路径。

**Obsidian（社区插件）**

安装插件 **Halo**（<https://github.com/halo-sigs/obsidian-halo>），填站点 URL + PAT，可用命令：`Halo: Publish to Halo`、`Halo: Upload images to Halo`、`Halo: Pull / Update content from Halo`。

**通用**

把图片先传图床或 Halo 附件库，用 `![](图片URL)` 引用。Obsidian 的笔记本质就是本地 `.md`，不装插件也能直接用 `sync-api.js <vault路径>` 同步。

---

## 六、方式 B：官方 CLI 通道（可选）

```bash
cd theme-folio/sync
npm install                       # 本地安装 @halo-dev/cli
./node_modules/.bin/halo auth login \
  --profile default --url https://你的站点 --auth-type bearer --token pat_你的令牌

node sync.js ./notes --dry-run
node sync.js ./notes --profile default --force
```

单篇直接用 CLI：

```bash
./node_modules/.bin/halo post import-markdown --file ./article.md --force
./node_modules/.bin/halo post list --json
./node_modules/.bin/halo post export-markdown <name> -o ./backup.md
```

> **注意**：`halo auth login` 把凭据写进**系统钥匙串**（macOS Keychain / Windows Credential Manager）。在某些无 GUI 会话、沙盒或 CI 环境中会报 `Failed to store credentials ... Operation not permitted`。遇到这种情况请改用 `sync-api.js`（纯 API 通道），它不需要钥匙串。

---

## 七、推荐工作流

1. Typora / Obsidian 正常写作，图片按第五节处理
2. frontmatter 填好元数据，先 `publish: false` 存草稿
3. `node sync-api.js <笔记目录> --force`
4. 到网站检查效果，确认后把 `publish` 改为 `true` 再同步一次
5. 改完模板或导入新笔记后，跑一次 `dev/verify.sh` 做页面回归

---

## 八、常见问题

**Q：网站后台里找不到「导入笔记」按钮？**
A：主题无法提供后台界面。入口是项目根目录的 `IMPORT-NOTES.command`（双击）或 `./import-notes.sh`，见开头说明与第二节。

**Q：双击 `IMPORT-NOTES.command` 没反应 / 提示无法打开？**
A：先执行 `chmod +x ../IMPORT-NOTES.command ../import-notes.sh`；若 macOS 拦截未签名脚本，右键文件选「打开」，或直接在终端运行 `./import-notes.sh`。Windows / Linux 用 `./import-notes.sh`。

**Q：报 `未找到 halo CLI`？**
A：在 `sync/` 下执行 `npm install`。`sync.js` 会优先用 `sync/node_modules/.bin/halo`，无需全局安装。

**Q：报 `403 insufficient_scope` / `401`？**
A：令牌权限不足或已失效。后台创建令牌时勾选了角色吗？本地站直接重跑 `dev/setup-sync.sh`。

**Q：报 `缺少站点配置`？**
A：复制 `.halo-config.example.json` 为 `.halo-config.json` 并填 `url` / `token`，或设 `HALO_URL` / `HALO_TOKEN`。

**Q：同步后文章前台 404？**
A：检查 frontmatter 的 `publish` 是否为 `false`（草稿），或到 Console 手动发布。旧版本脚本曾因覆盖 `publish` 导致已发布文章退回草稿，现已修复：更新时保留站点原发布状态。

**Q：分类/标签名有中文可以吗？**
A：可以，工具会自动创建，metadata.name 用合法 ASCII，slug 保留中文（Halo 会编码）。

---

## 九、实测与参考

本项目已在本地 Halo 2.27.3 开发站做过端到端验证：

- 安装依赖 → `./setup-sync.sh` 签发令牌 → 导入示例笔记 → 文章前台 200，正文、目录、分类、标签均正常渲染
- 连续同步多次保持幂等，发布状态不回退
- `dev/verify.sh` 全量回归 **15/15 通过、0 模板异常**
- 一键配置脚本可重复执行

参考：

- Halo CLI：<https://github.com/halo-dev/cli>
- 官方文章《在 Halo 中使用 Markdown 写作的 6 种方式》：<https://www.halo.run/archives/import-markdown-document>
- obsidian-halo 插件：<https://github.com/halo-sigs/obsidian-halo>
- attachment-upload-cli：<https://github.com/halo-sigs/attachment-upload-cli>
