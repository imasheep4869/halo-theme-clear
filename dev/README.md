# 清简 Clear 主题开发预览与调试指南

本目录提供一套**本地 Halo 开发环境**：主题源码直接挂载进 Halo，关闭模板缓存，实现「改完代码 → 刷新浏览器即见」，并可用完整的 Console 后台调试主题设置、查看日志、排查错误。

---

## 一、为什么需要它

Halo 主题是 Thymeleaf 后端模板，依赖 `site`、`postFinder`、`theme.config` 等服务端变量。**直接双击 HTML 文件是看不到真实效果的**（`th:*` 属性不会渲染）。官方推荐的开发方式是：

1. 本地运行一个 Halo 实例；
2. 把主题目录放进 Halo 工作目录的 `themes/`；
3. 关闭 Thymeleaf 缓存，让模板修改实时生效；
4. 在 Console 后台启用主题、调整设置、观察日志。

这套脚本帮你把这四步封装成几条命令，且**使用独立工作目录，不污染系统现有的 Halo 数据**。

---

## 二、快速开始（首次 3 步）

环境要求：**JDK 17+**（推荐 21 LTS）、Node.js（用同步工具时需要）。无需 Docker。

### 第 1 步：一键准备

```bash
cd dev
chmod +x *.sh
./setup.sh
```

它会自动：检查 Java → 下载 Halo 2.27.3（约 128MB，仅首次）→ 创建独立工作目录 `dev/workdir/` → 生成关闭缓存的配置 → 把主题源码软链接到 `dev/workdir/themes/theme-qingjian`。

### 第 2 步：启动 Halo

```bash
./run.sh
```

前台运行，日志直接打印在终端。按 `Ctrl+C` 停止（也可用 `./stop.sh`）。

### 第 3 步：打开浏览器看效果（主题已装好，无需手动安装）

本地开发站已预先完成初始化，**安装并激活了「清简 Clear」主题**，还预置了示例文章、分类和标签。启动后直接打开就是成品效果，**全程不需要把 ZIP 上传到任何服务器**：

- **前台**：<http://localhost:8090>
- **后台 Console**：<http://localhost:8090/console> — 用户名 `admin` / 密码 `Clear@dev2026`

`localhost` 是本机回环地址：**断网也能打开，数据全部留在本机，不经过任何远程服务器**。唯一前提是 `./run.sh` 保持运行（它负责渲染页面）。注意不能直接双击 `templates/*.html` 看效果 —— 那些 `th:*` 属性依赖 Halo 注入的 `site`、`postFinder` 等变量，脱离服务端不会渲染。

懒得记地址可以用 `./open.sh` 一键在默认浏览器打开（见第四节）。

> 这是 `dev/workdir` 独立开发目录的测试账号，与你的生产站点无关，可随意操作。如需换成自己的账号，停止 Halo 后删除 `dev/workdir/db/`，重新 `./run.sh` 即可从安装向导重新开始。

改完代码想确认所有页面都没坏，跑一条命令即可：

```bash
./verify.sh
```

> 后续开发只需 `./run.sh` 启动。主题通过软链接直接指向源码目录，改代码即改主题，无需重复安装，也用不上 `theme-qingjian.zip`。

---

## 三、日常开发工作流（核心）

```
修改主题源码（templates/、assets/、settings.yaml）
        │
        ├─ 改 .html / .css / .js  → 直接刷新浏览器（缓存已关）
        │
        └─ 改 theme.yaml / settings.yaml → Console 里「重载主题配置」再刷新
        │
        ▼
观察终端日志 + 浏览器 Console / Network
```

**关键点：**

- **模板、CSS、JS**：因为 `spring.thymeleaf.cache=false`，保存后直接刷新页面即可生效，无需重启。
- **`theme.yaml`（名称、版本、设置表单）和 `settings.yaml`（设置项）**：Halo 会缓存主题元数据，需在 Console **主题 → 当前主题 → 重载配置**（或重新安装主题）后生效。
- **`theme-qingjian.zip` 打包**：开发阶段完全不需要打包，只有正式发布才用得上。
- 如果改了没反应，按「六、常见问题」排查。

### 一键回归测试

```bash
./verify.sh
```

它会**自动从公开页面发现**站点里真实存在的文章、分类、标签，然后逐个访问所有前台页面（首页 / 归档 / 分类 / 标签 / 作者 / 文章详情 / 404），检查三件事：HTTP 状态、是否真的由清简 Clear 模板渲染、页面有无模板异常痕迹；还会静态自检 `templates/layout.html` 的布局契约签名，最后比对日志确认这次访问没有新抛 `TemplateInputException` / `SpelEvaluationException`。

典型输出：

```
布局契约: ✓ 已声明 html(head, content) 片段
页面: 12/12 通过 | 布局契约: ✓ | 本次新增模板异常: 0 条
结论: ✓ 全部通过，主题可正常发布
```

脚本是**纯本地、只读、无需登录**的，站点有没有数据都能跑（没文章时会提示覆盖率不足）。全部通过返回退出码 0，可用于改完模板后的自检。

---

## 四、后台调试技巧

### 1. 调试主题设置（背景图 / 头像 / 布局）

**入口**：打开 <http://localhost:8090/console> → 用 `admin` / `Clear@dev2026` 登录 → 左侧菜单「**外观 → 主题**」→ 点击已启用的 **清简 Clear** 卡片 → 页面上方的分组标签页。

`settings.yaml` 定义的 7 个分组已全部加载并实测可用：

| 分组 | 字段数 | 路径（前面加 `http://localhost:8090`） |
| --- | --- | --- |
| 基础设置 | 4 | `/console/theme/settings/general?theme=theme-qingjian` |
| **背景图** | 7 | `/console/theme/settings/background?theme=theme-qingjian` |
| **头像与名片** | 6 | `/console/theme/settings/profile?theme=theme-qingjian` |
| 外观 | 4 | `/console/theme/settings/appearance?theme=theme-qingjian` |
| **布局** | 9 | `/console/theme/settings/layout?theme=theme-qingjian` |
| 页脚 | 2 | `/console/theme/settings/footer?theme=theme-qingjian` |
| SEO | 2 | `/console/theme/settings/seo?theme=theme-qingjian` |
| 主题主页 | — | `/console/theme?theme=theme-qingjian` |

用脚本一键打开更省事（macOS 用 `open`，Linux 用 `xdg-open`）：

```bash
./open.sh                # 前台首页
./open.sh console         # 主题管理页
./open.sh background      # 直接跳到「背景图」设置
./open.sh profile         # 直接跳到「头像与名片」
./open.sh layout          # 直接跳到「布局」
./open.sh help            # 查看全部参数
```

主要调什么：

- **背景图**：上传附件或填外链，开关、平铺方式、遮罩透明度，观察正文可读性；
- **头像与名片**：开关、上传头像、姓名/简介、圆形 / 圆角 / 方形；
- **布局**：侧边栏宽度、目录宽度、正文宽度、圆角、顶栏样式。
- 保存后**刷新前台**即可看到效果（模板缓存已关）。

如果设置项没出现或某分组是空的，说明 `settings.yaml` 改动未重载 —— 到主题主页执行「**重载主题配置**」。

### 2. 看日志定位模板错误

```bash
./log.sh                      # 实时跟踪日志
# 或直接在 run.sh 的终端看
```

模板表达式写错、变量不存在、片段引用错误都会在这里报出，含**模板路径和行号**，比看空白页高效得多。需要更详细信息时，取消 `workdir/application.yaml` 里 `logging.level` 段的注释。

### 3. 浏览器端调试

- **Console 面板**：看 JS 报错（如搜索、TOC、主题切换脚本）；
- **Network 面板**：看 CSS/JS/图片是否 404。主题资源应位于 `templates/assets/`，用 `@{/assets/...}` 引用。

### 4. 测试数据（已预置，可随时补充）

本地站已预置 3 篇文章（含分类、标签、代码块、多级标题）、3 个分类和 3 个标签，启动后归档页、文章详情、分类/标签页都有真实内容可看，`./verify.sh` 也能完整覆盖。

想补充更多场景，或试用 **Markdown 笔记导入**（Typora / Obsidian），最省事的是**双击项目根目录的 `../IMPORT-NOTES.command`**，把笔记文件夹拖进终端窗口即可（先预演、再确认）。等价的命令行：

```bash
./setup-sync.sh    # 仅需一次：自动签发个人令牌并写好 sync/.halo-config.json
cd ../sync
npm install        # 仅需一次：装本地依赖（无需 sudo / 全局安装）
cd ..
./import-notes.sh ./sync/examples        # 一键向导：预览 + 确认 + 导入
./import-notes.sh ~/Obsidian/我的知识库   # 导入自己的笔记

# 也可直接调底层同步器
cd sync
node sync-api.js ./examples --dry-run    # 先预览
node sync-api.js ./examples --force      # 正式导入示例笔记
node sync-api.js ~/Obsidian/我的知识库 --force
```

`sync-api.js` 直接调 Halo API，自动创建缺失的分类和标签，重复同步不会产生重复文章。完整说明见 [`sync/README.md`](../sync/README.md)。

> **笔记导入不是后台里的按钮**：Halo 主题是纯前端模板，无法提供上传界面，所以 Console 里找不到入口。入口是项目根目录的 `IMPORT-NOTES.command`（双击）/ `import-notes.sh`（命令行），底层在 `sync/sync-api.js`。
> 官方 CLI 通道（`sync.js` + `halo auth login`）需要写系统钥匙串，在自动化/沙盒环境可能失败，本地开发推荐用 `sync-api.js`。

导入后重跑 `./verify.sh`，新文章的详情页会自动被测到（路由动态发现，无需改脚本）。

---

## 五、目录与文件说明

```
dev/
├── setup.sh               # 一键准备环境（下载 jar、建工作目录、挂主题）
├── run.sh                 # 启动 Halo（前台，Ctrl+C 停止）
├── stop.sh                # 停止 Halo
├── log.sh                 # 实时查看日志
├── verify.sh              # 一键端到端回归测试（无需登录，只读）
├── open.sh                # 一键在浏览器打开前台 / 后台 / 各设置分组
├── setup-sync.sh          # 一键签发笔记同步令牌并写好 sync/.halo-config.json
├── README.md              # 本文档
├── .cache/
│   └── halo.jar           # Halo 运行包（128MB，可安全删除，下次 setup 重下）
└── workdir/               # Halo 工作目录（独立，不影响系统 ~/.halo2）
    ├── application.yaml   # 开发配置（已关闭 Thymeleaf 缓存）
    ├── themes/
    │   └── theme-qingjian    # 软链接 → 主题源码目录（改源码即改主题）
    ├── db/                # H2 数据库（本地测试数据）
    ├── logs/halo.log      # 运行日志
    └── attachments/       # 上传的附件
```

---

## 六、常见问题

**Q：改了模板，刷新没变化？**
依次检查：① `application.yaml` 中 `spring.thymeleaf.cache` 是否为 `false`；② Halo 当前启用的主题是否就是 `dev/workdir/themes/theme-qingjian` 这个目录；③ 浏览器是否强缓存（Cmd+Shift+R 强制刷新）。

**Q：Console 里找不到主题？**
确认 `dev/workdir/themes/theme-qingjian` 软链接存在且指向正确：`ls -l dev/workdir/themes/`。软链接断裂时重跑 `./setup.sh`。

**Q：改了设置项/主题名，前台没变？**
在 Console 执行「重载主题配置」。这是主题元数据缓存，与模板缓存是两回事。

**Q：端口 8090 被占用？**
`./stop.sh` 停止旧进程；或改 `workdir/application.yaml` 的 `server.port` 并同步改 `run.sh`/`stop.sh` 里的端口。

**Q：Java 版本报错？**
Halo 2.27 推荐 Java 21 LTS。用 `java -version` 确认；如版本过低可 `brew install openjdk@21`（macOS）。

**Q：报 `EL1001E: cannot convert from java.time.Instant to java.lang.Boolean`？**
`publishTime` / `lastModifyTime` 是 `Instant` 时间戳对象，不能直接作为 `th:if` 里 `and` 的操作数（SpEL 会尝试把时间戳强转成布尔）。必须显式判空：`th:if="${post.status.lastModifyTime != null and ...}"`。本项目 `templates/post.html` 曾因此导致文章详情页 500，已修复；写新模板时留意同类写法。

**Q：Console 提示「当前主题缺少 templates/layout.html」？**
这是 Halo 2.26.0+ 的**页面布局契约**检查：缺少该模板时，插件提供的前台页面会退回 Halo 内置布局，视觉与主题不一致。本主题已提供 `templates/layout.html` 并声明 `html(head, content)` 片段，正常应显示 `SUPPORTED`。若仍显示 `MISSING`，说明主题元数据未刷新 —— 到 Console 主题详情页点「**重载主题配置**」，稍等几秒（重载是异步的）再看；`./verify.sh` 也会静态自检这个签名。

**Q：网站后台里找不到「导入 Markdown 笔记」的功能？**
这不是故障。Halo 主题只是前端模板，无法提供上传界面或后台菜单。**入口在项目根目录**：双击 `IMPORT-NOTES.command`，或执行 `./import-notes.sh <笔记目录>`；底层同步器是 `sync/sync-api.js`。`./setup-sync.sh` 只需配一次令牌。详见 [`sync/README.md`](../sync/README.md)。

**Q：同步时报 `403 insufficient_scope` / `Failed to store credentials`？**
前者是令牌没勾选角色（权限实际写在 `spec.roles`，不是 `scopes`），重跑 `./setup-sync.sh` 即可；后者是官方 CLI 要写系统钥匙串被环境拦截，改用 `sync-api.js` 纯 API 通道。

**Q：想重置所有本地测试数据？**
停止 Halo 后删除 `dev/workdir/db/` 目录，再启动即可从安装向导重新开始。（此操作不可恢复，仅影响独立工作目录。）重置后令牌也会失效，需重跑 `./setup-sync.sh`。

---

## 七、发布前提醒

开发配置**关闭了模板缓存**，仅适合本地。正式部署到生产 Halo 时：

1. 先跑一次 `./verify.sh`，确认所有页面通过、无新增模板异常；
2. 按项目根目录 `README.md` 的打包命令生成 `theme-qingjian.zip`，**务必排除 `dev/.cache/`（128MB jar）、`dev/workdir/`（测试数据库）、`sync/node_modules/`（前端依赖）和 `sync/.halo-config.json`（含明文令牌）**；若想要不含任何开发工具的纯主题包，再加 `-x "dev/*"` 排除整个 `dev/`；
3. 生产环境保持 `spring.thymeleaf.cache: true`（默认值）以获得最佳性能；
4. 上传 ZIP 安装并启用后，在主题详情点「重载主题配置」加载设置项。
