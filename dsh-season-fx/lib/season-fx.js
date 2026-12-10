/*!
 * dsh-season-fx  ·  四季氛围特效引擎
 * ---------------------------------------------------------------------------
 * 纯原生 JS / Canvas 2D，无依赖，无构建。作为一个自包含的全局 SeasonFX 使用：
 *
 *   <script src="season-fx.js"></script>
 *   <script>SeasonFX.mount({ season: 'auto' });</script>
 *
 * 特性：
 *  - 春：飘落的樱花瓣 + 嫩绿叶片 + 蝴蝶穿梭 + 燕子掠过
 *  - 夏：阳光光斑 + 偶发阵雨(乌云/雨丝) + 青蛙起跳 + 萤火虫 + 蜻蜓
 *  - 秋：被强阵风吹动的黄/红枫叶翻滚 + 风痕 + 大雁排成「人」字飞过 + 薄雾
 *  - 冬：多层雪花飘落 + 会轻微晃动的雪人 + 极光 + 流星 + 夜色星点
 *  - 额外：随一天时段变化的天空色调、夜里的星星与月亮、可隐藏的悬浮控制胶囊、
 *          季节切换、localStorage 记忆、尊重 prefers-reduced-motion、页面隐藏自动暂停。
 *
 * 设计原则：唯美动漫感 —— 柔和粉彩、低饱和、发光柔化、留白，不动 UI 可读性。
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'dsh-season-fx:v1';
  var SEASONS = ['spring', 'summer', 'autumn', 'winter'];
  var SEASON_META = {
    spring: { name: '春', full: '春日 · 樱与蝶', accent: '#ff9ec4', ink: '#b45a86' },
    summer: { name: '夏', full: '夏日 · 雨与萤', accent: '#4fc3a1', ink: '#2f7d68' },
    autumn: { name: '秋', full: '秋日 · 风与叶', accent: '#f0a23c', ink: '#a4601a' },
    winter: { name: '冬', full: '冬日 · 雪与静', accent: '#7cc2e8', ink: '#3b6f92' }
  };

  // ---- 小工具 -------------------------------------------------------------
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function seasonFromMonth() {
    var m = new Date().getMonth(); // 0..11
    if (m >= 2 && m <= 4) return 'spring';
    if (m >= 5 && m <= 7) return 'summer';
    if (m >= 8 && m <= 10) return 'autumn';
    return 'winter';
  }

  function loadPrefs() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      var o = JSON.parse(raw);
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { return {}; }
  }
  function savePrefs(p) {
    try { global.localStorage && global.localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch (e) {}
  }

  // =========================================================================
  //  粒子：雪花 / 花瓣 / 叶片 / 雨丝 / 萤火 / 星点 —— 统一用一个轻量数组承载
  // =========================================================================
  function makePetal(W, H, season, scatter) {
    var palette = season === 'spring'
      ? ['#ffc4d6', '#ffd6e6', '#ffb3cc', '#f9d8e8', '#ffe3ef']
      : ['#f2b544', '#e8862f', '#d94f3d', '#f4c95d', '#c9772f', '#e5a13c'];
    return {
      x: rand(-W * 0.1, W * 1.1),
      y: scatter ? rand(0, H) : rand(-H * 0.4, -10),
      z: rand(0.5, 1.5),            // 深度(大小/速度倍率)
      r: rand(4, 11),
      rot: rand(0, Math.PI * 2),
      vr: rand(-1.4, 1.4),
      sway: rand(0.6, 1.9),
      swayPhase: rand(0, Math.PI * 2),
      swaySpeed: rand(0.6, 1.6),
      vy: rand(0.35, 0.9),
      vx: rand(-0.25, 0.4),
      color: pick(palette),
      alpha: rand(0.62, 0.95),
      shape: season === 'spring' ? (Math.random() < 0.5 ? 'petal' : 'leaf') : 'leaf'
    };
  }

  function makeSnow(W, H, scatter) {
    return {
      x: rand(-W * 0.05, W * 1.05),
      y: scatter ? rand(0, H) : rand(-H * 0.5, -10),
      z: rand(0.4, 1.6),
      r: rand(1.2, 4.6),
      vy: rand(0.5, 1.7),
      vx: rand(-0.35, 0.35),
      sway: rand(0.4, 1.6),
      swayPhase: rand(0, Math.PI * 2),
      swaySpeed: rand(0.5, 1.5),
      alpha: rand(0.5, 0.95),
      twinkle: Math.random() < 0.25,
      twPhase: rand(0, Math.PI * 2)
    };
  }

  // =========================================================================
  //  主体
  // =========================================================================
  function createEngine(options) {
    options = options || {};
    var host = options.mount || document.body;
    var storageKey = options.storageKey || STORAGE_KEY;
    var reduced = false;
    try { reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

    var prefs = loadPrefs();
    var state = {
      canvas: null, ctx: null,
      W: 0, H: 0, dpr: 1,
      season: (options.season && options.season !== 'auto') ? options.season : (prefs.season && prefs.season !== 'auto' ? prefs.season : seasonFromMonth()),
      auto: (function () {
        var explicit = options.season && options.season !== 'auto';
        if (explicit) return false;
        if (prefs.auto !== undefined) return prefs.auto !== false;
        if (prefs.season && prefs.season !== 'auto') return false;
        return true;
      })(),
      enabled: prefs.enabled !== false,
      running: false,
      raf: 0,
      last: 0,
      time: 0,
      petals: [], snow: [], rain: [], fireflies: [], stars: [],
      butterflies: [], swallows: [], frogs: [], geese: [], dragonflies: [],
      // 天气/周期
      rainIntensity: 0, rainCycle: rand(0, 1), rainState: 'clear',
      gust: 0, gustTimer: 0,
      spawnT: { petal: 0, snow: 0, firefly: 0 },
      moon: { x: 0, y: 0, r: 0 },
      auroraPhase: 0,
      shootingStar: null, shootingCD: rand(6, 14),
      snowman: null,
      pill: null, pillHiddenBtn: null, pillPanel: null,
      hideTimer: 0
    };

    function prevAutoDefault() { return prefs.auto !== false; }

    // ---- 尺寸 -----------------------------------------------------------
    function resize() {
      var w = global.innerWidth || document.documentElement.clientWidth || 800;
      var h = global.innerHeight || document.documentElement.clientHeight || 600;
      state.dpr = clamp(global.devicePixelRatio || 1, 1, 2);
      state.W = w; state.H = h;
      var c = state.canvas;
      c.width = Math.round(w * state.dpr);
      c.height = Math.round(h * state.dpr);
      c.style.width = w + 'px';
      c.style.height = h + 'px';
      state.ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      // 重算常驻对象
      buildStars();
      state.moon = { x: w * 0.82, y: h * 0.18, r: Math.min(w, h) * 0.055 };
      state.snowman = null; // 重新按新尺寸绘制
    }

    function buildStars() {
      var n = Math.round((state.W * state.H) / 24000);
      n = clamp(n, 20, 140);
      state.stars = [];
      for (var i = 0; i < n; i++) {
        state.stars.push({
          x: Math.random() * state.W,
          y: Math.random() * state.H * 0.75,
          r: rand(0.4, 1.5),
          tw: rand(1.4, 4),
          ph: rand(0, Math.PI * 2)
        });
      }
      // 月亮高斯光晕 precompute 略
    }

    // ---- 时段色调 -------------------------------------------------------
    // 返回 { sky:[r,g,b], warm:0..1, night:0..1 } 供整体氛围着色
    function timeOfDay() {
      var h = new Date().getHours() + new Date().getMinutes() / 60;
      // 0-5 深夜, 5-8 黎明, 8-16 白天, 16-19 黄昏, 19-24 夜
      var night = 0, warm = 0;
      if (h < 5) night = 1;
      else if (h < 8) { night = lerp(1, 0, (h - 5) / 3); warm = 0.35; }
      else if (h < 16) { night = 0; warm = 0; }
      else if (h < 19) { night = lerp(0, 0.85, (h - 16) / 3); warm = 0.7; }
      else { night = 1; warm = 0.15; }
      return { night: night, warm: warm };
    }

    // =====================================================================
    //  生成器
    // =====================================================================
    function spawnPetals(n, scatter) {
      var cap = reduced ? Math.round(n * 0.4) : n;
      for (var i = 0; i < cap; i++) state.petals.push(makePetal(state.W, state.H, state.season, scatter));
    }
    function spawnSnow(n, scatter) {
      var cap = reduced ? Math.round(n * 0.5) : n;
      for (var i = 0; i < cap; i++) state.snow.push(makeSnow(state.W, state.H, scatter));
    }
    function spawnFireflies(n) {
      for (var i = 0; i < n; i++) {
        state.fireflies.push({
          x: rand(0, state.W), y: rand(state.H * 0.3, state.H * 0.95),
          r: rand(1.2, 2.6), ph: rand(0, Math.PI * 2), sp: rand(0.3, 0.8),
          vx: rand(-0.15, 0.15), vy: rand(-0.12, 0.12), hue: rand(45, 70)
        });
      }
    }
    function spawnButterfly() {
      state.butterflies.push({
        x: rand(-20, state.W), y: rand(state.H * 0.2, state.H * 0.8),
        vx: rand(0.5, 1.4) * (Math.random() < 0.5 ? 1 : -1),
        vy: rand(-0.4, 0.4),
        size: rand(9, 15), flap: rand(0, Math.PI * 2), flapSpeed: rand(8, 14),
        color: pick(['#ff9ec4', '#ffd166', '#a0e0ff', '#c9a7ff', '#ffb38a']),
        life: rand(400, 900), age: 0, wob: rand(0.5, 1.4), wobPh: rand(0, 6.28)
      });
    }
    function spawnSwallow() {
      var n = randInt(2, 4);
      var baseY = rand(state.H * 0.12, state.H * 0.45);
      var dir = Math.random() < 0.5 ? 1 : -1;
      var baseX = dir > 0 ? -40 : state.W + 40;
      for (var i = 0; i < n; i++) {
        state.swallows.push({
          x: baseX - dir * i * rand(26, 46),
          y: baseY + i * rand(-10, 14) + rand(-6, 6),
          vx: dir * rand(2.0, 3.2),
          vy: rand(-0.3, 0.3),
          size: rand(7, 11),
          flap: rand(0, 6.28), flapSpeed: rand(10, 16)
        });
      }
    }
    function spawnFrog() {
      state.frogs.push({
        x: rand(-30, state.W * 0.2) * (Math.random() < 0.5 ? 1 : -1) + (Math.random() < 0.5 ? -20 : state.W + 20),
        y: state.H - rand(28, 70),
        vx: 0, vy: 0, jumping: false, jumpT: rand(0.4, 1),
        dir: Math.random() < 0.5 ? 1 : -1,
        size: rand(9, 15), gap: rand(1.4, 3.6), gapT: 0
      });
    }
    function spawnDragonfly() {
      state.dragonflies.push({
        x: rand(0, state.W), y: rand(state.H * 0.25, state.H * 0.7),
        vx: rand(-1.6, 1.6), vy: rand(-0.3, 0.3),
        size: rand(8, 12), flap: rand(0, 6.28), hover: rand(0, 6.28)
      });
    }
    function spawnGeese() {
      var n = randInt(5, 9), dir = Math.random() < 0.5 ? 1 : -1;
      var baseY = rand(state.H * 0.1, state.H * 0.3);
      var baseX = dir > 0 ? -60 : state.W + 60;
      var size = rand(9, 13);
      for (var i = 0; i < n; i++) {
        // 「人」字：偶数在两侧展开
        var row = Math.ceil(i / 2);
        var side = i === 0 ? 0 : (i % 2 === 0 ? -1 : 1);
        state.geese.push({
          idx: i, x: baseX - dir * row * size * 1.7, y: baseY + side * row * size * 1.15,
          vx: dir * rand(1.4, 2.4), vy: 0, size: size,
          flap: rand(0, 6.28), flapSpeed: rand(6, 9), dir: dir
        });
      }
    }

    // 初次/切换时铺满整个视口，避免第一帧空场
    function seedInitial() {
      var season = state.season;
      if (season === 'spring') {
        spawnPetals(96, true);
        spawnButterfly(); spawnButterfly(); spawnButterfly();
        state.swallows.length = 0; spawnSwallow();
      } else if (season === 'autumn') {
        spawnPetals(120, true);
        spawnGeese();
      } else if (season === 'winter') {
        spawnSnow(160, true);
      } else if (season === 'summer') {
        spawnFireflies(16);
        spawnDragonfly(); spawnFrog();
      }
      // 燕子/大雁摆到画面内，便于立刻看到
      for (var i = 0; i < state.swallows.length; i++) { state.swallows[i].x = rand(state.W * 0.1, state.W * 0.7); }
      for (var g = 0; g < state.geese.length; g++) { state.geese[g].x = rand(state.W * 0.25, state.W * 0.85); }
      for (var b = 0; b < state.butterflies.length; b++) { state.butterflies[b].x = rand(state.W * 0.1, state.W * 0.9); }
    }

    // =====================================================================
    //  更新（每帧）
    // =====================================================================
    function update(dt) {
      var W = state.W, H = state.H;
      state.time += dt;
      var tod = timeOfDay();
      state.night = tod.night; state.warm = tod.warm;

      // ---- 全局风/阵风（主要作用于秋叶，也轻微影响花瓣/雪） ----
      state.gustTimer -= dt;
      if (state.gustTimer <= 0) {
        state.gustTimer = rand(3.5, 7.5);
        state.gustTarget = rand(0.4, 2.2);
      }
      state.gust = lerp(state.gust, state.gustTarget || 0.6, clamp(dt * 0.8, 0, 1));
      var wind = 0.25 + state.gust * (state.season === 'autumn' ? 1.6 : 0.5);

      // ---- 花瓣 / 落叶 ----
      if (state.petals.length) {
        for (var i = state.petals.length - 1; i >= 0; i--) {
          var p = state.petals[i];
          p.swayPhase += p.swaySpeed * dt;
          p.y += p.vy * p.z * (H / 800) * dt * 60;
          p.x += (p.vx + Math.sin(p.swayPhase) * p.sway + wind * (state.season === 'autumn' ? 1.5 : 0.4)) * dt * 60 * p.z * 0.6;
          p.rot += p.vr * dt;
          if (state.season === 'autumn') {
            // 秋叶在空中翻滚，横向漂移更大
            p.x += wind * 1.6 * dt * 60 * 0.5;
          }
          if (p.y > H + 30 || p.x < -80 || p.x > W + 80) {
            state.petals.splice(i, 1);
          }
        }
      }

      // ---- 雪 ----
      if (state.snow.length) {
        for (var j = state.snow.length - 1; j >= 0; j--) {
          var s = state.snow[j];
          s.swayPhase += s.swaySpeed * dt;
          s.y += s.vy * s.z * (H / 800) * dt * 60;
          s.x += (s.vx + Math.sin(s.swayPhase) * s.sway * 0.6 + wind * 0.3) * dt * 60 * s.z * 0.5;
          if (s.twinkle) s.twPhase += dt * 3;
          if (s.y > H + 12 || s.x < -40 || s.x > W + 40) state.snow.splice(j, 1);
        }
      }

      // ---- 雨（夏） ----
      if (state.rain.length) {
        for (var k = state.rain.length - 1; k >= 0; k--) {
          var r = state.rain[k];
          r.x += r.vx * dt * 60; r.y += r.vy * dt * 60;
          if (r.y > H + 20) state.rain.splice(k, 1);
        }
      }

      // ---- 萤火虫 ----
      for (var f = state.fireflies.length - 1; f >= 0; f--) {
        var ff = state.fireflies[f];
        ff.ph += dt * ff.sp * 2;
        ff.x += (ff.vx + Math.sin(ff.ph) * 0.12) * dt * 60;
        ff.y += (ff.vy + Math.cos(ff.ph * 1.3) * 0.1) * dt * 60;
        if (ff.x < -20) ff.x = W + 20; if (ff.x > W + 20) ff.x = -20;
        if (ff.y < H * 0.2) ff.y = H * 0.95; if (ff.y > H + 20) ff.y = H * 0.25;
      }

      // ---- 蝴蝶 ----
      for (var b = state.butterflies.length - 1; b >= 0; b--) {
        var bf = state.butterflies[b];
        bf.age += dt;
        bf.flap += bf.flapSpeed * dt;
        bf.wobPh += dt * 1.7;
        bf.x += bf.vx * dt * 60; bf.y += (bf.vy + Math.sin(bf.wobPh) * bf.wob * 0.4) * dt * 60;
        if (bf.age > bf.life || bf.x < -60 || bf.x > W + 60) state.butterflies.splice(b, 1);
      }
      // ---- 燕子 ----
      for (var sw = state.swallows.length - 1; sw >= 0; sw--) {
        var s2 = state.swallows[sw];
        s2.flap += s2.flapSpeed * dt;
        s2.x += s2.vx * dt * 60; s2.y += (s2.vy + Math.sin(s2.x * 0.01) * 0.5) * dt * 60;
        if (s2.x < -120 || s2.x > W + 120) state.swallows.splice(sw, 1);
      }
      // ---- 青蛙 ----
      for (var fr = state.frogs.length - 1; fr >= 0; fr--) {
        var fg = state.frogs[fr];
        if (fg.jumping) {
          fg.x += fg.vx * dt * 60; fg.y += fg.vy * dt * 60;
          fg.vy += 0.9 * dt * 60 * 0.35; // 重力
          fg.jumpT -= dt;
          if (fg.jumpT <= 0) { fg.jumping = false; fg.gapT = fg.gap; }
        } else {
          fg.gapT -= dt;
          if (fg.gapT <= 0) {
            fg.jumping = true; fg.jumpT = rand(0.45, 0.8);
            fg.dir = (fg.x < 40 ? 1 : (fg.x > W - 40 ? -1 : (Math.random() < 0.5 ? 1 : -1)));
            fg.vx = fg.dir * rand(1.6, 3.0);
            fg.vy = -rand(4.5, 7.0);
            fg.y = state.H - rand(28, 70);
          }
        }
        if (fg.x < -60 || fg.x > W + 60) state.frogs.splice(fr, 1);
      }
      // ---- 蜻蜓 ----
      for (var d = state.dragonflies.length - 1; d >= 0; d--) {
        var df = state.dragonflies[d];
        df.hover += dt * 2; df.flap += dt * 30;
        df.x += (df.vx + Math.sin(df.hover) * 0.6) * dt * 60;
        df.y += (df.vy + Math.cos(df.hover * 1.4) * 0.4) * dt * 60;
        if (df.x < -60 || df.x > W + 60) state.dragonflies.splice(d, 1);
      }
      // ---- 大雁 ----
      var geeseGone = true;
      for (var g = state.geese.length - 1; g >= 0; g--) {
        var ge = state.geese[g];
        ge.flap += ge.flapSpeed * dt;
        ge.x += ge.vx * dt * 60;
        ge.y += Math.sin(state.time * 1.5 + ge.idx) * 0.25 * dt * 60;
        if (ge.x > -140 && ge.x < W + 140) geeseGone = false;
        if (ge.x < -160 || ge.x > W + 160) state.geese.splice(g, 1);
      }

      // ---- 流星（冬季夜晚） ----
      state.shootingCD -= dt;
      if (!state.shootingStar && state.shootingCD <= 0 && state.night > 0.5) {
        var ang = rand(Math.PI * 0.15, Math.PI * 0.35);
        state.shootingStar = {
          x: rand(W * 0.1, W * 0.8), y: rand(0, H * 0.3),
          vx: Math.cos(ang) * rand(8, 14), vy: Math.sin(ang) * rand(8, 14),
          len: rand(60, 140), life: 1, age: 0
        };
        state.shootingCD = rand(9, 20);
      }
      if (state.shootingStar) {
        var ss = state.shootingStar;
        ss.age += dt; ss.x += ss.vx * dt * 60; ss.y += ss.vy * dt * 60;
        ss.life = 1 - ss.age / 0.9;
        if (ss.life <= 0 || ss.x > W + 100 || ss.y > H) state.shootingStar = null;
      }

      state.auroraPhase += dt * 0.35;

      // ---- 周期生成 ----
      updateSpawners(dt, geeseGone);
    }

    function updateSpawners(dt, geeseGone) {
      var W = state.W, H = state.H;
      if (state.season === 'spring') {
        // 花瓣维持 ~90
        var target = reduced ? 36 : 90;
        state.spawnT.petal -= dt;
        if (state.petals.length < target && state.spawnT.petal <= 0) { spawnPetals(6); state.spawnT.petal = 0.25; }
        // 燕子偶尔
        if (!state._swallowT) state._swallowT = rand(6, 14);
        state._swallowT -= dt;
        if (state._swallowT <= 0) { spawnSwallow(); state._swallowT = rand(14, 26); }
        // 蝴蝶漫步
        if (state.butterflies.length < (reduced ? 1 : 3)) { if (Math.random() < dt * 0.6) spawnButterfly(); }
      } else if (state.season === 'summer') {
        // 雨周期
        updateRain(dt);
        // 萤火虫（傍晚/夜晚更多）
        var wantFlies = Math.round((state.night > 0.4 ? 14 : 6) * (reduced ? 0.3 : 1));
        if (state.fireflies.length < wantFlies) { spawnFireflies(2); }
        // 青蛙
        if (state.rainState === 'rain' && state.frogs.length < 2 && Math.random() < dt * 0.5) spawnFrog();
        // 蜻蜓
        if (state.dragonflies.length < 2 && Math.random() < dt * 0.3) spawnDragonfly();
      } else if (state.season === 'autumn') {
        var tgt2 = reduced ? 40 : 110;
        state.spawnT.petal -= dt;
        if (state.petals.length < tgt2 && state.spawnT.petal <= 0) { spawnPetals(7); state.spawnT.petal = 0.22; }
        // 大雁
        if (state.geese.length === 0 && geeseGone) {
          if (!state._geeseT) state._geeseT = rand(4, 9);
          state._geeseT -= dt;
          if (state._geeseT <= 0) { spawnGeese(); state._geeseT = rand(16, 30); }
        }
      } else if (state.season === 'winter') {
        var tgt3 = reduced ? 60 : 150;
        state.spawnT.snow -= dt;
        if (state.snow.length < tgt3 && state.spawnT.snow <= 0) { spawnSnow(8); state.spawnT.snow = 0.2; }
      }
    }

    function updateRain(dt) {
      state.rainCycle += dt / 1000;
      // 约每 40-70 秒来一场 6-12 秒的阵雨
      if (state.rainState === 'clear') {
        state._clearT = (state._clearT == null ? rand(18, 38) : state._clearT) - dt;
        if (state._clearT <= 0) { state.rainState = 'rain'; state._rainT = rand(6, 12); state._clearT = null; }
      } else {
        state._rainT -= dt;
        if (state._rainT <= 0) { state.rainState = 'clear'; state._clearT = rand(20, 40); }
        // 生成雨滴
        var drops = reduced ? 2 : 6;
        for (var i = 0; i < drops; i++) {
          state.rain.push({
            x: rand(-40, state.W + 40), y: rand(-40, -5),
            vx: rand(0.6, 1.6), vy: rand(9, 15), len: rand(10, 20), alpha: rand(0.25, 0.5)
          });
        }
      }
      state.rainIntensity = lerp(state.rainIntensity, state.rainState === 'rain' ? 1 : 0, clamp(dt * 2, 0, 1));
    }

    // =====================================================================
    //  绘制
    // =====================================================================
    function drawBackground(ctx, W, H) {
      var night = state.night || 0, warm = state.warm || 0;
      // 夜色顶部渐暗；黄昏一层暖橙；极光仅在冬季夜晚
      if (night > 0.02) {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, 'rgba(20,28,58,' + (0.30 * night) + ')');
        g.addColorStop(0.5, 'rgba(30,40,72,' + (0.10 * night) + ')');
        g.addColorStop(1, 'rgba(40,50,80,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        // 星星
        for (var i = 0; i < state.stars.length; i++) {
          var st = state.stars[i];
          var tw = 0.5 + 0.5 * Math.sin(state.time * st.tw + st.ph);
          ctx.globalAlpha = (0.25 + 0.6 * tw) * night;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.2832); ctx.fill();
        }
        ctx.globalAlpha = 1;
        // 月亮
        if (state.moon && state.moon.r) {
          var m = state.moon;
          var glow = ctx.createRadialGradient(m.x, m.y, m.r * 0.4, m.x, m.y, m.r * 3.4);
          glow.addColorStop(0, 'rgba(255,250,224,' + (0.5 * night) + ')');
          glow.addColorStop(1, 'rgba(255,250,224,0)');
          ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 3.4, 0, 6.2832); ctx.fill();
          ctx.fillStyle = 'rgba(255,252,235,' + (0.9 * night) + ')';
          ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.2832); ctx.fill();
          ctx.fillStyle = 'rgba(210,215,205,' + (0.25 * night) + ')';
          ctx.beginPath(); ctx.arc(m.x - m.r * 0.3, m.y - m.r * 0.2, m.r * 0.22, 0, 6.2832); ctx.fill();
          ctx.beginPath(); ctx.arc(m.x + m.r * 0.25, m.y + m.r * 0.3, m.r * 0.16, 0, 6.2832); ctx.fill();
        }
      }
      if (warm > 0.02) {
        var g2 = ctx.createLinearGradient(0, 0, W, H);
        g2.addColorStop(0, 'rgba(255,160,90,' + (0.10 * warm) + ')');
        g2.addColorStop(0.55, 'rgba(255,120,110,' + (0.05 * warm) + ')');
        g2.addColorStop(1, 'rgba(120,90,200,' + (0.06 * warm) + ')');
        ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
      }
      // 冬季极光
      if (state.season === 'winter' && night > 0.3) {
        drawAurora(ctx, W, H, night);
      }
      // 夏季阳光光斑
      if (state.season === 'summer' && night < 0.5 && state.rainState !== 'rain') {
        drawSunRays(ctx, W, H);
      }
      // 夏季阵雨乌云
      if (state.season === 'summer' && state.rainIntensity > 0.01) {
        drawRainClouds(ctx, W, H, state.rainIntensity);
      }
      // 秋季远景薄雾
      if (state.season === 'autumn') {
        var m2 = ctx.createLinearGradient(0, H * 0.55, 0, H);
        m2.addColorStop(0, 'rgba(255,225,180,0)');
        m2.addColorStop(1, 'rgba(255,220,180,0.10)');
        ctx.fillStyle = m2; ctx.fillRect(0, H * 0.55, W, H * 0.45);
      }
    }

    function drawAurora(ctx, W, H, night) {
      ctx.save();
      var bands = 3;
      for (var b = 0; b < bands; b++) {
        var g = ctx.createLinearGradient(0, 0, W, H * 0.5);
        var hue = 150 + b * 30 + Math.sin(state.auroraPhase + b) * 20;
        g.addColorStop(0, 'hsla(' + hue + ',80%,65%,0)');
        g.addColorStop(0.5, 'hsla(' + hue + ',85%,60%,' + (0.10 * night) + ')');
        g.addColorStop(1, 'hsla(' + (hue + 40) + ',85%,55%,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, H * 0.05);
        var segs = 8;
        for (var i = 0; i <= segs; i++) {
          var x = (W / segs) * i;
          var y = H * (0.06 + b * 0.05) + Math.sin(state.auroraPhase * 1.3 + i * 0.9 + b) * H * 0.03;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W, H * (0.28 + b * 0.06));
        ctx.lineTo(0, H * (0.30 + b * 0.05));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawSunRays(ctx, W, H) {
      var cx = W * 0.18, cy = -H * 0.1;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 5; i++) {
        var ang = -0.2 + i * 0.14 + Math.sin(state.time * 0.2 + i) * 0.01;
        ctx.save();
        ctx.translate(cx, cy); ctx.rotate(ang);
        var g = ctx.createLinearGradient(0, 0, W * 0.9, 0);
        g.addColorStop(0, 'rgba(255,244,200,0.16)');
        g.addColorStop(1, 'rgba(255,244,200,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.9, -W * 0.06); ctx.lineTo(W * 0.9, W * 0.06); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      // 暖色光晕
      var halo = ctx.createRadialGradient(cx, cy, 20, cx, cy, H * 0.8);
      halo.addColorStop(0, 'rgba(255,240,190,0.22)');
      halo.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    function drawRainClouds(ctx, W, H, k) {
      ctx.save();
      ctx.globalAlpha = 0.55 * k;
      for (var c = 0; c < 3; c++) {
        var cx = W * (0.2 + c * 0.3) + Math.sin(state.time * 0.2 + c) * 30;
        var cy = H * 0.1 + Math.sin(state.time * 0.3 + c * 2) * 8;
        var rw = W * 0.22, rh = H * 0.06;
        var g = ctx.createRadialGradient(cx, cy, 10, cx, cy, rw);
        g.addColorStop(0, 'rgba(120,130,150,0.5)');
        g.addColorStop(1, 'rgba(120,130,150,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(cx, cy, rw, rh * 2.2, 0, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }

    // ---- 单类绘制 ----
    function drawPetalShape(ctx, p) {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = p.alpha;
      var s = p.r * (0.8 + p.z * 0.4);
      if (p.shape === 'petal') {
        // 樱花瓣：水滴形
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.5);
        ctx.bezierCurveTo(s * 0.7, -s * 0.5, s * 0.7, s * 0.6, 0, s * 0.7);
        ctx.bezierCurveTo(-s * 0.7, s * 0.6, -s * 0.7, -s * 0.5, 0, -s * 0.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.beginPath(); ctx.ellipse(-s * 0.15, -s * 0.1, s * 0.2, s * 0.35, 0.3, 0, 6.2832); ctx.fill();
      } else {
        // 叶片：柳叶/枫叶近似——带叶脉的椭圆 + 尖
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.7);
        ctx.quadraticCurveTo(s * 0.7, 0, 0, s * 0.75);
        ctx.quadraticCurveTo(-s * 0.7, 0, 0, -s * 0.7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,70,20,0.25)';
        ctx.lineWidth = Math.max(0.6, s * 0.08);
        ctx.beginPath(); ctx.moveTo(0, -s * 0.6); ctx.lineTo(0, s * 0.65); ctx.stroke();
      }
      ctx.restore();
    }

    function drawSnow(ctx, s) {
      ctx.save();
      var a = s.alpha;
      if (s.twinkle) a *= 0.6 + 0.4 * Math.sin(s.twPhase);
      ctx.globalAlpha = a;
      if (s.r > 3.2) {
        // 大雪花：六角星
        ctx.translate(s.x, s.y);
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 1;
        for (var i = 0; i < 3; i++) {
          ctx.save(); ctx.rotate((i * Math.PI) / 3);
          ctx.beginPath(); ctx.moveTo(-s.r, 0); ctx.lineTo(s.r, 0); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-s.r * 0.6, -s.r * 0.35); ctx.lineTo(-s.r * 0.6, s.r * 0.35); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(s.r * 0.6, -s.r * 0.35); ctx.lineTo(s.r * 0.6, s.r * 0.35); ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.shadowColor = 'rgba(200,225,255,0.9)';
        ctx.shadowBlur = 4 * s.z;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.2832); ctx.fill();
        ctx.restore();
      }
    }

    function drawRain(ctx) {
      ctx.save();
      ctx.strokeStyle = 'rgba(180,205,235,0.7)';
      ctx.lineWidth = 1.1;
      for (var i = 0; i < state.rain.length; i++) {
        var r = state.rain[i];
        ctx.globalAlpha = r.alpha;
        ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - r.vx * 1.4, r.y - r.len); ctx.stroke();
      }
      ctx.restore();
    }

    function drawFireflies(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < state.fireflies.length; i++) {
        var f = state.fireflies[i];
        var a = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(f.ph));
        var g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 4);
        g.addColorStop(0, 'hsla(' + f.hue + ',100%,70%,' + a + ')');
        g.addColorStop(0.4, 'hsla(' + f.hue + ',100%,60%,' + a * 0.5 + ')');
        g.addColorStop(1, 'hsla(' + f.hue + ',100%,60%,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 4, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(255,252,200,' + a + ')';
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }

    function drawButterfly(ctx, b) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.sin(b.wobPh) * 0.2);
      var flap = Math.abs(Math.sin(b.flap));
      var w = b.size * (0.35 + flap * 0.95);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = b.color;
      // 左翅
      ctx.beginPath(); ctx.ellipse(-w, 0, w, b.size * 0.7, -0.5, 0, 6.2832); ctx.fill();
      // 右翅
      ctx.beginPath(); ctx.ellipse(w, 0, w, b.size * 0.7, 0.5, 0, 6.2832); ctx.fill();
      // 身体
      ctx.fillStyle = 'rgba(60,50,60,0.7)';
      ctx.beginPath(); ctx.ellipse(0, 0, b.size * 0.12, b.size * 0.55, 0, 0, 6.2832); ctx.fill();
      ctx.restore();
    }

    function drawSwallow(ctx, s) {
      ctx.save();
      ctx.translate(s.x, s.y);
      var flap = Math.sin(s.flap);
      ctx.fillStyle = 'rgba(40,44,60,0.85)';
      // 主体
      ctx.beginPath(); ctx.ellipse(0, 0, s.size * 0.7, s.size * 0.2, 0, 0, 6.2832); ctx.fill();
      // 双翼（剪刀式）
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-s.size * 0.2, -s.size * (0.7 + flap * 0.4));
      ctx.lineTo(s.size * 0.5, -s.size * 0.1);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-s.size * 0.2, s.size * (0.7 + flap * 0.4));
      ctx.lineTo(s.size * 0.5, s.size * 0.1);
      ctx.closePath(); ctx.fill();
      // 剪尾
      ctx.beginPath();
      ctx.moveTo(-s.size * 0.6, 0);
      ctx.lineTo(-s.size * 1.1, -s.size * 0.3);
      ctx.lineTo(-s.size * 1.1, s.size * 0.3);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    function drawFrog(ctx, f) {
      ctx.save();
      ctx.translate(f.x, f.y);
      var s = f.size;
      ctx.fillStyle = '#5aa860';
      // 身体
      ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.72, 0, 0, 6.2832); ctx.fill();
      // 腿
      ctx.fillStyle = '#4f9a55';
      ctx.beginPath(); ctx.ellipse(-s * 0.6, s * 0.3, s * 0.35, s * 0.25, 0.5, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.6, s * 0.3, s * 0.35, s * 0.25, -0.5, 0, 6.2832); ctx.fill();
      // 眼睛
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-s * 0.45, -s * 0.4, s * 0.28, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(s * 0.45, -s * 0.4, s * 0.28, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(-s * 0.45 + f.dir * s * 0.06, -s * 0.4, s * 0.13, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(s * 0.45 + f.dir * s * 0.06, -s * 0.4, s * 0.13, 0, 6.2832); ctx.fill();
      ctx.restore();
    }

    function drawDragonfly(ctx, d) {
      ctx.save();
      ctx.translate(d.x, d.y);
      var s = d.size;
      ctx.strokeStyle = 'rgba(80,180,200,0.6)';
      ctx.lineWidth = 1;
      var fw = s * (0.8 + Math.abs(Math.sin(d.flap)) * 0.5);
      ctx.beginPath(); ctx.ellipse(-fw * 0.5, -s * 0.2, fw, s * 0.18, 0.3, 0, 6.2832); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(fw * 0.5, -s * 0.2, fw, s * 0.18, -0.3, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = '#3aa0b8';
      ctx.beginPath(); ctx.ellipse(0, 0, s * 0.9, s * 0.12, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(s * 0.9, 0, s * 0.18, 0, 6.2832); ctx.fill();
      ctx.restore();
    }

    function drawGeese(ctx, ge, all) {
      ctx.save();
      ctx.translate(ge.x, ge.y);
      var s = ge.size;
      var flap = Math.sin(ge.flap) * 0.5 + 0.5;
      ctx.fillStyle = 'rgba(50,55,70,0.8)';
      ctx.strokeStyle = 'rgba(50,55,70,0.8)';
      ctx.lineWidth = Math.max(1.2, s * 0.14);
      // 身体
      ctx.beginPath(); ctx.ellipse(0, 0, s * 0.5, s * 0.16, 0, 0, 6.2832); ctx.fill();
      // 头颈
      ctx.beginPath(); ctx.moveTo(s * 0.45, 0); ctx.lineTo(s * 0.8, -s * 0.15); ctx.stroke();
      // 双翼
      var wa = s * (0.5 + flap * 0.9);
      ctx.beginPath(); ctx.moveTo(-s * 0.1, 0); ctx.lineTo(-s * 0.5, -wa); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.1, 0); ctx.lineTo(-s * 0.5, wa); ctx.stroke();
      ctx.restore();
    }

    function drawShootingStar(ctx, ss) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var tailX = ss.x - ss.vx * (ss.len / 12), tailY = ss.y - ss.vy * (ss.len / 12);
      var g = ctx.createLinearGradient(ss.x, ss.y, tailX, tailY);
      g.addColorStop(0, 'rgba(255,255,230,' + clamp(ss.life, 0, 1) + ')');
      g.addColorStop(1, 'rgba(255,255,230,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ss.x, ss.y); ctx.lineTo(tailX, tailY); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,240,' + clamp(ss.life, 0, 1) + ')';
      ctx.beginPath(); ctx.arc(ss.x, ss.y, 2, 0, 6.2832); ctx.fill();
      ctx.restore();
    }

    // 雪人（画在右下角，轻微呼吸/晃动）
    function drawSnowman(ctx, W, H) {
      var bob = Math.sin(state.time * 1.6) * 2;
      var baseX = Math.min(96, W * 0.12), baseY = H - 20 + bob;   // 左下角，避开右下角控制胶囊
      var s = Math.min(W, H) * 0.001 + 1;
      var r1 = 17, r2 = 12, r3 = 8.5;
      ctx.save();
      ctx.translate(baseX, baseY);
      // 地面阴影
      ctx.fillStyle = 'rgba(160,190,220,0.25)';
      ctx.beginPath(); ctx.ellipse(0, 2, r1 * 1.3, r1 * 0.4, 0, 0, 6.2832); ctx.fill();
      // 三个雪球
      var balls = [[0, -r1 * 0.9, r1], [0, -r1 * 1.8 - r2 * 0.6, r2], [0, -r1 * 1.8 - r2 * 0.6 - r2 - r3 * 0.6, r3]];
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        var g = ctx.createRadialGradient(b[0] - r3 * 0.4, b[1] - r3 * 0.4, r3 * 0.2, b[0], b[1], b[2]);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.7, '#f0f6ff');
        g.addColorStop(1, '#d7e4f2');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(b[0], b[1], b[2], 0, 6.2832); ctx.fill();
      }
      var headY = balls[2][1];
      // 眼睛
      ctx.fillStyle = '#2b3440';
      ctx.beginPath(); ctx.arc(-r3 * 0.35, headY - r3 * 0.15, 1.4, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(r3 * 0.35, headY - r3 * 0.15, 1.4, 0, 6.2832); ctx.fill();
      // 胡萝卜鼻子
      ctx.fillStyle = '#ff8b3d';
      ctx.beginPath(); ctx.moveTo(0, headY + r3 * 0.15); ctx.lineTo(r3 * 0.9, headY + r3 * 0.3); ctx.lineTo(0, headY + r3 * 0.42); ctx.closePath(); ctx.fill();
      // 扣子
      ctx.fillStyle = '#3a4656';
      for (var c = 0; c < 3; c++) { ctx.beginPath(); ctx.arc(0, balls[1][1] - r2 * 0.2 + c * r2 * 0.45, 1.5, 0, 6.2832); ctx.fill(); }
      // 帽子
      ctx.fillStyle = '#3b5b7a';
      ctx.fillRect(-r3 * 0.9, headY - r3 * 1.55, r3 * 1.8, r3 * 0.45);
      ctx.fillRect(-r3 * 0.6, headY - r3 * 2.6, r3 * 1.2, r3 * 1.1);
      // 围巾
      ctx.strokeStyle = '#e05a5a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, headY + r3 * 0.85, r3 * 0.95, -0.2, Math.PI + 0.2); ctx.stroke();
      ctx.fillStyle = '#e05a5a';
      ctx.fillRect(r3 * 0.5, headY + r3 * 0.8, r3 * 0.5, r3 * 1.3);
      // 手臂
      ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-r1 * 0.9, balls[1][1] + 2); ctx.lineTo(-r1 * 1.6, balls[1][1] - r2 * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r1 * 0.9, balls[1][1] + 2); ctx.lineTo(r1 * 1.6, balls[1][1] - r2 * 0.7); ctx.stroke();
      ctx.restore();
    }

    // ---- 主渲染 ----
    function render() {
      var ctx = state.ctx, W = state.W, H = state.H;
      ctx.clearRect(0, 0, W, H);
      drawBackground(ctx, W, H);

      // 冬季：雪人垫底，雪在其上
      if (state.season === 'winter') drawSnowman(ctx, W, H);

      // 雨在云下
      if (state.rain.length) drawRain(ctx);

      // 雪
      for (var i = 0; i < state.snow.length; i++) drawSnow(ctx, state.snow[i]);
      // 花瓣/落叶
      for (var p = 0; p < state.petals.length; p++) drawPetalShape(ctx, state.petals[p]);

      // 蝴蝶 / 燕子 / 青蛙 / 蜻蜓 / 萤火
      for (var b = 0; b < state.butterflies.length; b++) drawButterfly(ctx, state.butterflies[b]);
      for (var s = 0; s < state.swallows.length; s++) drawSwallow(ctx, state.swallows[s]);
      for (var f = 0; f < state.frogs.length; f++) drawFrog(ctx, state.frogs[f]);
      for (var d = 0; d < state.dragonflies.length; d++) drawDragonfly(ctx, state.dragonflies[d]);
      if (state.fireflies.length) drawFireflies(ctx);

      // 大雁
      for (var g = 0; g < state.geese.length; g++) drawGeese(ctx, state.geese[g], state.geese);

      // 流星
      if (state.shootingStar) drawShootingStar(ctx, state.shootingStar);
    }

    // =====================================================================
    //  循环
    // =====================================================================
    function tick(ts) {
      if (!state.running) return;
      if (!state.last) state.last = ts;
      var dt = (ts - state.last) / 1000;
      state.last = ts;
      if (dt > 0.1) dt = 0.1; // 掉帧保护
      if (!state.enabled) { state.raf = requestAnimationFrame(tick); return; }
      update(dt);
      render();
      state.raf = requestAnimationFrame(tick);
    }

    function startLoop() {
      if (state.running) return;
      state.running = true; state.last = 0;
      state.raf = requestAnimationFrame(tick);
    }
    function stopLoop() {
      state.running = false;
      if (state.raf) cancelAnimationFrame(state.raf);
      state.raf = 0;
    }

    // =====================================================================
    //  季节切换
    // =====================================================================
    function clearParticles() {
      state.petals = []; state.snow = []; state.rain = [];
      state.fireflies = []; state.butterflies = []; state.swallows = [];
      state.frogs = []; state.geese = []; state.dragonflies = [];
      state.rainState = 'clear'; state._clearT = rand(16, 30);
      state._swallowT = rand(6, 14); state._geeseT = rand(5, 10);
      state.gustTarget = 0.6;
    }

    function setSeason(season, opts2) {
      if (SEASONS.indexOf(season) === -1) return;
      state.season = season;
      clearParticles();
      seedInitial();
      if (state.ctx) render();
      if (!opts2 || opts2.persist !== false) {
        var pr = loadPrefs(); pr.season = season; savePrefs(pr);
      }
      updatePill();
    }

    // =====================================================================
    //  控制胶囊 UI
    // =====================================================================
    function ensureStyle() {
      if (document.getElementById('dsh-season-fx-style')) return;
      var st = document.createElement('style');
      st.id = 'dsh-season-fx-style';
      st.textContent = [
        '.dsf-pill{position:fixed;right:18px;bottom:18px;z-index:2147483000;',
        'display:flex;align-items:center;gap:6px;padding:6px 8px 6px 12px;border-radius:999px;',
        'font:500 13px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;',
        'color:#4a5568;background:rgba(255,255,255,0.72);backdrop-filter:blur(14px) saturate(1.4);',
        '-webkit-backdrop-filter:blur(14px) saturate(1.4);border:1px solid rgba(255,255,255,0.7);',
        'box-shadow:0 6px 24px rgba(80,110,150,0.16),0 1px 2px rgba(0,0,0,0.04);',
        'user-select:none;transition:transform .22s ease,opacity .3s ease,box-shadow .22s ease;}',
        '.dsf-pill:hover{transform:translateY(-1px);box-shadow:0 10px 30px rgba(80,110,150,0.22);}',
        '.dsf-pill.dsf-hidden-mode{opacity:0;transform:translateY(8px);pointer-events:none;}',
        '.dsf-pill .dsf-dot{width:9px;height:9px;border-radius:50%;box-shadow:0 0 8px currentColor;flex:0 0 auto;}',
        '.dsf-pill .dsf-label{font-weight:600;letter-spacing:.2px;}',
        '.dsf-pill .dsf-btn{display:inline-flex;align-items:center;justify-content:center;border:0;',
        'background:transparent;color:#7b8794;cursor:pointer;border-radius:999px;padding:4px 9px;font:inherit;',
        'font-size:12px;transition:background .18s,color .18s,transform .12s;}',
        '.dsf-pill .dsf-btn:hover{background:rgba(120,150,190,0.12);color:#3d4852;}',
        '.dsf-pill .dsf-btn:active{transform:scale(.94);}',
        '.dsf-pill .dsf-x{margin-left:2px;font-size:15px;line-height:1;color:#9aa5b1;padding:3px 7px;}',
        '.dsf-seasons{display:flex;gap:2px;overflow:hidden;max-width:0;opacity:0;transition:max-width .3s ease,opacity .25s ease,margin .3s;margin-left:0;}',
        '.dsf-pill:hover .dsf-seasons,.dsf-pill.dsf-open .dsf-seasons{max-width:240px;opacity:1;margin-left:4px;}',
        '.dsf-pill .dsf-season{font-size:12px;padding:4px 8px;color:#8592a0;}',
        '.dsf-pill .dsf-season.dsf-active{background:rgba(120,160,210,0.16);color:#2f6d9e;font-weight:700;}',
        '.dsf-pill.dsf-collapsed .dsf-label,.dsf-pill.dsf-collapsed .dsf-dot{display:none;}',
        '@media (prefers-reduced-motion: reduce){.dsf-pill,.dsf-seasons{transition:none;}}'
      ].join('');
      document.head.appendChild(st);
    }

    function ensurePill() {
      if (state.pill && document.body.contains(state.pill)) return;
      ensureStyle();
      var pill = document.createElement('div');
      pill.className = 'dsf-pill';
      pill.setAttribute('role', 'region');
      pill.setAttribute('aria-label', '四季氛围特效');

      var dot = document.createElement('span'); dot.className = 'dsf-dot';
      var label = document.createElement('span'); label.className = 'dsf-label';
      pill.appendChild(dot); pill.appendChild(label);

      var seasonsWrap = document.createElement('div'); seasonsWrap.className = 'dsf-seasons';
      var seasonBtns = {};
      SEASONS.forEach(function (sn) {
        var b = document.createElement('button');
        b.className = 'dsf-btn dsf-season'; b.type = 'button';
        b.textContent = SEASON_META[sn].name;
        b.title = SEASON_META[sn].full;
        b.addEventListener('click', function (e) { e.stopPropagation(); setSeason(sn); state.auto = false; var pr = loadPrefs(); pr.auto = false; savePrefs(pr); });
        seasonsWrap.appendChild(b); seasonBtns[sn] = b;
      });
      pill.appendChild(seasonsWrap);

      var autoBtn = document.createElement('button');
      autoBtn.className = 'dsf-btn dsf-auto'; autoBtn.type = 'button'; autoBtn.textContent = '自动';
      autoBtn.title = '跟随当前季节自动切换';
      autoBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        state.auto = true; var pr = loadPrefs(); pr.auto = true; savePrefs(pr);
        setSeason(seasonFromMonth());
      });
      pill.appendChild(autoBtn);

      var xBtn = document.createElement('button');
      xBtn.className = 'dsf-btn dsf-x'; xBtn.type = 'button'; xBtn.textContent = '✕';
      xBtn.title = '隐藏特效';
      xBtn.addEventListener('click', function (e) { e.stopPropagation(); setEnabled(false); });
      pill.appendChild(xBtn);

      state.pill = pill; state.pillDot = dot; state.pillLabel = label;
      state.seasonBtns = seasonBtns; state.autoBtn = autoBtn;
      host.appendChild(pill);

      // 点击外部收起
      document.addEventListener('click', function () { pill.classList.remove('dsf-open'); });
      updatePill();
    }

    function updatePill() {
      if (!state.pill) return;
      var meta = SEASON_META[state.season] || SEASON_META.winter;
      state.pillDot.style.color = meta.accent;
      state.pillDot.style.background = meta.accent;
      state.pillLabel.textContent = (state.auto ? '自动 · ' : '') + meta.full;
      for (var sn in state.seasonBtns) {
        state.seasonBtns[sn].classList.toggle('dsf-active', sn === state.season);
      }
      if (state.autoBtn) state.autoBtn.classList.toggle('dsf-active', !!state.auto);
    }

    function setEnabled(on) {
      state.enabled = !!on;
      var pr = loadPrefs(); pr.enabled = state.enabled; savePrefs(pr);
      if (state.pill) {
        state.pill.classList.toggle('dsf-hidden-mode', !state.enabled);
      }
      // 关闭时同时停掉一个「恢复」小按钮
      ensureRestoreBtn();
      if (state.restoreBtn) state.restoreBtn.style.display = state.enabled ? 'none' : 'flex';
      if (!state.enabled) { render(); } // 清一次屏
    }

    var restoreBtn = null;
    function ensureRestoreBtn() {
      if (state.restoreBtn && document.body.contains(state.restoreBtn)) return;
      ensureStyle();
      var b = document.createElement('button');
      b.className = 'dsf-pill dsf-restore';
      b.type = 'button';
      b.style.cssText = 'display:none;cursor:pointer;padding:7px 12px;';
      b.innerHTML = '<span class="dsf-label">❄ 显示特效</span>';
      b.addEventListener('click', function (e) { e.stopPropagation(); setEnabled(true); });
      host.appendChild(b);
      state.restoreBtn = b;
    }

    // =====================================================================
    //  生命周期
    // =====================================================================
    function onVisibility() {
      if (document.hidden) { stopLoop(); }
      else if (state.enabled) { startLoop(); }
    }
    function onResize() { resize(); if (!state.enabled) render(); }

    function autoCheck() {
      if (state.auto) {
        var m = seasonFromMonth();
        if (m !== state.season) setSeason(m, { persist: false });
      }
    }

    function attach() {
      var canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147482000;';
      // 在“无 UI 干扰”的前提下尽量置顶，但不盖过弹窗（2147483647 为极限，留出余量）
      state.canvas = canvas;
      state.ctx = canvas.getContext('2d');
      host.appendChild(canvas);
      resize();
      ensurePill();
      ensureRestoreBtn();
      state.restoreBtn.style.display = state.enabled ? 'none' : 'flex';

      if (state.enabled) {
        seedInitial();
        render();      // 立即出图，避免首帧空白
        startLoop();
      } else {
        render();
      }

      global.addEventListener('resize', onResize, { passive: true });
      document.addEventListener('visibilitychange', onVisibility);
      state._autoTimer = setInterval(autoCheck, 60 * 1000);
    }

    function destroy() {
      stopLoop();
      if (state._autoTimer) clearInterval(state._autoTimer);
      global.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (state.canvas && state.canvas.parentNode) state.canvas.parentNode.removeChild(state.canvas);
      if (state.pill && state.pill.parentNode) state.pill.parentNode.removeChild(state.pill);
      if (state.restoreBtn && state.restoreBtn.parentNode) state.restoreBtn.parentNode.removeChild(state.restoreBtn);
      state.canvas = null; state.ctx = null;
    }

    return {
      attach: attach,
      destroy: destroy,
      setSeason: setSeason,
      setEnabled: setEnabled,
      getState: function () { return state; }
    };
  }

  // ---- 单例 API ----
  var current = null;
  function mount(options) {
    if (current) return current;
    current = createEngine(options);
    current.attach();
    return current;
  }
  function unmount() { if (current) { current.destroy(); current = null; } }

  global.SeasonFX = {
    mount: mount,
    unmount: unmount,
    setSeason: function (s) { if (current) current.setSeason(s); },
    version: '1.0.0',
    SEASONS: SEASONS.slice()
  };
})(typeof window !== 'undefined' ? window : this);
