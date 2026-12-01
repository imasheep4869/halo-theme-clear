---
title: 我的第一篇文档
slug: my-first-doc
categories:
  - 技术笔记
tags:
  - Halo
  - Markdown
excerpt: 这是一篇通过 Markdown 同步到 Halo 的示例文档。
publish: true
allowComment: true
---

## 简介

这篇文档演示了如何通过 `halo post import-markdown` 把本地 Markdown 发布到 Halo。

## 使用步骤

1. 先用 `halo auth login` 登录一次
2. 在 frontmatter 里写好标题、分类、标签
3. 执行 `node sync.js ./examples --force`

> 提示：正文从二级标题 `##` 开始写，因为 Halo 会自动生成一级标题。

## 代码示例

```js
console.log("Hello Halo!");
```
