#!/usr/bin/env node
/**
 * folio-sync：批量把本地 Markdown 笔记同步到 Halo 站点。
 * 原理：调用官方 Halo CLI 的 `halo post import-markdown`（内部走 Halo Console API）。
 *
 * 用法：
 *   node sync.js [笔记目录] [选项]
 *
 * 选项：
 *   --profile <name>   使用的 halo 配置（默认 default）
 *   --dry-run          只列出将要同步的文件，不实际上传
 *   --force            已存在的文章直接更新，不再逐篇确认
 *   --pattern <glob>   仅同步匹配的文件（逗号分隔，如 "01-*,02-*"）
 *   --delay <ms>       每篇之间的间隔毫秒数（默认 300，避免请求过快）
 *
 * 示例：
 *   node sync.js ~/Obsidian/我的知识库 --profile default --force
 *   node sync.js ./notes --dry-run
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync, spawnSync } = require("child_process");

const args = process.argv.slice(2);

function parseArgs(argv) {
  const opts = {
    dir: ".",
    profile: "default",
    dryRun: false,
    force: false,
    pattern: "",
    delay: 300,
  };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--force") opts.force = true;
    else if (a === "--profile") opts.profile = argv[++i];
    else if (a === "--pattern") opts.pattern = argv[++i];
    else if (a === "--delay") opts.delay = parseInt(argv[++i], 10) || 300;
    else if (a.startsWith("--")) {
      console.error(`未知选项: ${a}`);
      process.exit(1);
    } else positional.push(a);
  }
  if (positional[0]) opts.dir = positional[0];
  return opts;
}

function walk(dir) {
  let results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results = results.concat(walk(full));
    else if (entry.isFile() && /\.md$/i.test(entry.name)) results.push(full);
  }
  return results;
}

function matchPattern(filePath, pattern) {
  if (!pattern) return true;
  const base = path.basename(filePath);
  return pattern.split(",").some((p) => {
    const re = new RegExp("^" + p.trim().replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$", "i");
    return re.test(base);
  });
}

function haloBin() {
  // 优先用项目本地安装的 CLI（cd sync && npm install），避免全局安装和 sudo 权限问题；
  // 未本地安装时回退到 PATH 中的全局 halo。
  const local = path.join(
    __dirname,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "halo.cmd" : "halo"
  );
  if (fs.existsSync(local)) return local;
  return process.platform === "win32" ? "halo.cmd" : "halo";
}

function checkHalo() {
  let r = spawnSync(haloBin(), ["--version"], { encoding: "utf8" });
  if (r.error || r.status !== 0) {
    console.error("✗ 未找到 halo CLI。请先在本目录执行：npm install");
    console.error("  （或全局安装：npm install -g @halo-dev/cli）");
    process.exit(1);
  }
  return (r.stdout || "").trim().split("\n")[0];
}

function main() {
  const opts = parseArgs(args);
  const targetDir = path.resolve(opts.dir);
  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    console.error(`✗ 目录不存在：${targetDir}`);
    process.exit(1);
  }

  const version = checkHalo();
  console.log(`使用 ${version}`);

  const files = walk(targetDir).filter((f) => matchPattern(f, opts.pattern)).sort();
  if (!files.length) {
    console.log(`在 ${targetDir} 下未找到 Markdown 文件。`);
    process.exit(0);
  }

  console.log(`找到 ${files.length} 个 Markdown 文件${opts.pattern ? `（匹配 ${opts.pattern}）` : ""}：\n`);
  files.forEach((f, i) => console.log(`  ${String(i + 1).padStart(2)}. ${path.relative(targetDir, f)}`));
  console.log("");

  if (opts.dryRun) {
    console.log("dry-run 模式：以上文件将被同步（未实际上传）。");
    return;
  }

  let ok = 0, fail = 0;
  files.forEach((file, i) => {
    const rel = path.relative(targetDir, file);
    process.stdout.write(`[${i + 1}/${files.length}] ${rel} ... `);
    try {
      const cliArgs = ["post", "import-markdown", "--file", file, "--profile", opts.profile];
      if (opts.force) cliArgs.push("--force");
      execFileSync(haloBin(), cliArgs, { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
      console.log("✓");
      ok++;
    } catch (e) {
      console.log("✗ 失败");
      const msg = (e.stderr || e.stdout || e.message || "").toString().trim();
      if (msg) console.log("    " + msg.split("\n").join("\n    "));
      fail++;
    }
    if (opts.delay > 0 && i < files.length - 1) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, opts.delay);
    }
  });

  console.log(`\n完成：成功 ${ok}，失败 ${fail}。`);
  if (fail > 0) process.exitCode = 1;
}

main();
