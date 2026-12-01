/**
 * ClearTagCloud —— 3D 球形标签云
 * 基于 cong-min/TagCloud（MIT License, https://github.com/cong-min/TagCloud）
 * 源码内联到主题本地，零依赖、不引外部 CDN；改写为 ES5 构造函数以兼容内置 WebView，
 * 挂载为 window.ClearTagCloud。
 *
 * 用法：
 *   ClearTagCloud(container, htmlItems, {
 *     radius: 86, maxSpeed: 'normal', initSpeed: 'normal',
 *     useHTML: true, containerClass: '...', itemClass: '...'
 *   });
 */
(function () {
  'use strict';

  function TagCloud(container, texts, options) {
    var self = this;
    if (!container || container.nodeType !== 1) return new Error('Incorrect element type');

    self.$container = container;
    self.texts = texts || [];
    self.config = Object.assign({}, TagCloud._defaultConfig, options || {});

    self.radius = self.config.radius;
    self.depth = 2 * self.radius;
    self.size = 1.5 * self.radius;
    self.maxSpeed = TagCloud._getMaxSpeed(self.config.maxSpeed);
    self.initSpeed = TagCloud._getInitSpeed(self.config.initSpeed);
    self.direction = self.config.direction;
    self.keep = self.config.keep;
    self.paused = false;

    self._createElement();
    self._init();
    TagCloud.list.push({ el: self.$el, container: container, instance: self });
  }

  TagCloud.list = [];

  TagCloud._defaultConfig = {
    radius: 100,
    maxSpeed: 'normal',
    initSpeed: 'normal',
    direction: 135,
    keep: true,
    reverseDirection: false,
    useContainerInlineStyles: true,
    useItemInlineStyles: true,
    containerClass: 'tagcloud',
    itemClass: 'tagcloud--item',
    useHTML: false
  };

  TagCloud._getMaxSpeed = function (name) {
    return ({ slow: 0.5, normal: 1, fast: 2 })[name] || 1;
  };
  TagCloud._getInitSpeed = function (name) {
    return ({ slow: 16, normal: 32, fast: 80 })[name] || 32;
  };
  TagCloud._on = function (el, ev, handler, cap) {
    if (el.addEventListener) {
      el.addEventListener(ev, handler, cap);
    } else if (el.attachEvent) {
      el.attachEvent('on' + ev, handler);
    } else {
      el[ev] = handler;
    }
  };

  TagCloud.prototype._createElement = function () {
    var self = this;
    var $el = document.createElement('div');
    $el.className = self.config.containerClass;
    if (self.config.useContainerInlineStyles) {
      $el.style.position = 'relative';
      $el.style.width = 2 * self.radius + 'px';
      $el.style.height = 2 * self.radius + 'px';
    }
    self.items = [];
    self.texts.forEach(function (text, index) {
      var item = self._createTextItem(text, index);
      $el.appendChild(item.el);
      self.items.push(item);
    });
    self.$container.appendChild($el);
    self.$el = $el;
  };

  TagCloud.prototype._createTextItem = function (text, index) {
    var self = this;
    var itemEl = document.createElement('span');
    itemEl.className = self.config.itemClass;
    if (self.config.useItemInlineStyles) {
      itemEl.style.willChange = 'transform, opacity, filter';
      itemEl.style.position = 'absolute';
      itemEl.style.top = '50%';
      itemEl.style.left = '50%';
      itemEl.style.zIndex = index + 1;
      itemEl.style.filter = 'alpha(opacity=0)';
      itemEl.style.opacity = 0;
      itemEl.style.transformOrigin = '50% 50%';
      itemEl.style.transform = 'translate3d(-50%, -50%, 0) scale(1)';
    }
    if (self.config.useHTML) {
      itemEl.innerHTML = text;
    } else {
      itemEl.innerText = text;
    }
    var pos = self._computePosition(index);
    return Object.assign({ el: itemEl }, pos);
  };

  TagCloud.prototype._computePosition = function (index, random) {
    var self = this;
    var textsLength = self.texts.length;
    if (random) index = Math.floor(Math.random() * (textsLength + 1));
    var phi = Math.acos(-1 + (2 * index + 1) / textsLength);
    var theta = Math.sqrt((textsLength + 1) * Math.PI) * phi;
    return {
      x: (self.size * Math.cos(theta) * Math.sin(phi)) / 2,
      y: (self.size * Math.sin(theta) * Math.sin(phi)) / 2,
      z: (self.size * Math.cos(phi)) / 2
    };
  };

  TagCloud.prototype._requestInterval = function (fn, delay) {
    var requestAnimFrame = window.requestAnimationFrame || function (callback) { window.setTimeout(callback, 1000 / 60); };
    var start = new Date().getTime();
    var handle = {};
    function loop() {
      handle.value = requestAnimFrame(loop);
      var current = new Date().getTime();
      var delta = current - start;
      if (delta >= delay) {
        fn.call();
        start = new Date().getTime();
      }
    }
    handle.value = requestAnimFrame(loop);
    return handle;
  };

  TagCloud.prototype._init = function () {
    var self = this;
    self.active = false;
    self.mouseX0 = self.initSpeed * Math.sin(self.direction * (Math.PI / 180));
    self.mouseY0 = -self.initSpeed * Math.cos(self.direction * (Math.PI / 180));
    self.mouseX = self.mouseX0;
    self.mouseY = self.mouseY0;

    var hover = window.matchMedia && window.matchMedia('(hover: hover)');
    if (!hover || hover.matches) {
      TagCloud._on(self.$el, 'mouseover', function () { self.active = true; });
      TagCloud._on(self.$el, 'mouseout', function () { self.active = false; });
      TagCloud._on(self.keep ? window : self.$el, 'mousemove', function (ev) {
        ev = ev || window.event;
        var rect = self.$el.getBoundingClientRect();
        self.mouseX = (ev.clientX - (rect.left + rect.width / 2)) / 5;
        self.mouseY = (ev.clientY - (rect.top + rect.height / 2)) / 5;
      });
    }

    self._next();
    self.interval = self._requestInterval(function () { self._next.call(self); }, 10);
  };

  TagCloud.prototype._next = function () {
    var self = this;
    if (self.paused) return;

    if (!self.keep && !self.active) {
      self.mouseX = Math.abs(self.mouseX - self.mouseX0) < 1 ? self.mouseX0 : (self.mouseX + self.mouseX0) / 2;
      self.mouseY = Math.abs(self.mouseY - self.mouseY0) < 1 ? self.mouseY0 : (self.mouseY + self.mouseY0) / 2;
    }

    var a = -(Math.min(Math.max(-self.mouseY, -self.size), self.size) / self.radius) * self.maxSpeed;
    var b = (Math.min(Math.max(-self.mouseX, -self.size), self.size) / self.radius) * self.maxSpeed;
    if (self.config.reverseDirection) { a = -a; b = -b; }
    if (Math.abs(a) <= 0.01 && Math.abs(b) <= 0.01) return;

    var l = Math.PI / 180;
    var sc = [Math.sin(a * l), Math.cos(a * l), Math.sin(b * l), Math.cos(b * l)];

    self.items.forEach(function (item) {
      var rx1 = item.x;
      var ry1 = item.y * sc[1] + item.z * (-sc[0]);
      var rz1 = item.y * sc[0] + item.z * sc[1];

      var rx2 = rx1 * sc[3] + rz1 * sc[2];
      var ry2 = ry1;
      var rz2 = rz1 * sc[3] - rx1 * sc[2];

      var per = (2 * self.depth) / (2 * self.depth + rz2);
      item.x = rx2;
      item.y = ry2;
      item.z = rz2;
      item.scale = per.toFixed(3);
      var alpha = per * per - 0.25;
      alpha = (alpha > 1 ? 1 : alpha).toFixed(3);

      var itemEl = item.el;
      var left = (item.x - itemEl.offsetWidth / 2).toFixed(2);
      var top = (item.y - itemEl.offsetHeight / 2).toFixed(2);
      var transform = 'translate3d(' + left + 'px, ' + top + 'px, 0) scale(' + item.scale + ')';
      itemEl.style.transform = transform;
      itemEl.style.filter = 'alpha(opacity=' + (100 * alpha) + ')';
      itemEl.style.opacity = alpha;
    });
  };

  TagCloud.prototype.destroy = function () {
    var self = this;
    self.interval = null;
    var index = TagCloud.list.findIndex(function (e) { return e.el === self.$el; });
    if (index !== -1) TagCloud.list.splice(index, 1);
    if (self.$container && self.$el) self.$container.removeChild(self.$el);
  };

  window.ClearTagCloud = function (els, texts, options) {
    if (typeof els === 'string') els = document.querySelectorAll(els);
    if (!els.forEach) els = [els];
    var instances = [];
    els.forEach(function (el) {
      if (el) instances.push(new TagCloud(el, texts, options));
    });
    return instances.length <= 1 ? instances[0] : instances;
  };
})();
