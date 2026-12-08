/* ==========================================================================
   清简 Clear 主题 · main.js
   功能：明暗主题切换、移动端侧边栏、文章目录(TOC)、代码复制、全站搜索
   ========================================================================== */
(function () {
  "use strict";

  var STORAGE_THEME = "clear-theme";

  /* ---------- 1. 主题切换 ---------- */
  function getConfiguredTheme() {
    var el = document.documentElement;
    // 服务端通过 --color-scheme 变量注入默认配置
    var raw = getComputedStyle(el).getPropertyValue("--color-scheme").trim();
    return raw || "light";
  }

  function resolveTheme(pref) {
    if (pref === "auto") {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return pref === "dark" ? "dark" : "light";
  }

  function applyTheme(theme, persist) {
    document.documentElement.setAttribute("data-theme", theme);
    if (persist) {
      try { localStorage.setItem(STORAGE_THEME, theme); } catch (e) {}
    }
  }

  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(STORAGE_THEME); } catch (e) {}
    var configured = getConfiguredTheme();
    applyTheme(saved || resolveTheme(configured), false);

    var toggle = document.getElementById("theme-toggle");
    if (toggle) {
      toggle.addEventListener("click", function () {
        var current = document.documentElement.getAttribute("data-theme");
        applyTheme(current === "dark" ? "light" : "dark", true);
      });
    }

    // 跟随系统时，监听系统主题变化
    var media = window.matchMedia("(prefers-color-scheme: dark)");
    var onChange = function () {
      var s = null;
      try { s = localStorage.getItem(STORAGE_THEME); } catch (e) {}
      if (!s && getConfiguredTheme() === "auto") {
        applyTheme(resolveTheme("auto"), false);
      }
    };
    if (media.addEventListener) media.addEventListener("change", onChange);
    else if (media.addListener) media.addListener(onChange);
  }

  /* ---------- 2. 移动端侧边栏 ---------- */
  function initSidebar() {
    var toggle = document.getElementById("sidebar-toggle");
    var sidebar = document.getElementById("sidebar");
    if (!toggle || !sidebar) return;

    var scrim = null;
    function setOpen(open) {
      document.body.classList.toggle("sidebar-open", open);
      // 打开抽屉时锁定正文滚动，关闭后恢复
      document.documentElement.style.overflow = open ? "hidden" : "";
      document.body.style.overflow = open ? "hidden" : "";
      if (open) {
        scrim = document.createElement("div");
        scrim.className = "sidebar-scrim";
        scrim.addEventListener("click", function () { setOpen(false); });
        // 遮罩挂进 .layout，与抽屉处于同一层叠上下文，避免遮罩盖住抽屉导致点不到
        var host = document.querySelector(".layout") || document.body;
        host.appendChild(scrim);
      } else if (scrim) {
        if (scrim.parentNode) scrim.parentNode.removeChild(scrim);
        scrim = null;
      }
    }
    toggle.addEventListener("click", function () {
      setOpen(!document.body.classList.contains("sidebar-open"));
    });
    // 点击侧边栏内链接后自动关闭（移动端）
    sidebar.addEventListener("click", function (e) {
      if (e.target.closest("a") && window.innerWidth <= 860) setOpen(false);
    });
  }

  /* ---------- 3. 文章目录 TOC ---------- */
  function slugify(text, index) {
    var s = text.trim().toLowerCase()
      .replace(/[^\w\u4e00-\u9fa5\- ]/g, "")
      .replace(/\s+/g, "-");
    return (s || "section") + "-" + index;
  }

  function initTOC() {
    var container = document.getElementById("toc-list");
    var content = document.querySelector(".post-content");
    if (!container || !content) return;

    var headings = content.querySelectorAll("h2, h3, h4");
    if (!headings.length) {
      var tocBox = container.closest(".toc-widget");
      if (tocBox) tocBox.style.display = "none";
      return;
    }

    headings.forEach(function (h, i) {
      if (!h.id) h.id = slugify(h.textContent || "", i);
      var level = h.tagName.toLowerCase();
      var a = document.createElement("a");
      a.href = "#" + h.id;
      a.textContent = h.textContent;
      a.className = "lvl-" + level.replace("h", "");
      a.setAttribute("data-target", h.id);
      container.appendChild(a);
    });

    // 滚动高亮：使用 IntersectionObserver 追踪当前标题
    var links = Array.prototype.slice.call(container.querySelectorAll("a"));
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          links.forEach(function (l) {
            l.classList.toggle("active", l.getAttribute("data-target") === entry.target.id);
          });
        }
      });
    }, { rootMargin: "-80px 0px -70% 0px", threshold: 0 });
    headings.forEach(function (h) { observer.observe(h); });

    // 点击目录：整页平滑滚动到对应标题
    links.forEach(function (a) {
      a.addEventListener("click", function (e) {
        var h = document.getElementById(a.getAttribute("data-target"));
        if (!h) return;
        e.preventDefault();
        h.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  /* 同步 Shiki 代码区明暗主题：组件按自身 color-scheme 选 light/dark 主题，需跟随页面 data-theme */
  function syncShikiScheme() {
    var scheme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    document.querySelectorAll(".post-content shiki-code").forEach(function (sk) {
      try {
        var v = sk.shadowRoot && sk.shadowRoot.querySelector("shiki-code-simple-variant");
        if (v) v.setAttribute("color-scheme", scheme);
      } catch (e) {}
    });
  }

  /* 隐藏 Shiki 双层 shadow DOM 内自带的语言角标与复制按钮 */
  function hideShikiBadge(host) {
    try {
      if (host.tagName !== "SHIKI-CODE" || !host.shadowRoot) return;
      var v = host.shadowRoot.querySelector("shiki-code-simple-variant");
      if (!v || !v.shadowRoot) return;
      v.shadowRoot.querySelectorAll(".absolute.right-2").forEach(function (el) {
        el.style.display = "none";
      });
      /* 代码区顶部两角直角，贴合标题栏底部 */
      [".shadow.rounded-lg", "pre.shiki"].forEach(function (sel) {
        var el = v.shadowRoot.querySelector(sel);
        if (!el) return;
        el.style.borderTopLeftRadius = "0";
        el.style.borderTopRightRadius = "0";
      });
    } catch (e) {}
  }

  /* 全量兜底：Shiki 异步渲染完成后，再隐藏一次内部角标/复制按钮并对齐配色 */
  function finalizeShiki() {
    document.querySelectorAll(".post-content shiki-code").forEach(function (sk) {
      hideShikiBadge(sk);
    });
    syncShikiScheme();
  }

  /* 旧浏览器 / 非安全上下文（HTTP）兜底：用隐藏 textarea + execCommand 复制 */
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "0";
    ta.style.opacity = "0";
    ta.style.pointerEvents = "none";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  /* 优先 Clipboard API，失败回落 execCommand；回调告知成功与否 */
  function copyText(text, onDone, onFail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onDone).catch(function () {
        legacyCopy(text) ? onDone() : onFail();
      });
    } else {
      legacyCopy(text) ? onDone() : onFail();
    }
  }

  /* 从宿主隐藏的原始 code 标签解析语言（language-xxx） */
  function detectLang(host) {
    var code = host.querySelector("code");
    var cls = code ? code.className : "";
    var m = /language-([\w-]+)/.exec(cls);
    return m ? m[1].toLowerCase() : "";
  }

  /* 语言标识转标题栏展示名；异常/未知语言返回空串不显示 */
  function langLabel(lang) {
    if (!lang || lang === "undefined") return "";
    var map = {
      bash: "Bash", shell: "Shell", zsh: "Zsh", python: "Python", json: "JSON",
      sql: "SQL", javascript: "JavaScript", js: "JavaScript", html: "HTML", css: "CSS",
      yaml: "YAML", yml: "YAML", powershell: "PowerShell", java: "Java", go: "Go",
      rust: "Rust", c: "C", cpp: "C++", mipsasm: ""
    };
    if (lang in map) return map[lang];
    return lang.charAt(0).toUpperCase() + lang.slice(1);
  }

  /* ---------- 4. 代码块：Mac 窗口风格 + 复制 ---------- */
  function initCopyCode() {
    var hosts = document.querySelectorAll(".post-content shiki-code, .post-content pre");
    hosts.forEach(function (host) {
      if (host.closest(".mac-code")) return;

      var code = host.querySelector("code");
      var textEl = code || host;

      var wrap = document.createElement("div");
      wrap.className = "mac-code";

      var bar = document.createElement("div");
      bar.className = "mac-code-bar";

      var dots = document.createElement("span");
      dots.className = "mac-code-dots";
      ["#ff5f57", "#febc2e", "#28c840"].forEach(function (c) {
        var d = document.createElement("i");
        d.className = "mac-code-dot";
        d.style.backgroundColor = c;
        dots.appendChild(d);
      });
      bar.appendChild(dots);

      var right = document.createElement("div");
      right.className = "mac-code-right";

      var label = langLabel(detectLang(host));
      if (label) {
        var langEl = document.createElement("span");
        langEl.className = "mac-code-lang";
        langEl.textContent = label;
        right.appendChild(langEl);
      }

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mac-code-copy";
      btn.textContent = "复制";
      right.appendChild(btn);
      bar.appendChild(right);

      wrap.appendChild(bar);
      host.parentNode.insertBefore(wrap, host);

      if (host.tagName === "SHIKI-CODE") {
        var body = document.createElement("div");
        body.className = "mac-code-body";
        wrap.appendChild(body);
        body.appendChild(host);
      } else {
        wrap.appendChild(host);
      }

      hideShikiBadge(host);
      syncShikiScheme();
      setTimeout(function () { hideShikiBadge(host); syncShikiScheme(); }, 300);

      btn.addEventListener("click", function () {
        var text = textEl ? (textEl.textContent || "").trim() : "";
        var settle = function (label) {
          btn.textContent = label;
          setTimeout(function () { btn.textContent = "复制"; }, 1600);
        };
        copyText(text, function () { settle("已复制"); }, function () { settle("复制失败"); });
      });
    });
  }

  /* ---------- 5. 悬浮按钮：回顶部 ---------- */
  function initFab() {
    var topBtn = document.getElementById("fab-top");

    /* 悬浮按钮移出顶栏：顶栏 backdrop-filter 会形成包含块，使 fixed 按钮相对顶栏定位而跑到右上角 */
    if (topBtn && topBtn.parentNode !== document.body) document.body.appendChild(topBtn);

    if (topBtn) {
      var onScroll = function () {
        topBtn.classList.toggle("visible", window.scrollY > 400);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
      topBtn.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  }

  /* ---------- 5b. 阅读页右侧竖排互动工具条：评论定位 / 分享复制 ---------- */
  function initPostActions() {
    var bar = document.querySelector(".post-actions");
    if (!bar) return;

    /* 点赞：提交 Halo tracker 接口，localStorage 记忆已赞防重复；工具条按钮与 meta 行图标双入口同步 */
    var upBtns = Array.prototype.slice.call(document.querySelectorAll("#pa-upvote, .meta-upvote"));
    if (upBtns.length) {
      var upBtn = upBtns[0];
      var name = upBtn.dataset.name;
      var group = upBtn.dataset.group || "content.halo.run";
      var plural = upBtn.dataset.plural || "posts";
      var barBtn = document.getElementById("pa-upvote");
      var badge = barBtn ? barBtn.querySelector(".pa-badge") : null;
      var LS_KEY = "clearUpvoted";
      var readVoted = function () {
        try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); } catch (e) { return []; }
      };
      var writeVoted = function (l) { localStorage.setItem(LS_KEY, JSON.stringify(l)); };
      var voted = readVoted();

      var renderCount = function (n) {
        if (!badge && barBtn) {
          badge = document.createElement("span");
          badge.className = "pa-badge";
          barBtn.appendChild(badge);
        }
        if (badge) {
          badge.textContent = n;
          badge.style.display = n > 0 ? "inline-flex" : "none";
        }
        document.querySelectorAll(".meta-upvote-num").forEach(function (el) { el.textContent = n; });
      };
      var markActive = function () {
        upBtns.forEach(function (b) { b.classList.add("active"); });
      };

      if (name && voted.indexOf(name) > -1) markActive();

      upBtns.forEach(function (b) {
        b.addEventListener("click", function () {
          b.blur();
          if (!name || b.disabled) return;
          if (voted.indexOf(name) > -1) return;
          upBtns.forEach(function (x) { x.disabled = true; });
          fetch("/apis/api.halo.run/v1alpha1/trackers/upvote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ group: group, plural: plural, name: name })
          }).then(function (resp) {
            if (!resp.ok) throw new Error("upvote failed: " + resp.status);
            voted.push(name);
            writeVoted(voted);
            var cur = parseInt(upBtn.dataset.upvote || "0", 10) || 0;
            cur += 1;
            upBtn.dataset.upvote = cur;
            renderCount(cur);
            markActive();
          }).catch(function (err) {
            console.warn("点赞失败：", err);
          }).finally(function () {
            upBtns.forEach(function (x) { x.disabled = false; });
          });
        });
      });
    }

    /* 评论：定位到评论区；工具条按钮与 meta 行图标双入口 */
    var commentBtns = Array.prototype.slice.call(document.querySelectorAll("#pa-comment, .meta-comment"));
    if (commentBtns.length) {
      var commentBox = document.getElementById("comment");
      if (!commentBox) {
        commentBtns.forEach(function (b) { b.style.display = "none"; });
      } else {
        commentBtns.forEach(function (b) {
          b.addEventListener("click", function () {
            commentBox.scrollIntoView({ behavior: "smooth", block: "start" });
            b.blur();
          });
        });
      }
    }

    var shareBtn = document.getElementById("pa-share");
    if (shareBtn) {
      shareBtn.addEventListener("click", function () {
        var url = location.href;
        copyText(url, function () {
          shareBtn.classList.add("pa-done");
          showToast("链接已复制到剪贴板");
          setTimeout(function () { shareBtn.classList.remove("pa-done"); }, 1500);
        }, function () {
          showToast("复制失败，请手动复制地址栏链接");
          window.prompt("复制文章链接：", url);
        });
      });
    }
  }

  /* 轻量 Toast 提示（全局单例） */
  function showToast(message) {
    var toast = document.getElementById("clear-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "clear-toast";
      toast.className = "clear-toast";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () { toast.classList.remove("show"); }, 1800);
  }

  /* ---------- 7. 卡片入场揭示：IO 一次性触发，无动画循环 ---------- */
  function initReveal() {
    var items = document.querySelectorAll('.post-card, .category-card');
    if (!items.length) return;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('in-view'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ---------- 7.5 标签云 3D 球（窄屏 / 标签极少时降级为药丸平铺） ---------- */
  function initTagCloud() {
    var box = document.getElementById("clear-tag-cloud");
    if (!box) return;
    // 引擎脚本若因时序尚未就绪，页面 load 后补试一次，避免静默退回平铺
    if (!window.ClearTagCloud) {
      if (!initTagCloud._retrying) {
        initTagCloud._retrying = true;
        window.addEventListener("load", function () { initTagCloud(); });
      }
      return;
    }
    var links = Array.prototype.slice.call(box.querySelectorAll("a"));
    if (links.length === 0) return;
    var narrow = window.matchMedia && window.matchMedia("(max-width: 860px)").matches;
    if (links.length <= 3 || narrow) return;

    var palette = ["tc-c1", "tc-c2", "tc-c3", "tc-c4", "tc-c5", "tc-c6"];
    var html = links.map(function (a, i) {
      var href = a.getAttribute("href") || "#";
      var nameEl = a.querySelector(".tag-name");
      var title = (nameEl ? nameEl.textContent : a.textContent || "").trim();
      var cls = "tagcloud-item-link " + palette[i % palette.length];
      return '<a href="' + href + '" title="' + title + '" class="' + cls + '">' + title + "</a>";
    });
    box.classList.add("is-3d");
    box.innerHTML = "";
    window.ClearTagCloud(box, html, {
      radius: 104,
      maxSpeed: "normal",
      initSpeed: "normal",
      useHTML: true,
      containerClass: "tagcloud-3d-inner",
      itemClass: "tagcloud-item"
    });
  }

  /* ---------- 8. 侧栏时钟（本地实时，1s 刷新文本，无动画循环） ---------- */
  function initClock() {
    var dateEl = document.getElementById("clear-clock-date");
    var timeEl = document.getElementById("clear-clock-time");
    if (!dateEl || !timeEl) return;
    var WEEK = ["日", "一", "二", "三", "四", "五", "六"];
    function pad(n) { return n < 10 ? "0" + n : "" + n; }
    function render() {
      var d = new Date();
      dateEl.textContent = d.getFullYear() + "年" + (d.getMonth() + 1) + "月" + d.getDate() + "日 星期" + WEEK[d.getDay()];
      timeEl.textContent = pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
    }
    render();
    setInterval(render, 1000);
  }

  /* 页脚本站运行时间：自建站日（2026-11-26）起实时跳动 */
  function initUptime() {
    var el = document.getElementById("footer-uptime");
    if (!el) return;
    var start = new Date(2026, 10, 26, 0, 0, 0);
    function pad(n) { return n < 10 ? "0" + n : "" + n; }
    function render() {
      var diff = Math.max(0, Date.now() - start.getTime());
      var d = Math.floor(diff / 86400000);
      var h = Math.floor(diff % 86400000 / 3600000);
      var m = Math.floor(diff % 3600000 / 60000);
      var s = Math.floor(diff % 60000 / 1000);
      el.textContent = "已运行 " + d + " 天 " + pad(h) + ":" + pad(m) + ":" + pad(s);
    }
    render();
    setInterval(render, 1000);
  }

  /* ---------- 7. 全站搜索 ---------- */
  function buildSearchIndex() {
    var posts = window.__clearPosts || [];
    return posts.map(function (p) {
      return {
        title: (p.spec && p.spec.title) || "",
        url: (p.status && p.status.permalink) || "",
        excerpt: (p.status && p.status.excerpt) || ""
      };
    }).filter(function (item) { return item.title && item.url; });
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function highlight(text, keyword) {
    var escaped = escapeHtml(text);
    if (!keyword) return escaped;
    var re = new RegExp("(" + keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi");
    return escaped.replace(re, "<mark>$1</mark>");
  }

  function initSearch() {
    var toggle = document.getElementById("search-toggle");
    var modal = document.getElementById("search-modal");
    /* 弹层移出顶栏：顶栏的 backdrop-filter 会形成 fixed 包含块、overflow:hidden 会裁剪弹层，
       导致窄屏下 fixed 搜索框被压成顶部一条；挂到 body 下才相对视口铺满 */
    if (modal) document.body.appendChild(modal);
    var input = document.getElementById("search-input");
    var results = document.getElementById("search-results");
    var headInput = document.getElementById("header-search-input");
    var headResults = document.getElementById("header-search-results");

    var index = buildSearchIndex();
    var hint = results ? results.querySelector(".search-hint") : null;
    var hintText = hint ? hint.textContent : "输入关键词搜索文档...";

    function matchesOf(query) {
      var q = query.toLowerCase();
      return index.filter(function (item) {
        return item.title.toLowerCase().indexOf(q) !== -1 ||
               item.excerpt.toLowerCase().indexOf(q) !== -1;
      }).slice(0, 20);
    }
    function itemHtml(item, query) {
      return '<a class="search-result-item" href="' + escapeHtml(item.url) + '">' +
        '<div class="search-result-title">' + highlight(item.title, query) + "</div>" +
        (item.excerpt ? '<div class="search-result-excerpt">' + highlight(item.excerpt.slice(0, 100), query) + "</div>" : "") +
        "</a>";
    }
    /* 渲染到指定结果容器；showHint 为空词时是否展示提示文案（弹层展示，内联下拉隐藏） */
    function renderInto(box, query, showHint) {
      if (!box) return;
      query = (query || "").trim();
      if (!query) {
        box.innerHTML = showHint ? '<p class="search-hint">' + escapeHtml(hintText) + "</p>" : "";
        box.dataset.selected = "-1";
        return;
      }
      var matches = matchesOf(query);
      if (!matches.length) {
        box.innerHTML = '<p class="search-empty">没有找到与「' + escapeHtml(query) + "」相关的文档</p>";
        box.dataset.selected = "-1";
        return;
      }
      box.innerHTML = matches.map(function (item) { return itemHtml(item, query); }).join("");
      box.dataset.selected = "-1";
    }
    function moveSelection(box, delta) {
      if (!box) return;
      var items = box.querySelectorAll(".search-result-item");
      if (!items.length) return;
      var selected = parseInt(box.dataset.selected || "-1", 10);
      if (selected >= 0) items[selected].classList.remove("selected");
      selected = (selected + delta + items.length) % items.length;
      items[selected].classList.add("selected");
      items[selected].scrollIntoView({ block: "nearest" });
      box.dataset.selected = String(selected);
    }
    function activateFirst(box) {
      var items = box.querySelectorAll(".search-result-item");
      var selected = parseInt(box.dataset.selected || "-1", 10);
      return selected >= 0 ? items[selected] : items[0];
    }

    /* ---------- 弹层（窄屏入口） ---------- */
    function open() {
      if (!modal) return;
      modal.hidden = false;
      document.body.style.overflow = "hidden";
      setTimeout(function () { input.focus(); }, 30);
    }
    function close() {
      if (!modal) return;
      modal.hidden = true;
      document.body.style.overflow = "";
      input.value = "";
      renderInto(results, "", true);
    }
    if (toggle && modal) {
      toggle.addEventListener("click", open);
      modal.querySelectorAll("[data-close-search]").forEach(function (el) {
        el.addEventListener("click", close);
      });
    }
    if (input && results) {
      input.addEventListener("input", function () { renderInto(results, input.value, true); });
      input.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") { e.preventDefault(); moveSelection(results, 1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); moveSelection(results, -1); }
        else if (e.key === "Enter") {
          var target = activateFirst(results);
          if (target) window.location.href = target.getAttribute("href");
        }
      });
    }

    /* ---------- 顶栏内联下拉 ---------- */
    /* 结果面板移出顶栏：顶栏的 backdrop-filter/transform 会形成包含块并裁剪 fixed 下拉 */
    if (headResults && headResults.parentNode !== document.body) {
      document.body.appendChild(headResults);
    }
    function headOpen() {
      if (!headResults) return;
      var rect = headInput.getBoundingClientRect();
      var w = Math.min(320, window.innerWidth - 32);
      headResults.style.width = w + "px";
      headResults.style.top = (rect.bottom + 8) + "px";
      var left = rect.right - w;
      if (left < 16) left = 16;
      headResults.style.left = left + "px";
      headResults.hidden = false;
    }
    function headClose() {
      if (!headResults) return;
      headResults.hidden = true;
      headResults.innerHTML = "";
      headResults.dataset.selected = "-1";
    }
    if (headInput && headResults) {
      headInput.addEventListener("input", function () {
        renderInto(headResults, headInput.value, false);
        headInput.value.trim() ? headOpen() : headClose();
      });
      headInput.addEventListener("focus", function () {
        renderInto(headResults, headInput.value, false);
        if (headInput.value.trim()) headOpen();
      });
      headResults.addEventListener("mousedown", function (e) { e.preventDefault(); });
      headInput.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") { e.preventDefault(); moveSelection(headResults, 1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); moveSelection(headResults, -1); }
        else if (e.key === "Enter") {
          var target = activateFirst(headResults);
          if (target) window.location.href = target.getAttribute("href");
        } else if (e.key === "Escape") { headClose(); }
      });
      document.addEventListener("mousedown", function (e) {
        if (headInput.contains(e.target) || (headResults && headResults.contains(e.target))) return;
        headClose();
      });
    }

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && modal && !modal.hidden) close();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (modal) { modal.hidden ? open() : close(); }
      }
    });
  }

  /* ---------- 9. 登录弹层：本页内嵌原生登录页，不跳转新页面 ---------- */
  function initLoginModal() {
    var btn = document.getElementById("login-open-btn");
    var modal = document.getElementById("login-modal");
    var frame = document.getElementById("login-frame");
    if (!modal) return;

    // 弹层移出顶栏：顶栏 backdrop-filter/transform 会形成包含块并裁剪 fixed 弹层
    if (modal.parentNode !== document.body) document.body.appendChild(modal);

    var loaded = false;
    var pollTimer = null;

    function buildSrc() {
      // 直接进后台入口：未登录由服务端 302 到原生登录页；redirect_uri 指向控制台，登录成功后回后台而非前台当前页
      return "/console?redirect_uri=" + encodeURIComponent("/console");
    }
    function open() {
      modal.hidden = false;
      document.body.style.overflow = "hidden";
      if (frame && !loaded) {
        frame.src = buildSrc();
        loaded = true;
      }
      startPoll();
    }
    function close() {
      modal.hidden = true;
      document.body.style.overflow = "";
      stopPoll();
    }
    /* 同源注入定制样式：精简冗余块消除纵向滚动，并把官方登录页配色对齐清简 Clear 主题令牌 */
    function applyFrameTheme(frameEl) {
      var doc;
      try { doc = frameEl.contentDocument; } catch (e) { return; }
      if (!doc || !doc.head) return;
      var cs = getComputedStyle(document.documentElement);
      function val(n) { return cs.getPropertyValue(n).trim(); }
      var accent = val("--accent") || "#13a86a";
      var bgSubtle = val("--bg-subtle") || "#eef3ef";
      var textStrong = val("--text-strong") || "#243029";
      var text = val("--text") || "#3f4642";
      var border = val("--border") || "#e4ebe6";
      var radius = val("--radius-sm") || "8px";

      var old = doc.getElementById("clear-login-tweak");
      if (old) old.remove();
      var style = doc.createElement("style");
      style.id = "clear-login-tweak";
      style.textContent =
        ".gateway-page{height:100%;overflow:hidden!important;background:transparent!important;}" +
        ".gateway-wrapper{max-width:100%!important;margin:0!important;padding:4px 2px!important;font-size:14px;" +
        "--color-primary:" + accent + ";--color-secondary:" + accent + ";--color-link:" + accent + ";" +
        "--color-text:" + text + ";--color-border:" + border + ";}" +
        ".halo-logo,.signup-notice-content,.returntosite-content,.language-switcher{display:none!important;}" +
        ".halo-form-wrapper{background:transparent!important;border:none!important;box-shadow:none!important;border-radius:0!important;padding:16px 18px!important;}" +
        ".halo-form .form-item{margin-bottom:16px!important;}" +
        ".halo-form .form-item label{color:" + textStrong + "!important;margin-bottom:8px;}" +
        ".halo-form .form-input{height:42px!important;border-radius:" + radius + "!important;background:" + bgSubtle + "!important;}" +
        ".halo-form .form-input:focus-within{border-color:" + accent + "!important;}" +
        ".halo-form .form-item input{color:" + textStrong + ";}" +
        ".halo-form .form-item-extra-link{color:" + accent + "!important;}" +
        ".halo-form button[type='submit']{height:42px!important;border-radius:" + radius + "!important;background:" + accent + "!important;font-weight:600;}" +
        ".halo-form button[type='submit']:hover{opacity:.88!important;}" +
        ".halo-form input[type='checkbox']:checked{background-color:" + accent + "!important;border-color:transparent!important;}";
      doc.head.appendChild(style);
    }
    /* 登录成功后：先看 iframe 是否已进入后台控制台；再用父页同源请求兜底探测认证态，确认后顶层跳转 /console */
    function enterConsole() {
      stopPoll();
      window.location.href = "/console";
    }
    function checkLoggedIn() {
      if (!frame) return;
      // 信号一：iframe 内导航已进入后台控制台（原生登录页为 /login，不含 /console）
      try {
        var href = frame.contentWindow.location.href || "";
        if (/\/console(\/|$)/.test(href.split("#")[0].split("?")[0])) {
          enterConsole();
          return;
        }
      } catch (e) { /* 跨框架导航瞬间不可读时忽略，走兜底探测 */ }
      // 信号二：父页同源请求后台入口；未登录 302 不跟随（status 0），已登录返回 200
      fetch("/console", { redirect: "manual", credentials: "include", cache: "no-store" })
        .then(function (res) {
          if (res.status === 200) enterConsole();
        })
        .catch(function () {});
    }
    function startPoll() {
      stopPoll();
      pollTimer = setInterval(checkLoggedIn, 1200);
    }
    function stopPoll() {
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    }

    if (btn) btn.addEventListener("click", open);
    modal.querySelectorAll("[data-close-login]").forEach(function (el) {
      el.addEventListener("click", close);
    });
    if (frame) {
      frame.addEventListener("load", function () {
        applyFrameTheme(frame);
        checkLoggedIn();
      });
    }
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !modal.hidden) close();
    });
  }

  /* 文章卡片：按文章标识 hash 分配一套多色渐变预设（同一篇恒定，不同篇错落，视觉随机） */
  function initCardThemes() {
    var cards = document.querySelectorAll(".post-card");
    if (!cards.length) return;
    Array.prototype.forEach.call(cards, function (card) {
      var link = card.querySelector(".post-card-title");
      var key = (link && (link.getAttribute("href") || link.textContent)) || card.textContent || "";
      var h = 0;
      for (var i = 0; i < key.length; i++) { h = (h * 31 + key.charCodeAt(i)) >>> 0; }
      var n = (h % 6) + 1;
      card.classList.add("g-" + n);
    });
  }

  /* 首页列表：分类过滤 + 排序 + 一栏/两栏视图切换 */
  function initPostToolbar() {
    var list = document.getElementById("post-list");
    if (!list) return;
    var cards = Array.prototype.slice.call(list.querySelectorAll(".post-card"));
    if (!cards.length) return;

    var cfgSize = parseInt(list.dataset.perPage, 10);
    var FILTER_SIZE = isNaN(cfgSize) || cfgSize < 1 ? 5 : cfgSize;
    var filterBtns = Array.prototype.slice.call(document.querySelectorAll(".cat-filter"));
    var moreWrap = document.getElementById("section-more");
    var moreLink = document.getElementById("more-link");
    var emptyState = list.parentElement.querySelector(".empty-state");

    function catsOf(c) { return (c.dataset.cats || "").split(",").filter(Boolean); }
    function matchCat(c, cat) { return !cat || catsOf(c).indexOf(cat) > -1; }

    function applyFilter(cat) {
      var matched = cards.filter(function (c) { return matchCat(c, cat); });
      var shown = 0;
      cards.forEach(function (c) {
        if (matchCat(c, cat) && shown < FILTER_SIZE) { c.style.display = ""; shown++; }
        else { c.style.display = "none"; }
      });
      if (moreLink) {
        var active = filterBtns.filter(function (b) { return b.dataset.cat === cat; })[0];
        moreLink.href = cat && active ? active.dataset.permalink : "/archives";
        moreLink.firstChild.textContent = cat ? "查看全部文章 " : "查看全部文档 ";
      }
      // 最新文章态不提供「查看全部」入口（走归档页）；仅分类过滤且超出数量时显示
      if (moreWrap) moreWrap.style.display = (!cat || matched.length <= FILTER_SIZE) ? "none" : "";
      if (emptyState) emptyState.style.display = matched.length ? "none" : "";
    }

    function num(v) { var n = parseInt(v, 10); return isNaN(n) ? 0 : n; }
    function time(v) { var t = new Date(v).getTime(); return isNaN(t) ? 0 : t; }

    function sort(mode) {
      cards.sort(function (a, b) {
        if (mode === "hot") return num(b.dataset.visit) - num(a.dataset.visit);
        var key = mode === "recommend" ? "updated" : "pub";
        return time(b.dataset[key]) - time(a.dataset[key]);
      });
      cards.forEach(function (c) { list.appendChild(c); });
    }

    filterBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        filterBtns.forEach(function (x) { x.classList.remove("active"); });
        btn.classList.add("active");
        applyFilter(btn.dataset.cat);
      });
    });

    document.querySelectorAll(".sort-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { sort(btn.dataset.sort); });
    });

    document.querySelectorAll(".view-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        document.querySelectorAll(".view-btn").forEach(function (x) { x.classList.remove("active"); });
        btn.classList.add("active");
        list.classList.toggle("grid-2", btn.dataset.view === "grid");
      });
    });

    applyFilter("");
  }

  /* 顶栏站点栏目：按当前路径高亮对应入口 */
  function initHeaderNav() {
    var links = document.querySelectorAll(".header-nav-link, .header-cat-group-title, .header-cat-link");
    if (!links.length) return;
    var path = window.location.pathname;
    links.forEach(function (a) {
      var href = a.getAttribute("href") || "";
      if (href === "/") return; // 首页不做选中高亮，点击返回首页即可
      if (href && (href === path || path.indexOf(href + "/") === 0)) {
        a.classList.add("active");
      }
    });
  }

  /* 顶栏两级分类下拉：桌面端划过自动展开、移出延迟收起；移动端 / 兜底点击切换，点击外部收起 */
  function initHeaderCat() {
    var boxes = document.querySelectorAll(".header-cat");
    if (!boxes.length) return;
    var header = document.querySelector(".site-header");
    var desktopMq = window.matchMedia("(min-width: 861px)");

    function openCat(box) {
      box.classList.add("open");
      var b = box.querySelector(".header-cat-toggle");
      var m = box.querySelector(".header-cat-menu");
      if (b) b.setAttribute("aria-expanded", "true");
      if (m) m.hidden = false;
      if (header) header.classList.add("menu-open");
    }
    function closeCat(box) {
      box.classList.remove("open");
      var b = box.querySelector(".header-cat-toggle");
      var m = box.querySelector(".header-cat-menu");
      if (b) b.setAttribute("aria-expanded", "false");
      if (m) m.hidden = true;
      if (header) header.classList.remove("menu-open");
    }

    boxes.forEach(function (box) {
      var btn = box.querySelector(".header-cat-toggle");
      var menu = box.querySelector(".header-cat-menu");
      if (!btn || !menu) return;
      var leaveTimer = null;

      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        if (box.classList.contains("open")) closeCat(box);
        else openCat(box);
      });

      // 桌面端：鼠标划过栏目即展开；移出后留短暂延迟，避免移向菜单途中抖动收起
      if (desktopMq.matches) {
        box.addEventListener("mouseenter", function () {
          if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = null; }
          openCat(box);
        });
        box.addEventListener("mouseleave", function () {
          leaveTimer = setTimeout(function () { closeCat(box); }, 120);
        });
      }
    });

    document.addEventListener("click", function () {
      boxes.forEach(closeCat);
      if (header) header.classList.remove("menu-open");
    });
  }

  /* ---------- 归档页月历：按发布日期聚合文章，点击日期在下方列出当天文档 ---------- */
  function initArchiveCalendar() {
    var root = document.getElementById("archive-calendar");
    if (!root) return;
    var grid = document.getElementById("cal-grid");
    var title = document.getElementById("cal-title");
    var prev = document.getElementById("cal-prev");
    var next = document.getElementById("cal-next");
    var panel = document.getElementById("cal-panel");
    var panelTitle = document.getElementById("cal-panel-title");
    var panelPosts = document.getElementById("cal-panel-posts");
    if (!grid || !title) return;

    // 分类映射：name -> {display, permalink, parent}；parent 非空即二级分类
    // 分类元数据 + 文章名 -> 分类名集合（来自隐藏节点）
    var catMap = {}, postCats = {};
    document.querySelectorAll(".cat-post-map").forEach(function (node) {
      var cn = node.getAttribute("data-cat");
      if (!cn) return;
      catMap[cn] = {
        display: node.getAttribute("data-display"),
        permalink: node.getAttribute("data-permalink"),
        parent: node.getAttribute("data-parent") || null
      };
      (node.getAttribute("data-posts") || "").split(",").forEach(function (pn) {
        pn = pn.trim();
        if (pn) (postCats[pn] = postCats[pn] || []).push(cn);
      });
    });
    // 一篇文章优先取二级分类（parent 非空），无二级再取一级；name 与 slug 双键匹配
    function pickCat(post) {
      var name = post.metadata && post.metadata.name;
      var slug = post.spec && post.spec.slug;
      var cns = postCats[name] || (slug && postCats[slug]) || [];
      if (!cns.length) return null;
      var sub = cns.filter(function (cn) { return catMap[cn] && catMap[cn].parent; })[0];
      var pick = sub || cns[0];
      return catMap[pick] || null;
    }

    var byDate = {};
    (window.__clearCalendar || []).forEach(function (p) {
      var t = p.spec && p.spec.publishTime;
      var url = p.status && p.status.permalink;
      var text = p.spec && p.spec.title;
      if (!t || !url || !text) return;
      var d = new Date(t);
      if (isNaN(d.getTime())) return;
      var key = d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
      (byDate[key] = byDate[key] || []).push({ title: text, url: url, time: d.getTime(), cat: pickCat(p) });
    });
    Object.keys(byDate).forEach(function (k) {
      byDate[k].sort(function (a, b) { return a.time - b.time; });
    });

    // 初始定位到最新一篇文章所在月，并默认选中当天
    var latest = null, latestKey = null;
    Object.keys(byDate).forEach(function (k) {
      var parts = k.split("-");
      var dt = new Date(+parts[0], +parts[1] - 1, +parts[2]);
      if (!latest || dt > latest) { latest = dt; latestKey = k; }
    });
    var now = new Date();
    var viewY = latest ? latest.getFullYear() : now.getFullYear();
    var viewM = latest ? latest.getMonth() : now.getMonth();
    var todayKey = now.getFullYear() + "-" + (now.getMonth() + 1) + "-" + now.getDate();
    var selectedKey = latestKey;

    // 悬停浮层：格子保持小尺寸，详情在浮层中展示
    var pop = document.createElement("div");
    pop.className = "cal-popover";
    pop.hidden = true;
    document.body.appendChild(pop);
    var hideTimer = null;

    function positionPop(cell) {
      var r = cell.getBoundingClientRect();
      var pw = pop.offsetWidth, ph = pop.offsetHeight;
      var left;
      if (r.right + 12 + pw <= window.innerWidth) left = r.right + 12;
      else if (r.left - 12 - pw >= 0) left = r.left - 12 - pw;
      else left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8));
      var top = r.top;
      if (top + ph > window.innerHeight - 8) top = window.innerHeight - ph - 8;
      if (top < 8) top = 8;
      pop.style.left = left + "px";
      pop.style.top = top + "px";
    }

    function showPop(cell, key, posts) {
      clearTimeout(hideTimer);
      var parts = key.split("-");
      pop.innerHTML = "";
      var head = document.createElement("div");
      head.className = "cal-pop-head";
      head.textContent = (+parts[1]) + "月" + (+parts[2]) + "日 · " + posts.length + " 篇";
      pop.appendChild(head);
      var ul = document.createElement("ul");
      ul.className = "cal-pop-list";
      posts.forEach(function (pt) {
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.className = "cal-pop-link";
        a.href = pt.url;
        var s = document.createElement("span");
        s.className = "cal-pop-title";
        s.textContent = pt.title;
        a.appendChild(s);
        if (pt.cat) {
          var t = document.createElement("span");
          t.className = "cal-pop-cat";
          t.textContent = pt.cat.display;
          a.appendChild(t);
        }
        li.appendChild(a);
        ul.appendChild(li);
      });
      pop.appendChild(ul);
      pop.hidden = false;
      positionPop(cell);
    }

    function scheduleHidePop() {
      hideTimer = setTimeout(function () { pop.hidden = true; }, 120);
    }
    pop.addEventListener("mouseenter", function () { clearTimeout(hideTimer); });
    pop.addEventListener("mouseleave", scheduleHidePop);

    function renderPanel() {
      if (!panel) return;
      var posts = selectedKey ? (byDate[selectedKey] || []) : [];
      if (!posts.length) { panel.hidden = true; return; }
      panel.hidden = false;
      var parts = selectedKey.split("-");
      panelTitle.textContent = parts[0] + "年" + (+parts[1]) + "月" + (+parts[2]) + "日 · " + posts.length + " 篇";
      panelPosts.innerHTML = "";
      posts.forEach(function (pt) {
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.className = "cal-panel-link";
        a.href = pt.url;
        var span = document.createElement("span");
        span.className = "cal-panel-title-link";
        span.textContent = pt.title;
        a.appendChild(span);
        if (pt.cat) {
          var tag = document.createElement("span");
          tag.className = "cal-panel-cat";
          tag.textContent = pt.cat.display;
          a.appendChild(tag);
        }
        li.appendChild(a);
        panelPosts.appendChild(li);
      });
    }

    function render() {
      pop.hidden = true;
      title.textContent = viewY + "年" + (viewM + 1) + "月";
      // 翻月后未选中时，默认选中当月最早一篇有文章的日期
      var prefix = viewY + "-" + (viewM + 1) + "-";
      var monthKeys = Object.keys(byDate)
        .filter(function (k) { return k.indexOf(prefix) === 0; })
        .sort(function (a, b) {
          var pa = a.split("-"), pb = b.split("-");
          return new Date(+pa[0], +pa[1] - 1, +pa[2]) - new Date(+pb[0], +pb[1] - 1, +pb[2]);
        });
      if (!selectedKey || !byDate[selectedKey]) selectedKey = monthKeys[0] || null;

      grid.innerHTML = "";
      var offset = (new Date(viewY, viewM, 1).getDay() + 6) % 7; // 周一开头
      var days = new Date(viewY, viewM + 1, 0).getDate();
      var cells = [];
      for (var i = 0; i < offset; i++) cells.push(null);
      for (var day = 1; day <= days; day++) cells.push(day);
      while (cells.length % 7 !== 0) cells.push(null);

      cells.forEach(function (day) {
        var cell = document.createElement("div");
        if (day === null) {
          cell.className = "cal-cell cal-empty";
          grid.appendChild(cell);
          return;
        }
        var key = viewY + "-" + (viewM + 1) + "-" + day;
        var posts = byDate[key] || [];
        cell.className = "cal-cell" + (posts.length ? " has-post" : "") +
          (key === todayKey ? " is-today" : "") + (key === selectedKey ? " selected" : "");
        var num = document.createElement("span");
        num.className = "cal-day";
        num.textContent = day;
        cell.appendChild(num);
        if (posts.length) {
          var badge = document.createElement("span");
          badge.className = "cal-count";
          badge.textContent = posts.length;
          var top = document.createElement("div");
          top.className = "cal-cell-top";
          top.appendChild(num);
          top.appendChild(badge);
          cell.appendChild(top);
          cell.addEventListener("click", function () {
            selectedKey = key;
            grid.querySelectorAll(".cal-cell.selected").forEach(function (c) { c.classList.remove("selected"); });
            cell.classList.add("selected");
            renderPanel();
          });
          cell.addEventListener("mouseenter", function () { showPop(cell, key, posts); });
          cell.addEventListener("mouseleave", scheduleHidePop);
        }
        grid.appendChild(cell);
      });
      renderPanel();
    }

    prev.addEventListener("click", function () {
      viewM--;
      if (viewM < 0) { viewM = 11; viewY--; }
      selectedKey = null;
      render();
    });
    next.addEventListener("click", function () {
      viewM++;
      if (viewM > 11) { viewM = 0; viewY++; }
      selectedKey = null;
      render();
    });
    render();
  }

  /* ---------- 顶栏进度联动：按整页滚动进度 0~1 写入 --hdr-p，驱动底色与多色晕染展开比例 ---------- */
  function initHeaderStickyState() {
    var root = document.documentElement;
    var THRESHOLD = 50;
    var ticking = false;
    function apply() {
      ticking = false;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      root.classList.toggle("navbar-scrolled", y > THRESHOLD);
      var max = root.scrollHeight - window.innerHeight;
      var p = max > 1 ? Math.min(1, Math.max(0, y / max)) : 1;
      root.style.setProperty("--hdr-p", p.toFixed(4));
    }
    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(apply); }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    apply();
  }

  /* ---------- 顶栏自动隐藏：下滑收起，上滑 / 回顶恢复 ---------- */
  function initHeaderAutoHide() {
    var header = document.querySelector(".site-header");
    if (!header) return;
    // 首页顶栏常驻固定、不做自动隐藏；仅文章 / 文档阅读页下滑收起、上滑恢复
    if (document.body.classList.contains("home-page")) return;
    var layout = document.getElementById("indexPosition") || document.querySelector(".layout");
    var lastY = window.scrollY;
    var ticking = false;
    var DELTA = 3;     // 方向判定最小位移，防抖

    function apply() {
      ticking = false;
      var y = window.scrollY;
      var menuOpen = header.classList.contains("menu-open");
      var headerH = header.offsetHeight;
      // 分界以三栏首行卡片的齐平顶边为准：中栏是随文档流持续上移的主体，
      // 左右栏为 sticky 吸附定位、不随文档流移动，不能作为参照。
      // 该边尚未滚到顶栏底部（仍在 Hero 首屏区）时，强制保持显示。
      var anchor = document.querySelector(".main-content")
        || document.querySelector(".home-topbar")
        || layout;
      var pastHero = true;
      if (anchor) {
        pastHero = anchor.getBoundingClientRect().top <= headerH + 1;
      }
      var hidden;
      if (menuOpen || !pastHero) {
        hidden = false;
      } else if (y > lastY + DELTA) {
        hidden = true;    // 下滑：收起
      } else if (y < lastY - DELTA) {
        hidden = false;   // 上滑：恢复
      } else {
        hidden = header.classList.contains("is-hidden"); // 微动死区内保持现状
      }
      header.classList.toggle("is-hidden", hidden);
      // 顶栏收起时同步 body 联动类：侧边栏吸顶让位量归零、随之上移（对齐 Ethereal）
      document.body.classList.toggle("dynamic-navbar-hidden", hidden);
      lastY = y;
    }
    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(apply); }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    apply();
  }

  /* ---------- Hero 下滑按钮：平滑滚动到正文 ---------- */
  function initHeroScrollDown() {
    var btn = document.querySelector(".hero-scroll-down");
    if (!btn) return;
    var target = document.getElementById("indexPosition") || document.querySelector(".layout");
    if (!target) return;

    function headerH() {
      var h = document.querySelector(".site-header");
      return h ? h.offsetHeight : 60;
    }
    // 锚点：壁纸(Hero)下沿与导航下沿重合，即三栏文档顶上移一个顶栏高度
    function anchorTop() {
      return Math.max(0, target.getBoundingClientRect().top + window.scrollY - headerH());
    }

    var animRaf = null;
    function animateTo(dest) {
      if (animRaf) cancelAnimationFrame(animRaf);
      var startY = window.scrollY;
      var dist = dest - startY;
      if (Math.abs(dist) < 2) return;
      var t0 = performance.now();
      var DUR = 620; // 曲线缓动时长(ms)：easeOutQuint 由快到慢末段贴锚
      function frame(now) {
        var p = Math.min(1, (now - t0) / DUR);
        var eased = 1 - Math.pow(1 - p, 5);
        window.scrollTo(0, Math.round(startY + dist * eased));
        if (p < 1) {
          animRaf = requestAnimationFrame(frame);
        } else {
          animRaf = null;
        }
      }
      animRaf = requestAnimationFrame(frame);
    }

    btn.addEventListener("click", function (e) {
      e.preventDefault();
      animateTo(anchorTop());
    });
  }

  /* ---------- 壁纸随滚动渐隐 + 模糊（仅视觉过渡，不锁定、不隐藏顶栏） ---------- */
  function initHeroScrollFade() {
    var hero = document.querySelector(".home-hero");
    if (!hero) return;
    var media = hero.querySelector(".home-hero-bg");
    var shade = hero.querySelector(".home-hero-ph");
    var overlay = hero.querySelector(".home-hero-overlay");
    var wave = hero.querySelector(".hero-wave");
    var texture = hero.querySelector(".home-hero-texture");
    var target = document.getElementById("indexPosition") || document.querySelector(".layout");

    function headerH() {
      var h = document.querySelector(".site-header");
      return h ? h.offsetHeight : 60;
    }
    // 渐隐完成点对齐下滑箭头的锚点位置：滚到锚点时背景正好彻底隐藏，不留残留。
    function fadeFinish() {
      if (target) {
        var absTop = target.getBoundingClientRect().top + window.scrollY;
        return Math.max(1, absTop - headerH());
      }
      return hero.offsetHeight || window.innerHeight;
    }

    var ticking = false;
    function update() {
      ticking = false;
      var finish = fadeFinish();
      // 极端兜底：整页可滚距离不足锚点时，按实际可滚到底的距离计算进度，
      // 避免壁纸残留在视口上半部（正文偏少、部件被关闭等场景）。
      var maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll > 1 && finish > maxScroll) finish = maxScroll;
      var p = Math.min(1, Math.max(0, window.scrollY / finish));
      var opacity = 1 - p;
      var blur = p * 5; // 限制模糊峰值；滤镜只加在遮罩层，不压在视频/图片媒体上
      if (media) media.style.opacity = opacity.toFixed(3);
      if (shade) shade.style.opacity = opacity.toFixed(3);
      if (overlay) {
        overlay.style.opacity = opacity.toFixed(3);
        overlay.style.filter = blur > 0.2 ? "blur(" + blur.toFixed(1) + "px)" : "none";
      }
      if (wave) wave.style.opacity = opacity.toFixed(3);
      if (texture) texture.style.opacity = opacity.toFixed(3);
    }
    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
  }

  /* ---------- 全局 shader 背景层（Paper Shaders 离线版，类型由后台背景纹理选择） ---------- */
  function initShaderBackground() {
    var NS = window.ClearShaders;
    var rawType = document.documentElement.dataset.bgShader || "";
    if (rawType === "null" || rawType === "undefined") rawType = "";
    if (!NS || !NS.mountBackground || !rawType) return;

    // 后台值为 kebab（如 static-mesh），注册表为 camel（staticMesh）
    var type = rawType.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); });
    if (NS.types.indexOf(type) === -1) return;

    var reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    var host = document.createElement("div");
    host.className = "shader-bg";
    host.setAttribute("aria-hidden", "true");
    document.body.insertBefore(host, document.body.firstChild);

    var isDark = document.documentElement.getAttribute("data-theme") === "dark";
    var mount = null;
    try {
      mount = NS.mountBackground(host, type, {
        dark: isDark,
        speed: reduceMotion ? 0 : undefined
      });
    } catch (err) {
      // WebGL 不可用：移除背景层，回退到 body 纯色/麻布底
      host.remove();
      return;
    }

    // 跟随明暗主题切换更新配色
    if (mount && window.MutationObserver) {
      var observer = new MutationObserver(function () {
        var dark = document.documentElement.getAttribute("data-theme") === "dark";
        NS.setTheme(mount, type, dark);
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }
  }

  /* ---------- 启动 ---------- */
  // 单个部件初始化抛错不影响后续部件（尤其不能让前置异常中断标签云初始化）
  function safeRun(fn) {
    try { fn(); } catch (err) { if (window.console) console.error("[clear] 初始化失败:", err); }
  }
  /* 监听明暗主题切换，同步 Shiki 代码区配色 */
  function initThemeSchemeObserver() {
    if (!window.MutationObserver) return;
    var ob = new MutationObserver(function () { syncShikiScheme(); });
    ob.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }

  /* Shiki 异步渲染完成后的兜底隐藏与配色对齐 */
  function initShikiFinalize() {
    window.addEventListener("load", function () { setTimeout(finalizeShiki, 400); });
    setTimeout(finalizeShiki, 1200);
  }

  function init() {
    safeRun(initTheme);
    safeRun(initThemeSchemeObserver);
    safeRun(initShikiFinalize);
    safeRun(initShaderBackground);
    safeRun(initHeaderNav);
    safeRun(initHeaderCat);
    safeRun(initSidebar);
    safeRun(initTOC);
    safeRun(initCopyCode);
    safeRun(initFab);
    safeRun(initPostActions);
    safeRun(initHeaderStickyState);
    safeRun(initHeaderAutoHide);
    safeRun(initHeroScrollDown);
    safeRun(initHeroScrollFade);
    safeRun(initReveal);
    safeRun(initClock);
    safeRun(initUptime);
    safeRun(initSearch);
    safeRun(initLoginModal);
    safeRun(initCardThemes);
    safeRun(initPostToolbar);
    safeRun(initArchiveCalendar);
    safeRun(initTagCloud);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();


