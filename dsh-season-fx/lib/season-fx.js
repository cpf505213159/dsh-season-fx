/* dsh-season-fx v3.0 · season-fx.js
 * 主引擎调度器：管理全屏 Canvas、季节交叉淡化过渡、鼠标微风扰动、
 * 浅/深色自适应、后台暂停、prefers-reduced-motion 与公共 window.SeasonFX API。
 */
(function (global) {
  'use strict';

  if (global.SeasonFX && global.SeasonFX.__v === 3.0) return;

  var NS = global.__DSH_SEASON_FX__ || {};
  var inst = null;

  function seasonByDate(d) {
    var m = (d || new Date()).getMonth();
    if (m >= 2 && m <= 4) return 'spring';
    if (m >= 5 && m <= 7) return 'summer';
    if (m >= 8 && m <= 10) return 'autumn';
    return 'winter';
  }

  function isValidSeason(s) {
    return s === 'spring' || s === 'summer' || s === 'autumn' || s === 'winter';
  }

  function queryReducedMotion() {
    try {
      return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  function Engine(opts) {
    opts = opts || {};
    var dom = NS.dom;
    var persist = opts.persist !== false;
    var saved = persist && dom ? dom.loadPrefs() : {};

    var reqSeason = opts.season;
    if (reqSeason && (reqSeason === 'auto' || isValidSeason(reqSeason))) {
      // 如果传入 'auto' 且本地有保存偏好，优先还原用户上次主动选择的季节
      this.season = (reqSeason === 'auto' && saved.season && (saved.season === 'auto' || isValidSeason(saved.season)))
        ? saved.season
        : reqSeason;
    } else if (saved.season && (saved.season === 'auto' || isValidSeason(saved.season))) {
      this.season = saved.season;
    } else {
      this.season = 'auto';
    }

    this.themeMode = (opts.theme === 'light' || opts.theme === 'dark') ? opts.theme : 'auto';
    this.enabled = opts.enabled !== undefined
      ? !!opts.enabled
      : (saved.enabled !== undefined ? !!saved.enabled : true);
    this.showControls = opts.controls !== false;
    this.pillPosition = opts.pillPosition || 'top-right';
    this.persist = persist;

    this.canvas = null;
    this.ctx = null;
    this.pill = null;
    this.anchor = null;
    this.themeDetector = null;
    this.scene = null;
    this.prevScene = null;
    this.fade = 1;
    this.raf = null;
    this.lastNow = 0;
    this.rmMql = null;

    this.state = {
      width: global.innerWidth || 1280,
      height: global.innerHeight || 800,
      dpr: Math.min(Math.max(global.devicePixelRatio || 1, 1), 2),
      layout: null,
      theme: 'light',
      bank: null,
      dayNight: null,
      reducedMotion: queryReducedMotion(),
      mouse: { x: -9999, y: -9999, vx: 0, vy: 0, active: false },
      time: 0
    };
    this.dayNight = null;
    this.audio = null;
    this.dayNightMode = opts.dayNightMode || 'realtime';
    this.dayNightCycleSeconds = opts.dayNightCycleSeconds || 210;
    this.initialTimeOfDay = opts.timeOfDay !== undefined ? opts.timeOfDay : null;
    this._lastTypeMs = 0;
    this._lastBrushMs = 0;
    this._lastMouseMs = 0;
    this._typeStep = 0;
    this._rmAcc = 0;
    this._domReadyCb = null;

    this._onTick = this._tick.bind(this);
    this._onVis = this._vis.bind(this);
    this._onResize = this._resize.bind(this);
    this._onRmChange = this._rmChange.bind(this);
    this._onInput = this._handleInput.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onClick = this._handleClick.bind(this);
    this._onMouseMove = this._handleMouseMove.bind(this);
  }

  function isInteractiveUiElement(el) {
    var cur = el;
    for (var i = 0; i < 6 && cur; i++) {
      if (cur.nodeType === 1) {
        if (cur.getAttribute && cur.getAttribute('data-dsf-ui') === '1') return true;
        var tag = (cur.tagName || '').toUpperCase();
        if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'LABEL') return true;
        var role = cur.getAttribute && cur.getAttribute('role');
        if (role === 'button' || role === 'link' || role === 'menuitem' || role === 'textbox') return true;
      }
      cur = cur.parentNode;
    }
    return false;
  }

  function isEditableComposerTarget(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = (el.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA') return true;
    if (tag === 'INPUT') {
      var tp = (el.getAttribute && el.getAttribute('type')) || 'text';
      return tp === 'text' || tp === 'search' || tp === '' || tp === 'email';
    }
    if (el.isContentEditable) return true;
    if (el.getAttribute && (el.getAttribute('contenteditable') === 'true' || el.getAttribute('role') === 'textbox')) return true;
    return false;
  }

  function resolveEventTarget(ev) {
    if (!ev) return null;
    if (typeof ev.composedPath === 'function') {
      var path = ev.composedPath();
      if (path && path.length) return path[0];
    }
    return ev.target || null;
  }

  Engine.prototype.resolvedSeason = function () {
    return this.season === 'auto' ? seasonByDate() : this.season;
  };

  Engine.prototype._resolveTheme = function () {
    if (this.themeMode === 'light' || this.themeMode === 'dark') return this.themeMode;
    return this.themeDetector ? this.themeDetector.getTheme() : 'light';
  };

  Engine.prototype._save = function () {
    if (!this.persist || !NS.dom) return;
    var cur = NS.dom.loadPrefs() || {};
    cur.season = this.season;
    cur.enabled = this.enabled;
    NS.dom.savePrefs(cur);
  };

  Engine.prototype.attach = function () {
    if (this.canvas || !global.document) return;
    if (!global.document.body) {
      if (!this._domReadyCb && global.document.addEventListener) {
        var selfWait = this;
        this._domReadyCb = function () {
          selfWait._domReadyCb = null;
          selfWait.attach();
        };
        global.document.addEventListener('DOMContentLoaded', this._domReadyCb, { once: true });
      }
      return;
    }
    var art = NS.art;
    var dom = NS.dom;
    var scenes = NS.scenes;
    if (!art || !dom || !scenes) return;

    var c = global.document.createElement('canvas');
    var ctx2d = c.getContext ? c.getContext('2d') : null;
    if (!ctx2d) return;
    c.className = 'dsf-canvas';
    c.setAttribute('aria-hidden', 'true');
    var s = c.style;
    s.position = 'fixed';
    s.left = '0';
    s.top = '0';
    s.width = '100%';
    s.height = '100%';
    s.pointerEvents = 'none';
    s.zIndex = '9998';
    s.opacity = this.enabled ? '1' : '0';
    s.transition = 'opacity 0.45s ease';
    global.document.body.appendChild(c);

    this.canvas = c;
    this.ctx = ctx2d;

    var self = this;
    this.anchor = dom.createLayoutAnchor(function (nextLayout) {
      self.state.layout = nextLayout;
      if (self.scene && self.scene.resize) self.scene.resize(self.state);
      self._syncTheme();
    });
    this.anchor.start();
    this.state.layout = this.anchor.measure();

    this.themeDetector = dom.createThemeDetector(
      function () { return self.state.layout ? self.state.layout.stageEl : null; },
      function () { self._syncTheme(); }
    );
    this.themeDetector.start();
    this.state.theme = this._resolveTheme();
    this.state.bank = art.createSpriteBank(this.state.theme, this.state.dpr);
    if (art.createDayNightCycle) {
      this.dayNight = art.createDayNightCycle({ mode: this.dayNightMode, cycleSeconds: this.dayNightCycleSeconds });
      if (this.initialTimeOfDay !== null) this.dayNight.setPhase(this.initialTimeOfDay);
      this.state.dayNight = this.dayNight.getState();
    }
    if (art.createWeatherAudio) {
      this.audio = art.createWeatherAudio();
    }
    this.state.onLightning = function () {
      if (self.audio) self.audio.playThunder();
    };
    this.state.onCroak = function () {
      if (self.audio) self.audio.playCroak();
    };
    this.state.onChime = function () {
      if (self.audio) self.audio.playChime();
    };

    this._syncCanvasSize();
    this.scene = scenes.createScene(this.resolvedSeason());
    this.scene.init(this.state);
    this.fade = 1;

    if (this.showControls) {
      this.pill = dom.createControlPill({
        season: this.season,
        enabled: this.enabled,
        audio: this.audio ? this.audio.isEnabled() : false,
        nightPreview: !!(this.dayNight && this.dayNight.getMode() === 'fixed' && this.state.dayNight && this.state.dayNight.period === 'night'),
        theme: this.state.theme,
        position: this.pillPosition,
        persist: this.persist,
        onSeason: function (nextSeason) { self.setSeason(nextSeason); },
        onToggle: function (nextEnabled) { self.setEnabled(nextEnabled); },
        onAudio: function (nextAudio) { self.setAudioEnabled(nextAudio); },
        onTimeToggle: function (wantNight) { self.setTimeOfDay(wantNight ? 'night' : 'realtime'); }
      });
    }

    global.addEventListener('resize', this._onResize, { passive: true });
    global.document.addEventListener('visibilitychange', this._onVis);
    global.document.addEventListener('input', this._onInput, true);
    global.document.addEventListener('keydown', this._onKeyDown, true);
    global.document.addEventListener('click', this._onClick, { passive: true });
    global.document.addEventListener('mousemove', this._onMouseMove, { passive: true });

    try {
      if (global.matchMedia) {
        this.rmMql = global.matchMedia('(prefers-reduced-motion: reduce)');
        if (this.rmMql.addEventListener) this.rmMql.addEventListener('change', this._onRmChange);
      }
    } catch (e) {}

    this._render();
    if (this.enabled && !global.document.hidden) this._start();
  };

  Engine.prototype._syncCanvasSize = function () {
    if (!this.canvas || !this.ctx) return;
    var W = global.innerWidth || 1280;
    var H = global.innerHeight || 800;
    var dpr = Math.min(Math.max(global.devicePixelRatio || 1, 1), 2);
    this.state.width = W;
    this.state.height = H;
    if (this.state.bank && dpr !== this.state.dpr) {
      this.state.dpr = dpr;
      this.state.bank.rebuild(this.state.theme, dpr);
    } else {
      this.state.dpr = dpr;
    }
    this.canvas.width = Math.max(1, Math.round(W * dpr));
    this.canvas.height = Math.max(1, Math.round(H * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  Engine.prototype._syncTheme = function () {
    var next = this._resolveTheme();
    if (next !== this.state.theme) {
      this.state.theme = next;
      if (this.state.bank) this.state.bank.rebuild(next, this.state.dpr);
      if (this.pill) this.pill.update({ theme: next });
    }
  };

  Engine.prototype._resize = function () {
    this._syncCanvasSize();
    if (this.anchor) this.state.layout = this.anchor.measure();
    if (this.scene && this.scene.resize) this.scene.resize(this.state);
    this._render();
  };

  Engine.prototype._rmChange = function (ev) {
    this.state.reducedMotion = !!(ev ? ev.matches : queryReducedMotion());
    if (this.scene && this.scene.init) this.scene.init(this.state);
  };

  Engine.prototype._vis = function () {
    if (global.document && global.document.hidden) {
      this._stop();
      if (this.audio) this.audio.setPaused(true);
    } else if (this.enabled) {
      this._start();
      if (this.audio) this.audio.setPaused(false);
    }
  };

  Engine.prototype._isInComposer = function (el) {
    var comp = this.state.layout && this.state.layout.composer;
    if (!comp || !el || !el.getBoundingClientRect) return true;
    var r = el.getBoundingClientRect();
    if (!r || (r.width === 0 && r.height === 0)) return true;
    return r.bottom >= comp.top - 28 && r.top <= comp.bottom + 28 && r.right >= comp.left - 28 && r.left <= comp.right + 28;
  };

  Engine.prototype._handleInput = function (ev) {
    if (!this.enabled || this.state.reducedMotion || !this.scene) return;
    var el = resolveEventTarget(ev);
    if (!isEditableComposerTarget(el) || !this._isInComposer(el)) return;
    var now = global.performance ? global.performance.now() : Date.now();
    if (now - this._lastTypeMs < 50) return;
    this._lastTypeMs = now;

    // 沿当前行光标位置从左到右温和扫过输入框顶边
    var xNorm = 0.5;
    if (typeof el.value === 'string') {
      var pos = typeof el.selectionStart === 'number' ? el.selectionStart : el.value.length;
      var before = el.value.slice(0, pos);
      var lastNl = before.lastIndexOf('\n');
      var col = lastNl >= 0 ? (before.length - lastNl - 1) : before.length;
      xNorm = 0.08 + ((col % 42) / 42) * 0.84;
    } else {
      this._typeStep = (this._typeStep + 1) % 24;
      xNorm = 0.1 + (this._typeStep / 24) * 0.8;
    }
    this.triggerTyping(xNorm);
  };

  Engine.prototype._handleKeyDown = function (ev) {
    if (!this.enabled || this.state.reducedMotion || !this.scene || !ev) return;
    if (ev.key !== 'Enter' || ev.shiftKey || ev.ctrlKey || ev.altKey || ev.metaKey || ev.isComposing) return;
    var el = resolveEventTarget(ev);
    if (!isEditableComposerTarget(el) || !this._isInComposer(el)) return;
    var txt = typeof el.value === 'string' ? el.value : (el.textContent || '');
    if (!txt || !txt.trim()) return;
    this.triggerSend();
  };

  Engine.prototype._handleClick = function (ev) {
    if (!this.enabled || this.state.reducedMotion || !this.scene || !ev) return;
    var el = resolveEventTarget(ev);
    if (isInteractiveUiElement(el)) return;
    if (typeof ev.clientX === 'number' && typeof ev.clientY === 'number') {
      this.triggerClick(ev.clientX, ev.clientY);
    }
  };

  Engine.prototype._handleMouseMove = function (ev) {
    if (!this.enabled || this.state.reducedMotion || !this.scene || !ev) return;
    var x = ev.clientX, y = ev.clientY;
    if (typeof x !== 'number' || typeof y !== 'number') return;
    var now = global.performance ? global.performance.now() : Date.now();
    var m = this.state.mouse;
    var dt = this._lastMouseMs ? Math.max(0.008, (now - this._lastMouseMs) / 1000) : 0.016;
    var vx = m.active ? (x - m.x) / dt : 0;
    var vy = m.active ? (y - m.y) / dt : 0;
    m.x = x; m.y = y; m.vx = vx; m.vy = vy; m.active = true;
    this._lastMouseMs = now;

    // 仅在鼠标快速划过输入框顶边积存区时轻拂落叶/花瓣/积雪（绝不产生鼠标粒子拖尾）
    var comp = this.state.layout && this.state.layout.composer;
    if (!comp || Math.abs(y - comp.top) > 24 || x < comp.left || x > comp.right) return;
    if (Math.hypot(vx, vy) < 220 || now - this._lastBrushMs < 90) return;
    this._lastBrushMs = now;
    this.triggerEdgeBrush(x, y, vx, vy);
  };

  Engine.prototype._start = function () {
    if (this.raf || !this.enabled) return;
    this.lastNow = global.performance ? global.performance.now() : Date.now();
    this.raf = global.requestAnimationFrame(this._onTick);
  };

  Engine.prototype._stop = function () {
    if (this.raf) {
      global.cancelAnimationFrame(this.raf);
      this.raf = null;
    }
  };

  Engine.prototype._tick = function (now) {
    this.raf = null;
    if (!this.enabled || !this.canvas) return;
    var rawDt = (now - this.lastNow) / 1000;
    this.lastNow = now;
    var dt = Math.min(0.05, Math.max(0.001, isNaN(rawDt) ? 0.016 : rawDt));
    // 减弱动态模式下限频到 ~15fps 节省 GPU 与电量
    if (this.state.reducedMotion) {
      this._rmAcc += dt;
      if (this._rmAcc < 0.066) {
        this.raf = global.requestAnimationFrame(this._onTick);
        return;
      }
      dt = Math.min(0.08, this._rmAcc);
      this._rmAcc = 0;
    }
    this.state.time += dt;
    if (this.dayNight) {
      this.state.dayNight = this.dayNight.update(dt, this.state.reducedMotion);
    }

    // 衰减鼠标速度向量
    this.state.mouse.vx *= Math.pow(0.08, dt);
    this.state.mouse.vy *= Math.pow(0.08, dt);

    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / 0.45);
      if (this.prevScene) this.prevScene.update(dt, this.state);
      if (this.fade >= 1) this.prevScene = null;
    }
    if (this.scene) {
      this.scene.update(dt, this.state);
      if (this.audio && typeof this.scene.getAudioState === 'function') {
        var as = this.scene.getAudioState();
        this.audio.update(dt, as.rain, as.wind);
      }
    }

    this._render();
    this.raf = global.requestAnimationFrame(this._onTick);
  };

  Engine.prototype._render = function () {
    var ctx = this.ctx;
    if (!ctx) return;
    var W = this.state.width;
    var H = this.state.height;
    ctx.clearRect(0, 0, W, H);

    var stg = this.state.layout && this.state.layout.stage;
    var clipped = !!(stg && (stg.left > 0 || stg.right < W || stg.top > 0 || stg.bottom < H));
    if (clipped) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(stg.left, stg.top, stg.width, stg.height);
      ctx.clip();
    }

    if (this.prevScene && this.fade < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - this.fade;
      this.prevScene.renderBack(ctx, this.state);
      this.prevScene.renderFront(ctx, this.state);
      ctx.restore();
    }
    if (this.scene) {
      ctx.save();
      ctx.globalAlpha = this.fade;
      this.scene.renderBack(ctx, this.state);
      this.scene.renderFront(ctx, this.state);
      ctx.restore();
    }

    if (clipped) ctx.restore();
  };

  Engine.prototype.setSeason = function (s) {
    var next = (s === 'auto' || isValidSeason(s)) ? s : 'auto';
    var prevResolved = this.resolvedSeason();
    this.season = next;
    this._save();
    if (this.pill) this.pill.update({ season: this.season });
    var nextResolved = this.resolvedSeason();
    if (this.canvas && NS.scenes && (nextResolved !== prevResolved || !this.scene)) {
      this.prevScene = this.enabled ? this.scene : null;
      this.scene = NS.scenes.createScene(nextResolved);
      this.scene.init(this.state);
      this.fade = this.prevScene ? 0 : 1;
      if (!this.raf && this.enabled) this._render();
    }
  };

  Engine.prototype.setEnabled = function (b) {
    this.enabled = !!b;
    this._save();
    if (this.pill) this.pill.update({ enabled: this.enabled });
    if (!this.canvas) {
      if (this.enabled) this.attach();
      return;
    }
    this.canvas.style.opacity = this.enabled ? '1' : '0';
    if (this.enabled && (!global.document || !global.document.hidden)) {
      this._start();
      if (this.audio) this.audio.setPaused(false);
    } else {
      this._stop();
      if (this.audio) this.audio.setPaused(true);
    }
  };

  Engine.prototype.setAudioEnabled = function (b) {
    var next = this.audio ? this.audio.setEnabled(!!b) : false;
    if (this.pill) this.pill.update({ audio: next });
    return next;
  };

  Engine.prototype.triggerTyping = function (xNorm) {
    if (this.enabled && this.scene && typeof this.scene.onTyping === 'function') {
      var v = (typeof xNorm === 'number' && isFinite(xNorm)) ? xNorm : 0.5;
      this.scene.onTyping(v);
    }
  };

  Engine.prototype.triggerSend = function () {
    if (this.enabled && this.scene && typeof this.scene.onSend === 'function') {
      this.scene.onSend();
    }
  };

  Engine.prototype.triggerClick = function (x, y) {
    if (this.enabled && this.scene && typeof this.scene.onClick === 'function' && isFinite(x) && isFinite(y)) {
      return !!this.scene.onClick(x, y);
    }
    return false;
  };

  Engine.prototype.triggerEdgeBrush = function (x, y, vx, vy) {
    if (this.enabled && this.scene && typeof this.scene.onEdgeBrush === 'function' && isFinite(x) && isFinite(y)) {
      return !!this.scene.onEdgeBrush(x, y, isFinite(vx) ? vx : 260, isFinite(vy) ? vy : 0);
    }
    return false;
  };

  Engine.prototype.setTheme = function (t) {
    this.themeMode = (t === 'light' || t === 'dark') ? t : 'auto';
    this._syncTheme();
    if (this.canvas) this._render();
  };

  Engine.prototype.setTimeOfDay = function (val) {
    if (this.dayNight) {
      this.state.dayNight = this.dayNight.setPhase(val);
      if (this.pill) {
        var isNightPreview = this.dayNight.getMode() === 'fixed' && this.state.dayNight && this.state.dayNight.period === 'night';
        this.pill.update({ nightPreview: isNightPreview });
      }
      if (this.canvas) this._render();
    }
  };

  Engine.prototype.triggerEvent = function (name) {
    if (this.scene && typeof this.scene.triggerEvent === 'function') {
      this.scene.triggerEvent(name);
      if (this.canvas) this._render();
    }
  };

  Engine.prototype.getState = function () {
    var dn = this.state.dayNight;
    var dbg = (this.scene && this.scene.getDebugState) ? this.scene.getDebugState() : null;
    return {
      season: this.season,
      resolvedSeason: this.resolvedSeason(),
      theme: this.themeMode,
      resolvedTheme: this.state.theme,
      enabled: this.enabled,
      audio: this.audio ? this.audio.isEnabled() : false,
      reducedMotion: this.state.reducedMotion,
      dayNight: dn ? { mode: this.dayNight ? this.dayNight.getMode() : 'realtime', phase: dn.phase, period: dn.period, nightness: dn.nightness } : null,
      weather: dbg ? (dbg.weatherPhase || null) : null,
      layout: this.state.layout
    };
  };

  Engine.prototype.unmount = function () {
    this._stop();
    if (this.anchor) { this.anchor.stop(); this.anchor = null; }
    if (this.themeDetector) { this.themeDetector.stop(); this.themeDetector = null; }
    if (this.pill) { this.pill.destroy(); this.pill = null; }
    if (this.audio) { this.audio.destroy(); this.audio = null; }
    global.removeEventListener('resize', this._onResize);
    if (global.document) {
      global.document.removeEventListener('visibilitychange', this._onVis);
      global.document.removeEventListener('input', this._onInput, true);
      global.document.removeEventListener('keydown', this._onKeyDown, true);
      global.document.removeEventListener('click', this._onClick);
      global.document.removeEventListener('mousemove', this._onMouseMove);
    }
    if (this._domReadyCb && global.document && global.document.removeEventListener) {
      global.document.removeEventListener('DOMContentLoaded', this._domReadyCb);
      this._domReadyCb = null;
    }
    if (this.rmMql && this.rmMql.removeEventListener) {
      try { this.rmMql.removeEventListener('change', this._onRmChange); } catch (e) {}
    }
    this.rmMql = null;
    if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this.canvas = null;
    this.ctx = null;
    this.scene = null;
    this.prevScene = null;
    this.dayNight = null;
    this.state.bank = null;
    this.state.layout = null;
    this.state.onLightning = null;
    this.state.onCroak = null;
    this.state.onChime = null;
  };

  global.SeasonFX = {
    __v: 3.0,
    mount: function (opts) {
      if (inst) { inst.unmount(); inst = null; }
      inst = new Engine(opts);
      inst.attach();
      return inst;
    },
    setSeason: function (s) { if (inst) inst.setSeason(s); },
    setEnabled: function (b) { if (inst) inst.setEnabled(b); },
    setTheme: function (t) { if (inst) inst.setTheme(t); },
    setTimeOfDay: function (v) { if (inst) inst.setTimeOfDay(v); },
    setAudioEnabled: function (b) { return inst ? inst.setAudioEnabled(b) : false; },
    triggerTyping: function (xNorm) { if (inst) inst.triggerTyping(xNorm); },
    triggerSend: function () { if (inst) inst.triggerSend(); },
    triggerClick: function (x, y) { return inst ? inst.triggerClick(x, y) : false; },
    triggerEdgeBrush: function (x, y, vx, vy) { return inst ? inst.triggerEdgeBrush(x, y, vx, vy) : false; },
    triggerEvent: function (name) { if (inst) inst.triggerEvent(name); },
    getState: function () { return inst ? inst.getState() : null; },
    unmount: function () { if (inst) { inst.unmount(); inst = null; } },
    get instance() { return inst; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
