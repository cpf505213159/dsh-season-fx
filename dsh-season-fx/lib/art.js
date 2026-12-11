/* dsh-season-fx v3 · art.js
 * 日系动漫矢量图元库（Path2D 同步离屏 HiDPI 精灵）与浅/深双主题色板。
 * 零外部依赖、零 data:/blob: URL（免疫严格 CSP）。
 */
(function (global) {
  'use strict';

  var NS = global.__DSH_SEASON_FX__ = global.__DSH_SEASON_FX__ || {};

  var SPRITE_KEYS = [
    'petal1', 'petal2', 'leafSpring', 'flowerBlossom', 'branchSpring', 'bushSpring',
    'butterflyBlue', 'butterflyPink', 'swallowGlide', 'swallowBeat',
    'lotusLeaf', 'lotusBud', 'frogIdle', 'frogBlink', 'frogCrouch', 'frogJump', 'dragonfly',
    'ginkgo', 'maple', 'birch', 'gooseUp', 'gooseDown',
    'snowCrystal1', 'snowCrystal2', 'snowCrystal3', 'frostCorner', 'snowmanBody', 'snowmanScarf'
  ];

  var PALETTES = {
    light: {
      spring: {
        tint: [255, 224, 236],
        glow: [255, 210, 228],
        ray: [255, 232, 192],
        petalA: '#f598b8',
        petalB: '#ffd4e4',
        petalC: '#fff6f9',
        petalStroke: 'rgba(196, 102, 136, 0.45)',
        leafA: '#5db972',
        leafB: '#a8e394',
        leafStroke: 'rgba(54, 128, 74, 0.5)',
        branchA: '#7a5a58',
        branchB: '#9e7773',
        stamen: '#f0b84c',
        butterBlueA: '#5eaee8',
        butterBlueB: '#bfe6ff',
        butterBlueInk: 'rgba(46, 98, 150, 0.65)',
        butterPinkA: '#f295b7',
        butterPinkB: '#ffe2c4',
        butterPinkInk: 'rgba(168, 78, 114, 0.58)',
        swallowTop: '#2c3d63',
        swallowBelly: '#f6f8fc',
        swallowThroat: '#d67460',
        dandelion: 'rgba(198, 214, 228, 0.85)',
        sparkle: '#ffcfdf'
      },
      summer: {
        tint: [204, 238, 252],
        glow: [176, 228, 248],
        rainMist: [168, 212, 238],
        rainStroke: 'rgba(84, 158, 214, 0.48)',
        rainHighlight: 'rgba(255, 255, 255, 0.72)',
        ripple: 'rgba(92, 168, 222, 0.46)',
        droplet: 'rgba(130, 196, 240, 0.72)',
        lotusA: '#439e66',
        lotusB: '#87d494',
        lotusVein: 'rgba(222, 250, 218, 0.55)',
        lotusInk: 'rgba(38, 102, 62, 0.5)',
        budA: '#f48eb0',
        budB: '#ffe3ee',
        frogA: '#53b860',
        frogB: '#9ce383',
        frogBelly: '#f5f2c4',
        frogInk: 'rgba(42, 110, 54, 0.58)',
        frogBlush: 'rgba(255, 134, 156, 0.62)',
        dragonBody: '#3699a8',
        dragonWing: 'rgba(136, 214, 235, 0.56)',
        dragonWingInk: 'rgba(64, 148, 174, 0.5)',
        fireflyCore: '#ffe066',
        fireflyGlow: 'rgba(246, 198, 66, 0.55)'
      },
      autumn: {
        tint: [255, 226, 192],
        glow: [252, 196, 142],
        windRibbon: 'rgba(224, 158, 96, 0.24)',
        ginkgoA: '#f2b835',
        ginkgoB: '#ffe078',
        ginkgoInk: 'rgba(168, 104, 24, 0.52)',
        mapleA: '#de4d36',
        mapleB: '#f5923b',
        mapleC: '#ffd06b',
        mapleInk: 'rgba(146, 40, 24, 0.5)',
        birchA: '#e09638',
        birchB: '#f6cb72',
        birchInk: 'rgba(148, 86, 24, 0.45)',
        gooseBody: '#554f68',
        gooseRim: '#efb278',
        sparkle: '#ffd796'
      },
      winter: {
        tint: [204, 226, 252],
        glow: [176, 210, 250],
        snowCore: '#6ca4e8',
        snowMid: '#a8cdf8',
        snowHighlight: '#ffffff',
        snowGlow: 'rgba(104, 160, 235, 0.36)',
        snowDust: 'rgba(134, 178, 234, 0.72)',
        frostStroke: 'rgba(106, 162, 232, 0.56)',
        frostFill: 'rgba(226, 241, 255, 0.72)',
        ridgeTop: '#ffffff',
        ridgeMid: '#e6f1fe',
        ridgeShadow: 'rgba(148, 186, 232, 0.55)',
        snowmanLight: '#ffffff',
        snowmanShade: '#cde0f8',
        snowmanInk: 'rgba(108, 144, 192, 0.55)',
        hatMain: '#47689e',
        hatTrim: '#e8f1fc',
        scarfA: '#e2495a',
        scarfB: '#b92c3e',
        scarfStripe: '#ffe9ec',
        carrot: '#f28b3c',
        twig: '#7d5e4f',
        blush: 'rgba(255, 148, 168, 0.58)',
        sparkle: '#84b8f5'
      }
    },
    dark: {
      spring: {
        tint: [255, 178, 212],
        glow: [255, 168, 206],
        ray: [255, 224, 178],
        petalA: '#ffacc9',
        petalB: '#ffe0ec',
        petalC: '#ffffff',
        petalStroke: 'rgba(255, 214, 230, 0.35)',
        leafA: '#72d688',
        leafB: '#c5f7b2',
        leafStroke: 'rgba(196, 255, 206, 0.35)',
        branchA: '#8e6b6c',
        branchB: '#b68c8c',
        stamen: '#ffe07a',
        butterBlueA: '#7ed0ff',
        butterBlueB: '#daf4ff',
        butterBlueInk: 'rgba(182, 234, 255, 0.6)',
        butterPinkA: '#ffaccb',
        butterPinkB: '#fff0d4',
        butterPinkInk: 'rgba(255, 218, 232, 0.55)',
        swallowTop: '#6b86bf',
        swallowBelly: '#eef4ff',
        swallowThroat: '#f29886',
        dandelion: 'rgba(240, 248, 255, 0.85)',
        sparkle: '#ffe4f0'
      },
      summer: {
        tint: [120, 208, 245],
        glow: [110, 216, 232],
        rainMist: [130, 196, 236],
        rainStroke: 'rgba(164, 222, 255, 0.52)',
        rainHighlight: 'rgba(240, 252, 255, 0.85)',
        ripple: 'rgba(166, 226, 255, 0.55)',
        droplet: 'rgba(190, 236, 255, 0.78)',
        lotusA: '#54b87a',
        lotusB: '#9ce8a8',
        lotusVein: 'rgba(220, 255, 228, 0.5)',
        lotusInk: 'rgba(166, 242, 190, 0.38)',
        budA: '#ffacc8',
        budB: '#fff0f6',
        frogA: '#6ad478',
        frogB: '#b6f29c',
        frogBelly: '#faf7d2',
        frogInk: 'rgba(186, 248, 192, 0.45)',
        frogBlush: 'rgba(255, 152, 174, 0.65)',
        dragonBody: '#62d4e4',
        dragonWing: 'rgba(186, 242, 255, 0.52)',
        dragonWingInk: 'rgba(210, 248, 255, 0.55)',
        fireflyCore: '#fff6a6',
        fireflyGlow: 'rgba(255, 232, 110, 0.78)'
      },
      autumn: {
        tint: [255, 184, 118],
        glow: [248, 166, 98],
        windRibbon: 'rgba(255, 204, 146, 0.26)',
        ginkgoA: '#ffcb52',
        ginkgoB: '#ffec9c',
        ginkgoInk: 'rgba(255, 232, 166, 0.42)',
        mapleA: '#f5694c',
        mapleB: '#ffac54',
        mapleC: '#ffe28c',
        mapleInk: 'rgba(255, 208, 158, 0.4)',
        birchA: '#f2ac4e',
        birchB: '#ffe092',
        birchInk: 'rgba(255, 226, 168, 0.38)',
        gooseBody: '#b8b2cc',
        gooseRim: '#ffd4a0',
        sparkle: '#ffe4b2'
      },
      winter: {
        tint: [148, 196, 255],
        glow: [132, 188, 255],
        snowCore: '#cbe4ff',
        snowMid: '#eaf4ff',
        snowHighlight: '#ffffff',
        snowGlow: 'rgba(168, 214, 255, 0.65)',
        snowDust: 'rgba(226, 242, 255, 0.85)',
        frostStroke: 'rgba(184, 224, 255, 0.68)',
        frostFill: 'rgba(218, 238, 255, 0.32)',
        ridgeTop: '#f4f9ff',
        ridgeMid: '#d0e6ff',
        ridgeShadow: 'rgba(128, 178, 238, 0.48)',
        snowmanLight: '#f8fbff',
        snowmanShade: '#b8d4f4',
        snowmanInk: 'rgba(186, 218, 252, 0.5)',
        hatMain: '#5d84c4',
        hatTrim: '#f2f7ff',
        scarfA: '#f25c6c',
        scarfB: '#c43648',
        scarfStripe: '#fff0f2',
        carrot: '#ffa04d',
        twig: '#a88472',
        blush: 'rgba(255, 160, 180, 0.65)',
        sparkle: '#d4ecff'
      }
    }
  };

  function makePath(d) {
    return new global.Path2D(d);
  }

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
      ? 'M 16 28 C 8 24, 4 14, 9 6 C 11.5 3, 14.5 5.5, 16 8.2 C 17.5 5.5, 20.5 3, 23 6 C 28 14, 24 24, 16 28 Z'
      : 'M 14 25 C 6 21, 5 11, 11 4 C 14 2.5, 16 5.5, 17 7.5 C 20 5, 23 7, 22 13 C 21 19, 18 23, 14 25 Z';
    var path = makePath(d);
    var g = ctx.createLinearGradient(6, 4, 24, 28);
    g.addColorStop(0, p.petalC);
    g.addColorStop(0.5, p.petalB);
    g.addColorStop(1, p.petalA);
    ctx.fillStyle = g;
    ctx.fill(path);
    ctx.strokeStyle = p.petalStroke;
    ctx.lineWidth = 0.85;
    ctx.stroke(path);

    // 细微花瓣脉络高光
    var vein = makePath('M 16 26 Q 15 17 14 10');
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 0.7;
    ctx.stroke(vein);
  }

  function drawSpringLeaf(ctx, p) {
    var body = makePath('M 4 21 C 9 8, 22 4, 33 7 C 28 19, 17 25, 4 21 Z');
    var g = ctx.createLinearGradient(4, 22, 33, 6);
    g.addColorStop(0, p.leafA);
    g.addColorStop(0.65, p.leafB);
    g.addColorStop(1, '#e6fad0');
    ctx.fillStyle = g;
    ctx.fill(body);
    ctx.strokeStyle = p.leafStroke;
    ctx.lineWidth = 0.85;
    ctx.stroke(body);

    var veins = makePath('M 4 21 Q 18 14 31 8 M 12 17 L 15 11 M 19 14 L 22 9 M 16 16 L 21 18');
    ctx.strokeStyle = 'rgba(255,255,255,0.48)';
    ctx.lineWidth = 0.7;
    ctx.stroke(veins);
  }

  function drawBlossomAt(ctx, p, cx, cy, scale) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    var petalPath = makePath('M 0 0 C -6 -5, -7 -15, -2.5 -19 C -0.8 -16, 0.8 -16, 2.5 -19 C 7 -15, 6 -5, 0 0 Z');
    for (var i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5 - Math.PI / 2);
      var g = ctx.createLinearGradient(0, -19, 0, 0);
      g.addColorStop(0, p.petalC);
      g.addColorStop(0.55, p.petalB);
      g.addColorStop(1, p.petalA);
      ctx.fillStyle = g;
      ctx.fill(petalPath);
      ctx.strokeStyle = p.petalStroke;
      ctx.lineWidth = 0.8;
      ctx.stroke(petalPath);
      ctx.restore();
    }
    // 花蕊
    var core = ctx.createRadialGradient(0, 0, 0, 0, 0, 5.5);
    core.addColorStop(0, '#fff3b8');
    core.addColorStop(0.6, p.petalA);
    core.addColorStop(1, 'rgba(255,180,205,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = p.stamen;
    ctx.fillStyle = p.stamen;
    ctx.lineWidth = 0.7;
    for (var s = 0; s < 7; s++) {
      var a = (s * Math.PI * 2) / 7 + 0.2;
      var sx = Math.cos(a) * 5.2, sy = Math.sin(a) * 5.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, 1.05, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSpringBranch(ctx, p) {
    // 枝干
    var mainTwig = makePath('M -4 8 C 44 18, 92 42, 148 56 C 186 66, 218 82, 242 104');
    var subTwig1 = makePath('M 66 32 C 92 16, 128 14, 166 24');
    var subTwig2 = makePath('M 118 48 C 134 74, 150 98, 178 122');
    var subTwig3 = makePath('M 34 18 C 48 44, 62 66, 86 84');

    var bg = ctx.createLinearGradient(0, 0, 240, 110);
    bg.addColorStop(0, p.branchA);
    bg.addColorStop(1, p.branchB);
    ctx.strokeStyle = bg;
    ctx.lineWidth = 5.2;
    ctx.stroke(mainTwig);
    ctx.lineWidth = 2.8;
    ctx.stroke(subTwig1);
    ctx.stroke(subTwig2);
    ctx.lineWidth = 2.2;
    ctx.stroke(subTwig3);

    // 嫩绿叶片
    var leaves = [
      [54, 16, -0.35, 0.85], [108, 16, -0.1, 0.92], [164, 24, 0.25, 0.8],
      [78, 72, 0.95, 0.82], [142, 86, 0.65, 0.9], [198, 76, 0.15, 0.85],
      [226, 98, 0.55, 0.72]
    ];
    for (var i = 0; i < leaves.length; i++) {
      ctx.save();
      ctx.translate(leaves[i][0], leaves[i][1]);
      ctx.rotate(leaves[i][2]);
      ctx.scale(leaves[i][3], leaves[i][3]);
      ctx.translate(-14, -14);
      drawSpringLeaf(ctx, p);
      ctx.restore();
    }

    // 樱花簇与花苞
    var blooms = [
      [42, 26, 0.78], [86, 34, 1.05], [134, 22, 0.84], [156, 58, 1.1],
      [112, 68, 0.76], [174, 108, 0.92], [216, 86, 0.88], [240, 108, 0.66]
    ];
    for (var b = 0; b < blooms.length; b++) {
      drawBlossomAt(ctx, p, blooms[b][0], blooms[b][1], blooms[b][2]);
    }
  }

  function drawSpringBush(ctx, p) {
    // 底部柔和草丛阴影
    var baseGlow = ctx.createRadialGradient(110, 104, 10, 110, 104, 102);
    baseGlow.addColorStop(0, 'rgba(94, 178, 110, 0.24)');
    baseGlow.addColorStop(1, 'rgba(94, 178, 110, 0)');
    ctx.fillStyle = baseGlow;
    ctx.fillRect(0, 56, 220, 64);

    // 曲线草叶与绿叶簇
    var blades = [
      'M 28 112 C 20 84, 14 66, 24 48 C 32 68, 36 86, 40 112 Z',
      'M 52 112 C 46 78, 52 52, 68 34 C 66 62, 66 86, 68 112 Z',
      'M 88 112 C 84 74, 96 46, 116 30 C 110 60, 106 86, 104 112 Z',
      'M 122 112 C 128 76, 146 52, 166 40 C 154 68, 144 90, 138 112 Z',
      'M 152 112 C 166 84, 184 68, 202 58 C 186 82, 174 96, 168 112 Z',
      'M 70 112 C 62 88, 76 68, 92 58 C 88 80, 84 96, 82 112 Z',
      'M 106 112 C 110 86, 126 68, 144 62 C 134 84, 126 98, 120 112 Z'
    ];
    for (var i = 0; i < blades.length; i++) {
      var bp = makePath(blades[i]);
      var lg = ctx.createLinearGradient(0, 112, 0, 32);
      lg.addColorStop(0, p.leafA);
      lg.addColorStop(1, i % 2 === 0 ? p.leafB : '#d4f5b8');
      ctx.fillStyle = lg;
      ctx.fill(bp);
      ctx.strokeStyle = p.leafStroke;
      ctx.lineWidth = 0.8;
      ctx.stroke(bp);
    }

    // 饱满花丛朵数
    var flowers = [
      [34, 72, 0.72], [68, 56, 0.94], [108, 46, 1.08], [148, 60, 0.9],
      [182, 78, 0.76], [90, 78, 0.82], [130, 84, 0.78]
    ];
    for (var f = 0; f < flowers.length; f++) {
      drawBlossomAt(ctx, p, flowers[f][0], flowers[f][1], flowers[f][2]);
    }
  }

  function drawButterflyHalfWing(ctx, colA, colB, ink) {
    // 绘制右半侧双翼（锚点 ax=0 在躯干中轴），渲染时左右镜像缩放实现3D扇翅
    var upper = makePath('M 2 20 C 6 6, 20 2, 26 9 C 29 14, 24 23, 14 24 C 8 24.5, 4 23, 2 20 Z');
    var lower = makePath('M 2 22 C 10 22, 22 26, 20 35 C 18 40, 10 39, 5 33 C 3 30, 2 26, 2 22 Z');

    var ug = ctx.createLinearGradient(2, 24, 26, 6);
    ug.addColorStop(0, colA);
    ug.addColorStop(0.65, colB);
    ug.addColorStop(1, '#ffffff');
    ctx.fillStyle = ug;
    ctx.fill(upper);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.95;
    ctx.stroke(upper);

    var lg = ctx.createLinearGradient(2, 22, 20, 38);
    lg.addColorStop(0, colA);
    lg.addColorStop(1, colB);
    ctx.fillStyle = lg;
    ctx.fill(lower);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.85;
    ctx.stroke(lower);

    // 翅脉与珠光点
    var veins = makePath('M 4 20 Q 14 14 23 11 M 5 21 Q 14 19 21 19 M 4 24 Q 12 29 17 34');
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 0.65;
    ctx.stroke(veins);

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(20, 12, 1.5, 0, Math.PI * 2);
    ctx.arc(16, 17, 1.0, 0, Math.PI * 2);
    ctx.arc(14, 32, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSwallow(ctx, p, beat) {
    // 朝右飞行的剪影动漫燕子（剪刀尾 + 靛蓝背羽 + 白腹 + 淡栗喉）
    var body = makePath('M 4 19 L 17 17 C 24 14, 36 13, 46 16 C 52 17, 56 18, 60 19 C 54 21, 46 23, 35 23 C 26 23, 20 21, 16 20 L 4 25 L 13 19.5 Z');
    var wingBack = beat
      ? makePath('M 28 17 C 26 27, 22 36, 15 41 C 23 36, 34 29, 40 20 Z')
      : makePath('M 28 16 C 24 8, 17 3, 10 2 C 20 4, 32 9, 41 16 Z');
    var wingFront = beat
      ? makePath('M 31 18 C 32 29, 27 38, 20 42 C 30 37, 40 29, 44 19 Z')
      : makePath('M 31 16 C 30 7, 24 2, 18 1 C 28 4, 38 10, 44 16 Z');

    ctx.fillStyle = p.swallowTop;
    ctx.fill(wingBack);
    ctx.fill(body);

    // 雪白腹羽
    var belly = makePath('M 24 20 C 31 22.5, 42 22.5, 50 20 C 44 19, 34 19, 24 20 Z');
    ctx.fillStyle = p.swallowBelly;
    ctx.fill(belly);

    // 淡栗色喉羽
    var throat = makePath('M 48 18.5 C 51 18.2, 54 18.6, 56 19.3 C 53 20.4, 50 20.5, 47.5 19.8 Z');
    ctx.fillStyle = p.swallowThroat;
    ctx.fill(throat);

    // 前翅高光渐变
    var wg = ctx.createLinearGradient(20, beat ? 40 : 2, 44, 18);
    wg.addColorStop(0, '#465e91');
    wg.addColorStop(1, p.swallowTop);
    ctx.fillStyle = wg;
    ctx.fill(wingFront);
  }

  function drawLotusLeaf(ctx, p) {
    // 荷叶主体（带经典 V 形缺口）
    var pad = makePath('M 84 40 L 148 20 C 166 30, 166 54, 134 65 C 94 76, 30 72, 12 54 C -2 40, 14 20, 52 14 C 84 9, 118 11, 138 16 Z');
    var g = ctx.createRadialGradient(78, 38, 8, 84, 40, 82);
    g.addColorStop(0, p.lotusB);
    g.addColorStop(0.68, p.lotusA);
    g.addColorStop(1, '#2f7a4c');
    ctx.fillStyle = g;
    ctx.fill(pad);
    ctx.strokeStyle = p.lotusInk;
    ctx.lineWidth = 1.2;
    ctx.stroke(pad);

    // 放射叶脉
    var veins = makePath(
      'M 84 40 L 32 24 M 84 40 L 16 40 M 84 40 L 30 58 M 84 40 L 62 68 ' +
      'M 84 40 L 106 67 M 84 40 L 142 54 M 84 40 L 108 16 M 84 40 L 66 15'
    );
    ctx.strokeStyle = p.lotusVein;
    ctx.lineWidth = 0.9;
    ctx.stroke(veins);

    // 晶莹露珠
    var dews = [[52, 34, 4.2], [114, 52, 3.2], [68, 52, 2.3]];
    for (var i = 0; i < dews.length; i++) {
      var dx = dews[i][0], dy = dews[i][1], dr = dews[i][2];
      var dg = ctx.createRadialGradient(dx - dr * 0.3, dy - dr * 0.3, 0.5, dx, dy, dr);
      dg.addColorStop(0, 'rgba(255,255,255,0.95)');
      dg.addColorStop(0.6, 'rgba(196,240,255,0.55)');
      dg.addColorStop(1, 'rgba(110,180,210,0.22)');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawLotusBud(ctx, p) {
    // 茎杆
    var stem = makePath('M 29 62 Q 28 48 29 36');
    ctx.strokeStyle = p.lotusA;
    ctx.lineWidth = 2.6;
    ctx.stroke(stem);

    // 三层渐绽粉荷瓣
    var petals = [
      'M 29 44 C 12 40, 8 24, 16 14 C 22 22, 26 32, 29 44 Z',
      'M 29 44 C 46 40, 50 24, 42 14 C 36 22, 32 32, 29 44 Z',
      'M 29 45 C 16 36, 17 16, 29 6 C 41 16, 42 36, 29 45 Z'
    ];
    for (var i = 0; i < petals.length; i++) {
      var pp = makePath(petals[i]);
      var pg = ctx.createLinearGradient(29, 6, 29, 45);
      pg.addColorStop(0, p.budA);
      pg.addColorStop(0.55, p.budB);
      pg.addColorStop(1, '#fff8fb');
      ctx.fillStyle = pg;
      ctx.fill(pp);
      ctx.strokeStyle = 'rgba(206, 114, 146, 0.45)';
      ctx.lineWidth = 0.85;
      ctx.stroke(pp);
    }
  }

  function drawAnimeFrog(ctx, p, pose) {
    // pose: 'idle' | 'blink' | 'crouch' | 'jump'
    var isJump = pose === 'jump';
    var isCrouch = pose === 'crouch';

    ctx.save();
    if (isJump) {
      // 腾空跳跃舒展态
      var backLeg = makePath('M 22 36 C 12 44, 6 52, 4 58 C 12 56, 20 50, 28 42 Z');
      ctx.fillStyle = p.frogA;
      ctx.fill(backLeg);
      ctx.strokeStyle = p.frogInk;
      ctx.lineWidth = 1;
      ctx.stroke(backLeg);

      var bodyJ = makePath('M 20 34 C 24 18, 42 12, 58 18 C 66 22, 66 32, 54 38 C 42 43, 26 42, 20 34 Z');
      var bgJ = ctx.createLinearGradient(26, 14, 54, 40);
      bgJ.addColorStop(0, p.frogB);
      bgJ.addColorStop(1, p.frogA);
      ctx.fillStyle = bgJ;
      ctx.fill(bodyJ);
      ctx.strokeStyle = p.frogInk;
      ctx.stroke(bodyJ);

      var bellyJ = makePath('M 28 36 C 38 41, 52 38, 60 30 C 52 33, 40 34, 28 36 Z');
      ctx.fillStyle = p.frogBelly;
      ctx.fill(bellyJ);

      var frontArm = makePath('M 52 32 C 58 38, 64 42, 68 42 C 64 46, 56 42, 48 36 Z');
      ctx.fillStyle = p.frogA;
      ctx.fill(frontArm);

      // 跳跃大眼睛
      drawFrogEye(ctx, p, 46, 16, 5.4, false);
      drawFrogEye(ctx, p, 57, 17, 5.0, false);

      ctx.fillStyle = p.frogBlush;
      ctx.beginPath();
      ctx.ellipse(54, 25, 3.6, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      var sy = isCrouch ? 0.84 : 1.0;
      var sx = isCrouch ? 1.08 : 1.0;
      ctx.translate(32, 48);
      ctx.scale(sx, sy);
      ctx.translate(-32, -48);

      // 柔和底影
      ctx.fillStyle = 'rgba(24, 72, 42, 0.16)';
      ctx.beginPath();
      ctx.ellipse(32, 49, 21, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 后腿蹲曲
      var legL = makePath('M 14 44 C 8 36, 12 28, 20 32 C 20 38, 20 44, 14 44 Z');
      var legR = makePath('M 50 44 C 56 36, 52 28, 44 32 C 44 38, 44 44, 50 44 Z');
      ctx.fillStyle = p.frogA;
      ctx.fill(legL);
      ctx.fill(legR);
      ctx.strokeStyle = p.frogInk;
      ctx.lineWidth = 1;
      ctx.stroke(legL);
      ctx.stroke(legR);

      // 圆润团子躯干
      var body = makePath('M 14 40 C 12 24, 21 16, 32 16 C 43 16, 52 24, 50 40 C 48 47, 16 47, 14 40 Z');
      var bg = ctx.createLinearGradient(32, 16, 32, 47);
      bg.addColorStop(0, p.frogB);
      bg.addColorStop(0.65, p.frogA);
      bg.addColorStop(1, '#3e994b');
      ctx.fillStyle = bg;
      ctx.fill(body);
      ctx.strokeStyle = p.frogInk;
      ctx.lineWidth = 1.1;
      ctx.stroke(body);

      // 奶黄小肚皮
      var belly = makePath('M 21 39 C 22 30, 42 30, 43 39 C 42 45, 22 45, 21 39 Z');
      ctx.fillStyle = p.frogBelly;
      ctx.fill(belly);

      // 前掌
      var paws = makePath('M 22 45 L 18 48 M 24 45 L 23 49 M 42 45 L 46 48 M 40 45 L 41 49');
      ctx.strokeStyle = p.frogInk;
      ctx.lineWidth = 1.6;
      ctx.stroke(paws);

      // 双眼与眨眼
      drawFrogEye(ctx, p, 22, 16, 6.2, pose === 'blink');
      drawFrogEye(ctx, p, 42, 16, 6.2, pose === 'blink');

      // 腮红与微笑
      ctx.fillStyle = p.frogBlush;
      ctx.beginPath();
      ctx.ellipse(19, 26, 4.0, 2.2, 0, 0, Math.PI * 2);
      ctx.ellipse(45, 26, 4.0, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();

      var smile = makePath('M 27 27 Q 32 30.5 37 27');
      ctx.strokeStyle = p.frogInk;
      ctx.lineWidth = 1.3;
      ctx.stroke(smile);
    }
    ctx.restore();
  }

  function drawFrogEye(ctx, p, x, y, r, closed) {
    ctx.fillStyle = p.frogB;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.frogInk;
    ctx.lineWidth = 1.0;
    ctx.stroke();

    if (closed) {
      var arc = makePath('M ' + (x - r * 0.5) + ' ' + (y + 0.5) + ' Q ' + x + ' ' + (y - r * 0.45) + ' ' + (x + r * 0.5) + ' ' + (y + 0.5));
      ctx.strokeStyle = '#25422c';
      ctx.lineWidth = 1.4;
      ctx.stroke(arc);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d3324';
      ctx.beginPath();
      ctx.arc(x + 0.4, y, r * 0.44, 0, Math.PI * 2);
      ctx.fill();
      // 动漫双眼高光
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x - 0.8, y - 1.3, r * 0.19, 0, Math.PI * 2);
      ctx.arc(x + 1.4, y + 1.1, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDragonfly(ctx, p) {
    // 四片薄纱渐变翅
    var wings = [
      'M 28 19 C 16 10, 4 7, 3 13 C 4 18, 17 20, 28 20 Z',
      'M 28 21 C 16 22, 6 26, 7 31 C 10 34, 20 29, 28 22 Z',
      'M 32 19 C 42 9, 53 7, 54 13 C 53 18, 42 20, 32 20 Z',
      'M 32 21 C 42 22, 51 26, 50 31 C 47 34, 38 29, 32 22 Z'
    ];
    for (var i = 0; i < wings.length; i++) {
      var wp = makePath(wings[i]);
      ctx.fillStyle = p.dragonWing;
      ctx.fill(wp);
      ctx.strokeStyle = p.dragonWingInk;
      ctx.lineWidth = 0.7;
      ctx.stroke(wp);
    }
    // 细长尾节与头部
    var tail = makePath('M 30 14 L 30 37');
    ctx.strokeStyle = p.dragonBody;
    ctx.lineWidth = 2.4;
    ctx.stroke(tail);
    ctx.fillStyle = p.dragonBody;
    ctx.beginPath();
    ctx.arc(30, 12, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(28.8, 11.2, 1.0, 0, Math.PI * 2);
    ctx.arc(31.2, 11.2, 1.0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGinkgo(ctx, p) {
    var fan = makePath(
      'M 20 34 C 17 26, 8 23, 5 14 C 5 8, 12 4, 18 7 C 19.5 8, 20 11, 20 12 ' +
      'C 20 11, 20.5 8, 22 7 C 28 4, 35 8, 35 14 C 32 23, 23 26, 20 34 Z'
    );
    var g = ctx.createLinearGradient(20, 4, 20, 34);
    g.addColorStop(0, p.ginkgoB);
    g.addColorStop(0.65, p.ginkgoA);
    g.addColorStop(1, '#c9861f');
    ctx.fillStyle = g;
    ctx.fill(fan);
    ctx.strokeStyle = p.ginkgoInk;
    ctx.lineWidth = 0.9;
    ctx.stroke(fan);

    // 细柄与放射扇脉
    var veins = makePath('M 20 34 Q 19 38 17 41 M 20 32 L 10 12 M 20 32 L 15 9 M 20 32 L 25 9 M 20 32 L 30 12');
    ctx.strokeStyle = p.ginkgoInk;
    ctx.lineWidth = 0.75;
    ctx.stroke(veins);
  }

  function drawMaple(ctx, p) {
    // 经典五裂京都红枫叶
    var leaf = makePath(
      'M 23 36 L 20 31 L 10 33 L 13 26 L 4 21 L 12 18 L 10 11 L 18 14 ' +
      'L 23 3 L 28 14 L 36 11 L 34 18 L 42 21 L 33 26 L 36 33 L 26 31 Z'
    );
    var g = ctx.createLinearGradient(23, 3, 23, 38);
    g.addColorStop(0, p.mapleA);
    g.addColorStop(0.55, p.mapleB);
    g.addColorStop(1, p.mapleC);
    ctx.fillStyle = g;
    ctx.fill(leaf);
    ctx.strokeStyle = p.mapleInk;
    ctx.lineWidth = 0.85;
    ctx.stroke(leaf);

    var veins = makePath('M 23 44 Q 23 39 23 34 M 23 33 L 23 8 M 23 31 L 10 21 M 23 31 L 36 21 M 23 33 L 13 31 M 23 33 L 33 31');
    ctx.strokeStyle = p.mapleInk;
    ctx.lineWidth = 0.75;
    ctx.stroke(veins);
  }

  function drawBirch(ctx, p) {
    var leaf = makePath('M 18 33 C 9 28, 6 16, 18 4 C 30 16, 27 28, 18 33 Z');
    var g = ctx.createLinearGradient(18, 4, 18, 34);
    g.addColorStop(0, p.birchB);
    g.addColorStop(1, p.birchA);
    ctx.fillStyle = g;
    ctx.fill(leaf);
    ctx.strokeStyle = p.birchInk;
    ctx.lineWidth = 0.85;
    ctx.stroke(leaf);

    var veins = makePath('M 18 38 L 18 7 M 18 25 L 12 19 M 18 20 L 24 14 M 18 15 L 14 11');
    ctx.strokeStyle = p.birchInk;
    ctx.lineWidth = 0.7;
    ctx.stroke(veins);
  }

  function drawGoose(ctx, p, wingsUp) {
    // 朝右飞行的剪影大雁（带微弱夕阳暖色腹缘）
    var body = makePath('M 8 17 C 16 15, 28 15, 38 15.5 L 46 14.5 L 44 17 C 35 19, 20 19.5, 8 17 Z');
    var wing = wingsUp
      ? makePath('M 20 16 C 17 9, 12 4, 7 2 C 16 4, 24 9, 30 16 Z')
      : makePath('M 20 17 C 18 23, 14 27, 9 29 C 17 27, 25 23, 30 17 Z');

    ctx.fillStyle = p.gooseBody;
    ctx.fill(wing);
    ctx.fill(body);

    var rim = makePath('M 14 18 C 23 19.2, 34 18.8, 42 16.8');
    ctx.strokeStyle = p.gooseRim;
    ctx.lineWidth = 1.0;
    ctx.stroke(rim);
  }

  function drawSnowCrystal(ctx, p, style) {
    var cx = 22, cy = 22, r = style === 1 ? 16 : style === 2 ? 14.5 : 13;
    ctx.save();
    ctx.translate(cx, cy);
    // 柔和冰蓝光晕（浅色模式下靠此确保精致显色）
    var glow = ctx.createRadialGradient(0, 0, 1, 0, 0, r + 4);
    glow.addColorStop(0, p.snowGlow);
    glow.addColorStop(1, 'rgba(160, 205, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
    ctx.fill();

    // 6 向冰晶主枝
    for (var i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      var branch = style === 1
        ? makePath('M 0 0 L 0 -15 M 0 -6 L -3.5 -9.5 M 0 -6 L 3.5 -9.5 M 0 -10.5 L -2.8 -13.2 M 0 -10.5 L 2.8 -13.2')
        : style === 2
          ? makePath('M 0 0 L 0 -14 M 0 -7 L -4 -9 M 0 -7 L 4 -9 M -2 -11 L 0 -14.5 L 2 -11')
          : makePath('M 0 0 L 0 -12.5 M 0 -5 L -2.6 -7.6 M 0 -5 L 2.6 -7.6 M 0 -9 L -1.8 -10.8 M 0 -9 L 1.8 -10.8');
      ctx.strokeStyle = p.snowCore;
      ctx.lineWidth = 2.0;
      ctx.stroke(branch);
      ctx.strokeStyle = p.snowHighlight;
      ctx.lineWidth = 0.9;
      ctx.stroke(branch);
      ctx.restore();
    }

    // 中心六角晶核
    var hex = makePath('M 0 -4.2 L 3.6 -2.1 L 3.6 2.1 L 0 4.2 L -3.6 2.1 L -3.6 -2.1 Z');
    ctx.fillStyle = p.snowMid;
    ctx.fill(hex);
    ctx.strokeStyle = p.snowHighlight;
    ctx.lineWidth = 0.8;
    ctx.stroke(hex);
    ctx.restore();
  }

  function drawFrostCorner(ctx, p) {
    // 仿 Antigravity 输入框边角霜花结晶蕨纹（贴合左上角，绘制右侧时镜像）
    var glow = ctx.createRadialGradient(14, 14, 2, 24, 22, 86);
    glow.addColorStop(0, p.frostFill);
    glow.addColorStop(0.55, 'rgba(180, 218, 255, 0.16)');
    glow.addColorStop(1, 'rgba(180, 218, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 130, 90);

    var fronds = [
      'M 4 8 C 28 8, 56 10, 114 6',
      'M 8 4 C 10 26, 10 50, 6 78',
      'M 8 8 C 28 18, 46 30, 62 46',
      'M 26 8 L 36 18 M 48 8 L 60 17 M 74 8 L 86 15',
      'M 8 24 L 19 32 M 8 44 L 18 52 M 34 24 L 30 36 M 34 24 L 46 22'
    ];
    ctx.strokeStyle = p.frostStroke;
    ctx.lineWidth = 1.25;
    for (var i = 0; i < fronds.length; i++) {
      ctx.stroke(makePath(fronds[i]));
    }

    // 霜花末端星点
    ctx.fillStyle = p.snowHighlight;
    var stars = [[18, 16, 2.2], [44, 14, 1.8], [62, 46, 2.0], [16, 46, 1.6], [88, 12, 1.6]];
    for (var s = 0; s < stars.length; s++) {
      var sx = stars[s][0], sy = stars[s][1], sr = stars[s][2];
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSnowmanBody(ctx, p) {
    // 地面小雪堆
    var mound = makePath('M 10 116 C 24 106, 72 106, 86 116 C 88 121, 8 121, 10 116 Z');
    var mg = ctx.createLinearGradient(48, 106, 48, 122);
    mg.addColorStop(0, p.ridgeTop);
    mg.addColorStop(1, p.ridgeMid);
    ctx.fillStyle = mg;
    ctx.fill(mound);
    ctx.strokeStyle = p.snowmanInk;
    ctx.lineWidth = 0.9;
    ctx.stroke(mound);

    // 细树枝双臂
    var arms = makePath('M 26 78 L 8 64 M 14 69 L 10 60 M 70 78 L 88 64 M 82 69 L 86 60');
    ctx.strokeStyle = p.twig;
    ctx.lineWidth = 2.4;
    ctx.stroke(arms);

    // 下雪球（带日系赛璐珞冷蓝阴影）
    drawSnowball(ctx, p, 48, 92, 24, 21);
    // 上雪球（头）
    drawSnowball(ctx, p, 48, 56, 17.5, 16.5);

    // 纽扣
    ctx.fillStyle = '#3b4f6e';
    ctx.beginPath();
    ctx.arc(48, 84, 2.1, 0, Math.PI * 2);
    ctx.arc(48, 95, 2.1, 0, Math.PI * 2);
    ctx.fill();

    // 萌系五官：高光豆豆眼、腮红、胡萝卜鼻、微笑
    ctx.fillStyle = '#24354f';
    ctx.beginPath();
    ctx.arc(41.5, 53.5, 2.3, 0, Math.PI * 2);
    ctx.arc(54.5, 53.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(40.7, 52.7, 0.85, 0, Math.PI * 2);
    ctx.arc(53.7, 52.7, 0.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.blush;
    ctx.beginPath();
    ctx.ellipse(37.5, 58, 3.2, 1.8, 0, 0, Math.PI * 2);
    ctx.ellipse(58.5, 58, 3.2, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();

    var nose = makePath('M 48 55.5 L 57 58.2 L 48 60.2 Z');
    ctx.fillStyle = p.carrot;
    ctx.fill(nose);

    var smile = makePath('M 44 62 Q 48 65 52 62');
    ctx.strokeStyle = '#3c5170';
    ctx.lineWidth = 1.1;
    ctx.stroke(smile);

    // 针织小毛线帽（带白色绒边与毛球）
    var hat = makePath('M 31 44 C 33 27, 63 27, 65 44 Z');
    var hg = ctx.createLinearGradient(32, 28, 64, 44);
    hg.addColorStop(0, '#6a8ec8');
    hg.addColorStop(1, p.hatMain);
    ctx.fillStyle = hg;
    ctx.fill(hat);
    ctx.strokeStyle = p.snowmanInk;
    ctx.lineWidth = 0.9;
    ctx.stroke(hat);

    var brim = makePath('M 29 43 C 29 39, 67 39, 67 43 C 67 47, 29 47, 29 43 Z');
    ctx.fillStyle = p.hatTrim;
    ctx.fill(brim);
    ctx.strokeStyle = p.snowmanInk;
    ctx.lineWidth = 0.85;
    ctx.stroke(brim);

    ctx.fillStyle = p.hatTrim;
    ctx.beginPath();
    ctx.arc(48, 25, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.snowmanInk;
    ctx.stroke();

    // 脖颈围巾环（尾端用 snowmanScarf 独立飘动）
    var neck = makePath('M 33 68 C 40 72, 56 72, 63 68 C 65 73, 56 77, 48 77 C 40 77, 31 73, 33 68 Z');
    var ng = ctx.createLinearGradient(33, 68, 63, 76);
    ng.addColorStop(0, p.scarfA);
    ng.addColorStop(1, p.scarfB);
    ctx.fillStyle = ng;
    ctx.fill(neck);
  }

  function drawSnowball(ctx, p, cx, cy, rx, ry) {
    var g = ctx.createRadialGradient(cx - rx * 0.28, cy - ry * 0.28, rx * 0.12, cx, cy, rx * 1.15);
    g.addColorStop(0, p.snowmanLight);
    g.addColorStop(0.68, p.snowmanLight);
    g.addColorStop(1, p.snowmanShade);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.snowmanInk;
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }

  function drawSnowmanScarfTail(ctx, p) {
    // 飘扬的针织红围巾尾（锚点靠近左上角接在雪人脖颈右侧）
    var tail = makePath('M 4 8 C 16 10, 30 14, 42 24 C 38 29, 32 32, 27 32 C 18 24, 10 19, 3 16 Z');
    var g = ctx.createLinearGradient(4, 8, 40, 30);
    g.addColorStop(0, p.scarfA);
    g.addColorStop(1, p.scarfB);
    ctx.fillStyle = g;
    ctx.fill(tail);

    // 奶油白条纹与流苏
    var stripes = makePath('M 25 22 L 32 18 M 30 26 L 37 22 M 38 27 L 44 31 M 34 30 L 39 35 M 29 31 L 33 37');
    ctx.strokeStyle = p.scarfStripe;
    ctx.lineWidth = 1.4;
    ctx.stroke(stripes);
  }

  var SPRITE_SPECS = {
    petal1: { w: 32, h: 32, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawPetalShape(ctx, P.spring, 1); } },
    petal2: { w: 28, h: 28, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawPetalShape(ctx, P.spring, 2); } },
    leafSpring: { w: 36, h: 28, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawSpringLeaf(ctx, P.spring); } },
    flowerBlossom: { w: 44, h: 44, ax: 0.5, ay: 0.5, draw: function (ctx, P) { drawBlossomAt(ctx, P.spring, 22, 22, 1); } },
    branchSpring: { w: 260, h: 140, ax: 0.0, ay: 0.0, draw: function (ctx, P) { drawSpringBranch(ctx, P.spring); } },
    bushSpring: { w: 220, h: 116, ax: 0.5, ay: 1.0, draw: function (ctx, P) { drawSpringBush(ctx, P.spring); } },
    butterflyBlue: { w: 30, h: 42, ax: 0.0, ay: 0.5, draw: function (ctx, P) { drawButterflyHalfWing(ctx, P.spring.butterBlueA, P.spring.butterBlueB, P.spring.butterBlueInk); } },
    butterflyPink: { w: 30, h: 42, ax: 0.0, ay: 0.5, draw: function (ctx, P) { drawButterflyHalfWing(ctx, P.spring.butterPinkA, P.spring.butterPinkB, P.spring.butterPinkInk); } },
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

  function createSpriteBank(theme, dpr) {
    var bank = {
      theme: theme === 'dark' ? 'dark' : 'light',
      dpr: Math.min(Math.max(Number(dpr) || 1, 1), 2),
      _cache: Object.create(null),
      get: function (key) {
        if (this._cache[key]) return this._cache[key];
        var spec = SPRITE_SPECS[key];
        if (!spec) return null;
        var P = PALETTES[this.theme] || PALETTES.light;
        var built = makeCanvas(spec.w, spec.h, this.dpr);
        spec.draw(built.ctx, P);
        var entry = { canvas: built.canvas, w: spec.w, h: spec.h, ax: spec.ax, ay: spec.ay };
        this._cache[key] = entry;
        return entry;
      },
      rebuild: function (nextTheme, nextDpr) {
        this.theme = nextTheme === 'dark' ? 'dark' : 'light';
        this.dpr = Math.min(Math.max(Number(nextDpr) || this.dpr || 1, 1), 2);
        this._cache = Object.create(null);
      }
    };
    return bank;
  }

  NS.art = {
    PALETTES: PALETTES,
    SPRITE_KEYS: SPRITE_KEYS,
    createSpriteBank: createSpriteBank
  };
})(typeof window !== 'undefined' ? window : globalThis);
