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
    this.intensity = (opts.intensity === 'subtle' || opts.intensity === 'normal')
      ? opts.intensity
      : (saved.intensity === 'subtle' ? 'subtle' : 'normal');
    this.showControls = opts.controls !== false;
    this.pillPosition = opts.pillPosition || 'top-right';
    this.persist = persist;
    this.decor = opts.decor !== false;
    this.trees = opts.trees === true;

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
      activity: 0,
      idleSeconds: 0,
      showDecor: this.decor,
      showTrees: this.trees,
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
    this._onMouseDown = this._handleMouseDown.bind(this);
    this._onMouseUp = this._handleMouseUp.bind(this);

    // 光标柔光 / 点击星屑迸发 / 长按聚力 / UI 区域挖空缓存
    this._bursts = [];
    this._uiRects = null;
    this._uiRectMs = 0;
    this._hoverMs = 0;
    this._holdDown = null;
    this._transition = null;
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
    cur.intensity = this.intensity;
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
    s.opacity = this.enabled ? (this.intensity === 'subtle' ? '0.56' : '1') : '0';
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
    this.state.onFurin = function () {
      if (self.audio) self.audio.playFurin();
    };
    this.state.onBird = function () {
      if (self.audio) self.audio.playBird();
    };
    this.state.onSnowStep = function () {
      if (self.audio) self.audio.playSnowStep();
    };
    this.state.calendar = art.getCalendarEvent ? art.getCalendarEvent() : { isChristmas: false, isNewYear: false, isFullMoon: false, isLateNight: false };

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
        intensity: this.intensity,
        theme: this.state.theme,
        position: this.pillPosition,
        persist: this.persist,
        onSeason: function (nextSeason) { self.setSeason(nextSeason); },
        onToggle: function (nextEnabled) { self.setEnabled(nextEnabled); },
        onAudio: function (nextAudio) { self.setAudioEnabled(nextAudio); },
        onIntensity: function (nextInt) { self.setIntensity(nextInt); },
        onTimeToggle: function (wantNight) { self.setTimeOfDay(wantNight ? 'night' : 'realtime'); }
      });
    }

    global.addEventListener('resize', this._onResize, { passive: true });
    global.document.addEventListener('visibilitychange', this._onVis);
    global.document.addEventListener('input', this._onInput, true);
    global.document.addEventListener('keydown', this._onKeyDown, true);
    global.document.addEventListener('click', this._onClick, { passive: true });
    global.document.addEventListener('mousemove', this._onMouseMove, { passive: true });
    global.document.addEventListener('mousedown', this._onMouseDown, { passive: true });
    global.document.addEventListener('mouseup', this._onMouseUp, { passive: true });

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
    this.state.activity = Math.min(1, (this.state.activity || 0) + 0.22);
    this.state.idleSeconds = 0;
    this.triggerTyping(xNorm);
  };

  Engine.prototype._handleKeyDown = function (ev) {
    this._uiRectMs = 0;
    if (!this.enabled || this.state.reducedMotion || !this.scene || !ev) return;
    if (ev.key !== 'Enter' || ev.shiftKey || ev.ctrlKey || ev.altKey || ev.metaKey || ev.isComposing) return;
    var el = resolveEventTarget(ev);
    if (!isEditableComposerTarget(el) || !this._isInComposer(el)) return;
    var txt = typeof el.value === 'string' ? el.value : (el.textContent || '');
    if (!txt || !txt.trim()) return;
    this.triggerSend();
  };

  Engine.prototype._handleMouseDown = function (ev) {
    this._uiRectMs = 0;
    if (!this.enabled || this.state.reducedMotion || !this.scene || !ev || ev.button !== 0) return;
    var el = resolveEventTarget(ev);
    if (isInteractiveUiElement(el)) { this._holdDown = null; return; }
    this._holdDown = {
      x: ev.clientX,
      y: ev.clientY,
      t: global.performance ? global.performance.now() : Date.now()
    };
  };

  Engine.prototype._handleMouseUp = function (ev) {
    this._uiRectMs = 0;
    if (!this._holdDown || !ev) return;
    var hd = this._holdDown;
    this._holdDown = null;
    if (!this.enabled || this.state.reducedMotion || !this.scene) return;
    var now = global.performance ? global.performance.now() : Date.now();
    if (now - hd.t >= 550 && Math.hypot(ev.clientX - hd.x, ev.clientY - hd.y) <= 14) {
      this.triggerHoldBurst(ev.clientX, ev.clientY);
    }
  };

  Engine.prototype._handleClick = function (ev) {
    this._uiRectMs = 0;
    this.state.idleSeconds = 0;
    if (!this.enabled || this.state.reducedMotion || !this.scene || !ev) return;
    var el = resolveEventTarget(ev);
    if (isInteractiveUiElement(el)) return;
    if (typeof ev.clientX === 'number' && typeof ev.clientY === 'number') {
      this.triggerClick(ev.clientX, ev.clientY);
      this._spawnBurst(ev.clientX, ev.clientY);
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

    var comp = this.state.layout && this.state.layout.composer;
    var spd = Math.hypot(vx, vy);
    // 仅在鼠标快速划过输入框顶边积存区时轻拂落叶/花瓣/积雪（绝不产生鼠标粒子拖尾）
    if (comp && Math.abs(y - comp.top) <= 24 && x >= comp.left && x <= comp.right) {
      if (spd >= 220 && now - this._lastBrushMs >= 90) {
        this._lastBrushMs = now;
        this.triggerEdgeBrush(x, y, vx, vy);
      }
      return;
    }

    // 悬停唤醒：光标在内容区游走、靠近底部小动物时低频“惊动”一次（2.4s 冷却）
    if (now - this._hoverMs > 2400 && y > this.state.height * 0.42) {
      var overUiH = comp && x >= comp.left - 24 && x <= comp.right + 24 && y >= comp.top - 24 && y <= comp.bottom + 24;
      if (!overUiH && spd > 20 && spd < 1000) {
        this._hoverMs = now;
        if (this.scene && typeof this.scene.triggerEvent === 'function') this.scene.triggerEvent('hover');
      }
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
    this.state.idleSeconds = (this.state.idleSeconds || 0) + dt;
    this.state.activity = Math.max(0, (this.state.activity || 0) - dt * 0.16);
    if (this._transition) {
      this._transition.t += dt;
      if (this._transition.t >= this._transition.max) this._transition = null;
    }
    if (this.dayNight) {
      this.state.dayNight = this.dayNight.update(dt, this.state.reducedMotion);
    }

    // 衰减鼠标速度向量
    this.state.mouse.vx *= Math.pow(0.08, dt);
    this.state.mouse.vy *= Math.pow(0.08, dt);

    // 点击星屑迸发：物理更新（重力 + 阻尼），生命结束即回收
    if (this._bursts.length) {
      var bs = this._bursts;
      for (var bi = bs.length - 1; bi >= 0; bi--) {
        var bp = bs[bi];
        bp.life += dt;
        bp.vy += 120 * dt;
        bp.x += bp.vx * dt;
        bp.y += bp.vy * dt;
        bp.vx *= Math.pow(0.6, dt);
        if (bp.life >= bp.max) bs.splice(bi, 1);
      }
    }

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
      this._drawTimeAmbience(ctx);
      this.scene.renderFront(ctx, this.state);
      this._drawCornerAccents(ctx);
      ctx.restore();
    }

    // 灵动层：光标柔光 + 点击星屑 + 四季诗意转场幕（在场景之上）
    this._drawAura(ctx);
    this._drawBursts(ctx);
    this._drawSeasonTransition(ctx);
    // 仅对浮起菜单/下拉弹层/对话框做圆角挖空，绝不影响输入框本身的积雪与花瓣效果
    this._maskUi(ctx);

    if (clipped) ctx.restore();
  };

  Engine.prototype._seasonRGB = function () {
    switch (this.resolvedSeason()) {
      case 'spring': return [255, 183, 206];
      case 'summer': return [150, 224, 255];
      case 'autumn': return [255, 196, 120];
      default: return [200, 226, 255];
    }
  };

  Engine.prototype._spawnBurst = function (x, y) {
    if (!this.enabled || this.state.reducedMotion) return;
    var c = this._seasonRGB();
    var n = 9 + Math.floor(Math.random() * 4);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 36 + Math.random() * 96;
      this._bursts.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 26,
        life: 0, max: 0.5 + Math.random() * 0.6,
        r: 1.2 + Math.random() * 2.4, c: c, tw: Math.random() * 6
      });
    }
    if (this._bursts.length > 200) this._bursts.splice(0, this._bursts.length - 200);
  };

  function hasOpaqueBackground(cs) {
    if (!cs || !cs.backgroundColor) return false;
    var bg = String(cs.backgroundColor).trim();
    if (!bg || bg === 'transparent') return false;
    var m = bg.match(/rgba?\s*\(\s*[\d.]+\s*[,\s]\s*[\d.]+\s*[,\s]\s*[\d.]+(?:\s*[,/]\s*([\d.]+))?\s*\)/i);
    if (!m) return false;
    var a = m[1] !== undefined ? parseFloat(m[1]) : 1;
    return isFinite(a) && a >= 0.65;
  }

  Engine.prototype._collectUiRects = function () {
    var now = global.performance ? global.performance.now() : Date.now();
    if (this._uiRects && now - this._uiRectMs < 120) return this._uiRects;
    this._uiRectMs = now;
    var list = [];
    var doc = global.document;
    var comp = this.state.layout && this.state.layout.composer;
    var gcs = typeof global.getComputedStyle === 'function' ? global.getComputedStyle : null;
    if (doc && doc.body) {
      var POPUP_ROLES = { menu: 1, listbox: 1, dialog: 1, alertdialog: 1, tooltip: 1 };
      var POPUP_CLS = /(?:^|[\s_-])(popover|dropdown|context-?menu|select-?content|menu-?panel|popup-?menu|floating-?menu)(?:$|[\s_-])/i;
      var queue = [doc.body];
      var visited = 0;
      while (queue.length && visited < 1400 && list.length < 16) {
        var node = queue.shift();
        if (!node || (node.nodeType !== undefined && node.nodeType !== 1)) continue;
        visited++;
        var tag = (node.tagName || '').toUpperCase();
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CANVAS' || tag === 'SVG' || tag === 'NOSCRIPT') continue;
        if (node.getAttribute && node.getAttribute('data-dsf-ui') === '1') continue;

        var isPopup = false;
        var role = node.getAttribute ? (node.getAttribute('role') || '').toLowerCase() : '';
        if (POPUP_ROLES[role]) isPopup = true;
        else if (node.getAttribute && (
          node.getAttribute('aria-modal') === 'true' ||
          node.hasAttribute && (node.hasAttribute('data-radix-popper-content-wrapper') || node.hasAttribute('data-floating-ui-portal') || node.hasAttribute('data-popover') || node.hasAttribute('data-dropdown'))
        )) isPopup = true;
        else if (typeof node.className === 'string' && POPUP_CLS.test(node.className)) isPopup = true;

        var cs = gcs ? gcs(node) : null;
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.05)) continue;

        var r = node.getBoundingClientRect ? node.getBoundingClientRect() : null;
        if (r && r.width >= 48 && r.height >= 28 && r.width <= this.state.width * 0.92 && r.height <= this.state.height * 0.92) {
          // 排除输入框本体，确保绝不影响输入框积雪/花瓣效果
          var isSameAsComposer = comp && Math.abs(r.left - comp.left) < 12 && Math.abs(r.right - comp.right) < 12 && Math.abs(r.top - comp.top) < 12 && Math.abs(r.bottom - comp.bottom) < 12;
          if (!isSameAsComposer) {
            if (!isPopup && cs) {
              var pos = cs.position;
              if ((pos === 'fixed' || pos === 'absolute') && r.width >= 80 && r.width <= 560 && r.height >= 44 && r.height <= 520) {
                var zVal = parseInt(cs.zIndex, 10);
                var hasShadow = !!(cs.boxShadow && cs.boxShadow !== 'none');
                if (hasOpaqueBackground(cs) && (hasShadow || (isFinite(zVal) && zVal >= 10))) {
                  var nearComp = comp && r.bottom >= comp.top - 12 && r.top <= comp.bottom + 12 && r.right >= comp.left - 24 && r.left <= comp.right + 24;
                  if (nearComp || (isFinite(zVal) && zVal >= 30)) isPopup = true;
                }
              }
            }
            if (isPopup) {
              var rad = 12;
              if (cs && cs.borderRadius) {
                var pr = parseFloat(cs.borderRadius);
                if (isFinite(pr) && pr >= 0) rad = Math.min(20, Math.max(4, pr));
              }
              list.push({ l: r.left - 2, t: r.top - 2, r: r.right + 2, b: r.bottom + 2, rad: rad });
              continue; // 已挖空整张浮层卡片，无需再深入其子节点
            }
          }
        }

        if (node.shadowRoot && node.shadowRoot.children) {
          for (var sIdx = 0; sIdx < node.shadowRoot.children.length; sIdx++) queue.push(node.shadowRoot.children[sIdx]);
        }
        if (node.children) {
          for (var cIdx = 0; cIdx < node.children.length; cIdx++) queue.push(node.children[cIdx]);
        }
      }
    }
    this._uiRects = list;
    return list;
  };

  Engine.prototype._roundRectPath = function (ctx, x, y, w, h, r) {
    if (typeof ctx.arcTo !== 'function') {
      ctx.beginPath();
      if (typeof ctx.rect === 'function') ctx.rect(x, y, w, h); else { ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); }
      return;
    }
    var rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  };

  Engine.prototype._drawAura = function (ctx) {
    var m = this.state.mouse;
    if (!m.active || this.state.reducedMotion) return;
    var stg = this.state.layout && this.state.layout.stage;
    if (!stg || m.x < stg.left || m.x > stg.left + stg.width || m.y < stg.top || m.y > stg.top + stg.height) return;
    var comp = this.state.layout && this.state.layout.composer;
    if (comp && m.x >= comp.left - 20 && m.x <= comp.right + 20 && m.y >= comp.top - 20 && m.y <= comp.bottom + 20) return;
    var c = this._seasonRGB();
    var rad = 130 + 18 * Math.sin(this.state.time * 1.6);
    var g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, rad);
    g.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.10)');
    g.addColorStop(0.5, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.035)');
    g.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(m.x, m.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  Engine.prototype._drawSeasonTransition = function (ctx) {
    var tr = this._transition;
    if (!tr || this.state.reducedMotion) return;
    var s = this.state.layout && this.state.layout.stage;
    if (!s) return;
    var p = Math.min(1, Math.max(0, tr.t / tr.max));
    var envA = Math.sin(p * Math.PI);
    if (envA <= 0.01) return;
    var sweepX = s.left - 120 + (s.width + 240) * p;
    var cols = {
      spring: '255,196,222',
      summer: '156,228,248',
      autumn: '252,190,124',
      winter: '204,230,255'
    };
    var col = cols[tr.season] || cols.winter;
    ctx.save();
    // 柔和光幕扫过屏幕
    var bandW = Math.min(260, s.width * 0.28);
    var g = ctx.createLinearGradient(sweepX - bandW, 0, sweepX + bandW, 0);
    g.addColorStop(0, 'rgba(' + col + ',0)');
    g.addColorStop(0.5, 'rgba(' + col + ',' + (0.16 * envA) + ')');
    g.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(s.left, s.top, s.width, s.height);
    // 随光幕掠过的季节象征微粒
    var pts = tr.pts;
    ctx.globalAlpha = envA * 0.85;
    for (var i = 0; i < pts.length; i++) {
      var pt = pts[i];
      var px = sweepX + pt.ox * bandW * 0.85;
      var py = s.top + pt.yf * s.height + Math.sin(p * 6 + pt.ph) * 18;
      if (px < s.left - 20 || px > s.right + 20) continue;
      ctx.fillStyle = 'rgba(' + col + ',0.85)';
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p * 5 + pt.ph);
      if (tr.season === 'winter') {
        ctx.beginPath(); ctx.arc(0, 0, pt.r, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath(); ctx.ellipse(0, 0, pt.r * 1.6, pt.r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  };

  Engine.prototype._drawBursts = function (ctx) {
    if (!this._bursts.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this._bursts.length; i++) {
      var p = this._bursts[i];
      var t = p.life / p.max;
      var al = Math.max(0, 1 - t);
      var c = p.c;
      var tw = 0.6 + 0.4 * Math.sin(this.state.time * 10 + p.tw);
      ctx.globalAlpha = al * tw;
      var r = p.r * (1 - t * 0.5);
      ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',1)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r);
      ctx.quadraticCurveTo(p.x, p.y, p.x + r * 0.85, p.y);
      ctx.quadraticCurveTo(p.x, p.y, p.x, p.y + r);
      ctx.quadraticCurveTo(p.x, p.y, p.x - r * 0.85, p.y);
      ctx.quadraticCurveTo(p.x, p.y, p.x, p.y - r);
      ctx.fill();
    }
    ctx.restore();
  };


  Engine.prototype._maskUi = function (ctx) {
    var list = this._collectUiRects();
    if (!list.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    // 仅对浮起菜单/下拉弹层/对话框完全挖空，输入框本身保持完整积雪与花瓣氛围
    ctx.fillStyle = '#000';
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var w = r.r - r.l, h = r.b - r.t;
      if (w <= 0 || h <= 0) continue;
      this._roundRectPath(ctx, r.l, r.t, w, h, r.rad || 12);
      ctx.fill();
    }
    ctx.restore();
  };


  Engine.prototype._spawnSendBurst = function () {
    var comp = this.state.layout && this.state.layout.composer;
    if (!comp || this.state.reducedMotion) return;
    var c = this._seasonRGB();
    var y = comp.top - 2;
    for (var i = 0; i < 16; i++) {
      this._bursts.push({
        x: comp.left + Math.random() * comp.width, y: y,
        vx: (Math.random() - 0.5) * 90, vy: -60 - Math.random() * 120,
        life: 0, max: 0.8 + Math.random() * 0.7, r: 1.4 + Math.random() * 2.6, c: c, tw: Math.random() * 6
      });
    }
    if (this._bursts.length > 240) this._bursts.splice(0, this._bursts.length - 240);
  };

  Engine.prototype._drawTimeAmbience = function (ctx) {
    if (this.state.reducedMotion) return;
    var s = this.state.layout && this.state.layout.stage;
    var dn = this.state.dayNight;
    if (!s || !dn) return;
    var season = this.resolvedSeason();
    var dusk = dn.duskness || 0, night = dn.nightness || 0;
    var day = (dn.daylight != null ? dn.daylight : 0.7);
    if (night > 0.02) {
      ctx.save();
      var g = ctx.createLinearGradient(s.left, s.top, s.left, s.bottom);
      g.addColorStop(0, 'rgba(18,26,54,' + (0.10 * night) + ')');
      g.addColorStop(1, 'rgba(10,14,30,' + (0.035 * night) + ')');
      ctx.fillStyle = g; ctx.fillRect(s.left, s.top, s.width, s.height);
      if (season === 'winter') {
        ctx.globalCompositeOperation = 'lighter';
        var ag = ctx.createLinearGradient(s.left, s.top, s.right, s.top + s.height * 0.34);
        ag.addColorStop(0, 'rgba(120,255,214,0)');
        ag.addColorStop(0.5, 'rgba(120,240,220,' + (0.075 * night) + ')');
        ag.addColorStop(1, 'rgba(150,180,255,0)');
        ctx.fillStyle = ag; ctx.fillRect(s.left, s.top, s.width, s.height * 0.36);
      }
      ctx.restore();
    }
    if (dusk > 0.05) {
      ctx.save();
      var a = (season === 'autumn' ? 0.10 : 0.06) * dusk;
      var dg = ctx.createLinearGradient(s.left, s.bottom, s.left, s.top + s.height * 0.5);
      dg.addColorStop(0, 'rgba(255,168,104,' + a + ')');
      dg.addColorStop(1, 'rgba(255,168,104,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = dg; ctx.fillRect(s.left, s.top + s.height * 0.5, s.width, s.height * 0.5);
      ctx.restore();
    }
    var ph = dn.phase != null ? dn.phase : 0.5;
    if (day > 0.15 && dusk < 0.42 && night < 0.3 && ph > 0.08 && ph < 0.38) {
      var mc = season === 'spring' ? '255,220,232' : season === 'summer' ? '210,240,250' : season === 'autumn' ? '255,226,190' : '205,230,255';
      var mg = ctx.createLinearGradient(s.left, s.bottom, s.left, s.top + s.height * 0.55);
      mg.addColorStop(0, 'rgba(' + mc + ',0.10)');
      mg.addColorStop(1, 'rgba(' + mc + ',0)');
      ctx.save(); ctx.fillStyle = mg; ctx.fillRect(s.left, s.top + s.height * 0.55, s.width, s.height * 0.45); ctx.restore();
    }
  };

  Engine.prototype._drawCornerAccents = function (ctx) {
    if (this.state.reducedMotion) return;
    var s = this.state.layout && this.state.layout.stage;
    if (!s) return;
    var c = this._seasonRGB();
    var t = this.state.time;
    var corners = [[s.left + 30, s.top + 30, 1], [s.left + s.width - 30, s.top + 30, -1]];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 2; i++) {
      var cx = corners[i][0], cy = corners[i][1], dir = corners[i][2];
      var sway = Math.sin(t * 0.6 + i * 1.7) * 4;
      var rad = 72;
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.06)');
      g.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
      for (var k = 0; k < 3; k++) {
        var px = cx + dir * (10 + k * 9) + sway * 0.3;
        var py = cy + 8 + k * 7;
        ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.22 - k * 0.05) + ')';
        ctx.beginPath(); ctx.arc(px, py, 2.2 - k * 0.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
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
      if (this.prevScene && !this.state.reducedMotion) {
        var pts = [];
        for (var ti = 0; ti < 18; ti++) {
          pts.push({ ox: (Math.random() - 0.5) * 1.6, yf: 0.08 + Math.random() * 0.84, r: 2.4 + Math.random() * 2.8, ph: Math.random() * 6.28 });
        }
        this._transition = { season: nextResolved, t: 0, max: 0.85, pts: pts };
      }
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
    this.canvas.style.opacity = this.enabled ? (this.intensity === 'subtle' ? '0.56' : '1') : '0';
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

  Engine.prototype.setIntensity = function (mode) {
    this.intensity = mode === 'subtle' ? 'subtle' : 'normal';
    this._save();
    if (this.pill) this.pill.update({ intensity: this.intensity });
    if (this.canvas && this.enabled) {
      this.canvas.style.opacity = this.intensity === 'subtle' ? '0.56' : '1';
    }
    return this.intensity;
  };

  Engine.prototype.setDecor = function (b) {
    this.decor = !!b;
    this.state.showDecor = this.decor;
    if (this.canvas) this._render();
    return this.decor;
  };

  Engine.prototype.setTrees = function (b) {
    this.trees = !!b;
    this.state.showTrees = this.trees;
    if (this.canvas) this._render();
    return this.trees;
  };

  Engine.prototype.triggerTyping = function (xNorm) {
    this.state.idleSeconds = 0;
    this.state.activity = Math.min(1, (this.state.activity || 0) + 0.22);
    if (this.enabled && this.scene && typeof this.scene.onTyping === 'function') {
      var v = (typeof xNorm === 'number' && isFinite(xNorm)) ? xNorm : 0.5;
      this.scene.onTyping(v);
    }
  };

  Engine.prototype.triggerSend = function () {
    this.state.idleSeconds = 0;
    this.state.activity = Math.min(1, (this.state.activity || 0) + 0.45);
    if (this.enabled && this.scene && typeof this.scene.onSend === 'function') {
      this.scene.onSend();
      this._spawnSendBurst();
    }
  };

  Engine.prototype.triggerClick = function (x, y) {
    this.state.idleSeconds = 0;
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

  Engine.prototype.triggerHoldBurst = function (x, y) {
    if (this.enabled && this.scene && typeof this.scene.onHoldBurst === 'function' && isFinite(x) && isFinite(y)) {
      this._spawnBurst(x, y);
      return !!this.scene.onHoldBurst(x, y);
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
      intensity: this.intensity,
      decor: this.decor,
      trees: this.trees,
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
      global.document.removeEventListener('mousedown', this._onMouseDown);
      global.document.removeEventListener('mouseup', this._onMouseUp);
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
    this.state.onFurin = null;
    this.state.onBird = null;
    this.state.onSnowStep = null;
    this._holdDown = null;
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
    setIntensity: function (m) { return inst ? inst.setIntensity(m) : 'normal'; },
    setDecor: function (b) { return inst ? inst.setDecor(b) : false; },
    setTrees: function (b) { return inst ? inst.setTrees(b) : false; },
    triggerTyping: function (xNorm) { if (inst) inst.triggerTyping(xNorm); },
    triggerSend: function () { if (inst) inst.triggerSend(); },
    triggerClick: function (x, y) { return inst ? inst.triggerClick(x, y) : false; },
    triggerEdgeBrush: function (x, y, vx, vy) { return inst ? inst.triggerEdgeBrush(x, y, vx, vy) : false; },
    triggerHoldBurst: function (x, y) { return inst ? inst.triggerHoldBurst(x, y) : false; },
    triggerEvent: function (name) { if (inst) inst.triggerEvent(name); },
    getState: function () { return inst ? inst.getState() : null; },
    unmount: function () { if (inst) { inst.unmount(); inst = null; } },
    get instance() { return inst; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
