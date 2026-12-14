/* dsh-season-fx v4 · art.js
 * 淡雅水彩二次元动漫图元库（Path2D 同步离屏 HiDPI 精灵）、双主题色板、
 * 光尘/散景粒子印章与统一 2D 噪声风场。零外部依赖、零 data:/blob: URL（免疫严格 CSP）。
 */
(function (global) {
  'use strict';

  var NS = global.__DSH_SEASON_FX__ = global.__DSH_SEASON_FX__ || {};
  var TAU = Math.PI * 2;

  var SPRITE_KEYS = [
    'petal1', 'petal2', 'leafSpring', 'flowerBlossom', 'branchSpring', 'bushSpring',
    'butterflyBlue', 'butterflyPink', 'swallowGlide', 'swallowBeat',
    'lotusLeaf', 'lotusBud', 'frogIdle', 'frogBlink', 'frogCrouch', 'frogJump', 'dragonfly',
    'ginkgo', 'maple', 'birch', 'gooseUp', 'gooseDown',
    'snowCrystal1', 'snowCrystal2', 'snowCrystal3', 'frostCorner', 'snowmanBody', 'snowmanScarf'
  ];

  // 淡雅水彩二次元双主题色板（浅色清透柔和、深色如新海诚黄昏/星夜滤镜）
  var PALETTES = {
    light: {
      spring: {
        tint: [255, 232, 240], glow: [255, 218, 234], ray: [255, 236, 198],
        petalA: '#f6b8ce', petalB: '#ffe2ed', petalC: '#fffafe', petalStroke: 'rgba(210, 130, 160, 0.28)',
        leafA: '#7cc48b', leafB: '#b4e4a8', leafStroke: 'rgba(84, 148, 98, 0.32)',
        branchOut: '#9e8286', branchMain: '#c4a8ab', branchHi: 'rgba(255, 244, 240, 0.55)',
        stamen: '#f8dc84',
        butterBlueA: '#8fd0ff', butterBlueB: '#e4f6ff', butterBlueInk: 'rgba(84, 122, 174, 0.52)',
        butterPinkA: '#ffb6d4', butterPinkB: '#fff0f6', butterPinkInk: 'rgba(176, 102, 134, 0.48)',
        swallowTop: '#5872a4', swallowDeep: '#435a88', swallowRim: '#96b2e4', swallowBelly: '#f8fbff', swallowThroat: '#e69484',
        moteA: '248,200,114', moteB: '248,164,196', bokeh: ['255,198,222', '255,230,174', '255,255,255'],
        windRibbon: 'rgba(232, 158, 190, 0.26)', sparkle: '255,232,184'
      },
      summer: {
        tint: [212, 242, 252], glow: [192, 234, 248], rainMist: [184, 214, 236], stormMist: [112, 140, 176],
        rainStroke: 'rgba(116, 178, 224, 0.44)', rainHighlight: 'rgba(255, 255, 255, 0.78)',
        stormRain: 'rgba(98, 156, 206, 0.54)', lightning: '#eef4ff', lightningGlow: 'rgba(174, 204, 255, 0.58)',
        ripple: 'rgba(114, 182, 226, 0.44)', droplet: 'rgba(154, 210, 245, 0.72)',
        lotusA: '#72bf8c', lotusB: '#aee4b6', lotusVein: 'rgba(238, 255, 238, 0.62)', lotusInk: 'rgba(76, 142, 98, 0.34)',
        branchOut: '#7d8a72', branchMain: '#a6b294', branchHi: 'rgba(244, 255, 224, 0.56)',
        leafA: '#5cb874', leafB: '#9ee296', leafC: '#d6f7b0', leafInk: 'rgba(64, 132, 82, 0.32)',
        budA: '#f6a8c4', budB: '#ffeaf2',
        frogA: '#7cd186', frogB: '#bef0a6', frogBelly: '#faf7d4', frogInk: 'rgba(74, 140, 86, 0.42)', frogBlush: 'rgba(255, 154, 174, 0.55)',
        dragonBody: '#6abcc8', dragonWing: 'rgba(168, 228, 242, 0.50)', dragonWingInk: 'rgba(98, 172, 194, 0.38)',
        fireflyCore: '#fff199', fireflyGlow: '248,214,104',
        moteA: '154,224,242', moteB: '248,218,128', bokeh: ['186,236,248', '255,240,186', '255,255,255']
      },
      autumn: {
        tint: [255, 236, 212], glow: [254, 216, 176], ray: [255, 222, 168],
        windRibbon: 'rgba(226, 172, 120, 0.28)', galeRibbon: 'rgba(222, 156, 98, 0.38)',
        branchOut: '#9c8076', branchMain: '#c2a69a', branchHi: 'rgba(255, 238, 214, 0.52)',
        ginkgoA: '#f4ce66', ginkgoB: '#ffefa6', ginkgoInk: 'rgba(182, 128, 56, 0.34)',
        mapleA: '#ee8270', mapleB: '#f7b470', mapleC: '#ffe29e', mapleInk: 'rgba(176, 86, 68, 0.34)',
        birchA: '#eeb46a', birchB: '#fce0a2', birchInk: 'rgba(172, 118, 60, 0.30)',
        reedA: '#d4b48c', reedB: '#f4e2c2',
        gooseBody: '#787290', gooseRim: '#f6c896',
        moteA: '248,200,118', moteB: '244,166,136', bokeh: ['255,214,164', '255,236,192', '255,255,255'],
        sparkle: '255,224,168'
      },
      winter: {
        tint: [216, 234, 254], glow: [194, 220, 252], blizzardMist: [204, 224, 248],
        branchOut: '#6b758c', branchMain: '#8c97ae', branchHi: 'rgba(255, 255, 255, 0.68)',
        berryA: '#f29aa8', berryB: '#ffd4dc',
        plumA: '#eb7d92', plumB: '#ffdbe4', plumCore: '#f8d278', plumInk: 'rgba(182, 86, 108, 0.36)',
        snowCore: '#88b8ee', snowMid: '#c4dffb', snowHighlight: '#ffffff',
        snowGlow: 'rgba(136, 184, 242, 0.34)', snowDust: 'rgba(156, 194, 240, 0.70)',
        frostStroke: 'rgba(128, 178, 236, 0.46)', frostFill: 'rgba(232, 244, 255, 0.70)',
        ridgeTop: '#ffffff', ridgeMid: '#ebf4ff', ridgeShadow: 'rgba(164, 198, 238, 0.45)',
        snowmanLight: '#ffffff', snowmanShade: '#d8e7fa', snowmanInk: 'rgba(126, 158, 200, 0.40)',
        hatMain: '#7c9ed0', hatTrim: '#f2f7fe',
        scarfA: '#eb7a86', scarfB: '#cc5262', scarfStripe: '#fff2f4',
        carrot: '#f5a664', twig: '#9e8478', blush: 'rgba(255, 162, 180, 0.50)',
        moteA: '164,206,250', moteB: '220,238,255', bokeh: ['196,224,255', '232,244,255', '255,255,255'],
        windRibbon: 'rgba(170, 206, 246, 0.32)', sparkle: '154,198,248'
      }
    },
    dark: {
      spring: {
        tint: [255, 188, 218], glow: [255, 170, 208], ray: [255, 230, 188],
        petalA: '#f9bfd4', petalB: '#ffe6f0', petalC: '#ffffff', petalStroke: 'rgba(255, 220, 234, 0.28)',
        leafA: '#82d296', leafB: '#caf5ba', leafStroke: 'rgba(202, 250, 212, 0.28)',
        branchOut: '#705862', branchMain: '#9e818a', branchHi: 'rgba(255, 230, 238, 0.34)',
        stamen: '#ffe694',
        butterBlueA: '#9ed8ff', butterBlueB: '#e6f7ff', butterBlueInk: 'rgba(182, 224, 255, 0.52)',
        butterPinkA: '#ffc0da', butterPinkB: '#fff2f7', butterPinkInk: 'rgba(255, 212, 230, 0.48)',
        swallowTop: '#88a4dc', swallowDeep: '#6680b8', swallowRim: '#c6dcff', swallowBelly: '#f4f8ff', swallowThroat: '#f4a696',
        moteA: '255,232,168', moteB: '255,204,226', bokeh: ['255,198,224', '255,230,168', '255,255,255'],
        windRibbon: 'rgba(255, 216, 236, 0.26)', sparkle: '255,244,252'
      },
      summer: {
        tint: [130, 212, 246], glow: [110, 216, 238], rainMist: [134, 196, 236], stormMist: [74, 102, 148],
        rainStroke: 'rgba(176, 228, 255, 0.46)', rainHighlight: 'rgba(244, 252, 255, 0.85)',
        stormRain: 'rgba(166, 220, 255, 0.58)', lightning: '#f4f8ff', lightningGlow: 'rgba(196, 224, 255, 0.72)',
        ripple: 'rgba(176, 230, 255, 0.50)', droplet: 'rgba(196, 238, 255, 0.74)',
        lotusA: '#6cc48c', lotusB: '#aeeab8', lotusVein: 'rgba(228, 255, 234, 0.50)', lotusInk: 'rgba(176, 240, 198, 0.30)',
        branchOut: '#566858', branchMain: '#7c9278', branchHi: 'rgba(218, 246, 206, 0.36)',
        leafA: '#5ec47a', leafB: '#a6ea9c', leafC: '#dffcc0', leafInk: 'rgba(168, 238, 178, 0.28)',
        budA: '#ffb6d0', budB: '#fff2f7',
        frogA: '#82d88e', frogB: '#c2f4b0', frogBelly: '#fbf8dc', frogInk: 'rgba(192, 246, 198, 0.36)', frogBlush: 'rgba(255, 166, 186, 0.58)',
        dragonBody: '#86dce8', dragonWing: 'rgba(196, 244, 255, 0.48)', dragonWingInk: 'rgba(214, 248, 255, 0.46)',
        fireflyCore: '#fff7b2', fireflyGlow: '255,236,126',
        moteA: '164,230,250', moteB: '255,236,142', bokeh: ['164,228,250', '255,238,162', '255,255,255']
      },
      autumn: {
        tint: [255, 196, 138], glow: [252, 170, 104], ray: [255, 212, 154],
        windRibbon: 'rgba(255, 214, 168, 0.26)', galeRibbon: 'rgba(255, 206, 148, 0.38)',
        branchOut: '#765e56', branchMain: '#a2867c', branchHi: 'rgba(255, 224, 192, 0.34)',
        ginkgoA: '#ffda78', ginkgoB: '#fff2b8', ginkgoInk: 'rgba(255, 234, 182, 0.32)',
        mapleA: '#f79480', mapleB: '#ffc284', mapleC: '#ffe8ae', mapleInk: 'rgba(255, 216, 180, 0.32)',
        birchA: '#f6c27a', birchB: '#ffe6ae', birchInk: 'rgba(255, 232, 184, 0.30)',
        reedA: '#c2a688', reedB: '#f4e0c2',
        gooseBody: '#c4bed6', gooseRim: '#ffdcac',
        moteA: '255,216,136', moteB: '255,186,154', bokeh: ['255,204,148', '255,228,176', '255,255,255'],
        sparkle: '255,232,186'
      },
      winter: {
        tint: [164, 206, 255], glow: [138, 190, 255], blizzardMist: [176, 212, 252],
        branchOut: '#5c6a84', branchMain: '#8496b2', branchHi: 'rgba(232, 244, 255, 0.54)',
        berryA: '#f7a6b4', berryB: '#ffe0e6',
        plumA: '#f490a4', plumB: '#ffe6ee', plumCore: '#ffe08a', plumInk: 'rgba(255, 204, 218, 0.34)',
        snowCore: '#d2e8ff', snowMid: '#edf6ff', snowHighlight: '#ffffff',
        snowGlow: 'rgba(182, 222, 255, 0.58)', snowDust: 'rgba(230, 244, 255, 0.82)',
        frostStroke: 'rgba(194, 228, 255, 0.58)', frostFill: 'rgba(218, 238, 255, 0.28)',
        ridgeTop: '#f6faff', ridgeMid: '#d6e9ff', ridgeShadow: 'rgba(136, 184, 240, 0.42)',
        snowmanLight: '#f8fbff', snowmanShade: '#c2daf6', snowmanInk: 'rgba(196, 224, 252, 0.40)',
        hatMain: '#84a8dc', hatTrim: '#f4f8ff',
        scarfA: '#f48692', scarfB: '#d25a6a', scarfStripe: '#fff2f4',
        carrot: '#ffb26e', twig: '#b4988a', blush: 'rgba(255, 174, 192, 0.56)',
        moteA: '188,224,255', moteB: '234,246,255', bokeh: ['180,218,255', '224,242,255', '255,255,255'],
        windRibbon: 'rgba(204, 232, 255, 0.34)', sparkle: '220,240,255'
      }
    }
  };

  /* ---------- 2D 梯度噪声与统一风场 ---------- */
  function createNoise2D() {
    var perm = new Uint8Array(512);
    var p = new Uint8Array(256);
    var i, j, tmp;
    for (i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) {
      j = (Math.random() * (i + 1)) | 0;
      tmp = p[i]; p[i] = p[j]; p[j] = tmp;
    }
    for (i = 0; i < 512; i++) perm[i] = p[i & 255];
    var gr = new Float32Array(256);
    for (i = 0; i < 256; i++) gr[i] = Math.random() * 2 - 1;

    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function lerp(a, b, t) { return a + (b - a) * t; }

    return function noise2(x, y) {
      var xi = Math.floor(x), yi = Math.floor(y);
      var xf = x - xi, yf = y - yi;
      var X = xi & 255, Y = yi & 255;
      var a = gr[perm[X + perm[Y]]];
      var b = gr[perm[X + 1 + perm[Y]]];
      var c = gr[perm[X + perm[Y + 1]]];
      var d = gr[perm[X + 1 + perm[Y + 1]]];
      var u = fade(xf), v = fade(yf);
      return lerp(lerp(a, b, u), lerp(c, d, u), v);
    };
  }

  function createWindField(opts) {
    opts = opts || {};
    var noise2 = createNoise2D();
    var baseMean = opts.baseMean !== undefined ? opts.baseMean : 14;
    var state = {
      base: baseMean,
      amp: 0,
      front: 0,
      speed: 0,
      active: false,
      sustained: 0,     // 持续大风/暴风雪/雷暴叠加风力 (0..1)
      sustainedMax: opts.sustainedMax || 180
    };

    function triggerSurge(strength, width) {
      var W = Math.max(400, width || 1280);
      state.amp = (opts.surgeMax || 135) * (strength || 1);
      state.front = -W * 0.35;
      state.speed = W * 0.36;
      state.active = true;
    }

    function setSustained(level) {
      state.sustained = level < 0 ? 0 : level > 1 ? 1 : level;
    }

    function update(dt, t, width) {
      var W = Math.max(400, width || 1280);
      state.base = baseMean + 9 * noise2(t * 0.055, 3.3);
      if (state.active) {
        state.front += state.speed * dt;
        if (state.front > W * 1.55) state.active = false;
      }
    }

    function surgeAt(x, width) {
      var W = Math.max(400, width || 1280);
      var wave = 0;
      if (state.active) {
        var d = (x - state.front) / (W * 0.22);
        wave = state.amp * Math.exp(-d * d);
      }
      return wave + state.sustained * state.sustainedMax;
    }

    function at(x, y, t, width) {
      var n1 = noise2(x * 0.0024 + t * 0.12, y * 0.0024);
      var n2 = noise2(x * 0.0028 - 7.1, y * 0.0028 + t * 0.1);
      var g = surgeAt(x, width);
      var turb = 20 + state.sustained * 36;
      return [state.base + g + n1 * turb, n2 * (12 + state.sustained * 18) - g * 0.08];
    }

    return {
      noise2: noise2,
      state: state,
      triggerSurge: triggerSurge,
      setSustained: setSustained,
      update: update,
      surgeAt: surgeAt,
      at: at
    };
  }

  /* ---------- Path2D 矢量绘图与精灵构造 ---------- */
  function makePath(d) { return new global.Path2D(d); }

  function makeCanvas(w, h, dpr) {
    var c = global.document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * dpr));
    c.height = Math.max(1, Math.round(h * dpr));
    var ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    return { canvas: c, ctx: ctx };
  }

  function drawPetalShape(ctx, p, variant) {
    var d = variant === 1
      ? 'M 16 27 C 8 23, 5 13, 10 6 C 12 3.5, 14.6 5.8, 16 8.4 C 17.4 5.8, 20 3.5, 22 6 C 27 13, 24 23, 16 27 Z'
      : 'M 14 25 C 6.5 21, 5.5 11, 11 4.5 C 13.8 3, 15.8 5.8, 16.8 7.8 C 19.8 5.2, 22.8 7.2, 22 13 C 21 19, 18 23, 14 25 Z';
    var path = makePath(d);
    var g = ctx.createLinearGradient(8, 4, 22, 27);
    g.addColorStop(0, p.petalC);
    g.addColorStop(0.52, p.petalB);
    g.addColorStop(1, p.petalA);
    ctx.fillStyle = g;
    ctx.fill(path);
    ctx.strokeStyle = p.petalStroke;
    ctx.lineWidth = 0.65;
    ctx.stroke(path);

    var hi = makePath('M 12 8 Q 10 15 13 22');
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 0.7;
    ctx.stroke(hi);
  }

  function drawSpringLeaf(ctx, p) {
    var body = makePath('M 3 15 C 9 6, 22 4, 33 12 C 25 21, 12 22, 3 15 Z');
    var g = ctx.createLinearGradient(3, 16, 33, 11);
    g.addColorStop(0, p.leafA);
    g.addColorStop(0.58, p.leafB);
    g.addColorStop(1, '#eafad4');
    ctx.fillStyle = g;
    ctx.fill(body);
    ctx.strokeStyle = p.leafStroke;
    ctx.lineWidth = 0.7;
    ctx.stroke(body);

    var veins = makePath('M 4 15 Q 17 13 31 12 M 11 14 L 15 9.5 M 18 13 L 22 9.5 M 14 14.5 L 18.5 18');
    ctx.strokeStyle = 'rgba(255,255,255,0.68)';
    ctx.lineWidth = 0.65;
    ctx.stroke(veins);
  }

  function drawBlossomAt(ctx, p, cx, cy, scale) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    var halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 23);
    halo.addColorStop(0, 'rgba(255,224,236,0.34)');
    halo.addColorStop(1, 'rgba(255,224,236,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, 23, 0, TAU); ctx.fill();

    var petalPath = makePath('M 0 0 C -6.2 -5.5, -6.8 -15, -2.5 -19 C -0.8 -15.8, 0.8 -15.8, 2.5 -19 C 6.8 -15, 6.2 -5.5, 0 0 Z');
    var hiArc = makePath('M -2.2 -13.5 Q -4.2 -8.5 -1.4 -4');
    for (var i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * TAU) / 5 - Math.PI / 2);
      var g = ctx.createLinearGradient(0, -19, 0, 0);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.18, p.petalC);
      g.addColorStop(0.55, p.petalB);
      g.addColorStop(1, p.petalA);
      ctx.fillStyle = g;
      ctx.fill(petalPath);
      ctx.strokeStyle = p.petalStroke;
      ctx.lineWidth = 0.68;
      ctx.stroke(petalPath);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 0.6;
      ctx.stroke(hiArc);
      ctx.restore();
    }

    var core = ctx.createRadialGradient(0, 0, 0, 0, 0, 6.2);
    core.addColorStop(0, '#fff9dc');
    core.addColorStop(0.5, 'rgba(248,176,198,0.68)');
    core.addColorStop(1, 'rgba(248,176,198,0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(0, 0, 6.2, 0, TAU); ctx.fill();

    ctx.strokeStyle = 'rgba(226,144,168,0.65)';
    ctx.fillStyle = p.stamen;
    ctx.lineWidth = 0.6;
    for (var s = 0; s < 9; s++) {
      var a = (s * TAU) / 9 + 0.18;
      var r = 4.6 + (s % 3) * 0.8;
      var sx = Math.cos(a) * r, sy = Math.sin(a) * r;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(sx, sy); ctx.stroke();
      ctx.beginPath(); ctx.arc(sx, sy, 1.05, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawSpringBud(ctx, p) {
    var bud = makePath('M 10 3 C 14 4, 15 11, 10 14 C 5 11, 6 4, 10 3 Z');
    var g = ctx.createLinearGradient(10, 3, 10, 14);
    g.addColorStop(0, '#fff5f9'); g.addColorStop(0.55, p.petalB); g.addColorStop(1, p.petalA);
    ctx.fillStyle = g; ctx.fill(bud);
    ctx.strokeStyle = p.petalStroke; ctx.lineWidth = 0.65; ctx.stroke(bud);
    var calyx = makePath('M 5.5 12 Q 10 18.5 14.5 12 Q 10 14 5.5 12 Z');
    ctx.fillStyle = p.leafA; ctx.fill(calyx);
  }

  function drawClover(ctx, p) {
    ctx.save(); ctx.translate(13, 13);
    var lobe = makePath('M 0 0 C -5 -2, -7 -9, -2.5 -10.5 L 0 -8 L 2.5 -10.5 C 7 -9, 5 -2, 0 0 Z');
    for (var i = 0; i < 3; i++) {
      ctx.save(); ctx.rotate((i * TAU) / 3);
      var g = ctx.createRadialGradient(0, -4, 1, 0, -5, 8);
      g.addColorStop(0, '#dff7c2'); g.addColorStop(1, p.leafA);
      ctx.fillStyle = g; ctx.fill(lobe);
      ctx.strokeStyle = p.leafStroke; ctx.lineWidth = 0.65; ctx.stroke(lobe);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawCosmos(ctx, p) {
    ctx.save(); ctx.translate(16, 16);
    var pet = makePath('M 0 -2 C -3.2 -5, -3.5 -12, -1 -13.5 L 0 -12 L 1 -13.5 C 3.5 -12, 3.2 -5, 0 -2 Z');
    for (var i = 0; i < 8; i++) {
      ctx.save(); ctx.rotate((i * TAU) / 8);
      var g = ctx.createLinearGradient(0, -3, 0, -13);
      g.addColorStop(0, p.petalB); g.addColorStop(0.55, '#fff8fb'); g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g; ctx.fill(pet);
      ctx.strokeStyle = p.petalStroke; ctx.lineWidth = 0.6; ctx.stroke(pet);
      ctx.restore();
    }
    var cg = ctx.createRadialGradient(-1, -1, 0.5, 0, 0, 4);
    cg.addColorStop(0, '#fff7be'); cg.addColorStop(1, '#f4c76e');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, 3.8, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawSpringBranch(ctx, p) {
    var mainTwig = makePath('M -4 8 C 44 18, 92 42, 148 56 C 186 66, 218 82, 242 104');
    var subTwig1 = makePath('M 66 32 C 92 16, 128 14, 166 24');
    var subTwig2 = makePath('M 118 48 C 134 74, 150 98, 178 122');
    ctx.strokeStyle = p.branchOut; ctx.lineWidth = 5.4; ctx.stroke(mainTwig);
    ctx.strokeStyle = p.branchMain; ctx.lineWidth = 3.8; ctx.stroke(mainTwig);
    ctx.lineWidth = 2.4; ctx.stroke(subTwig1); ctx.stroke(subTwig2);
    var blooms = [[42, 26, 0.78], [86, 34, 1.0], [134, 22, 0.82], [156, 58, 1.05], [174, 108, 0.88], [216, 86, 0.82]];
    for (var b = 0; b < blooms.length; b++) drawBlossomAt(ctx, p, blooms[b][0], blooms[b][1], blooms[b][2]);
  }

  function drawSpringBush(ctx, p) {
    var blades = [
      'M 28 112 C 20 84, 14 66, 24 48 C 32 68, 36 86, 40 112 Z',
      'M 52 112 C 46 78, 52 52, 68 34 C 66 62, 66 86, 68 112 Z',
      'M 88 112 C 84 74, 96 46, 116 30 C 110 60, 106 86, 104 112 Z',
      'M 122 112 C 128 76, 146 52, 166 40 C 154 68, 144 90, 138 112 Z',
      'M 152 112 C 166 84, 184 68, 202 58 C 186 82, 174 96, 168 112 Z'
    ];
    for (var i = 0; i < blades.length; i++) {
      var bp = makePath(blades[i]);
      var lg = ctx.createLinearGradient(0, 112, 0, 32);
      lg.addColorStop(0, p.leafA); lg.addColorStop(1, '#e6fad0');
      ctx.fillStyle = lg; ctx.fill(bp);
      ctx.strokeStyle = p.leafStroke; ctx.lineWidth = 0.65; ctx.stroke(bp);
    }
    var flowers = [[38, 70, 0.72], [72, 54, 0.9], [112, 46, 1.0], [150, 60, 0.88], [182, 76, 0.74]];
    for (var f = 0; f < flowers.length; f++) drawBlossomAt(ctx, p, flowers[f][0], flowers[f][1], flowers[f][2]);
  }

  function drawButterflyHalfWing(ctx, colA, colB, ink) {
    var upper = makePath('M 2 20 C 6 4, 21 0, 27 9 C 29 15, 22 22, 12 22 C 6 22, 3 22, 2 20 Z');
    var lower = makePath('M 2 22 C 12 22, 22 26, 18 34 Q 16 39 18 42 Q 13 39 11 35 C 7 35, 3 30, 2 22 Z');
    var ug = ctx.createLinearGradient(2, 22, 27, 4);
    ug.addColorStop(0, colA); ug.addColorStop(0.65, colB); ug.addColorStop(1, '#ffffff');
    ctx.fillStyle = ug; ctx.fill(upper);
    ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke(upper);

    var lg = ctx.createLinearGradient(2, 22, 18, 40);
    lg.addColorStop(0, colA); lg.addColorStop(1, colB);
    ctx.fillStyle = lg; ctx.fill(lower);
    ctx.strokeStyle = ink; ctx.lineWidth = 0.75; ctx.stroke(lower);

    var veins = makePath('M 4 20 Q 14 13 24 10 M 5 21 Q 14 18 22 17 M 4 24 Q 11 30 15 35');
    ctx.strokeStyle = 'rgba(255,255,255,0.72)'; ctx.lineWidth = 0.65; ctx.stroke(veins);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.arc(22, 10.5, 1.5, 0, TAU); ctx.arc(14, 33, 1.2, 0, TAU); ctx.fill();
  }

  function drawSwallow(ctx, p, beat) {
    var body = makePath('M 4 19 L 17 17 C 24 14, 36 13, 46 16 C 52 17, 56 18, 60 19 C 54 21, 46 23, 35 23 C 26 23, 20 21, 16 20 L 4 25 L 13 19.5 Z');
    var wingBack = beat
      ? makePath('M 28 17 C 26 27, 22 36, 15 41 C 23 36, 34 29, 40 20 Z')
      : makePath('M 28 16 C 24 8, 17 3, 10 2 C 20 4, 32 9, 41 16 Z');
    var wingFront = beat
      ? makePath('M 31 18 C 32 29, 27 38, 20 42 C 30 37, 40 29, 44 19 Z')
      : makePath('M 31 16 C 30 7, 24 2, 18 1 C 28 4, 38 10, 44 16 Z');
    ctx.fillStyle = p.swallowDeep; ctx.fill(wingBack);
    ctx.fillStyle = p.swallowTop; ctx.fill(body);
    ctx.fillStyle = p.swallowBelly;
    ctx.fill(makePath('M 24 20 C 31 22.5, 42 22.5, 50 20 C 44 19, 34 19, 24 20 Z'));
    ctx.fillStyle = p.swallowThroat;
    ctx.fill(makePath('M 48 18.5 C 51 18.2, 54 18.6, 56 19.3 C 53 20.4, 50 20.5, 47.5 19.8 Z'));
    ctx.fillStyle = p.swallowTop; ctx.fill(wingFront);
  }

  function drawLotusLeaf(ctx, p) {
    // 淡雅水彩荷叶（留足边距不裁边）
    var pad = makePath('M 86 40 L 148 21 C 164 31, 162 53, 132 64 C 94 74, 32 70, 15 53 C 3 40, 18 21, 54 15 C 86 10, 118 12, 138 17 Z');
    var g = ctx.createRadialGradient(80, 38, 8, 86, 40, 80);
    g.addColorStop(0, '#d8f6cc'); g.addColorStop(0.42, p.lotusB); g.addColorStop(1, p.lotusA);
    ctx.fillStyle = g; ctx.fill(pad);
    ctx.strokeStyle = p.lotusInk; ctx.lineWidth = 0.9; ctx.stroke(pad);

    var veins = makePath(
      'M 86 40 L 34 25 M 86 40 L 19 41 M 86 40 L 32 57 M 86 40 L 64 66 ' +
      'M 86 40 L 106 65 M 86 40 L 140 53 M 86 40 L 108 17 M 86 40 L 68 16'
    );
    ctx.strokeStyle = p.lotusVein; ctx.lineWidth = 0.8; ctx.stroke(veins);

    var dews = [[54, 34, 4.0], [114, 51, 3.0], [70, 52, 2.2]];
    for (var i = 0; i < dews.length; i++) {
      var dx = dews[i][0], dy = dews[i][1], dr = dews[i][2];
      var dg = ctx.createRadialGradient(dx - dr * 0.3, dy - dr * 0.3, 0.4, dx, dy, dr);
      dg.addColorStop(0, 'rgba(255,255,255,0.96)'); dg.addColorStop(0.6, 'rgba(210,245,255,0.52)'); dg.addColorStop(1, 'rgba(130,198,220,0.16)');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(dx, dy, dr, 0, TAU); ctx.fill();
    }
  }

  function drawLotusBud(ctx, p) {
    var stem = makePath('M 29 62 Q 28 48 29 36');
    ctx.strokeStyle = p.lotusA; ctx.lineWidth = 2.2; ctx.stroke(stem);
    var petals = [
      'M 29 44 C 11 40, 8 24, 16 14 C 22 22, 26 32, 29 44 Z',
      'M 29 44 C 47 40, 50 24, 42 14 C 36 22, 32 32, 29 44 Z',
      'M 29 45 C 16 36, 17 16, 29 6 C 41 16, 42 36, 29 45 Z'
    ];
    for (var i = 0; i < petals.length; i++) {
      var pp = makePath(petals[i]);
      var pg = ctx.createLinearGradient(29, 6, 29, 45);
      pg.addColorStop(0, p.budA); pg.addColorStop(0.55, p.budB); pg.addColorStop(1, '#ffffff');
      ctx.fillStyle = pg; ctx.fill(pp);
      ctx.strokeStyle = 'rgba(218, 146, 172, 0.34)'; ctx.lineWidth = 0.7; ctx.stroke(pp);
    }
  }

  function drawAnimeFrog(ctx, p, pose) {
    var isJump = pose === 'jump';
    var isCrouch = pose === 'crouch';
    ctx.save();
    if (isJump) {
      var backLeg = makePath('M 22 36 C 12 44, 6 52, 4 58 C 12 56, 20 50, 28 42 Z');
      ctx.fillStyle = p.frogA; ctx.fill(backLeg);
      ctx.strokeStyle = p.frogInk; ctx.lineWidth = 0.85; ctx.stroke(backLeg);

      var bodyJ = makePath('M 20 34 C 24 18, 42 12, 58 18 C 66 22, 66 32, 54 38 C 42 43, 26 42, 20 34 Z');
      var bgJ = ctx.createLinearGradient(26, 14, 54, 40);
      bgJ.addColorStop(0, '#dcf8c4'); bgJ.addColorStop(0.4, p.frogB); bgJ.addColorStop(1, p.frogA);
      ctx.fillStyle = bgJ; ctx.fill(bodyJ);
      ctx.strokeStyle = p.frogInk; ctx.stroke(bodyJ);

      ctx.fillStyle = p.frogBelly;
      ctx.fill(makePath('M 28 36 C 38 41, 52 38, 60 30 C 52 33, 40 34, 28 36 Z'));
      ctx.fillStyle = p.frogA;
      ctx.fill(makePath('M 52 32 C 58 38, 64 42, 68 42 C 64 46, 56 42, 48 36 Z'));

      drawFrogEye(ctx, p, 46, 16, 5.6, false);
      drawFrogEye(ctx, p, 57, 17, 5.2, false);
      ctx.fillStyle = p.frogBlush; ctx.beginPath(); ctx.ellipse(54, 25, 3.6, 2.0, 0, 0, TAU); ctx.fill();
    } else {
      var sy = isCrouch ? 0.84 : 1.0;
      var sx = isCrouch ? 1.1 : 1.0;
      ctx.translate(32, 48); ctx.scale(sx, sy); ctx.translate(-32, -48);

      ctx.fillStyle = 'rgba(64, 120, 86, 0.12)';
      ctx.beginPath(); ctx.ellipse(32, 49, 20, 4.5, 0, 0, TAU); ctx.fill();

      var legL = makePath('M 14 44 C 8 36, 12 28, 20 32 C 20 38, 20 44, 14 44 Z');
      var legR = makePath('M 50 44 C 56 36, 52 28, 44 32 C 44 38, 44 44, 50 44 Z');
      ctx.fillStyle = p.frogA; ctx.fill(legL); ctx.fill(legR);
      ctx.strokeStyle = p.frogInk; ctx.lineWidth = 0.85; ctx.stroke(legL); ctx.stroke(legR);

      var body = makePath('M 14 40 C 12 24, 21 16, 32 16 C 43 16, 52 24, 50 40 C 48 47, 16 47, 14 40 Z');
      var bg = ctx.createLinearGradient(32, 15, 32, 47);
      bg.addColorStop(0, '#def8c8'); bg.addColorStop(0.35, p.frogB); bg.addColorStop(1, p.frogA);
      ctx.fillStyle = bg; ctx.fill(body);
      ctx.strokeStyle = p.frogInk; ctx.lineWidth = 0.9; ctx.stroke(body);

      // 赛璐珞头顶柔白受光弧
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.2;
      ctx.stroke(makePath('M 24 20 Q 32 17.5 40 20'));

      ctx.fillStyle = p.frogBelly;
      ctx.fill(makePath('M 21 39 C 22 30, 42 30, 43 39 C 42 45, 22 45, 21 39 Z'));

      ctx.strokeStyle = p.frogInk; ctx.lineWidth = 1.35;
      ctx.stroke(makePath('M 22 45 L 18 48 M 24 45 L 23 49 M 42 45 L 46 48 M 40 45 L 41 49'));

      drawFrogEye(ctx, p, 22, 16, 6.4, pose === 'blink');
      drawFrogEye(ctx, p, 42, 16, 6.4, pose === 'blink');

      // 二次元腮红 + 细斜线 //
      ctx.fillStyle = p.frogBlush;
      ctx.beginPath(); ctx.ellipse(18.5, 26, 4.2, 2.2, 0, 0, TAU); ctx.ellipse(45.5, 26, 4.2, 2.2, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(232,118,142,0.5)'; ctx.lineWidth = 0.7;
      ctx.stroke(makePath('M 17 27 L 18.2 25 M 19 27 L 20.2 25 M 44 27 L 45.2 25 M 46 27 L 47.2 25'));

      ctx.strokeStyle = p.frogInk; ctx.lineWidth = 1.15;
      ctx.stroke(makePath('M 27.5 27.2 Q 32 30.6 36.5 27.2'));
    }
    ctx.restore();
  }

  function drawFrogEye(ctx, p, x, y, r, closed) {
    ctx.fillStyle = p.frogB;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = p.frogInk; ctx.lineWidth = 0.85; ctx.stroke();

    if (closed) {
      ctx.strokeStyle = '#386244'; ctx.lineWidth = 1.3;
      ctx.stroke(makePath('M ' + (x - r * 0.48) + ' ' + (y + 0.6) + ' Q ' + x + ' ' + (y - r * 0.46) + ' ' + (x + r * 0.48) + ' ' + (y + 0.6)));
    } else {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0, TAU); ctx.fill();
      var iris = ctx.createLinearGradient(x, y - r * 0.5, x, y + r * 0.5);
      iris.addColorStop(0, '#234232'); iris.addColorStop(0.65, '#34664a'); iris.addColorStop(1, '#78c88c');
      ctx.fillStyle = iris; ctx.beginPath(); ctx.arc(x + 0.3, y, r * 0.48, 0, TAU); ctx.fill();
      // 二次元双眼高光点 + 下缘反光月牙
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x - 1.0, y - 1.4, r * 0.22, 0, TAU); ctx.arc(x + 1.5, y + 1.2, r * 0.1, 0, TAU); ctx.fill();
    }
  }

  function drawDragonfly(ctx, p) {
    // 侧面灵动二次元水彩蜻蜓（朝右，scenes.js 可按飞行方向翻转并叠加高频透明双翅）
    // 优雅分节渐细水蓝绿长尾（带淡紫尾尖与白色节环）
    var tailGrad = ctx.createLinearGradient(6, 20, 34, 18);
    tailGrad.addColorStop(0, '#a8c6ff');
    tailGrad.addColorStop(0.45, '#68d4dc');
    tailGrad.addColorStop(1, p.dragonBody);
    ctx.strokeStyle = tailGrad;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.stroke(makePath('M 33 19 Q 21 20, 8 22.5'));
    // 精致尾节高光环
    ctx.strokeStyle = 'rgba(255,255,255,0.78)';
    ctx.lineWidth = 0.85;
    ctx.stroke(makePath('M 27 18.2 L 26.8 21.0 M 21.5 18.8 L 21.2 21.6 M 16 19.6 L 15.8 22.2 M 11 20.6 L 10.8 23.0'));

    // 淡雅半透明基础小翅（静止/减弱动态时亦显精致）
    var wings = [
      'M 34 17 C 27 6, 15 5, 16 11 C 18 15, 27 17, 34 18 Z',
      'M 33 18 C 25 10, 14 11, 16 16 C 19 19, 27 19, 33 18.5 Z'
    ];
    for (var i = 0; i < wings.length; i++) {
      var wp = makePath(wings[i]);
      ctx.fillStyle = p.dragonWing; ctx.fill(wp);
      ctx.strokeStyle = p.dragonWingInk; ctx.lineWidth = 0.6; ctx.stroke(wp);
    }

    // 圆润珠光胸部
    var thorG = ctx.createRadialGradient(36, 17, 1, 36.5, 18.5, 6);
    thorG.addColorStop(0, '#c8faf6');
    thorG.addColorStop(0.55, '#62cdd4');
    thorG.addColorStop(1, p.dragonBody);
    ctx.fillStyle = thorG;
    ctx.beginPath(); ctx.ellipse(36.5, 18.5, 5.4, 3.8, -0.1, 0, TAU); ctx.fill();
    ctx.strokeStyle = p.dragonWingInk; ctx.lineWidth = 0.65; ctx.stroke();

    // 萌系大眼小脑袋（翠蓝渐变复眼 + 双星高光点）
    var headG = ctx.createRadialGradient(43.5, 16.5, 0.8, 44, 17.5, 4.8);
    headG.addColorStop(0, '#e6fffa');
    headG.addColorStop(0.5, '#5cc8d4');
    headG.addColorStop(1, '#2d7a94');
    ctx.fillStyle = headG;
    ctx.beginPath(); ctx.arc(44, 17.5, 4.3, 0, TAU); ctx.fill();
    // 亮晶晶大复眼
    ctx.fillStyle = '#204d66';
    ctx.beginPath(); ctx.ellipse(45.2, 16.8, 2.6, 3.1, 0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(44.5, 15.6, 1.15, 0, TAU); ctx.arc(46.1, 17.8, 0.55, 0, TAU); ctx.fill();
    // 淡淡萌系粉颊点
    ctx.fillStyle = 'rgba(255, 180, 198, 0.55)';
    ctx.beginPath(); ctx.arc(43.0, 19.6, 1.1, 0, TAU); ctx.fill();
  }

  function drawGinkgo(ctx, p) {
    var fan = makePath(
      'M 20 34 C 17 26, 8 23, 5 14 C 5 8, 12 4, 18 7 C 19.5 8, 20 11, 20 12 ' +
      'C 20 11, 20.5 8, 22 7 C 28 4, 35 8, 35 14 C 32 23, 23 26, 20 34 Z'
    );
    var g = ctx.createLinearGradient(20, 4, 20, 34);
    g.addColorStop(0, '#fff7cc'); g.addColorStop(0.42, p.ginkgoB); g.addColorStop(1, p.ginkgoA);
    ctx.fillStyle = g; ctx.fill(fan);
    ctx.strokeStyle = p.ginkgoInk; ctx.lineWidth = 0.72; ctx.stroke(fan);
    ctx.stroke(makePath('M 20 34 Q 19 38 17 41 M 20 32 L 10 12 M 20 32 L 15 9 M 20 32 L 25 9 M 20 32 L 30 12'));
  }

  function drawMaple(ctx, p) {
    var leaf = makePath(
      'M 23 36 L 20 31 L 10 33 L 13 26 L 4 21 L 12 18 L 10 11 L 18 14 ' +
      'L 23 3 L 28 14 L 36 11 L 34 18 L 42 21 L 33 26 L 36 33 L 26 31 Z'
    );
    var g = ctx.createLinearGradient(23, 3, 23, 38);
    g.addColorStop(0, p.mapleA); g.addColorStop(0.52, p.mapleB); g.addColorStop(1, p.mapleC);
    ctx.fillStyle = g; ctx.fill(leaf);
    ctx.strokeStyle = p.mapleInk; ctx.lineWidth = 0.72; ctx.stroke(leaf);
    ctx.stroke(makePath('M 23 44 Q 23 39 23 34 M 23 33 L 23 8 M 23 31 L 10 21 M 23 31 L 36 21 M 23 33 L 13 31 M 23 33 L 33 31'));
  }

  function drawBirch(ctx, p) {
    var leaf = makePath('M 18 33 C 9 28, 6 16, 18 4 C 30 16, 27 28, 18 33 Z');
    var g = ctx.createLinearGradient(18, 4, 18, 34);
    g.addColorStop(0, '#fff4cf'); g.addColorStop(0.45, p.birchB); g.addColorStop(1, p.birchA);
    ctx.fillStyle = g; ctx.fill(leaf);
    ctx.strokeStyle = p.birchInk; ctx.lineWidth = 0.7; ctx.stroke(leaf);
    ctx.stroke(makePath('M 18 38 L 18 7 M 18 25 L 12 19 M 18 20 L 24 14'));
  }

  function drawGoose(ctx, p, wingsUp) {
    var body = makePath('M 8 17 C 16 15, 28 15, 38 15.5 L 46 14.5 L 44 17 C 35 19, 20 19.5, 8 17 Z');
    var wing = wingsUp
      ? makePath('M 20 16 C 17 9, 12 4, 7 2 C 16 4, 24 9, 30 16 Z')
      : makePath('M 20 17 C 18 23, 14 27, 9 29 C 17 27, 25 23, 30 17 Z');
    ctx.fillStyle = p.gooseBody; ctx.fill(wing); ctx.fill(body);
    ctx.strokeStyle = p.gooseRim; ctx.lineWidth = 0.95;
    ctx.stroke(makePath('M 14 18 C 23 19.2, 34 18.8, 42 16.8'));
  }

  function drawSnowCrystal(ctx, p, style) {
    var cx = 22, cy = 22;
    ctx.save(); ctx.translate(cx, cy);
    if (style === 3) {
      // 3) 真实自然蓬松雪绒团（多层错位柔羽辐射渐变，浅色模式用柔冰灰蓝实心避免白底“空心泡泡”感）
      var isLightSnow = p.snowCore === '#88b8ee';
      var lobes = [
        [0, 0, 12.0, 0.92],
        [-3.4, -2.2, 7.6, 0.78],
        [3.6, -1.5, 7.2, 0.74],
        [-1.6, 3.2, 7.0, 0.72],
        [2.5, 2.8, 6.4, 0.68]
      ];
      for (var li = 0; li < lobes.length; li++) {
        var lb = lobes[li];
        var g = ctx.createRadialGradient(lb[0], lb[1], 0.4, lb[0], lb[1], lb[2]);
        if (isLightSnow) {
          g.addColorStop(0, 'rgba(196, 220, 248, ' + (lb[3] * 0.85) + ')');
          g.addColorStop(0.50, 'rgba(176, 208, 244, ' + (lb[3] * 0.48) + ')');
          g.addColorStop(1, 'rgba(176, 208, 244, 0)');
        } else {
          g.addColorStop(0, 'rgba(255, 255, 255, ' + lb[3] + ')');
          g.addColorStop(0.45, p.snowMid);
          g.addColorStop(0.78, p.snowGlow);
          g.addColorStop(1, 'rgba(180, 218, 255, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(lb[0], lb[1], lb[2], 0, TAU); ctx.fill();
      }
      var coreG = ctx.createRadialGradient(-0.8, -0.8, 0.4, 0, 0, 5.8);
      coreG.addColorStop(0, isLightSnow ? 'rgba(232, 243, 255, 0.92)' : 'rgba(255, 255, 255, 0.96)');
      coreG.addColorStop(1, 'rgba(210, 232, 255, 0)');
      ctx.fillStyle = coreG;
      ctx.beginPath(); ctx.arc(0, 0, 5.8, 0, TAU); ctx.fill();
      ctx.restore();
      return;
    }

    // 1 & 2) 极纤细轻透冰晶雪花（细腻羽状枝杈 + 通透冰光晕，告别粗硬贴图感）
    var r = style === 1 ? 15.5 : 14;
    var glowG = ctx.createRadialGradient(0, 0, 0.8, 0, 0, r + 4.5);
    glowG.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    glowG.addColorStop(0.45, p.snowGlow);
    glowG.addColorStop(1, 'rgba(180, 218, 255, 0)');
    ctx.fillStyle = glowG; ctx.beginPath(); ctx.arc(0, 0, r + 4.5, 0, TAU); ctx.fill();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var i = 0; i < 6; i++) {
      ctx.save(); ctx.rotate((i * Math.PI) / 3);
      var branch = style === 1
        ? makePath('M 0 -2.2 L 0 -14.5 M 0 -5.5 L -3.4 -8.8 M 0 -5.5 L 3.4 -8.8 M 0 -9.4 L -3.2 -12.4 M 0 -9.4 L 3.2 -12.4 M 0 -12.2 L -1.6 -13.8 M 0 -12.2 L 1.6 -13.8')
        : makePath('M 0 -2 L 0 -13.5 M 0 -6.4 L -3.8 -8.6 M 0 -6.4 L 3.8 -8.6 M 0 -10.2 L -2.2 -12.2 M 0 -10.2 L 2.2 -12.2');
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = p.snowCore; ctx.lineWidth = 1.05; ctx.stroke(branch);
      ctx.globalAlpha = 0.92;
      ctx.strokeStyle = p.snowHighlight; ctx.lineWidth = 0.55; ctx.stroke(branch);
      if (style === 2) {
        ctx.fillStyle = p.snowHighlight;
        ctx.beginPath(); ctx.arc(0, -13.5, 0.9, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 0.78;
    var hex = makePath('M 0 -3.2 L 2.8 -1.6 L 2.8 1.6 L 0 3.2 L -2.8 1.6 L -2.8 -1.6 Z');
    ctx.fillStyle = p.snowHighlight; ctx.fill(hex);
    ctx.strokeStyle = p.snowCore; ctx.lineWidth = 0.55; ctx.stroke(hex);
    ctx.restore();
  }

  function drawSnowFluff(ctx, p) {
    // 轻柔羽化雪粉绒粒（浅色模式实心柔粉冰蓝、深色模式通透雪白，杜绝白底“空心泡泡”感）
    var isLightSnow = p.snowCore === '#88b8ee';
    var g = ctx.createRadialGradient(11.5, 11.5, 0.4, 12, 12, 10.2);
    if (isLightSnow) {
      g.addColorStop(0, 'rgba(182, 212, 246, 0.90)');
      g.addColorStop(0.42, 'rgba(168, 202, 242, 0.52)');
      g.addColorStop(0.76, 'rgba(168, 202, 242, 0.16)');
      g.addColorStop(1, 'rgba(168, 202, 242, 0)');
    } else {
      g.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
      g.addColorStop(0.32, p.snowMid);
      g.addColorStop(0.68, p.snowGlow);
      g.addColorStop(1, 'rgba(180, 218, 255, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(12, 12, 10.2, 0, TAU); ctx.fill();
  }

  function drawFrostCorner(ctx, p) {
    var glowG = ctx.createRadialGradient(14, 14, 2, 24, 22, 86);
    glowG.addColorStop(0, p.frostFill); glowG.addColorStop(0.55, 'rgba(196,226,255,0.14)'); glowG.addColorStop(1, 'rgba(196,226,255,0)');
    ctx.fillStyle = glowG; ctx.fillRect(0, 0, 130, 90);
    var fronds = [
      'M 4 8 C 28 8, 56 10, 114 6', 'M 8 4 C 10 26, 10 50, 6 78',
      'M 8 8 C 28 18, 46 30, 62 46',
      'M 26 8 L 36 18 M 48 8 L 60 17 M 74 8 L 86 15',
      'M 8 24 L 19 32 M 8 44 L 18 52 M 34 24 L 30 36 M 34 24 L 46 22'
    ];
    ctx.strokeStyle = p.frostStroke; ctx.lineWidth = 1.1;
    for (var i = 0; i < fronds.length; i++) ctx.stroke(makePath(fronds[i]));
    ctx.fillStyle = p.snowHighlight;
    var stars = [[18, 16, 2.0], [44, 14, 1.6], [62, 46, 1.8], [16, 46, 1.5], [88, 12, 1.5]];
    for (var s = 0; s < stars.length; s++) { ctx.beginPath(); ctx.arc(stars[s][0], stars[s][1], stars[s][2], 0, TAU); ctx.fill(); }
  }

  function drawSnowball(ctx, p, cx, cy, rx, ry) {
    var g = ctx.createRadialGradient(cx - rx * 0.28, cy - ry * 0.28, rx * 0.12, cx, cy, rx * 1.16);
    g.addColorStop(0, p.snowmanLight); g.addColorStop(0.68, p.snowmanLight); g.addColorStop(1, p.snowmanShade);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = p.snowmanInk; ctx.lineWidth = 0.85; ctx.stroke();
  }

  function drawSnowmanBody(ctx, p) {
    // 柔和雪丘底座
    var mound = makePath('M 10 116 C 24 106, 72 106, 86 116 C 88 121, 8 121, 10 116 Z');
    var mg = ctx.createLinearGradient(48, 106, 48, 122);
    mg.addColorStop(0, p.ridgeTop); mg.addColorStop(1, p.ridgeMid);
    ctx.fillStyle = mg; ctx.fill(mound);
    ctx.strokeStyle = p.snowmanInk; ctx.lineWidth = 0.75; ctx.stroke(mound);

    // 树枝小手 + 暖萌珊瑚小红手套
    ctx.strokeStyle = p.twig; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
    ctx.stroke(makePath('M 26 78 L 11 66 M 70 78 L 85 66'));
    ctx.fillStyle = p.scarfA;
    ctx.beginPath(); ctx.ellipse(9.5, 64.5, 4.2, 3.4, -0.5, 0, TAU); ctx.ellipse(86.5, 64.5, 4.2, 3.4, 0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = p.scarfStripe;
    ctx.beginPath(); ctx.ellipse(12.2, 66.8, 2.2, 1.3, 0.7, 0, TAU); ctx.ellipse(83.8, 66.8, 2.2, 1.3, -0.7, 0, TAU); ctx.fill();

    // 圆滚滚二次元 Q 版雪球身体与脑袋
    drawSnowball(ctx, p, 48, 92, 24.5, 21.5);
    drawSnowball(ctx, p, 48, 56.5, 18.2, 17.2);

    // 两颗缝线小纽扣
    ctx.fillStyle = '#5a6e8c';
    ctx.beginPath(); ctx.arc(48, 84, 2.2, 0, TAU); ctx.arc(48, 95, 2.2, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(47.3, 83.4, 0.7, 0, TAU); ctx.arc(47.3, 94.4, 0.7, 0, TAU); ctx.fill();

    // 二次元大亮眼 (41.2, 54.0) & (54.8, 54.0) + 星点高光 + 淡粉斜线腮红
    ctx.fillStyle = '#2a3d5c';
    ctx.beginPath(); ctx.arc(41.2, 54.0, 2.8, 0, TAU); ctx.arc(54.8, 54.0, 2.8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(40.2, 52.9, 1.1, 0, TAU); ctx.arc(53.8, 52.9, 1.1, 0, TAU);
    ctx.arc(42.2, 55.1, 0.5, 0, TAU); ctx.arc(55.8, 55.1, 0.5, 0, TAU); ctx.fill();

    ctx.fillStyle = p.blush;
    ctx.beginPath(); ctx.ellipse(36.8, 58.6, 3.6, 2.0, 0, 0, TAU); ctx.ellipse(59.2, 58.6, 3.6, 2.0, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(232,124,146,0.48)'; ctx.lineWidth = 0.65;
    ctx.stroke(makePath('M 35.6 59.4 L 36.6 57.8 M 37.4 59.4 L 38.4 57.8 M 57.8 59.4 L 58.8 57.8 M 59.6 59.4 L 60.6 57.8'));

    // 圆润小胡萝卜鼻 + 甜美小猫嘴
    ctx.fillStyle = p.carrot;
    ctx.fill(makePath('M 48 56.0 Q 54 56.8, 56.2 58.0 Q 54 59.5, 48 60.0 Z'));
    ctx.fillStyle = 'rgba(255,244,224,0.65)';
    ctx.beginPath(); ctx.ellipse(50.5, 57.4, 1.6, 0.55, 0.15, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#526888'; ctx.lineWidth = 1.05; ctx.lineCap = 'round';
    ctx.stroke(makePath('M 44.4 62.2 Q 46.2 64.4 48 62.6 Q 49.8 64.4 51.6 62.2'));

    // 脖颈围巾环（帽子与换装配饰由 scenes.js 统一动态渲染，彻底杜绝叠帽错位；尾端由 Verlet 绳索物理实时飘动）
    var neck = makePath('M 32.5 68.2 C 40 72.5, 56 72.5, 63.5 68.2 C 65.5 73.2, 56 77.5, 48 77.5 C 40 77.5, 30.5 73.2, 32.5 68.2 Z');
    var ng = ctx.createLinearGradient(33, 68, 63, 76);
    ng.addColorStop(0, p.scarfA); ng.addColorStop(1, p.scarfB);
    ctx.fillStyle = ng; ctx.fill(neck);
  }

  function drawSnowmanScarfTail(ctx, p) {
    var tail = makePath('M 4 8 C 16 10, 30 14, 42 24 C 38 29, 32 32, 27 32 C 18 24, 10 19, 3 16 Z');
    var g = ctx.createLinearGradient(4, 8, 40, 30);
    g.addColorStop(0, p.scarfA); g.addColorStop(1, p.scarfB);
    ctx.fillStyle = g; ctx.fill(tail);
    ctx.strokeStyle = p.scarfStripe; ctx.lineWidth = 1.3;
    ctx.stroke(makePath('M 25 22 L 32 18 M 30 26 L 37 22 M 38 27 L 44 31 M 34 30 L 39 35 M 29 31 L 33 37'));
  }

  function drawSummerLeaf(ctx, p, variant) {
    var lf = makePath(variant === 1
      ? 'M 4 15 C 10 5, 25 4, 35 15 C 25 26, 10 25, 4 15 Z'
      : 'M 4 15 C 12 7, 26 7, 34 15 C 26 23, 12 23, 4 15 Z');
    var g = ctx.createLinearGradient(4, 15, 35, 15);
    g.addColorStop(0, p.leafA);
    g.addColorStop(0.58, p.leafB);
    g.addColorStop(1, p.leafC);
    ctx.fillStyle = g; ctx.fill(lf);
    ctx.strokeStyle = p.leafInk; ctx.lineWidth = 0.72; ctx.stroke(lf);
    ctx.strokeStyle = 'rgba(246, 255, 232, 0.65)'; ctx.lineWidth = 0.8;
    ctx.stroke(makePath('M 6 15 Q 19 14.5 32 15 M 14 15 L 19 10.5 M 16 15 L 21 19.5 M 22 15 L 26 11.5'));
  }

  function drawWinterPlum(ctx, p) {
    // 东方唯美五瓣圆润红梅花（不同于樱花的缺口花瓣，更圆润雅致）
    ctx.save();
    ctx.translate(20, 20);
    for (var i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i / 5) * TAU - Math.PI / 2);
      var g = ctx.createRadialGradient(0, -4, 1, 0, -9, 9.5);
      g.addColorStop(0, p.plumA);
      g.addColorStop(0.55, p.plumB);
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, -8.5, 6.2, 7.2, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = p.plumInk; ctx.lineWidth = 0.65; ctx.stroke();
      ctx.restore();
    }
    // 暖金梅蕊
    ctx.strokeStyle = p.plumCore; ctx.lineWidth = 0.8;
    for (var s = 0; s < 7; s++) {
      var a = (s / 7) * TAU;
      var rx = Math.cos(a) * 5.2, ry = Math.sin(a) * 5.2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(rx, ry); ctx.stroke();
      ctx.fillStyle = '#fff6d4'; ctx.beginPath(); ctx.arc(rx, ry, 1.0, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = p.plumA; ctx.beginPath(); ctx.arc(0, 0, 2.0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawWinterPlumBud(ctx, p) {
    var bud = makePath('M 10 3 C 14.5 6.5, 14.8 13, 10 15.5 C 5.2 13, 5.5 6.5, 10 3 Z');
    var g = ctx.createLinearGradient(10, 3, 10, 15);
    g.addColorStop(0, p.plumB); g.addColorStop(1, p.plumA);
    ctx.fillStyle = g; ctx.fill(bud);
    ctx.strokeStyle = p.plumInk; ctx.lineWidth = 0.65; ctx.stroke(bud);
    ctx.fillStyle = '#6c5a66';
    ctx.fill(makePath('M 6.8 14 C 8.5 16.5, 11.5 16.5, 13.2 14 L 10 17.8 Z'));
  }

  function drawWinterBerry(ctx, p) {
    var pts = [[10, 12, 3.6], [16, 15, 3.2], [12, 18, 3.0]];
    for (var i = 0; i < pts.length; i++) {
      var bx = pts[i][0], by = pts[i][1], br = pts[i][2];
      var g = ctx.createRadialGradient(bx - 1, by - 1, 0.5, bx, by, br);
      g.addColorStop(0, p.berryB); g.addColorStop(1, p.berryA);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(bx - 1.1, by - 1.1, 0.9, 0, TAU); ctx.fill();
    }
  }

  var SPRITE_SPECS = {
    petal1: { w: 32, h: 32, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawPetalShape(ctx, P.spring, 1); } },
    petal2: { w: 28, h: 28, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawPetalShape(ctx, P.spring, 2); } },
    leafSpring: { w: 36, h: 28, ax: 0.1, ay: 0.5, draw: function (ctx, P) { drawSpringLeaf(ctx, P.spring); } },
    flowerBlossom: { w: 48, h: 48, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawBlossomAt(ctx, P.spring, 24, 24, 1); } },
    branchSpring: { w: 260, h: 140, ax: 0.0, ay: 0.0, draw: function (ctx, P) { drawSpringBranch(ctx, P.spring); } },
    bushSpring: { w: 220, h: 116, ax: 0.5, ay: 1.0, draw: function (ctx, P) { drawSpringBush(ctx, P.spring); } },
    butterflyBlue: { w: 30, h: 44, ax: 0.0, ay: 0.5, draw: function (ctx, P) { drawButterflyHalfWing(ctx, P.spring.butterBlueA, P.spring.butterBlueB, P.spring.butterBlueInk); } },
    butterflyPink: { w: 30, h: 44, ax: 0.0, ay: 0.5, draw: function (ctx, P) { drawButterflyHalfWing(ctx, P.spring.butterPinkA, P.spring.butterPinkB, P.spring.butterPinkInk); } },
    swallowGlide: { w: 64, h: 32, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawSwallow(ctx, P.spring, false); } },
    swallowBeat: { w: 64, h: 46, ax: 0.5, ay: 0.42, draw: function (ctx, P) { drawSwallow(ctx, P.spring, true); } },
    lotusLeaf: { w: 168, h: 74, ax: 0.5, ay: 0.55, draw: function (ctx, P) { drawLotusLeaf(ctx, P.summer); } },
    lotusBud: { w: 58, h: 64, ax: 0.5, ay: 0.9, draw: function (ctx, P) { drawLotusBud(ctx, P.summer); } },
    frogIdle: { w: 64, h: 56, ax: 0.5, ay: 0.86, draw: function (ctx, P) { drawAnimeFrog(ctx, P.summer, 'idle'); } },
    frogBlink: { w: 64, h: 56, ax: 0.5, ay: 0.86, draw: function (ctx, P) { drawAnimeFrog(ctx, P.summer, 'blink'); } },
    frogCrouch: { w: 64, h: 56, ax: 0.5, ay: 0.86, draw: function (ctx, P) { drawAnimeFrog(ctx, P.summer, 'crouch'); } },
    frogJump: { w: 74, h: 62, ax: 0.5, ay: 0.6, draw: function (ctx, P) { drawAnimeFrog(ctx, P.summer, 'jump'); } },
    dragonfly: { w: 58, h: 40, ax: 0.5, ay: 0.45, draw: function (ctx, P) { drawDragonfly(ctx, P.summer); } },
    ginkgo: { w: 40, h: 44, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawGinkgo(ctx, P.autumn); } },
    maple: { w: 46, h: 46, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawMaple(ctx, P.autumn); } },
    birch: { w: 36, h: 40, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawBirch(ctx, P.autumn); } },
    gooseUp: { w: 48, h: 32, ax: 0.5, ay: 0.55, draw: function (ctx, P) { drawGoose(ctx, P.autumn, true); } },
    gooseDown: { w: 48, h: 32, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawGoose(ctx, P.autumn, false); } },
    snowCrystal1: { w: 44, h: 44, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawSnowCrystal(ctx, P.winter, 1); } },
    snowCrystal2: { w: 44, h: 44, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawSnowCrystal(ctx, P.winter, 2); } },
    snowCrystal3: { w: 44, h: 44, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawSnowCrystal(ctx, P.winter, 3); } },
    frostCorner: { w: 130, h: 90, ax: 0.0, ay: 0.0, draw: function (ctx, P) { drawFrostCorner(ctx, P.winter); } },
    snowmanBody: { w: 96, h: 124, ax: 0.5, ay: 0.94, draw: function (ctx, P) { drawSnowmanBody(ctx, P.winter); } },
    snowmanScarf: { w: 50, h: 42, ax: 0.1, ay: 0.24, draw: function (ctx, P) { drawSnowmanScarfTail(ctx, P.winter); } }
  };

  var EXTRA_SPECS = {
    budSpring: { w: 20, h: 20, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawSpringBud(ctx, P.spring); } },
    clover: { w: 26, h: 26, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawClover(ctx, P.spring); } },
    cosmos: { w: 32, h: 32, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawCosmos(ctx, P.spring); } },
    summerLeafA: { w: 38, h: 30, ax: 0.12, ay: 0.5, draw: function (ctx, P) { drawSummerLeaf(ctx, P.summer, 1); } },
    snowFluff: { w: 24, h: 24, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawSnowFluff(ctx, P.winter); } },
    summerLeafB: { w: 38, h: 30, ax: 0.12, ay: 0.5, draw: function (ctx, P) { drawSummerLeaf(ctx, P.summer, 2); } },
    winterPlum: { w: 40, h: 40, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawWinterPlum(ctx, P.winter); } },
    winterPlumBud: { w: 20, h: 20, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawWinterPlumBud(ctx, P.winter); } },
    winterBerry: { w: 24, h: 24, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawWinterBerry(ctx, P.winter); } }
  };

  function createSpriteBank(theme, dpr) {
    var bank = {
      theme: theme === 'dark' ? 'dark' : 'light',
      dpr: Math.min(Math.max(Number(dpr) || 1, 1), 2),
      _cache: Object.create(null),
      _soft: Object.create(null),
      _fx: Object.create(null),
      get: function (key) {
        if (this._cache[key]) return this._cache[key];
        var spec = SPRITE_SPECS[key] || EXTRA_SPECS[key];
        if (!spec) return null;
        var P = PALETTES[this.theme] || PALETTES.light;
        var built = makeCanvas(spec.w, spec.h, this.dpr);
        spec.draw(built.ctx, P);
        var entry = { canvas: built.canvas, w: spec.w, h: spec.h, ax: spec.ax, ay: spec.ay };
        this._cache[key] = entry;
        return entry;
      },
      // 景深虚化版本（远景/近景颗粒柔焦）
      getSoft: function (key) {
        if (this._soft[key]) return this._soft[key];
        var base = this.get(key);
        if (!base) return null;
        var pad = 6;
        var built = makeCanvas(base.w + pad * 2, base.h + pad * 2, this.dpr);
        try { built.ctx.filter = 'blur(2.2px)'; } catch (e) {}
        built.ctx.drawImage(base.canvas, pad, pad, base.w, base.h);
        var entry = { canvas: built.canvas, w: base.w + pad * 2, h: base.h + pad * 2, ax: base.ax, ay: base.ay };
        this._soft[key] = entry;
        return entry;
      },
      // 光尘/萤火虫/冰晶柔光印章
      getGlow: function (rgbStr) {
        var k = 'g:' + rgbStr;
        if (this._fx[k]) return this._fx[k];
        var s = 64, built = makeCanvas(s, s, 1);
        var g = built.ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        g.addColorStop(0, 'rgba(' + rgbStr + ',1)');
        g.addColorStop(0.18, 'rgba(' + rgbStr + ',0.78)');
        g.addColorStop(0.46, 'rgba(' + rgbStr + ',0.20)');
        g.addColorStop(1, 'rgba(' + rgbStr + ',0)');
        built.ctx.fillStyle = g;
        built.ctx.fillRect(0, 0, s, s);
        var entry = { canvas: built.canvas, w: s, h: s };
        this._fx[k] = entry;
        return entry;
      },
      // 柔和散景大光斑印章
      getBokeh: function (rgbStr) {
        var k = 'b:' + rgbStr;
        if (this._fx[k]) return this._fx[k];
        var s = 96, built = makeCanvas(s, s, 1);
        var g = built.ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        g.addColorStop(0, 'rgba(' + rgbStr + ',0.44)');
        g.addColorStop(0.76, 'rgba(' + rgbStr + ',0.62)');
        g.addColorStop(0.90, 'rgba(' + rgbStr + ',0.86)');
        g.addColorStop(1, 'rgba(' + rgbStr + ',0)');
        built.ctx.fillStyle = g;
        built.ctx.beginPath(); built.ctx.arc(s / 2, s / 2, s / 2, 0, TAU); built.ctx.fill();
        var entry = { canvas: built.canvas, w: s, h: s };
        this._fx[k] = entry;
        return entry;
      },
      // 离屏缓存柔光云雾团纹理（借鉴 greywen/web-weather FogPuff）
      getFogPuff: function () {
        var k = 'fog:' + this.theme;
        if (this._fx[k]) return this._fx[k];
        var s = 128, built = makeCanvas(s, s, 1);
        var c = this.theme === 'dark' ? '156,176,208' : '226,234,244';
        var g = built.ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        g.addColorStop(0, 'rgba(' + c + ',0.95)');
        g.addColorStop(0.42, 'rgba(' + c + ',0.62)');
        g.addColorStop(0.74, 'rgba(' + c + ',0.22)');
        g.addColorStop(1, 'rgba(' + c + ',0)');
        built.ctx.fillStyle = g;
        built.ctx.fillRect(0, 0, s, s);
        var entry = { canvas: built.canvas, w: s, h: s };
        this._fx[k] = entry;
        return entry;
      },
      rebuild: function (nextTheme, nextDpr) {
        this.theme = nextTheme === 'dark' ? 'dark' : 'light';
        this.dpr = Math.min(Math.max(Number(nextDpr) || this.dpr || 1, 1), 2);
        this._cache = Object.create(null);
        this._soft = Object.create(null);
        this._fx = Object.create(null);
      }
    };
    return bank;
  }

  /* ---------- 统一日夜循环系统（黎明 → 白昼 → 黄昏 → 深夜） ---------- */
  var DAY_NIGHT_PRESETS = { dawn: 0.26, day: 0.44, dusk: 0.76, night: 0.96 };
  var DAY_NIGHT_KEYS = [
    { p: 0.00, n: 1.00, du: 0.00, da: 0.00, top: [14, 21, 48],   mid: [26, 38, 76],   edge: [16, 22, 48] },
    { p: 0.18, n: 0.88, du: 0.00, da: 0.22, top: [24, 30, 64],   mid: [52, 48, 90],   edge: [26, 30, 60] },
    { p: 0.26, n: 0.22, du: 0.00, da: 1.00, top: [118, 130, 188],mid: [248, 198, 204],edge: [188, 152, 184] },
    { p: 0.34, n: 0.00, du: 0.00, da: 0.14, top: [190, 220, 250],mid: [236, 246, 255],edge: [204, 224, 246] },
    { p: 0.52, n: 0.00, du: 0.00, da: 0.00, top: [188, 220, 252],mid: [236, 246, 255],edge: [208, 226, 248] },
    { p: 0.68, n: 0.06, du: 0.38, da: 0.00, top: [152, 172, 220],mid: [252, 212, 174],edge: [220, 182, 162] },
    { p: 0.76, n: 0.44, du: 1.00, da: 0.00, top: [64, 62, 120],  mid: [246, 162, 146],edge: [108, 78, 126] },
    { p: 0.84, n: 0.86, du: 0.22, da: 0.00, top: [22, 30, 66],   mid: [54, 52, 98],   edge: [24, 30, 62] },
    { p: 0.94, n: 1.00, du: 0.00, da: 0.00, top: [14, 21, 48],   mid: [26, 38, 76],   edge: [16, 22, 48] },
    { p: 1.00, n: 1.00, du: 0.00, da: 0.00, top: [14, 21, 48],   mid: [26, 38, 76],   edge: [16, 22, 48] }
  ];

  function lerpNum(a, b, t) { return a + (b - a) * t; }
  function lerpRGB(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
  }

  function realClockPhase(date) {
    var d = date || new Date();
    return (d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600) / 24;
  }

  /* ---------- 真实日期节日与深夜陪伴检测（零依赖纯离线计算） ---------- */
  function getCalendarEvent(date) {
    var d = date || new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    var hr = d.getHours();
    var min = d.getMinutes();
    var isChristmas = (m === 12 && day >= 24 && day <= 26);
    var isNewYear = (m === 12 && day === 31 && hr >= 22) || (m === 1 && day === 1 && hr <= 3);
    // 朔望月周期估算满月（基准满月：2024-09-17T19:34Z，周期 29.530588 天）
    var synodicDays = 29.530588;
    var refMs = Date.UTC(2024, 8, 17, 19, 34, 0);
    var diffDays = (d.getTime() - refMs) / 86400000;
    var lunarFrac = ((diffDays % synodicDays) + synodicDays) % synodicDays;
    var isFullMoon = lunarFrac <= 1.2 || lunarFrac >= (synodicDays - 1.2);
    var isLateNight = (hr === 23 && min >= 30) || hr < 4;
    return {
      isChristmas: isChristmas,
      isNewYear: isNewYear,
      isFullMoon: isFullMoon,
      isLateNight: isLateNight
    };
  }

  function createDayNightCycle(opts) {
    opts = opts || {};
    var cycleSeconds = Math.max(20, Number(opts.cycleSeconds) || 210);
    var speed = (opts.speed !== undefined && isFinite(Number(opts.speed)) && Number(opts.speed) >= 0) ? Number(opts.speed) : 1;
    // 默认跟随电脑当前真实时间；若显式传入 initialPhase / cycleSeconds / mode:'cycle' 则按模拟循环运行
    var mode = opts.mode || ((opts.initialPhase !== undefined || opts.cycleSeconds !== undefined) ? 'cycle' : 'realtime');
    var initP = Number(opts.initialPhase);
    var phase = (mode === 'realtime')
      ? realClockPhase()
      : ((opts.initialPhase !== undefined && isFinite(initP)) ? ((initP % 1) + 1) % 1 : 0.38);
    var realSyncAcc = 0;

    function compute(p) {
      var k0 = DAY_NIGHT_KEYS[0], k1 = DAY_NIGHT_KEYS[1];
      for (var i = 0; i < DAY_NIGHT_KEYS.length - 1; i++) {
        if (p >= DAY_NIGHT_KEYS[i].p && p <= DAY_NIGHT_KEYS[i + 1].p) {
          k0 = DAY_NIGHT_KEYS[i]; k1 = DAY_NIGHT_KEYS[i + 1]; break;
        }
      }
      var span = Math.max(0.0001, k1.p - k0.p);
      var t = (p - k0.p) / span;
      var st = t * t * (3 - 2 * t);
      var nightness = lerpNum(k0.n, k1.n, st);
      var duskness = lerpNum(k0.du, k1.du, st);
      var dawnness = lerpNum(k0.da, k1.da, st);
      var daylight = Math.max(0, Math.min(1, 1 - nightness));
      var period = nightness > 0.58 ? 'night' : (duskness > 0.42 ? 'dusk' : (dawnness > 0.42 ? 'dawn' : 'day'));
      var starAlpha = Math.max(0, Math.min(1, (nightness - 0.34) / 0.56));
      var moonAlpha = Math.max(0, Math.min(1, (nightness - 0.28) / 0.52));
      // 月亮在夜间 (0.76 -> 1.0 -> 0.24) 划过天际的归一化进度
      var nightT = p >= 0.72 ? (p - 0.72) / 0.56 : (p + 0.28) / 0.56;
      var moonArc = Math.max(0, Math.min(1, nightT));
      var sunAlpha = Math.max(0, Math.min(1, (daylight - 0.18) / 0.72));
      return {
        phase: p,
        period: period,
        nightness: nightness,
        duskness: duskness,
        dawnness: dawnness,
        daylight: daylight,
        starAlpha: starAlpha,
        moonAlpha: moonAlpha,
        moonArc: moonArc,
        sunAlpha: sunAlpha,
        skyTopRGB: lerpRGB(k0.top, k1.top, st),
        skyMidRGB: lerpRGB(k0.mid, k1.mid, st),
        edgeRGB: lerpRGB(k0.edge, k1.edge, st)
      };
    }

    var state = compute(phase);

    return {
      state: state,
      getMode: function () { return mode; },
      setMode: function (nextMode) {
        if (nextMode === 'realtime') {
          mode = 'realtime';
          phase = realClockPhase();
          state = compute(phase);
          this.state = state;
        } else if (nextMode === 'cycle') {
          mode = 'cycle';
        } else if (nextMode === 'fixed') {
          mode = 'fixed';
        }
        return state;
      },
      update: function (dt, reducedMotion) {
        if (mode === 'realtime') {
          // 真实时间每秒同步一次本地时钟（减弱动态模式下也保持真实天色）
          realSyncAcc += dt || 0.016;
          if (realSyncAcc >= 1.0) {
            realSyncAcc = 0;
            phase = realClockPhase();
            state = compute(phase);
            this.state = state;
          }
          return state;
        }
        if (mode === 'fixed') {
          return state;
        }
        if (reducedMotion) {
          phase = 0.44;
          state = compute(phase);
          this.state = state;
          return state;
        }
        phase = (phase + (dt * speed) / cycleSeconds) % 1;
        if (phase < 0) phase += 1;
        state = compute(phase);
        this.state = state;
        return state;
      },
      setPhase: function (val) {
        if (val === 'realtime' || val === 'auto') {
          mode = 'realtime';
          phase = realClockPhase();
        } else if (typeof val === 'string' && DAY_NIGHT_PRESETS[val] !== undefined) {
          if (mode === 'realtime') mode = 'fixed';
          phase = DAY_NIGHT_PRESETS[val];
        } else if (val !== null && val !== undefined && val !== '') {
          var num = Number(val);
          if (isFinite(num)) {
            if (mode === 'realtime') mode = 'fixed';
            phase = ((num % 1) + 1) % 1;
          }
        }
        state = compute(phase);
        this.state = state;
        return state;
      },
      setSpeed: function (mult) {
        if (typeof mult === 'number' && mult >= 0 && isFinite(mult)) speed = mult;
      },
      getState: function () { return state; }
    };
  }

  /* ---------- 统一四季气象状态机（马尔可夫自然演变 + 平滑插值） ---------- */
  var WEATHER_TABLES = {
    spring: {
      initial: 'clear',
      states: {
        clear:          { dur: [58, 92], targets: { wind: 0.14, precip: 0.00, storm: 0.00, fog: 0.00, cloudCover: 0.06, rainbow: 0, aurora: 0 }, next: [['blossom_gust', 0.56], ['spring_drizzle', 0.44]] },
        blossom_gust:   { dur: [36, 54], targets: { wind: 0.88, precip: 0.00, storm: 0.00, fog: 0.00, cloudCover: 0.24, rainbow: 0, aurora: 0 }, next: [['clear', 0.80], ['spring_drizzle', 0.20]] },
        spring_drizzle: { dur: [38, 56], targets: { wind: 0.32, precip: 0.64, storm: 0.00, fog: 0.20, cloudCover: 0.52, rainbow: 0, aurora: 0 }, next: [['clear', 0.85], ['blossom_gust', 0.15]] }
      }
    },
    summer: {
      initial: 'clear',
      states: {
        clear:      { dur: [58, 92], targets: { wind: 0.10, precip: 0.00, storm: 0.00, fog: 0.00, cloudCover: 0.08, rainbow: 0.0, aurora: 0 }, next: [['rain', 0.56], ['storm', 0.44]] },
        rain:       { dur: [38, 56], targets: { wind: 0.34, precip: 0.84, storm: 0.00, fog: 0.22, cloudCover: 0.64, rainbow: 0.0, aurora: 0 }, next: [['after_rain', 0.60], ['storm', 0.40]] },
        storm:      { dur: [44, 66], targets: { wind: 0.94, precip: 1.00, storm: 1.00, fog: 0.38, cloudCover: 0.96, rainbow: 0.0, aurora: 0 }, next: [['after_rain', 0.80], ['rain', 0.20]] },
        after_rain: { dur: [34, 50], targets: { wind: 0.12, precip: 0.00, storm: 0.00, fog: 0.05, cloudCover: 0.14, rainbow: 1.0, aurora: 0 }, next: [['clear', 1.00]] }
      }
    },
    autumn: {
      initial: 'clear',
      states: {
        clear:       { dur: [58, 92], targets: { wind: 0.18, precip: 0.00, storm: 0.00, fog: 0.00, cloudCover: 0.08, rainbow: 0, aurora: 0 }, next: [['gale', 0.62], ['autumn_mist', 0.38]] },
        gale:        { dur: [40, 62], targets: { wind: 0.96, precip: 0.00, storm: 0.36, fog: 0.16, cloudCover: 0.60, rainbow: 0, aurora: 0 }, next: [['clear', 0.78], ['autumn_mist', 0.22]] },
        autumn_mist: { dur: [38, 56], targets: { wind: 0.24, precip: 0.28, storm: 0.00, fog: 0.70, cloudCover: 0.54, rainbow: 0, aurora: 0 }, next: [['clear', 0.82], ['gale', 0.18]] }
      }
    },
    winter: {
      initial: 'snow',
      states: {
        snow:        { dur: [58, 92], targets: { wind: 0.14, precip: 0.56, storm: 0.00, fog: 0.06, cloudCover: 0.24, rainbow: 0, aurora: 0.0 }, next: [['blizzard', 0.54], ['clear_frost', 0.46]] },
        blizzard:    { dur: [42, 64], targets: { wind: 0.98, precip: 1.00, storm: 1.00, fog: 0.46, cloudCover: 0.92, rainbow: 0, aurora: 0.0 }, next: [['snow', 0.80], ['clear_frost', 0.20]] },
        clear_frost: { dur: [48, 76], targets: { wind: 0.08, precip: 0.18, storm: 0.00, fog: 0.00, cloudCover: 0.00, rainbow: 0, aurora: 1.0 }, next: [['snow', 1.00]] }
      }
    }
  };

  function pickWeighted(pairs) {
    var r = Math.random(), acc = 0;
    for (var i = 0; i < pairs.length; i++) {
      acc += pairs[i][1];
      if (r <= acc) return pairs[i][0];
    }
    return pairs[pairs.length - 1][0];
  }

  function createWeatherSystem(season) {
    var table = WEATHER_TABLES[season] || WEATHER_TABLES.spring;
    var current = table.initial;
    var spec = table.states[current];
    var timer = spec.dur[0] + Math.random() * (spec.dur[1] - spec.dur[0]);
    var vals = {
      wind: spec.targets.wind,
      precip: spec.targets.precip,
      storm: spec.targets.storm,
      fog: spec.targets.fog,
      cloudCover: spec.targets.cloudCover,
      rainbow: spec.targets.rainbow,
      aurora: spec.targets.aurora
    };

    function enter(name, immediate) {
      if (!table.states[name]) return false;
      current = name;
      spec = table.states[current];
      timer = spec.dur[0] + Math.random() * (spec.dur[1] - spec.dur[0]);
      if (immediate) {
        for (var k in vals) vals[k] = spec.targets[k];
      }
      return true;
    }

    return {
      season: season,
      values: vals,
      getPhase: function () { return current; },
      forceState: function (name, immediate) { return enter(name, !!immediate); },
      update: function (dt, reducedMotion) {
        if (reducedMotion) {
          current = table.initial;
          spec = table.states[current];
          var calmWind = current === 'snow' ? 0.08 : 0.06;
          var calmPrecip = current === 'snow' ? 0.25 : 0;
          vals.wind = lerpNum(vals.wind, calmWind, Math.min(1, dt * 3));
          vals.precip = lerpNum(vals.precip, calmPrecip, Math.min(1, dt * 3));
          vals.storm = 0; vals.fog = 0; vals.cloudCover = 0.05; vals.rainbow = 0; vals.aurora = 0;
          return vals;
        }
        timer -= dt;
        if (timer <= 0) {
          enter(pickWeighted(spec.next), false);
        }
        var rate = Math.min(1, dt * 0.24);
        var tg = spec.targets;
        vals.wind = lerpNum(vals.wind, tg.wind, rate);
        vals.precip = lerpNum(vals.precip, tg.precip, rate);
        vals.storm = lerpNum(vals.storm, tg.storm, Math.min(1, dt * 0.28));
        vals.fog = lerpNum(vals.fog, tg.fog, rate);
        vals.cloudCover = lerpNum(vals.cloudCover, tg.cloudCover, Math.min(1, dt * 0.22));
        vals.rainbow = lerpNum(vals.rainbow, tg.rainbow, Math.min(1, dt * 0.24));
        vals.aurora = lerpNum(vals.aurora, tg.aurora, Math.min(1, dt * 0.22));
        return vals;
      }
    };
  }

  /* ---------- 纯浏览器 Web Audio 程序合成天气音效（借鉴 greywen/web-weather，默认静音） ---------- */
  function createWeatherAudio() {
    var ctx = null;
    var masterGain = null;
    var rainNode = null;
    var windNode = null;
    var noiseBuf = null;
    var thunderCache = null;
    var suspendTimer = null;
    var enabled = false;
    var suspended = false;
    var thunderCount = 0;
    var lastRain = -1;
    var lastWind = -1;
    var updateAcc = 0;

    function safePromise(p) {
      if (p && typeof p.catch === 'function') p.catch(function () {});
    }

    function clearSuspendTimer() {
      if (suspendTimer) {
        try { global.clearTimeout(suspendTimer); } catch (e) {}
        suspendTimer = null;
      }
    }

    function getAudioCtor() {
      return global.AudioContext || global.webkitAudioContext || null;
    }

    function ensureNoiseBuffer(ac) {
      if (noiseBuf) return noiseBuf;
      var len = Math.max(1, Math.floor(ac.sampleRate * 2));
      var buf = ac.createBuffer(1, len, ac.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      noiseBuf = buf;
      return buf;
    }

    function makeLoopingChannel(ac, filterType, freq, q) {
      var src = ac.createBufferSource();
      src.buffer = ensureNoiseBuffer(ac);
      src.loop = true;
      var flt = ac.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.value = freq;
      flt.Q.value = q;
      var gn = ac.createGain();
      gn.gain.value = 0;
      src.connect(flt);
      flt.connect(gn);
      gn.connect(masterGain);
      src.start();
      return { src: src, flt: flt, gain: gn };
    }

    function ensureGraph() {
      if (ctx) return true;
      var Ctor = getAudioCtor();
      if (!Ctor) return false;
      try {
        ctx = new Ctor();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0.24; // 轻柔不扰人的背景音量
        masterGain.connect(ctx.destination);
        rainNode = makeLoopingChannel(ctx, 'bandpass', 1150, 0.75);
        windNode = makeLoopingChannel(ctx, 'lowpass', 320, 1.2);
        return true;
      } catch (e) {
        ctx = null;
        return false;
      }
    }

    function buildSnapBuffer(ac, dur) {
      var sr = ac.sampleRate, len = Math.max(1, Math.ceil(sr * dur));
      var buf = ac.createBuffer(2, len, sr);
      for (var ch = 0; ch < 2; ch++) {
        var d = buf.getChannelData(ch), prev = 0;
        for (var i = 0; i < len; i++) {
          var t = i / sr, w = Math.random() * 2 - 1;
          var edge = w - prev * 0.98; prev = w;
          var env = Math.exp(-t * 140);
          var sp = Math.random() < 0.02 ? (Math.random() * 2 - 1) * 1.8 * Math.exp(-t * 110) : 0;
          d[i] = Math.tanh((edge * 2.0 + sp) * env * 1.6);
        }
      }
      return buf;
    }

    function buildCrackBuffer(ac, dur) {
      var sr = ac.sampleRate, len = Math.max(1, Math.ceil(sr * dur));
      var buf = ac.createBuffer(2, len, sr);
      for (var ch = 0; ch < 2; ch++) {
        var d = buf.getChannelData(ch), hp = 0, pw = 0, lo = 0;
        for (var i = 0; i < len; i++) {
          var t = i / sr, w = Math.random() * 2 - 1;
          hp = 0.985 * (hp + w - pw); pw = w;
          var imp = Math.random() < (t < 0.015 ? 0.30 : t < 0.06 ? 0.10 : 0.02) ? (Math.random() * 2 - 1) * 1.9 : 0;
          var hiss = hp * Math.exp(-t * 50) * 1.4;
          lo = lo + 0.012 * (w - lo);
          d[i] = Math.tanh((imp + hiss + lo * Math.exp(-t * 14) * 0.35) * (ch ? 0.94 : 1.0));
        }
      }
      return buf;
    }

    function buildSubBassBuffer(ac, dur) {
      var sr = ac.sampleRate, len = Math.max(1, Math.ceil(sr * dur));
      var buf = ac.createBuffer(1, len, sr), d = buf.getChannelData(0), ph = 0;
      for (var i = 0; i < len; i++) {
        var t = i / sr, freq = 78 * Math.exp(-t * 0.85) + 26;
        ph += (TAU * freq) / sr;
        var env = Math.exp(-t * 1.35);
        d[i] = (Math.sin(ph) * 0.72 + Math.sin(ph * 2) * 0.18 + Math.sin(ph * 0.5) * 0.28) * env;
      }
      return buf;
    }

    function buildRumbleBuffer(ac, dur) {
      var sr = ac.sampleRate, len = Math.max(1, Math.ceil(sr * dur));
      var buf = ac.createBuffer(2, len, sr);
      for (var ch = 0; ch < 2; ch++) {
        var d = buf.getChannelData(ch), br = 0, drift = 0.016 + Math.random() * 0.008;
        for (var i = 0; i < len; i++) {
          var t = i / sr, w = Math.random() * 2 - 1;
          br = (br + drift * w) / (1 + drift);
          var mod = (0.5 + 0.5 * Math.sin(t * 2.2 + ch)) * (0.5 + 0.5 * Math.sin(t * 0.75 + ch * 2.6));
          var env = Math.pow(Math.max(0, 1 - t / dur), 1.5);
          d[i] = Math.tanh(br * 28 * env * mod);
        }
      }
      return buf;
    }

    function playOneShot(buf, when, vol, filterFreq, rate) {
      if (!ctx || !masterGain || !buf) return;
      try {
        var s = ctx.createBufferSource();
        s.buffer = buf;
        if (rate && s.playbackRate) s.playbackRate.value = rate;
        var g = ctx.createGain();
        g.gain.value = vol;
        if (filterFreq) {
          var f = ctx.createBiquadFilter();
          f.type = 'lowpass'; f.frequency.value = filterFreq;
          s.connect(f); f.connect(g);
        } else {
          s.connect(g);
        }
        g.connect(masterGain);
        s.start(when);
      } catch (e) {}
    }

    function ensureThunderCache(ac) {
      if (thunderCache) return thunderCache;
      thunderCache = {
        snap: buildSnapBuffer(ac, 0.08),
        crack: buildCrackBuffer(ac, 0.30),
        sub: buildSubBassBuffer(ac, 1.35),
        rumble: buildRumbleBuffer(ac, 3.0)
      };
      return thunderCache;
    }

    return {
      isEnabled: function () { return enabled; },
      getThunderCount: function () { return thunderCount; },
      setEnabled: function (b) {
        clearSuspendTimer();
        var want = !!b;
        if (want) {
          if (!ensureGraph()) {
            enabled = false;
            return false;
          }
          enabled = true;
          lastRain = -1; lastWind = -1;
          if (!suspended && ctx && ctx.state === 'suspended' && ctx.resume) {
            try { safePromise(ctx.resume()); } catch (e) {}
          }
        } else {
          enabled = false;
          if (ctx && masterGain) {
            try {
              var now = ctx.currentTime;
              if (rainNode) rainNode.gain.gain.setTargetAtTime(0, now, 0.07);
              if (windNode) windNode.gain.gain.setTargetAtTime(0, now, 0.07);
              if (ctx.suspend && global.setTimeout) {
                suspendTimer = global.setTimeout(function () {
                  suspendTimer = null;
                  if (!enabled && ctx && ctx.suspend) {
                    try { safePromise(ctx.suspend()); } catch (e) {}
                  }
                }, 240);
              }
            } catch (e) {}
          }
        }
        return enabled;
      },
      setPaused: function (p) {
        clearSuspendTimer();
        suspended = !!p;
        if (!ctx) return;
        try {
          if (suspended && ctx.suspend) safePromise(ctx.suspend());
          else if (!suspended && enabled && ctx.resume) safePromise(ctx.resume());
        } catch (e) {}
      },
      update: function (dt, rainLevel, windLevel) {
        if (!enabled || suspended || !ctx || !rainNode || !windNode) return;
        updateAcc += dt || 0.016;
        var r = Math.max(0, Math.min(1, rainLevel || 0));
        var w = Math.max(0, Math.min(1, windLevel || 0));
        if (updateAcc < 0.14 && Math.abs(r - lastRain) < 0.012 && Math.abs(w - lastWind) < 0.012) return;
        updateAcc = 0; lastRain = r; lastWind = w;
        try {
          var now = ctx.currentTime;
          rainNode.gain.gain.setTargetAtTime(r * 0.24, now, 0.35);
          rainNode.flt.frequency.setTargetAtTime(900 + r * 650, now, 0.4);
          windNode.gain.gain.setTargetAtTime(w > 0.12 ? (w - 0.12) * 0.28 : 0, now, 0.45);
          windNode.flt.frequency.setTargetAtTime(220 + w * 420, now, 0.45);
        } catch (e) {}
      },
      playThunder: function () {
        if (!enabled || suspended) return false;
        if (!ensureGraph() || !ctx) return false;
        thunderCount++;
        try {
          // 复用预生成雷声缓存 + 微调音高，零主线程分配卡顿
          var tc = ensureThunderCache(ctx);
          var rate = 0.88 + Math.random() * 0.24;
          var t0 = ctx.currentTime + 0.16 + Math.random() * 0.26;
          playOneShot(tc.snap, t0, 0.26, 4200, rate);
          playOneShot(tc.crack, t0 + 0.02, 0.32, 2600, rate);
          playOneShot(tc.sub, t0 + 0.06, 0.45, 180, 0.92 + Math.random() * 0.16);
          playOneShot(tc.rumble, t0 + 0.14, 0.38, 320, 0.90 + Math.random() * 0.20);
        } catch (e) {}
        return true;
      },
      playCroak: function () {
        if (!enabled || suspended) return false;
        if (!ensureGraph() || !ctx || !ctx.createOscillator) return false;
        try {
          var t0 = ctx.currentTime;
          for (var c = 0; c < 2; c++) {
            var osc = ctx.createOscillator();
            var flt = ctx.createBiquadFilter();
            var g = ctx.createGain();
            osc.type = 'triangle';
            var ts = t0 + c * 0.11;
            osc.frequency.setValueAtTime(175 + c * 25, ts);
            osc.frequency.exponentialRampToValueAtTime(320 + c * 35, ts + 0.045);
            osc.frequency.exponentialRampToValueAtTime(200, ts + 0.09);
            flt.type = 'bandpass'; flt.frequency.value = 520; flt.Q.value = 2.4;
            g.gain.setValueAtTime(0.001, ts);
            g.gain.linearRampToValueAtTime(0.16, ts + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, ts + 0.095);
            osc.connect(flt); flt.connect(g); g.connect(masterGain);
            osc.start(ts); osc.stop(ts + 0.10);
          }
        } catch (e) {}
        return true;
      },
      playChime: function () {
        if (!enabled || suspended) return false;
        if (!ensureGraph() || !ctx || !ctx.createOscillator) return false;
        try {
          var t0 = ctx.currentTime;
          var freqs = [784, 1174.66];
          for (var i = 0; i < freqs.length; i++) {
            var osc = ctx.createOscillator();
            var g = ctx.createGain();
            osc.type = 'sine';
            var ts = t0 + i * 0.06;
            osc.frequency.setValueAtTime(freqs[i], ts);
            g.gain.setValueAtTime(0.001, ts);
            g.gain.linearRampToValueAtTime(0.08, ts + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, ts + 0.42);
            osc.connect(g); g.connect(masterGain);
            osc.start(ts); osc.stop(ts + 0.45);
          }
        } catch (e) {}
        return true;
      },
      playFurin: function () {
        if (!enabled || suspended) return false;
        if (!ensureGraph() || !ctx || !ctx.createOscillator) return false;
        try {
          var t0 = ctx.currentTime;
          var freqs = [1318.5, 2093.0, 2637.0];
          for (var i = 0; i < freqs.length; i++) {
            var osc = ctx.createOscillator();
            var g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freqs[i], t0);
            g.gain.setValueAtTime(0.001, t0);
            g.gain.linearRampToValueAtTime(0.065 / (i + 1), t0 + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.72 - i * 0.12);
            osc.connect(g); g.connect(masterGain);
            osc.start(t0); osc.stop(t0 + 0.75);
          }
        } catch (e) {}
        return true;
      },
      playBird: function () {
        if (!enabled || suspended) return false;
        if (!ensureGraph() || !ctx || !ctx.createOscillator) return false;
        try {
          var t0 = ctx.currentTime;
          for (var i = 0; i < 2; i++) {
            var osc = ctx.createOscillator();
            var g = ctx.createGain();
            var ts = t0 + i * 0.11;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(2450 + i * 220, ts);
            osc.frequency.exponentialRampToValueAtTime(3450 + i * 180, ts + 0.075);
            g.gain.setValueAtTime(0.001, ts);
            g.gain.linearRampToValueAtTime(0.055, ts + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, ts + 0.09);
            osc.connect(g); g.connect(masterGain);
            osc.start(ts); osc.stop(ts + 0.10);
          }
        } catch (e) {}
        return true;
      },
      playSnowStep: function () {
        if (!enabled || suspended) return false;
        if (!ensureGraph() || !ctx || !ctx.createBufferSource) return false;
        try {
          var t0 = ctx.currentTime;
          var src = ctx.createBufferSource();
          src.buffer = ensureNoiseBuffer(ctx);
          var flt = ctx.createBiquadFilter();
          flt.type = 'bandpass'; flt.frequency.value = 1850; flt.Q.value = 1.4;
          var g = ctx.createGain();
          g.gain.setValueAtTime(0.001, t0);
          g.gain.linearRampToValueAtTime(0.10, t0 + 0.012);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.065);
          src.connect(flt); flt.connect(g); g.connect(masterGain);
          src.start(t0, Math.random() * 1.2, 0.08);
        } catch (e) {}
        return true;
      },
      destroy: function () {
        clearSuspendTimer();
        enabled = false;
        try { if (rainNode) rainNode.src.stop(); } catch (e) {}
        try { if (windNode) windNode.src.stop(); } catch (e) {}
        try { if (ctx && ctx.close) safePromise(ctx.close()); } catch (e) {}
        ctx = null; masterGain = null; rainNode = null; windNode = null; noiseBuf = null; thunderCache = null;
      }
    };
  }

  NS.art = {
    PALETTES: PALETTES,
    SPRITE_KEYS: SPRITE_KEYS,
    WEATHER_TABLES: WEATHER_TABLES,
    getCalendarEvent: getCalendarEvent,
    createNoise2D: createNoise2D,
    createWindField: createWindField,
    createDayNightCycle: createDayNightCycle,
    createWeatherSystem: createWeatherSystem,
    createWeatherAudio: createWeatherAudio,
    createSpriteBank: createSpriteBank
  };
})(typeof window !== 'undefined' ? window : globalThis);
