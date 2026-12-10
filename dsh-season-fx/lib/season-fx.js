/* dsh-season-fx engine v2.1 — delicate translucent ambient (visible but soft)
 * 纯 Canvas、零依赖。四时：春 / 夏 / 秋 / 冬。
 * 覆盖于聊天区之上而不挡字：极淡·半透明·细腻·唯美·动态。
 * API: window.SeasonFX.mount({season}), setSeason(s), setEnabled(b), unmount()
 */
(function () {
  if (window.SeasonFX && window.SeasonFX.__v === 2.1) return;
  var ORDER = ['spring', 'summer', 'autumn', 'winter'];

  var CFG = {
    spring: { name: '春 · 樱与蝶',
      tint: [255, 226, 238], glow: [255, 214, 232],
      specks: ['#ffd7e8', '#ffe4ef', '#d9f0e0', '#eaf3ff'],
      sparkle: '#ffe9f3', petal: '#ffcadf', accent: '#bfe8cc',
      rain: 0, firefly: 0, creatures: 'butterfly', density: 1.0 },
    summer: { name: '夏 · 雨与萤',
      tint: [223, 243, 255], glow: [203, 234, 255],
      specks: ['#cfeaff', '#d6f7ee', '#e6f4ff'],
      sparkle: '#eafcff', petal: '#d8f7ec', accent: '#b9edc9',
      rain: 1, firefly: 1, creatures: 'frog', density: 0.92 },
    autumn: { name: '秋 · 风与叶',
      tint: [255, 239, 220], glow: [255, 223, 194],
      specks: ['#ffd7a4', '#ffc387', '#f3e4c8'],
      sparkle: '#ffedcf', petal: '#ffc98a', accent: '#e9c99b',
      rain: 0, firefly: 0, creatures: 'geese', density: 1.0 },
    winter: { name: '冬 · 雪与静',
      tint: [226, 238, 255], glow: [209, 229, 255],
      specks: ['#c9def9', '#bcd6f5', '#e6f0ff', '#ffffff'],
      sparkle: '#eaf4ff', petal: '#e2eeff', accent: '#cfe0ff',
      rain: 0, firefly: 0, creatures: 'snowman', density: 1.08 }
  };

  function seasonByDate(d) { var m = (d || new Date()).getMonth(); return m <= 1 || m >= 11 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn'; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  var inst = null;

  function FX(opts) {
    opts = opts || {};
    this.season = opts.season && opts.season !== 'auto' ? opts.season : 'auto';
    this.enabled = true;
    this.canvas = null; this.ctx = null; this.W = 0; this.H = 0; this.dpr = 1;
    this.specks = []; this.sparkles = []; this.bokeh = []; this.rain = []; this.fireflies = []; this.creature = null;
    this.raf = null; this.last = 0; this.t = 0;
    this._boundTick = this._tick.bind(this);
    this._boundResize = this._resize.bind(this);
  }

  FX.prototype.cur = function () { return this.season === 'auto' ? seasonByDate() : this.season; };
  FX.prototype.cfg = function () { return CFG[this.cur()] || CFG.winter; };

  FX.prototype._mkStyle = function () {
    var c = document.createElement('canvas'); c.className = 'dsf-canvas'; c.setAttribute('aria-hidden', 'true');
    var s = c.style; s.position = 'fixed'; s.left = '0'; s.top = '0'; s.width = '100%'; s.height = '100%';
    s.pointerEvents = 'none'; s.zIndex = '9998'; s.opacity = '1'; s.transition = 'opacity .6s ease';
    return c;
  };

  FX.prototype.attach = function () {
    if (this.canvas) return;
    this.canvas = this._mkStyle(); document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this._resize();
    window.addEventListener('resize', this._boundResize);
    this._boundVis = this._vis.bind(this); document.addEventListener('visibilitychange', this._boundVis);
    this._render(); this._start();
  };

  FX.prototype._resize = function () {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.canvas.width = Math.round(this.W * this.dpr); this.canvas.height = Math.round(this.H * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._populate();
  };

  FX.prototype._populate = function () {
    var cfg = this.cfg(), A = Math.max(1, this.W * this.H), dens = cfg.density;
    var nSpec = clamp(Math.round(A / 11000 * dens), 46, 150);
    var nBokeh = clamp(Math.round(A / 240000), 3, 8);
    var nSpark = clamp(Math.round(nSpec / 6), 7, 26);
    var nRain = cfg.rain ? clamp(Math.round(A / 65000), 22, 70) : 0;
    var nFly = cfg.firefly ? clamp(Math.round(A / 260000), 5, 12) : 0;

    this.specks = [];
    for (var i = 0; i < nSpec; i++) this.specks.push(this._mkSpeck(cfg, true));
    this.bokeh = [];
    for (var b = 0; b < nBokeh; b++) this.bokeh.push({ x: rand(0, this.W), y: rand(0, this.H), r: rand(9, 20), vy: rand(4, 10), vx: rand(-4, 4), a: rand(0.05, 0.10), ph: rand(0, 6.28) });
    this.sparkles = [];
    for (var s = 0; s < nSpark; s++) this.sparkles.push({ x: rand(0, this.W), y: rand(0, this.H), r: rand(2.0, 3.6), vy: rand(2, 7), ph: rand(0, 6.28), sp: rand(0.6, 1.5), a: rand(0.30, 0.60) });
    this.rain = [];
    for (var r = 0; r < nRain; r++) this.rain.push({ x: rand(0, this.W), y: rand(0, this.H), len: rand(8, 16), vy: rand(340, 540), vx: rand(-46, -14), a: rand(0.10, 0.20) });
    this.fireflies = [];
    for (var f = 0; f < nFly; f++) this.fireflies.push({ x: rand(0, this.W), y: rand(this.H * 0.32, this.H), r: rand(0.9, 1.9), ph: rand(0, 6.28), sp: rand(0.4, 1.1), vx: rand(-6, 6), vy: rand(-6, 6), a: rand(0.25, 0.55) });
    this._placeCreature(cfg);
  };

  FX.prototype._mkSpeck = function (cfg, seeded) {
    return { x: rand(0, this.W), y: seeded ? rand(-this.H * 0.1, this.H) : rand(-20, -4),
      r: rand(0.9, 2.4), vy: rand(7, 20), sw: rand(8, 26), sp: rand(0.3, 1.0), ph: rand(0, 6.28),
      a: rand(0.28, 0.60), col: pick(cfg.specks), tw: rand(0, 6.28), tps: rand(0.3, 1.0) };
  };

  FX.prototype._placeCreature = function (cfg) {
    var k = cfg.creatures; this.creature = null;
    if (k === 'snowman') this.creature = { kind: k, x: this.W - rand(66, 110), y: this.H - rand(12, 24), s: rand(0.9, 1.15), a: 0.55 };
    else if (k === 'butterfly') this.creature = { kind: k, x: rand(this.W * 0.2, this.W * 0.8), y: rand(this.H * 0.3, this.H * 0.7), s: rand(0.9, 1.2), a: 0.45, ph: rand(0, 6.28) };
    else if (k === 'frog') this.creature = { kind: k, x: rand(this.W * 0.15, this.W * 0.85), y: this.H - rand(8, 20), s: rand(0.9, 1.2), a: 0.5, ph: rand(0, 6.28) };
    else if (k === 'geese') this.creature = { kind: k, x: this.W * 0.2, y: this.H * rand(0.12, 0.22), s: rand(0.9, 1.2), a: 0.45, t: 0, };
  };

  FX.prototype.setSeason = function (s) { this.season = s || 'auto'; if (this.canvas) this._populate(); };
  FX.prototype.setEnabled = function (b) {
    this.enabled = !!b;
    if (!this.canvas) { if (this.enabled) this.attach(); return; }
    this.canvas.style.opacity = this.enabled ? '1' : '0';
    if (this.enabled) this._start(); else this._stop();
  };
  FX.prototype._vis = function () { if (document.hidden) this._stop(); else if (this.enabled) this._start(); };
  FX.prototype._start = function () { if (this.raf || !this.enabled) return; this.last = performance.now(); this.raf = requestAnimationFrame(this._boundTick); };
  FX.prototype._stop = function () { if (this.raf) cancelAnimationFrame(this.raf); this.raf = null; };

  FX.prototype._tick = function (now) {
    var dt = Math.min(48, now - this.last) / 1000; this.last = now; this.t += dt;
    this._advance(dt); this._render(); this.raf = requestAnimationFrame(this._boundTick);
  };

  FX.prototype._advance = function (dt) {
    var W = this.W, H = this.H, i, p;
    for (i = 0; i < this.specks.length; i++) { p = this.specks[i]; p.y += p.vy * dt; p.ph += p.sp * dt; p.tw += p.tps * dt; p.x += Math.sin(p.ph) * p.sw * dt * 0.5;
      if (p.y > H + 6) this.specks[i] = this._mkSpeck(this.cfg(), false); }
    for (i = 0; i < this.bokeh.length; i++) { p = this.bokeh[i]; p.y += p.vy * dt; p.ph += 0.3 * dt; p.x += Math.sin(p.ph) * 3 * dt; if (p.y > H + 24) { p.y = -24; p.x = rand(0, W); } }
    for (i = 0; i < this.sparkles.length; i++) { p = this.sparkles[i]; p.y += p.vy * dt; p.ph += p.sp * dt; if (p.y > H + 6) { p.y = -6; p.x = rand(0, W); } }
    for (i = 0; i < this.rain.length; i++) { p = this.rain[i]; p.y += p.vy * dt; p.x += p.vx * dt; if (p.y > H) { p.y = -p.len; p.x = rand(0, W + 100); } if (p.x < -20) p.x = W + 10; }
    for (i = 0; i < this.fireflies.length; i++) { p = this.fireflies[i]; p.ph += p.sp * dt; p.x += Math.cos(p.ph * 0.7) * 8 * dt + p.vx * dt; p.y += Math.sin(p.ph) * 8 * dt + p.vy * dt; if (p.x < 0) p.x = W; if (p.x > W) p.x = 0; if (p.y < 0) p.y = H; if (p.y > H) p.y = 0; }
    var cr = this.creature;
    if (cr) {
      if (cr.kind === 'butterfly') { cr.ph += dt * 1.2; cr.x += Math.cos(cr.ph) * 26 * dt; cr.y += Math.sin(cr.ph * 1.6) * 20 * dt; }
      else if (cr.kind === 'frog') { cr.ph += dt * 0.8; }
      else if (cr.kind === 'geese') { cr.t += dt; cr.x += 18 * dt; if (cr.x > W + 90) { cr.x = -90; cr.y = H * rand(0.12, 0.22); } }
    }
  };

  FX.prototype._render = function () {
    var ctx = this.ctx, W = this.W, H = this.H, cfg = this.cfg(), i, t = this.t;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';

    // 季节整体薄雾（纵向极淡渐变）
    var tc = cfg.tint, lg = ctx.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, 'rgba(' + tc[0] + ',' + tc[1] + ',' + tc[2] + ',0.05)');
    lg.addColorStop(1, 'rgba(' + tc[0] + ',' + tc[1] + ',' + tc[2] + ',0.09)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);

    // 底部柔光晕（模仿输入框下方的蓝雾）
    var gc = cfg.glow, bx = W * 0.5, by = H * 1.04, br = Math.max(W * 0.62, H * 0.9);
    var rg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    rg.addColorStop(0, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',' + (0.13 * (0.85 + 0.15 * Math.sin(t * 0.5))) + ')');
    rg.addColorStop(0.55, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',0.05)');
    rg.addColorStop(1, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);

    // 大景深光斑
    for (i = 0; i < this.bokeh.length; i++) {
      var b = this.bokeh[i], bg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      bg.addColorStop(0, 'rgba(255,255,255,' + (b.a * (0.85 + 0.15 * Math.sin(t + b.ph))) + ')');
      bg.addColorStop(0.7, 'rgba(225,238,255,' + (b.a * 0.5) + ')');
      bg.addColorStop(1, 'rgba(225,238,255,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.2832); ctx.fill();
    }

    // 细雨（夏）
    if (cfg.rain) {
      ctx.strokeStyle = 'rgba(150,200,240,0.22)'; ctx.lineWidth = 0.8; ctx.lineCap = 'round';
      for (i = 0; i < this.rain.length; i++) { var rp = this.rain[i]; ctx.globalAlpha = rp.a; ctx.beginPath(); ctx.moveTo(rp.x, rp.y); ctx.lineTo(rp.x + rp.vx * 0.02, rp.y + rp.len); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }

    // 细微粒
    for (i = 0; i < this.specks.length; i++) {
      var p = this.specks[i], tw = 0.72 + 0.28 * Math.sin(p.tw);
      ctx.globalAlpha = p.a * tw; ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
      if (p.r > 1.6) {
        ctx.globalAlpha = p.a * tw * 0.5; ctx.strokeStyle = p.col; ctx.lineWidth = 0.6;
        var rr = p.r * 2.6; ctx.beginPath(); ctx.moveTo(p.x - rr, p.y); ctx.lineTo(p.x + rr, p.y); ctx.moveTo(p.x, p.y - rr); ctx.lineTo(p.x, p.y + rr); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // 闪烁星点
    for (i = 0; i < this.sparkles.length; i++) {
      var s = this.sparkles[i], al = s.a * (0.35 + 0.65 * Math.abs(Math.sin(t * s.sp * 0.8 + s.ph)));
      this._sparkle(ctx, s.x, s.y, s.r, al, cfg.sparkle);
    }

    // 萤火（夏）
    for (i = 0; i < this.fireflies.length; i++) {
      var fo = this.fireflies[i], fa = fo.a * (0.3 + 0.7 * Math.abs(Math.sin(t * 0.9 + fo.ph)));
      var fg = ctx.createRadialGradient(fo.x, fo.y, 0, fo.x, fo.y, fo.r * 5);
      fg.addColorStop(0, 'rgba(255,246,190,' + fa + ')'); fg.addColorStop(1, 'rgba(255,246,190,0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fo.x, fo.y, fo.r * 5, 0, 6.2832); ctx.fill();
    }

    this._drawCreature(ctx, cfg);
  };

  FX.prototype._sparkle = function (ctx, x, y, r, a, col) {
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = r * 4;
    var q = r * 1.6; ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + q, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - q, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill(); ctx.restore();
  };

  FX.prototype._drawCreature = function (ctx, cfg) {
    var c = this.creature; if (!c) return;
    ctx.save(); ctx.globalAlpha = c.a;
    if (c.kind === 'snowman') this._snowman(ctx, c.x, c.y, c.s);
    else if (c.kind === 'butterfly') this._butterfly(ctx, c.x, c.y, c.s, c.ph);
    else if (c.kind === 'frog') this._frog(ctx, c.x, c.y, c.s, c.ph);
    else if (c.kind === 'geese') this._geese(ctx, c.x, c.y, c.s, c.t);
    ctx.restore();
  };

  FX.prototype._snowman = function (ctx, x, y, s) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(x, y - 6 * s, 9 * s, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 20 * s, 6.5 * s, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 29 * s, 4.6 * s, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(150,180,220,0.9)'; ctx.fillRect(x - 6 * s, y - 35 * s, 12 * s, 2.4 * s);
    ctx.fillStyle = 'rgba(120,150,200,0.95)'; ctx.beginPath(); ctx.arc(x - 1.6 * s, y - 30 * s, 0.7 * s, 0, 6.2832); ctx.arc(x + 1.6 * s, y - 30 * s, 0.7 * s, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(120,150,200,0.8)'; ctx.lineWidth = 0.8 * s; ctx.beginPath(); ctx.moveTo(x - 4 * s, y - 20 * s); ctx.lineTo(x - 9 * s, y - 23 * s); ctx.moveTo(x + 4 * s, y - 20 * s); ctx.lineTo(x + 9 * s, y - 23 * s); ctx.stroke();
  };
  FX.prototype._butterfly = function (ctx, x, y, s, ph) {
    var flap = 0.35 + 0.65 * Math.abs(Math.sin(ph * 6));
    ctx.fillStyle = 'rgba(190,224,206,0.85)';
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath(); ctx.ellipse(-3.2 * s * flap, 0, 3.6 * s, 5 * s, -0.3, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(3.2 * s * flap, 0, 3.6 * s, 5 * s, 0.3, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(140,175,155,0.9)'; ctx.fillRect(-0.5 * s, -3 * s, 1 * s, 6 * s); ctx.restore();
  };
  FX.prototype._frog = function (ctx, x, y, s, ph) {
    var hop = Math.max(0, Math.sin(ph)) * 5 * s;
    ctx.fillStyle = 'rgba(150,205,160,0.85)';
    ctx.beginPath(); ctx.ellipse(x, y - 3 * s - hop, 6 * s, 4 * s, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(115,178,128,0.9)';
    ctx.beginPath(); ctx.arc(x - 2.5 * s, y - 6 * s - hop, 1.2 * s, 0, 6.2832); ctx.arc(x + 2.5 * s, y - 6 * s - hop, 1.2 * s, 0, 6.2832); ctx.fill();
  };
  FX.prototype._geese = function (ctx, x, y, s, t) {
    ctx.strokeStyle = 'rgba(120,130,150,0.75)'; ctx.lineWidth = 1.1 * s; ctx.lineCap = 'round';
    var pos = [[0, 0], [-14, 8], [14, 8], [-28, 16], [28, 16], [-42, 24], [42, 24]];
    for (var i = 0; i < pos.length; i++) { var gx = x + pos[i][0] * s, gy = y + pos[i][1] * s, f = Math.sin(t * 3 + i) * 2.4 * s;
      ctx.beginPath(); ctx.moveTo(gx - 4 * s, gy - f); ctx.quadraticCurveTo(gx, gy + 2 * s, gx + 4 * s, gy - f); ctx.stroke(); }
  };

  FX.prototype.unmount = function () {
    this._stop(); window.removeEventListener('resize', this._boundResize);
    if (this._boundVis) document.removeEventListener('visibilitychange', this._boundVis);
    if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this.canvas = null;
  };

  window.SeasonFX = {
    __v: 2.1,
    mount: function (opts) { if (inst) inst.unmount(); inst = new FX(opts); inst.attach(); return inst; },
    setSeason: function (s) { if (inst) inst.setSeason(s); },
    setEnabled: function (b) { if (inst) inst.setEnabled(b); },
    unmount: function () { if (inst) { inst.unmount(); inst = null; } },
    get instance() { return inst; }
  };
})();
