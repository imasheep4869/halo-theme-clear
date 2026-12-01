#!/usr/bin/env node
"use strict";
/**
 * clear-sync-api —— 直接调用 Halo Console API 同步本地 Markdown 笔记。
 *
 * 与 sync.js（包装官方 CLI）的区别：不依赖系统钥匙串，适合本地开发 / 自动化 / CI。
 * 认证用个人访问令牌（PAT），配置见 .halo-config.json 或环境变量 HALO_URL / HALO_TOKEN。
 *
 * 用法：
 *   node sync-api.js [笔记目录] [选项]
 *
 * 选项：
 *   --dry-run          只列出将要同步的文件，不写入站点
 *   --force            站点已存在同 slug 文章时直接更新（默认跳过）
 *   --pattern <glob>   仅同步匹配的文件名（逗号分隔，支持 * 通配）
 *   --config <path>    配置文件（默认同目录 .halo-config.json）
 *   --url <url>        Halo 站点地址（覆盖配置）
 *   --token <pat>      个人访问令牌（覆盖配置）
 *   --delay <ms>       每篇之间的间隔，默认 200
 *
 * 示例：
 *   node sync-api.js ./examples --dry-run
 *   node sync-api.js ~/Obsidian/我的知识库 --force
 */

const fs = require("fs");
const path = require("path");
const { randomUUID, createHash } = require("crypto");
const matter = require("gray-matter");
const MarkdownIt = require("markdown-it");
const MarkdownItAnchor = require("markdown-it-anchor");

const CONSOLE = "/apis/api.console.halo.run/v1alpha1";
const CONTENT = "/apis/content.halo.run/v1alpha1";

// 与 @halo-dev/cli 的渲染配置保持一致
const md = new MarkdownIt({
  html: true,
  xhtmlOut: true,
  breaks: true,
  linkify: true,
  typographer: true,
}).use(MarkdownItAnchor);

function parseArgs(argv) {
  const opts = {
    dir: "./examples",
    config: path.join(__dirname, ".halo-config.json"),
    dryRun: false,
    force: false,
    pattern: "",
    delay: 200,
    url: "",
    token: "",
  };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--force") opts.force = true;
    else if (a === "--pattern") opts.pattern = argv[++i] || "";
    else if (a === "--config") opts.config = argv[++i] || opts.config;
    else if (a === "--url") opts.url = argv[++i] || "";
    else if (a === "--token") opts.token = argv[++i] || "";
    else if (a === "--delay") opts.delay = parseInt(argv[++i], 10) || 0;
    else if (a.startsWith("--")) {
      console.error(`✗ 未知选项: ${a}`);
      process.exit(1);
    } else positional.push(a);
  }
  if (positional[0]) opts.dir = positional[0];
  return opts;
}

function loadConfig(opts) {
  let file = {};
  const cfgPath = path.resolve(opts.config);
  if (fs.existsSync(cfgPath)) {
    try {
      file = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    } catch (e) {
      throw new Error(`配置文件解析失败（${cfgPath}）：${e.message}`);
    }
  }
  const url = opts.url || process.env.HALO_URL || file.url;
  const token = opts.token || process.env.HALO_TOKEN || file.token;
  if (!url || !token) {
    throw new Error(
      "缺少站点配置。请任选一种方式：\n" +
      "  1) 复制 .halo-config.example.json 为 .halo-config.json 并填写 url / token\n" +
      "  2) 设置环境变量 HALO_URL 与 HALO_TOKEN\n" +
      "  3) 命令行传 --url 与 --token\n" +
      "  4) 本地开发环境可运行 dev/setup-sync.sh 自动创建令牌与配置"
    );
  }
  return { url: url.replace(/\/+$/, ""), token };
}

async function api(cfg, method, endpoint, body) {
  const res = await fetch(cfg.url + endpoint, {
    method,
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    let detail = text.slice(0, 220);
    try {
      const j = JSON.parse(text);
      detail = j.title || j.detail || detail;
    } catch (_) { /* 非 JSON 响应 */ }
    throw new Error(`HTTP ${res.status} ${method} ${endpoint} — ${detail}`);
  }
  if (!text) return null;
  try { return JSON.parse(text); } catch (_) { return null; }
}

function walk(dir) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out = out.concat(walk(full));
    else if (entry.isFile() && /\.md$/i.test(entry.name)) out.push(full);
  }
  return out;
}

function matchPattern(file, pattern) {
  if (!pattern) return true;
  const base = path.basename(file);
  return pattern.split(",").some((p) => {
    const re = new RegExp(
      "^" + p.trim().replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$",
      "i"
    );
    return re.test(base);
  });
}

function slugify(s) {
  return String(s || "").trim().toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function safeName(slug) {
  if (/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(slug)) return slug;
  // 非 ASCII slug 用稳定哈希生成合法的 metadata.name，保证重复同步可识别
  return `post-${createHash("sha1").update(slug).digest("hex").slice(0, 12)}`;
}

function termIndex(list) {
  const map = new Map();
  for (const t of list?.items || []) {
    const name = t.metadata.name;
    map.set(t.spec.displayName, name);
    map.set(t.spec.slug, name);
    map.set(name, name);
  }
  return map;
}

async function ensureTerm(cfg, kind, displayName, map) {
  if (map.has(displayName)) return map.get(displayName);
  const prefix = kind === "categories" ? "cat-" : "tag-";
  const name = prefix + randomUUID().slice(0, 8);
  const slug = slugify(displayName) || name;
  const body = kind === "categories"
    ? {
        apiVersion: "content.halo.run/v1alpha1", kind: "Category",
        metadata: { name },
        spec: { displayName, slug, description: "", priority: 0, children: [] },
      }
    : {
        apiVersion: "content.halo.run/v1alpha1", kind: "Tag",
        metadata: { name },
        spec: { displayName, slug, color: "#2563eb" },
      };
  await api(cfg, "POST", `${CONTENT}/${kind}`, body);
  map.set(displayName, name);
  console.log(`    + 自动创建${kind === "categories" ? "分类" : "标签"}：${displayName}`);
  return name;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const dir = path.resolve(opts.dir);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    console.error(`✗ 笔记目录不存在：${dir}`);
    process.exit(1);
  }

  const files = walk(dir).filter((f) => matchPattern(f, opts.pattern)).sort();
  console.log(`笔记目录：${dir}`);
  console.log(`找到 ${files.length} 个 Markdown 文件${opts.pattern ? `（匹配 ${opts.pattern}）` : ""}\n`);
  if (!files.length) return;

  let cfg = null;
  if (!opts.dryRun) {
    try { cfg = loadConfig(opts); }
    catch (e) { console.error("✗ " + e.message); process.exit(1); }
    console.log(`目标站点：${cfg.url}\n`);
  }

  // dry-run 不连站；正式同步时预取分类、标签、文章
  let cats = new Map(), tags = new Map(), posts = new Map();
  if (cfg) {
    try {
      const [c, t, p] = await Promise.all([
        api(cfg, "GET", `${CONTENT}/categories`),
        api(cfg, "GET", `${CONTENT}/tags`),
        api(cfg, "GET", `${CONSOLE}/posts`),
      ]);
      cats = termIndex(c); tags = termIndex(t);
      for (const item of p?.items || []) {
        const post = item.post || item;
        posts.set(post.spec.slug, post);
        posts.set(post.metadata.name, post);
      }
    } catch (e) {
      console.error("✗ 连接站点失败：" + e.message);
      process.exit(1);
    }
  }

  let created = 0, updated = 0, skipped = 0, failed = 0;
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const rel = path.relative(dir, file);
    process.stdout.write(`[${i + 1}/${files.length}] ${rel} ... `);
    try {
      const parsed = matter(fs.readFileSync(file, "utf8"));
      const fm = parsed.data || {};
      const body = parsed.content.trim();
      if (!fm.title) throw new Error("frontmatter 缺少 title");

      const slug = slugify(fm.slug || path.basename(file, ".md")) || safeName("");
      const existing = posts.get(slug);

      if (opts.dryRun) {
        console.log(`将同步  «${fm.title}»  /archives/${slug}`);
        continue;
      }
      if (existing && !opts.force) {
        console.log(`跳过（已存在，加 --force 可更新）`);
        skipped++;
        continue;
      }

      const catIds = [];
      for (const name of fm.categories || []) {
        catIds.push(await ensureTerm(cfg, "categories", String(name), cats));
      }
      const tagIds = [];
      for (const name of fm.tags || []) {
        tagIds.push(await ensureTerm(cfg, "tags", String(name), tags));
      }

      const html = md.render(body);
      // 注意：publish / deleted / pinned 不放在这里，更新时必须保留站点原值，
      // 否则重复同步会把已发布文章退回草稿导致前台 404。发布状态只由 publish 接口控制。
      const spec = {
        title: String(fm.title),
        slug,
        allowComment: fm.allowComment !== false,
        visible: "PUBLIC",
        priority: 0,
        excerpt: { raw: String(fm.excerpt || ""), autoGenerate: false },
        categories: catIds,
        tags: tagIds,
        htmlMetas: [],
        template: "",
        cover: String(fm.cover || ""),
      };
      const content = { raw: body, content: html, rawType: "markdown" };
      const publish = fm.publish !== false;

      if (existing) {
        const name = existing.metadata.name;
        const merged = { ...existing.spec, ...spec };
        await api(cfg, "PUT", `${CONTENT}/posts/${name}`, { ...existing, spec: merged });
        await api(cfg, "PUT", `${CONSOLE}/posts/${name}/content`, content);
        if (publish && !existing.spec.publish) {
          await api(cfg, "PUT", `${CONSOLE}/posts/${name}/publish`, {});
          merged.publish = true;
        }
        posts.set(slug, { ...existing, spec: merged });
        console.log("✓ 已更新");
        updated++;
      } else {
        const name = safeName(slug);
        await api(cfg, "POST", `${CONSOLE}/posts`, {
          post: {
            apiVersion: "content.halo.run/v1alpha1", kind: "Post",
            metadata: { name },
            spec: { deleted: false, publish: false, pinned: false, ...spec },
          },
          content,
        });
        if (publish) await api(cfg, "PUT", `${CONSOLE}/posts/${name}/publish`, {});
        console.log(`✓ 已${publish ? "发布" : "存为草稿"}`);
        created++;
      }
    } catch (e) {
      console.log("✗ 失败");
      console.log("    " + String(e.message).split("\n").join("\n    "));
      failed++;
    }
    if (opts.delay > 0 && i < files.length - 1) {
      await new Promise((r) => setTimeout(r, opts.delay));
    }
  }

  if (opts.dryRun) {
    console.log(`\n预演完成：共 ${files.length} 篇待同步（未写入站点）`);
    return;
  }
  console.log(`\n完成：新建 ${created}，更新 ${updated}，跳过 ${skipped}，失败 ${failed}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error("✗ " + e.message);
  process.exitCode = 1;
});
