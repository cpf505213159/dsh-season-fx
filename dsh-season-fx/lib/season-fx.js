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
    this.dayNightCycleSeconds = opts.dayNightCycleSeconds || 210;
    this.initialTimeOfDay = opts.timeOfDay !== undefined ? opts.timeOfDay : null;

    this._onTick = this._tick.bind(this);
    this._onVis = this._vis.bind(this);
    this._onResize = this._resize.bind(this);
    this._onRmChange = this._rmChange.bind(this);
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
    NS.dom.savePrefs({ season: this.season, enabled: this.enabled });
  };

  Engine.prototype.attach = function () {
    if (this.canvas || !global.document || !global.document.body) return;
    var art = NS.art;
    var dom = NS.dom;
    var scenes = NS.scenes;
    if (!art || !dom || !scenes) return;

    var c = global.document.createElement('canvas');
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
    this.ctx = c.getContext('2d');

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
      this.dayNight = art.createDayNightCycle({ cycleSeconds: this.dayNightCycleSeconds });
      if (this.initialTimeOfDay !== null) this.dayNight.setPhase(this.initialTimeOfDay);
      this.state.dayNight = this.dayNight.getState();
    }

    this._syncCanvasSize();
    this.scene = scenes.createScene(this.resolvedSeason());
    this.scene.init(this.state);
    this.fade = 1;

    if (this.showControls) {
      this.pill = dom.createControlPill({
        season: this.season,
        enabled: this.enabled,
        theme: this.state.theme,
        position: this.pillPosition,
        onSeason: function (nextSeason) { self.setSeason(nextSeason); },
        onToggle: function (nextEnabled) { self.setEnabled(nextEnabled); }
      });
    }

    global.addEventListener('resize', this._onResize, { passive: true });
    global.document.addEventListener('visibilitychange', this._onVis);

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
    } else if (this.enabled) {
      this._start();
    }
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
    if (this.scene) this.scene.update(dt, this.state);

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
      this.prevScene = this.scene;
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
    } else {
      this._stop();
    }
  };

  Engine.prototype.setTheme = function (t) {
    this.themeMode = (t === 'light' || t === 'dark') ? t : 'auto';
    this._syncTheme();
    if (this.canvas) this._render();
  };

  Engine.prototype.setTimeOfDay = function (val) {
    if (this.dayNight) {
      this.state.dayNight = this.dayNight.setPhase(val);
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
      reducedMotion: this.state.reducedMotion,
      dayNight: dn ? { phase: dn.phase, period: dn.period, nightness: dn.nightness } : null,
      weather: dbg ? (dbg.weatherPhase || null) : null,
      layout: this.state.layout
    };
  };

  Engine.prototype.unmount = function () {
    this._stop();
    if (this.anchor) { this.anchor.stop(); this.anchor = null; }
    if (this.themeDetector) { this.themeDetector.stop(); this.themeDetector = null; }
    if (this.pill) { this.pill.destroy(); this.pill = null; }
    global.removeEventListener('resize', this._onResize);
    if (global.document) global.document.removeEventListener('visibilitychange', this._onVis);
    if (this.rmMql && this.rmMql.removeEventListener) {
      try { this.rmMql.removeEventListener('change', this._onRmChange); } catch (e) {}
    }
    this.rmMql = null;
    if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this.canvas = null;
    this.ctx = null;
    this.scene = null;
    this.prevScene = null;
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
    triggerEvent: function (name) { if (inst) inst.triggerEvent(name); },
    getState: function () { return inst ? inst.getState() : null; },
    unmount: function () { if (inst) { inst.unmount(); inst = null; } },
    get instance() { return inst; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
