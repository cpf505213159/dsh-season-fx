/* dsh-season-fx v4 · scenes.js
 * 淡雅水彩二次元四季生态引擎：
 *   - 骨骼化程序枝条与草叶（随统一 2D 噪声风场从根到梢传播摆动）
 *   - 独立氛围粒子层（光尘、散景光斑、星闪、拖尾萤火、风痕、碎屑/雪尘；无鼠标粒子拖尾）
 *   - 偶发动态天气高潮：夏·雷暴雨 / 秋·大风 / 冬·暴风雪 / 春·樱吹雪阵风
 *   - 边框 + 输入框聚光构图，支持无输入框降级、右下角挂件避让与 prefers-reduced-motion。
 */
(function (global) {
  'use strict';

  var NS = global.__DSH_SEASON_FX__ = global.__DSH_SEASON_FX__ || {};
  var SEASONS = ['spring', 'summer', 'autumn', 'winter'];
  var TAU = Math.PI * 2;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function getPalette(state, season) {
    var theme = state.theme === 'dark' ? 'dark' : 'light';
    return NS.art.PALETTES[theme][season];
  }

  function drawSprite(ctx, sp, x, y, scaleX, scaleY, rot, alpha) {
    if (!sp || !sp.canvas) return;
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    ctx.drawImage(sp.canvas, -sp.w * sp.ax, -sp.h * sp.ay, sp.w, sp.h);
    ctx.restore();
  }

  function resolveCornerAnchor(layout, preferRight, insetX) {
    var s = layout.stage;
    var useRight = preferRight && !layout.bottomRightOccupied;
    var x = useRight ? (s.right - insetX) : (s.left + insetX);
    return { x: x, y: s.bottom, isRight: useRight };
  }

  function edgeX(s) {
    var r = Math.random();
    if (r < 0.44) return rand(s.left, s.left + s.width * 0.26);
    if (r < 0.88) return rand(s.right - s.width * 0.26, s.right);
    return rand(s.left, s.right);
  }

  function getDayNight(st) {
    if (st && st.dayNight) return st.dayNight;
    return {
      phase: 0.44, period: 'day', nightness: 0, duskness: 0, dawnness: 0, daylight: 1,
      starAlpha: 0, moonAlpha: 0, moonArc: 0.5, sunAlpha: 1,
      skyTopRGB: [188, 220, 252], skyMidRGB: [236, 246, 255], edgeRGB: [208, 226, 248]
    };
  }

  /* ---------- 共享日夜天幕、太阳光斑、体积雾团、弦月、星辰、流星、彩虹与极光渲染器 ---------- */
  var SUN_FLARES = [
    { dist: -0.22, size: 54, a: 0.055, col: '255,250,234' },
    { dist: 0.36,  size: 26, a: 0.032, col: '204,238,255' },
    { dist: 0.92,  size: 62, a: 0.052, col: '255,244,218' },
    { dist: 1.48,  size: 42, a: 0.048, col: '255,232,216' }
  ];

  function createSkySystem() {
    var stars = [];
    var fogPuffs = [];
    var stormClouds = [];
    var fireworks = [];
    var fireworkTimer = rand(4, 9);
    var constellation = null;
    var constTimer = rand(8, 14);
    var meteor = null;
    var meteorTimer = rand(10, 18);
    var moonPos = { x: -999, y: -999, vis: 0 };
    var moonPulse = 0;

    function launchMeteor(s, fromX, fromY) {
      var fromLeft = fromX !== undefined ? (fromX < s.left + s.width * 0.5) : (Math.random() < 0.55);
      meteor = {
        x: fromX !== undefined ? fromX : (fromLeft ? rand(s.left + s.width * 0.08, s.left + s.width * 0.36) : rand(s.left + s.width * 0.58, s.right - 40)),
        y: fromY !== undefined ? fromY : rand(s.top + 18, s.top + Math.min(120, s.height * 0.16)),
        vx: fromLeft ? rand(320, 460) : rand(-460, -320),
        vy: rand(120, 195),
        life: 0.82, max: 0.82,
        wishing: fromX !== undefined
      };
    }

    function init(st) {
      var s = st.layout.stage;
      stars = [];
      for (var i = 0; i < 44; i++) {
        // 优先分布在顶部天空带与左右留白区，绝不污染中央文字阅读区
        var zone = i < 24 ? 'top' : (i < 34 ? 'left' : 'right');
        var x, y;
        if (zone === 'top') {
          x = rand(s.left + 16, s.right - 16);
          y = rand(s.top + 8, s.top + Math.min(180, s.height * 0.24));
        } else if (zone === 'left') {
          x = rand(s.left + 14, s.left + Math.min(260, s.width * 0.22));
          y = rand(s.top + 20, s.top + s.height * 0.58);
        } else {
          x = rand(s.right - Math.min(260, s.width * 0.22), s.right - 14);
          y = rand(s.top + 20, s.top + s.height * 0.58);
        }
        stars.push({
          x: x, y: y,
          r: i % 5 === 0 ? rand(2.4, 4.0) : rand(0.9, 2.0),
          sparkle: i % 5 === 0,
          ph: rand(0, TAU),
          sp: rand(1.1, 2.6),
          tint: i % 3 === 0 ? '#fff6db' : (i % 3 === 1 ? '#dcecff' : '#f4e6ff')
        });
      }
      // 离屏缓存漂移云雾团（借鉴 greywen/web-weather FogPuff，分布在边缘避免压暗正文）
      fogPuffs = [];
      var minDim = Math.min(s.width, s.height);
      for (var fi = 0; fi < 10; fi++) {
        var zf = Math.random();
        var topBand = fi < 5;
        fogPuffs.push({
          x: rand(s.left - 120, s.right + 120),
          y: topBand ? rand(s.top - 20, s.top + s.height * 0.20) : rand(s.bottom - s.height * 0.22, s.bottom + 40),
          r: clamp(minDim * (0.18 + zf * 0.26), 110, 290),
          sp: (12 + zf * 20) * (fi % 2 === 0 ? 1 : 0.72),
          a: 0.06 + Math.random() * 0.09,
          ph: rand(0, TAU)
        });
      }
      // 顶部翻涌水彩乌云层（雷暴雨 / 暴风雪 / 大风时自上而下低垂压境）
      stormClouds = [];
      for (var ci = 0; ci < 9; ci++) {
        var cw = clamp(s.width * rand(0.18, 0.30), 170, 380);
        stormClouds.push({
          x: s.left + (ci / 8) * s.width + rand(-60, 60),
          y: s.top + rand(-24, Math.min(68, s.height * 0.085)),
          rx: cw * 0.56,
          ry: clamp(s.height * rand(0.06, 0.11), 46, 98),
          sp: rand(10, 24) * (ci % 2 === 0 ? 1 : 0.72),
          a: rand(0.24, 0.42),
          ph: rand(0, TAU)
        });
      }
      meteor = null;
      meteorTimer = rand(10, 18);
      fireworks = [];
      fireworkTimer = rand(3, 7);
      constellation = null;
      constTimer = rand(7, 13);
    }

    function spawnFirework(s) {
      var onLeft = Math.random() < 0.5;
      var margin = Math.min(240, s.width * 0.22);
      var fx = onLeft ? rand(s.left + 52, s.left + margin) : rand(s.right - margin, s.right - 52);
      var fy = s.top + rand(48, Math.min(180, s.height * 0.24));
      var cols = ['255,196,214', '255,228,166', '178,226,255', '214,192,255'];
      var col = pick(cols);
      var sparks = [];
      var n = 14;
      for (var i = 0; i < n; i++) {
        var a = (i / n) * TAU + rand(-0.1, 0.1);
        var sp = rand(28, 62);
        sparks.push({ x: fx, y: fy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rand(1.4, 2.5) });
      }
      fireworks.push({ sparks: sparks, col: col, life: 1.5, max: 1.5 });
    }

    function update(dt, st, cloudCover, windAmt) {
      var dn = getDayNight(st);
      var s = st.layout.stage;
      if (!st.reducedMotion) {
        var wPush = (windAmt || 0) * 58;
        for (var fi = 0; fi < fogPuffs.length; fi++) {
          var fp = fogPuffs[fi];
          fp.x += (fp.sp + wPush) * dt;
          fp.y += Math.sin(st.time * 0.65 + fp.ph) * 3.5 * dt;
          if (fp.x - fp.r > s.right + 60) fp.x = s.left - fp.r - 40;
          else if (fp.x + fp.r < s.left - 80) fp.x = s.right + fp.r + 40;
        }
        var cPush = (windAmt || 0) * 44;
        for (var ci = 0; ci < stormClouds.length; ci++) {
          var sc = stormClouds[ci];
          sc.x += (sc.sp + cPush) * dt;
          if (sc.x - sc.rx > s.right + 80) sc.x = s.left - sc.rx - 40;
        }
      }
      if (moonPulse > 0) moonPulse = Math.max(0, moonPulse - dt * 1.6);
      if (st.reducedMotion) { meteor = null; fireworks.length = 0; constellation = null; return; }
      if (dn.starAlpha > 0.52 && (cloudCover || 0) < 0.32 && stars.length >= 16) {
        if (constellation) {
          constellation.life -= dt;
          if (constellation.life <= 0) constellation = null;
        } else {
          constTimer -= dt;
          if (constTimer <= 0) {
            // 从顶部 24 颗星中挑 4 颗相近亮星，用极细银线悄悄连成迷你星座
            var seedIdx = (Math.random() * 20) | 0;
            var picked = [stars[seedIdx]];
            var used = {}; used[seedIdx] = true;
            for (var cp = 0; cp < 3; cp++) {
              var lastS = picked[picked.length - 1], bestI = -1, bestD = 9999;
              for (var cand = 0; cand < 24; cand++) {
                if (used[cand]) continue;
                var dS = Math.hypot(stars[cand].x - lastS.x, stars[cand].y - lastS.y);
                if (dS > 28 && dS < 180 && dS < bestD) { bestD = dS; bestI = cand; }
              }
              if (bestI >= 0) { used[bestI] = true; picked.push(stars[bestI]); }
            }
            if (picked.length >= 3) constellation = { pts: picked, life: 4.8, max: 4.8 };
            constTimer = rand(12, 18);
          }
        }
      } else {
        constellation = null;
      }
      var cal = st.calendar || {};
      if (cal.isNewYear && dn.nightness > 0.35 && (cloudCover || 0) < 0.55) {
        fireworkTimer -= dt;
        if (fireworkTimer <= 0 && fireworks.length < 2) {
          spawnFirework(s);
          fireworkTimer = rand(5, 10);
        }
      }
      for (var fwi = fireworks.length - 1; fwi >= 0; fwi--) {
        var fw = fireworks[fwi];
        fw.life -= dt;
        for (var spk = 0; spk < fw.sparks.length; spk++) {
          var pk = fw.sparks[spk];
          pk.x += pk.vx * dt; pk.y += pk.vy * dt;
          pk.vx *= Math.pow(0.45, dt); pk.vy = pk.vy * Math.pow(0.45, dt) + 22 * dt;
        }
        if (fw.life <= 0) fireworks.splice(fwi, 1);
      }
      if (meteor) {
        meteor.x += meteor.vx * dt;
        meteor.y += meteor.vy * dt;
        meteor.life -= dt;
        if (meteor.life <= 0) meteor = null;
      } else if (dn.starAlpha > 0.45 && (cloudCover || 0) < 0.42) {
        meteorTimer -= dt;
        if (meteorTimer <= 0) {
          launchMeteor(s);
          meteorTimer = rand(14, 24);
        }
      }
    }

    function onClick(x, y, st) {
      if (!st || st.reducedMotion || moonPos.vis <= 0.12) return false;
      if (Math.hypot(x - moonPos.x, y - moonPos.y) <= 38) {
        moonPulse = 1.0;
        launchMeteor(st.layout.stage, moonPos.x - 14, moonPos.y + 8);
        if (typeof st.onChime === 'function') st.onChime();
        return true;
      }
      return false;
    }

    function drawCrescentMoon(ctx, x, y, r, alpha, isDark, isFull) {
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha *= alpha;
      // 柔和外月晕
      var halo = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * (isFull ? 4.8 : 4.2));
      halo.addColorStop(0, isDark ? 'rgba(255, 246, 214, 0.36)' : 'rgba(232, 238, 255, 0.30)');
      halo.addColorStop(0.45, isDark ? 'rgba(186, 210, 255, 0.13)' : 'rgba(180, 198, 240, 0.12)');
      halo.addColorStop(1, 'rgba(186, 210, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(x, y, r * (isFull ? 4.8 : 4.2), 0, TAU); ctx.fill();

      ctx.translate(x, y);
      if (isFull) {
        // 中秋 / 满月夜柔润满月（含极淡月海阴影）
        var fg = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
        fg.addColorStop(0, '#fffff6');
        fg.addColorStop(0.65, '#fff2ca');
        fg.addColorStop(1, '#ebd6b0');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(186, 166, 138, 0.16)';
        ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.12, r * 0.28, 0, TAU); ctx.arc(r * 0.24, r * 0.18, r * 0.22, 0, TAU); ctx.fill();
      } else {
        // 纯几何弦月路径（无 destination-out 副作用）
        ctx.rotate(-0.38);
        ctx.beginPath();
        ctx.arc(0, 0, r, -Math.PI * 0.55, Math.PI * 0.55, false);
        ctx.bezierCurveTo(r * 0.38, r * 0.62, r * 0.38, -r * 0.62, Math.cos(-Math.PI * 0.55) * r, Math.sin(-Math.PI * 0.55) * r);
        ctx.closePath();
        var mg = ctx.createLinearGradient(-r * 0.2, -r, r, r);
        mg.addColorStop(0, '#fffdf2');
        mg.addColorStop(0.6, '#fff2c8');
        mg.addColorStop(1, '#e8d8ff');
        ctx.fillStyle = mg;
        ctx.fill();
      }
      ctx.restore();
    }

    function render(ctx, st, opts) {
      opts = opts || {};
      var dn = getDayNight(st);
      var s = st.layout.stage;
      var comp = st.layout.composer;
      var isDark = st.theme === 'dark';
      var cloud = clamp(opts.cloudCover || 0, 0, 1);
      var storm = clamp(opts.storm || 0, 0, 1);
      var rainbow = clamp(opts.rainbow || 0, 0, 1);
      var aurora = clamp(opts.aurora || 0, 0, 1);
      var fog = clamp(opts.fog || 0, 0, 1);

      // 1) 日夜天幕渐变（方案1：顶部天空与两侧画框入夜显著变深，中央阅读区保持通透可读）
      var skyStrength = Math.max(dn.nightness, dn.duskness * 0.85, dn.dawnness * 0.72);
      if (skyStrength > 0.02) {
        var topA = isDark
          ? (0.28 * dn.duskness + 0.20 * dn.dawnness + 0.62 * dn.nightness)
          : (0.26 * dn.duskness + 0.20 * dn.dawnness + 0.54 * dn.nightness);
        var midA = isDark
          ? (0.14 * dn.duskness + 0.10 * dn.dawnness + 0.30 * dn.nightness)
          : (0.12 * dn.duskness + 0.08 * dn.dawnness + 0.11 * dn.nightness);
        var spanH = s.height * (isDark ? 0.72 : 0.44);
        var tc = dn.skyTopRGB, mc = dn.skyMidRGB;
        var sg = ctx.createLinearGradient(0, s.top, 0, s.top + spanH);
        sg.addColorStop(0, 'rgba(' + tc[0] + ',' + tc[1] + ',' + tc[2] + ',' + clamp(topA, 0, 0.74) + ')');
        sg.addColorStop(0.45, 'rgba(' + mc[0] + ',' + mc[1] + ',' + mc[2] + ',' + clamp(midA, 0, 0.42) + ')');
        sg.addColorStop(1, 'rgba(' + mc[0] + ',' + mc[1] + ',' + mc[2] + ',0)');
        ctx.fillStyle = sg;
        ctx.fillRect(s.left, s.top, s.width, spanH);

        // 左右画框入夜暗角（让浅色页面也有明显「天黑了」的沉浸夜色，又不压暗中央正文）
        var maxSideW = Math.max(40, s.width * 0.28);
        var sideW = comp ? Math.min(maxSideW, Math.max(40, comp.left - s.left + 28)) : (s.width * 0.24);
        var edgeA = (isDark ? 0.36 : 0.32) * dn.nightness + (isDark ? 0.14 : 0.12) * dn.duskness;
        if (edgeA > 0.015) {
          var ec = dn.edgeRGB;
          var lgL = ctx.createLinearGradient(s.left, 0, s.left + sideW, 0);
          lgL.addColorStop(0, 'rgba(' + ec[0] + ',' + ec[1] + ',' + ec[2] + ',' + edgeA + ')');
          lgL.addColorStop(0.62, 'rgba(' + ec[0] + ',' + ec[1] + ',' + ec[2] + ',' + (edgeA * 0.34) + ')');
          lgL.addColorStop(1, 'rgba(' + ec[0] + ',' + ec[1] + ',' + ec[2] + ',0)');
          ctx.fillStyle = lgL;
          ctx.fillRect(s.left, s.top, sideW, s.height);

          var lgR = ctx.createLinearGradient(s.right, 0, s.right - sideW, 0);
          lgR.addColorStop(0, 'rgba(' + ec[0] + ',' + ec[1] + ',' + ec[2] + ',' + edgeA + ')');
          lgR.addColorStop(0.62, 'rgba(' + ec[0] + ',' + ec[1] + ',' + ec[2] + ',' + (edgeA * 0.34) + ')');
          lgR.addColorStop(1, 'rgba(' + ec[0] + ',' + ec[1] + ',' + ec[2] + ',0)');
          ctx.fillStyle = lgR;
          ctx.fillRect(s.right - sideW, s.top, sideW, s.height);
        }

        // 入夜时底部微暖台灯光晕（完整覆盖渐变半径，绝无水平截断边）
        if (dn.nightness > 0.3 && comp) {
          var wcx = (comp.left + comp.right) * 0.5, wcy = comp.bottom + 14;
          var wr = Math.max(comp.width * 0.52, 300);
          var wg = ctx.createRadialGradient(wcx, wcy, 0, wcx, wcy, wr);
          wg.addColorStop(0, 'rgba(255, 222, 166, ' + (0.09 * dn.nightness * (isDark ? 1.15 : 0.8)) + ')');
          wg.addColorStop(0.55, 'rgba(255, 206, 148, ' + (0.03 * dn.nightness) + ')');
          wg.addColorStop(1, 'rgba(255, 206, 148, 0)');
          var topY = Math.max(s.top, wcy - wr);
          ctx.fillStyle = wg;
          ctx.fillRect(s.left, topY, s.width, s.bottom - topY);
        }
      }

      // 2) 阴云/雷暴/暴风雪/大风天幕压暗（乌云压顶 + 两侧暗角沉降 + 柔和水彩云层，仍保持中央正文通透可读）
      var stormFlash = clamp(opts.flashAlpha || 0, 0, 1);
      if (cloud > 0.22 || storm > 0.05) {
        var cA = (cloud * 0.30 + storm * 0.34) * (isDark ? 1.16 : 0.96);
        var cr = isDark ? [8, 13, 28] : [30, 42, 68];
        var ch = s.height * (0.42 + storm * 0.14);
        var cg = ctx.createLinearGradient(0, s.top, 0, s.top + ch);
        cg.addColorStop(0, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',' + clamp(cA, 0, isDark ? 0.76 : 0.62) + ')');
        cg.addColorStop(0.46, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',' + clamp(cA * 0.34, 0, isDark ? 0.30 : 0.20) + ')');
        cg.addColorStop(1, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',0)');
        ctx.fillStyle = cg;
        ctx.fillRect(s.left, s.top, s.width, ch);

        // 恶劣天气全屏极轻冷灰阴沉底膜 + 左右画框压暗（让白天遇雷暴/暴雪/大风明显感到“天变黑了一度”）
        var severe = clamp(storm * 0.90 + Math.max(0, cloud - 0.42) * 0.65, 0, 1);
        if (severe > 0.04) {
          var veilA = severe * (isDark ? 0.15 : 0.065);
          ctx.fillStyle = 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',' + veilA + ')';
          ctx.fillRect(s.left, s.top, s.width, s.height);

          var maxSideW2 = Math.max(48, s.width * 0.30);
          var sideW2 = comp ? Math.min(maxSideW2, Math.max(48, comp.left - s.left + 32)) : (s.width * 0.26);
          var sEdgeA = severe * (isDark ? 0.40 : 0.34);
          var slL = ctx.createLinearGradient(s.left, 0, s.left + sideW2, 0);
          slL.addColorStop(0, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',' + sEdgeA + ')');
          slL.addColorStop(0.62, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',' + (sEdgeA * 0.34) + ')');
          slL.addColorStop(1, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',0)');
          ctx.fillStyle = slL;
          ctx.fillRect(s.left, s.top, sideW2, s.height);

          var slR = ctx.createLinearGradient(s.right, 0, s.right - sideW2, 0);
          slR.addColorStop(0, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',' + sEdgeA + ')');
          slR.addColorStop(0.62, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',' + (sEdgeA * 0.34) + ')');
          slR.addColorStop(1, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',0)');
          ctx.fillStyle = slR;
          ctx.fillRect(s.right - sideW2, s.top, sideW2, s.height);
        }

        // 顶部翻涌水彩乌云团（闪电爆发瞬间泛起冷白内透光）
        var bankVis = clamp((cloud - 0.30) * 1.1 + storm * 0.55, 0, 1);
        if (bankVis > 0.04 && stormClouds.length) {
          ctx.save();
          var cR = isDark ? 18 : 42, cG = isDark ? 26 : 54, cB = isDark ? 48 : 82;
          for (var ci2 = 0; ci2 < stormClouds.length; ci2++) {
            var sc2 = stormClouds[ci2];
            var cy2 = sc2.y + Math.sin(st.time * 0.45 + sc2.ph) * 4;
            var ca2 = sc2.a * bankVis * (isDark ? 1.05 : 0.92);
            ctx.save();
            ctx.translate(sc2.x, cy2);
            ctx.scale(1, sc2.ry / sc2.rx);
            var clg = ctx.createRadialGradient(0, 0, sc2.rx * 0.12, 0, 0, sc2.rx);
            clg.addColorStop(0, 'rgba(' + cR + ',' + cG + ',' + cB + ',' + ca2 + ')');
            clg.addColorStop(0.58, 'rgba(' + cR + ',' + cG + ',' + cB + ',' + (ca2 * 0.48) + ')');
            clg.addColorStop(1, 'rgba(' + cR + ',' + cG + ',' + cB + ',0)');
            ctx.fillStyle = clg;
            ctx.beginPath(); ctx.arc(0, 0, sc2.rx, 0, TAU); ctx.fill();
            if (stormFlash > 0.04) {
              var flg = ctx.createRadialGradient(0, sc2.rx * 0.18, 0, 0, sc2.rx * 0.18, sc2.rx * 0.85);
              flg.addColorStop(0, 'rgba(218,236,255,' + (stormFlash * 0.55) + ')');
              flg.addColorStop(1, 'rgba(218,236,255,0)');
              ctx.fillStyle = flg;
              ctx.beginPath(); ctx.arc(0, sc2.rx * 0.18, sc2.rx * 0.85, 0, TAU); ctx.fill();
            }
            ctx.restore();
          }
          ctx.restore();
        }
      }

      // 2.5) 白昼晴朗太阳柔晕 + 二次元对角镜头光斑（遇厚云时自动遮蔽）
      var sunVis = dn.sunAlpha * clamp(1 - cloud * 1.45, 0, 1);
      if (sunVis > 0.04) {
        var dayProg = clamp((dn.phase - 0.24) / 0.52, 0, 1);
        var sunX = s.left + s.width * (0.14 + dayProg * 0.72);
        var sunY = s.top + clamp(118 - Math.sin(dayProg * Math.PI) * 86, 26, 124);
        ctx.save();
        ctx.globalCompositeOperation = isDark ? 'lighter' : 'screen';
        var sr = Math.min(s.width, s.height) * 0.34;
        var sunG = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sr);
        var sunA = sunVis * (isDark ? 0.16 : 0.26);
        sunG.addColorStop(0, 'rgba(255, 252, 236, ' + sunA + ')');
        sunG.addColorStop(0.24, 'rgba(255, 244, 214, ' + (sunA * 0.42) + ')');
        sunG.addColorStop(0.65, 'rgba(255, 236, 200, ' + (sunA * 0.10) + ')');
        sunG.addColorStop(1, 'rgba(255, 236, 200, 0)');
        ctx.fillStyle = sunG;
        ctx.beginPath(); ctx.arc(sunX, sunY, sr, 0, TAU); ctx.fill();

        var cxS = s.left + s.width * 0.5, cyS = s.top + s.height * 0.5;
        for (var fli = 0; fli < SUN_FLARES.length; fli++) {
          var fl = SUN_FLARES[fli];
          var fx = cxS + (cxS - sunX) * fl.dist;
          var fy = cyS + (cyS - sunY) * fl.dist;
          ctx.fillStyle = 'rgba(' + fl.col + ',' + (fl.a * sunVis * (isDark ? 0.9 : 1.15)) + ')';
          ctx.beginPath(); ctx.arc(fx, fy, fl.size, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }

      // 3) 淡雅边缘秋雾 / 水雾 + 离屏缓存体积雾团（借鉴 greywen/web-weather FogPuff）
      var fogStrength = Math.max(fog, clamp((cloud - 0.42) * 0.75, 0, 0.55));
      if (fog > 0.04) {
        var fc = isDark ? [146, 162, 192] : [224, 232, 242];
        var fa = fog * (isDark ? 0.14 : 0.22);
        var fg = ctx.createLinearGradient(0, s.bottom, 0, s.bottom - s.height * 0.36);
        fg.addColorStop(0, 'rgba(' + fc[0] + ',' + fc[1] + ',' + fc[2] + ',' + fa + ')');
        fg.addColorStop(1, 'rgba(' + fc[0] + ',' + fc[1] + ',' + fc[2] + ',0)');
        ctx.fillStyle = fg;
        ctx.fillRect(s.left, s.bottom - s.height * 0.36, s.width, s.height * 0.36);
      }
      if (fogStrength > 0.04 && st.bank && st.bank.getFogPuff) {
        var fogTex = st.bank.getFogPuff();
        if (fogTex) {
          ctx.save();
          var baF = ctx.globalAlpha;
          for (var fpi = 0; fpi < fogPuffs.length; fpi++) {
            var fp = fogPuffs[fpi];
            var fop = fp.a * fogStrength * (isDark ? 1.05 : 1.25);
            if (fop <= 0.008) continue;
            ctx.globalAlpha = baF * clamp(fop, 0, 0.28);
            ctx.drawImage(fogTex.canvas, fp.x - fp.r, fp.y - fp.r, fp.r * 2, fp.r * 2);
          }
          ctx.restore();
        }
      }

      // 4) 冬夜晴空柔丝极光带（多层柔光描边，丝滑无硬边）
      var auroraVis = aurora * clamp((dn.nightness - 0.25) / 0.6, 0, 1) * (1 - cloud * 0.85);
      if (auroraVis > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        var bands = [
          { col: '126,238,210', y0: 0.075, amp: 20, spd: 0.42 },
          { col: '142,198,255', y0: 0.115, amp: 24, spd: 0.33 },
          { col: '198,166,252', y0: 0.155, amp: 18, spd: 0.50 }
        ];
        for (var ai = 0; ai < bands.length; ai++) {
          var bd = bands[ai];
          var ay = s.top + s.height * bd.y0;
          ctx.beginPath();
          for (var ax = s.left - 20; ax <= s.right + 40; ax += 48) {
            var wy = ay + Math.sin(ax * 0.0052 + st.time * bd.spd + ai * 1.9) * bd.amp;
            if (ax === s.left - 20) ctx.moveTo(ax, wy); else ctx.lineTo(ax, wy);
          }
          var aBase = auroraVis * (isDark ? 1.0 : 0.82);
          ctx.strokeStyle = 'rgba(' + bd.col + ',' + (aBase * 0.055) + ')'; ctx.lineWidth = 56; ctx.stroke();
          ctx.strokeStyle = 'rgba(' + bd.col + ',' + (aBase * 0.075) + ')'; ctx.lineWidth = 26; ctx.stroke();
          ctx.strokeStyle = 'rgba(' + bd.col + ',' + (aBase * 0.095) + ')'; ctx.lineWidth = 10; ctx.stroke();
        }
        ctx.restore();
      }

      // 5) 晴夜淡雅银河星云带 + 偶发星座银线 + 星辰、弦月/满月与流星
      var clearSky = 1 - cloud * 0.82;
      var starVis = dn.starAlpha * clearSky;
      if (starVis > 0.32) {
        ctx.save();
        var mwA = clamp((starVis - 0.32) / 0.68, 0, 1) * (isDark ? 0.14 : 0.09);
        ctx.translate(s.left + s.width * 0.52, s.top + s.height * 0.12);
        ctx.rotate(-0.18);
        var mwG = ctx.createLinearGradient(0, -48, 0, 48);
        mwG.addColorStop(0, 'rgba(176,184,248,0)');
        mwG.addColorStop(0.35, 'rgba(176,192,252,' + mwA + ')');
        mwG.addColorStop(0.55, 'rgba(204,186,255,' + (mwA * 1.15) + ')');
        mwG.addColorStop(1, 'rgba(176,184,248,0)');
        ctx.fillStyle = mwG;
        ctx.fillRect(-s.width * 0.55, -48, s.width * 1.1, 96);
        ctx.restore();
      }
      if (starVis > 0.02 && stars.length) {
        ctx.save();
        var ba = ctx.globalAlpha;
        if (constellation && constellation.pts.length >= 3) {
          var ca = Math.sin((constellation.life / constellation.max) * Math.PI) * starVis * (isDark ? 0.48 : 0.38);
          ctx.strokeStyle = 'rgba(224,238,255,' + ca + ')';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(constellation.pts[0].x, constellation.pts[0].y);
          for (var ciL = 1; ciL < constellation.pts.length; ciL++) ctx.lineTo(constellation.pts[ciL].x, constellation.pts[ciL].y);
          ctx.stroke();
        }
        for (var si = 0; si < stars.length; si++) {
          var sr = stars[si];
          var tw = 0.45 + 0.55 * Math.sin(st.time * sr.sp + sr.ph);
          var a = starVis * tw * (isDark ? 0.92 : 0.82);
          if (a <= 0.02) continue;
          if (sr.sparkle) {
            drawFourPointStar(ctx, sr.x, sr.y, sr.r * (0.75 + 0.35 * tw), sr.tint, a);
          } else {
            ctx.globalAlpha = ba * a;
            ctx.fillStyle = sr.tint;
            ctx.beginPath(); ctx.arc(sr.x, sr.y, sr.r, 0, TAU); ctx.fill();
          }
        }
        ctx.restore();
      }

      var moonVis = dn.moonAlpha * (1 - cloud * 0.72);
      moonPos.vis = moonVis;
      if (moonVis > 0.02) {
        var mx = s.right - clamp(s.width * 0.12, 84, 178) - dn.moonArc * 28;
        var my = s.top + clamp(s.height * 0.12, 54, 108) - Math.sin(dn.moonArc * Math.PI) * 18;
        moonPos.x = mx; moonPos.y = my;
        var isFull = !!(st.calendar && st.calendar.isFullMoon);
        drawCrescentMoon(ctx, mx, my, (isFull ? 18 : 16) + moonPulse * 2.5, clamp(moonVis + moonPulse * 0.3, 0, 1), isDark, isFull);
        if (moonPulse > 0.04) {
          drawFourPointStar(ctx, mx - 18, my - 10, 8 * moonPulse, '#fff8dc', moonPulse * 0.9);
        }
      }

      // 跨年 / 元旦远空低饱和淡雅水彩烟花
      if (fireworks.length) {
        ctx.save();
        ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';
        for (var fwi2 = 0; fwi2 < fireworks.length; fwi2++) {
          var fw2 = fireworks[fwi2];
          var fa2 = Math.sin((fw2.life / fw2.max) * Math.PI) * (isDark ? 0.72 : 0.55);
          ctx.fillStyle = 'rgba(' + fw2.col + ',' + fa2 + ')';
          for (var sp2 = 0; sp2 < fw2.sparks.length; sp2++) {
            var pk2 = fw2.sparks[sp2];
            ctx.beginPath(); ctx.arc(pk2.x, pk2.y, pk2.r, 0, TAU); ctx.fill();
          }
        }
        ctx.restore();
      }

      if (meteor && (starVis > 0.25 || meteor.wishing)) {
        var mk = meteor.life / meteor.max;
        var ma = Math.sin(mk * Math.PI) * (meteor.wishing ? 1 : starVis);
        var len = meteor.wishing ? 0.18 : 0.14;
        var tx = meteor.x - meteor.vx * len, ty = meteor.y - meteor.vy * len;
        ctx.save();
        var metG = ctx.createLinearGradient(tx, ty, meteor.x, meteor.y);
        metG.addColorStop(0, 'rgba(255,255,255,0)');
        metG.addColorStop(1, 'rgba(246,250,255,' + (ma * 0.98) + ')');
        ctx.strokeStyle = metG; ctx.lineWidth = meteor.wishing ? 2.4 : 1.8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(meteor.x, meteor.y); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,' + ma + ')';
        ctx.beginPath(); ctx.arc(meteor.x, meteor.y, meteor.wishing ? 2.6 : 2.0, 0, TAU); ctx.fill();
        ctx.restore();
      }

      // 6) 夏日雨过天晴淡雅水彩彩虹弧（仅白昼可见）
      var rbVis = rainbow * dn.daylight * (1 - cloud * 0.5);
      if (rbVis > 0.02) {
        ctx.save();
        var rcx = s.right - s.width * 0.10, rcy = s.top + s.height * 0.34;
        var baseR = Math.min(s.width * 0.26, 320);
        var cols = [
          '255,168,184', '255,204,158', '255,238,166',
          '168,234,198', '162,212,255', '202,180,252'
        ];
        ctx.lineCap = 'round';
        for (var ri = 0; ri < cols.length; ri++) {
          ctx.strokeStyle = 'rgba(' + cols[ri] + ',' + (rbVis * (isDark ? 0.14 : 0.16)) + ')';
          ctx.lineWidth = 6.5;
          ctx.beginPath();
          ctx.arc(rcx, rcy, baseR - ri * 6.5, Math.PI * 1.06, Math.PI * 1.62);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    return { init: init, update: update, render: render, onClick: onClick, getMoonPos: function () { return moonPos; }, hasMeteor: function () { return !!meteor; } };
  }

  function drawAmbientWash(ctx, st, pal, isDark, stormAmt) {
    var s = st.layout.stage;
    var dn = getDayNight(st);
    var dayFade = (0.45 + 0.55 * dn.daylight) * (1 - clamp(stormAmt || 0, 0, 1) * 0.55);
    var tc = pal.tint;
    var lg = ctx.createLinearGradient(s.left, s.top, s.left, s.bottom);
    lg.addColorStop(0, 'rgba(' + tc[0] + ',' + tc[1] + ',' + tc[2] + ',' + ((isDark ? 0.05 : 0.07) * dayFade) + ')');
    lg.addColorStop(0.35, 'rgba(' + tc[0] + ',' + tc[1] + ',' + tc[2] + ',0)');
    lg.addColorStop(0.76, 'rgba(' + tc[0] + ',' + tc[1] + ',' + tc[2] + ',0)');
    lg.addColorStop(1, 'rgba(' + tc[0] + ',' + tc[1] + ',' + tc[2] + ',' + ((isDark ? 0.08 : 0.10) * dayFade) + ')');
    ctx.fillStyle = lg;
    ctx.fillRect(s.left, s.top, s.width, s.height);

    var gc = pal.glow;
    var cx = st.layout.composer ? (st.layout.composer.left + st.layout.composer.right) * 0.5 : (s.left + s.width * 0.5);
    var cy = s.bottom + 24;
    var rad = Math.max(s.width * 0.52, 420);
    var pulse = 0.88 + 0.12 * Math.sin(st.time * 0.55);
    var rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    rg.addColorStop(0, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',' + ((isDark ? 0.06 : 0.075) * pulse * dayFade) + ')');
    rg.addColorStop(0.55, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',' + ((isDark ? 0.02 : 0.028) * dayFade) + ')');
    rg.addColorStop(1, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',0)');
    ctx.fillStyle = rg;
    ctx.fillRect(s.left, s.top, s.width, s.height);
  }

  function drawSunbeams(ctx, st, rgb, isDark, noise2, mul) {
    var s = st.layout.stage;
    var m = mul === undefined ? 1 : mul;
    if (m <= 0.02) return;
    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';
    var ox = s.left - s.width * 0.06, oy = s.top - s.height * 0.18;
    var len = Math.hypot(s.width, s.height) * 0.78;
    for (var i = 0; i < 5; i++) {
      var a0 = 0.40 + i * 0.13;
      var a1 = a0 + 0.046 + 0.02 * Math.sin(i * 3);
      var al = (isDark ? 0.05 : 0.105) * m * (0.55 + 0.45 * noise2(st.time * 0.24 + i * 3.1, 0.5));
      var g = ctx.createLinearGradient(ox, oy, ox + Math.cos(a0) * len, oy + Math.sin(a0) * len);
      g.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + al + ')');
      g.addColorStop(0.6, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (al * 0.4) + ')');
      g.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(a0) * len, oy + Math.sin(a0) * len);
      ctx.lineTo(ox + Math.cos(a1) * len, oy + Math.sin(a1) * len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- 叶隙光斑（木漏れ日 / Komorebi）：晴天与晨昏在枝叶下方轻轻摇曳的柔光斑 ---------- */
  function drawKomorebi(ctx, st, rgb, isDark, strength) {
    if (strength <= 0.04) return;
    var s = st.layout.stage;
    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'lighter' : 'screen';
    var spots = [
      [s.left + 76, s.top + 118, 28, 16, 0.35, 0.7],
      [s.left + 148, s.top + 88, 22, 13, 0.25, 1.9],
      [s.left + 112, s.top + 168, 20, 12, 0.42, 3.1],
      [s.right - 88, s.top + 108, 26, 15, -0.32, 1.2],
      [s.right - 154, s.top + 78, 19, 11, -0.22, 2.6]
    ];
    for (var i = 0; i < spots.length; i++) {
      var sp = spots[i];
      var dx = st.reducedMotion ? 0 : Math.sin(st.time * 0.7 + sp[5]) * 7;
      var dy = st.reducedMotion ? 0 : Math.cos(st.time * 0.55 + sp[5]) * 4;
      var al = strength * (isDark ? 0.12 : 0.22) * (0.72 + 0.28 * Math.sin(st.time * 0.9 + sp[5]));
      ctx.save();
      ctx.translate(sp[0] + dx, sp[1] + dy);
      ctx.rotate(sp[4]);
      var g = ctx.createRadialGradient(0, 0, 1, 0, 0, sp[2]);
      g.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + al + ')');
      g.addColorStop(0.6, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (al * 0.35) + ')');
      g.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
      ctx.fillStyle = g;
      ctx.scale(1, sp[3] / sp[2]);
      ctx.beginPath(); ctx.arc(0, 0, sp[2], 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawFourPointStar(ctx, x, y, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r * 0.85, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r * 0.85, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
    ctx.restore();
  }

  function drawBokehOrbs(ctx, st, list, isDark) {
    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';
    var baseAlpha = ctx.globalAlpha;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var sp = st.bank.getBokeh(b.col);
      if (!sp) continue;
      ctx.globalAlpha = baseAlpha * b.a * (isDark ? 1.15 : 1.45) * (0.76 + 0.24 * Math.sin(st.time * 0.6 + b.seed));
      ctx.drawImage(sp.canvas, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
    ctx.restore();
  }

  function drawMoteParticles(ctx, st, list, isDark, mul) {
    var mScale = mul === undefined ? 1 : mul;
    if (mScale <= 0.02) return;
    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';
    var baseAlpha = ctx.globalAlpha;
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      var life = Math.min(1, m.life / 1.2, (m.max - m.life) / 1.5);
      var tw = 0.6 + 0.4 * Math.sin(st.time * 3 + m.ph);
      var a = clamp(life, 0, 1) * tw * (isDark ? 0.76 : 0.62) * mScale;
      if (a <= 0.01) continue;
      var sp = st.bank.getGlow(m.col);
      if (!sp) continue;
      ctx.globalAlpha = baseAlpha * a;
      ctx.drawImage(sp.canvas, m.x - m.sz, m.y - m.sz, m.sz * 2, m.sz * 2);
    }
    ctx.restore();
  }

  /* ---------- 底部极淡二次元远景画卷轮廓（贴底 0..64px，增添纵深感且绝不碰正文） ---------- */
  function drawHorizonVista(ctx, st, season, isDark, dn) {
    var s = st.layout.stage;
    var baseY = s.bottom;
    ctx.save();
    if (season === 'summer') {
      // 夏日底部柔和荷塘水面微光带（入夜倒映月光波纹）
      var h = 54;
      var wg = ctx.createLinearGradient(0, baseY - h, 0, baseY);
      wg.addColorStop(0, 'rgba(130,206,226,0)');
      wg.addColorStop(0.55, isDark ? 'rgba(68,124,158,0.12)' : 'rgba(134,208,228,0.12)');
      wg.addColorStop(1, isDark ? 'rgba(54,108,144,0.20)' : 'rgba(116,196,218,0.18)');
      ctx.fillStyle = wg;
      ctx.fillRect(s.left, baseY - h, s.width, h);
      // 柔和横向水面反光细丝
      ctx.strokeStyle = isDark ? 'rgba(196,238,255,0.16)' : 'rgba(255,255,255,0.42)';
      ctx.lineWidth = 1.1; ctx.lineCap = 'round';
      for (var wi = 0; wi < 7; wi++) {
        var wy = baseY - 10 - wi * 5.5;
        var wx = s.left + ((wi * 197 + 60) % Math.max(120, s.width - 120));
        var wShift = st.reducedMotion ? 0 : Math.sin(st.time * 0.9 + wi * 1.4) * 14;
        var wLen = 26 + (wi % 3) * 18;
        ctx.beginPath(); ctx.moveTo(wx + wShift, wy); ctx.lineTo(wx + wShift + wLen, wy); ctx.stroke();
      }
      // 入夜时水面柔和月光倒影柱
      if (dn.moonAlpha > 0.25) {
        var rx = s.right - clamp(s.width * 0.14, 96, 190);
        ctx.strokeStyle = 'rgba(255,244,206,' + (dn.moonAlpha * (isDark ? 0.22 : 0.16)) + ')';
        ctx.lineWidth = 1.6;
        for (var mi = 0; mi < 5; mi++) {
          var my = baseY - 8 - mi * 7.5;
          var mw = 28 - mi * 3.5;
          var ms = st.reducedMotion ? 0 : Math.sin(st.time * 1.8 + mi) * 5;
          ctx.beginPath(); ctx.moveTo(rx - mw + ms, my); ctx.lineTo(rx + mw + ms, my); ctx.stroke();
        }
      }
    } else {
      // 春远山 / 秋暖雾山 / 冬远景雪丘（两层平滑水彩弧线剪影）
      var colFar, colNear;
      if (season === 'spring') {
        colFar = isDark ? 'rgba(132,126,162,0.11)' : 'rgba(222,198,216,0.15)';
        colNear = isDark ? 'rgba(98,136,124,0.14)' : 'rgba(176,216,192,0.16)';
      } else if (season === 'autumn') {
        var duskBoost = dn.duskness || 0;
        colFar = isDark
          ? 'rgba(146,112,118,' + (0.12 + duskBoost * 0.08) + ')'
          : 'rgba(232,188,154,' + (0.15 + duskBoost * 0.08) + ')';
        colNear = isDark
          ? 'rgba(128,96,86,' + (0.15 + duskBoost * 0.08) + ')'
          : 'rgba(218,166,126,' + (0.17 + duskBoost * 0.08) + ')';
      } else {
        colFar = isDark ? 'rgba(128,156,204,0.11)' : 'rgba(186,212,246,0.16)';
        colNear = isDark ? 'rgba(164,196,238,0.14)' : 'rgba(224,238,255,0.26)';
      }
      var layers = [
        { col: colFar, h: 52, amp: 20, freq: 1.4, ph: 0.4 },
        { col: colNear, h: 32, amp: 14, freq: 2.1, ph: 2.0 }
      ];
      for (var li = 0; li < layers.length; li++) {
        var ly = layers[li];
        ctx.fillStyle = ly.col;
        ctx.beginPath();
        ctx.moveTo(s.left, baseY);
        var steps = 8;
        for (var k = 0; k <= steps; k++) {
          var fx = k / steps;
          var x = s.left + fx * s.width;
          var edgeLift = 0.55 + 0.45 * Math.abs(fx - 0.5) * 2;
          var y = baseY - ly.h * edgeLift - Math.sin(fx * Math.PI * ly.freq + ly.ph) * ly.amp;
          if (k === 0) ctx.lineTo(x, y);
          else {
            var px = s.left + ((k - 0.5) / steps) * s.width;
            ctx.quadraticCurveTo(px, y + 6, x, y);
          }
        }
        ctx.lineTo(s.right, baseY);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /* ---------- 共享顶角水彩树冠柔云底衬（增加远景枝叶纵深感，严格留在顶角留白） ---------- */
  function drawCanopyWash(ctx, st, isDark, rgbA, rgbB, alphaScale) {
    var s = st.layout.stage;
    var as = alphaScale === undefined ? 1 : alphaScale;
    ctx.save();
    var puffs = [
      [s.left + 42, s.top + 36, 118, rgbA],
      [s.left + 132, s.top + 28, 92, rgbB],
      [s.left + 68, s.top + 102, 84, rgbB],
      [s.right - 46, s.top + 34, 112, rgbA],
      [s.right - 134, s.top + 26, 86, rgbB],
      [s.right - 72, s.top + 96, 78, rgbB]
    ];
    for (var i = 0; i < puffs.length; i++) {
      var pf = puffs[i];
      var g = ctx.createRadialGradient(pf[0], pf[1], 6, pf[0], pf[1], pf[2]);
      var al = (isDark ? 0.14 : 0.22) * as;
      g.addColorStop(0, 'rgba(' + pf[3] + ',' + al + ')');
      g.addColorStop(0.55, 'rgba(' + pf[3] + ',' + (al * 0.45) + ')');
      g.addColorStop(1, 'rgba(' + pf[3] + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(pf[0], pf[1], pf[2], 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- 共享骨骼树枝生成与随风逐节渲染 ---------- */
  function buildSkeletalTree(ox, oy, dir, baseLen, baseW, maxDepth, itemFactory) {
    function grow(node) {
      var cnt = node.depth === 0 ? 3 : node.depth === 1 ? 4 : 5;
      for (var i = 0; i < cnt; i++) node.items.push(itemFactory(rand(0.24, 0.96), node.depth, false));
      if (node.depth >= maxDepth) {
        node.items.push(itemFactory(1.0, node.depth, true));
        node.items.push(itemFactory(0.86, node.depth, true));
        node.items.push(itemFactory(0.70, node.depth, true));
        return;
      }
      var k = node.depth === 0 ? 3 : 2;
      for (var j = 0; j < k; j++) {
        var f = j / (k - 1) - 0.5;
        var droop = 0.20 + node.depth * 0.08;
        var ch = {
          rel: f * rand(0.84, 1.16) + (dir > 0 ? droop : -droop) * rand(0.5, 1.0),
          len: node.len * rand(0.62, 0.78),
          w: Math.max(1.3, node.w * 0.64),
          depth: node.depth + 1,
          bend: rand(-0.16, 0.16),
          ph: rand(0, TAU),
          kids: [],
          items: []
        };
        node.kids.push(ch);
        grow(ch);
      }
    }
    var root = {
      rel: dir > 0 ? 0.46 : Math.PI - 0.46,
      len: baseLen,
      w: baseW,
      depth: 0,
      bend: rand(-0.08, 0.08),
      ph: rand(0, TAU),
      kids: [],
      items: []
    };
    grow(root);
    return { root: root, ox: ox, oy: oy, dir: dir };
  }

  function renderSkeletalTrees(ctx, trees, wind, st, pal, isDark, drawList, opts) {
    drawList.length = 0;
    var s = st.layout.stage;
    var rm = st.reducedMotion;
    var snowCap = !!(opts && opts.snowCap);
    ctx.save();
    ctx.lineCap = 'round';
    var baseAlpha = ctx.globalAlpha;

    function walk(n, x, y, pAng) {
      var wx = rm ? wind.state.base : wind.at(x, y, st.time - n.depth * 0.16, s.width)[0];
      var stiff = 1 / (1 + n.w * 0.28);
      var sway = rm ? 0 : ((wx - wind.state.base * 0.55) * 0.0019 * stiff * (n.depth + 1) + Math.sin(st.time * 1.2 + n.ph) * 0.012 * (n.depth + 1));
      var ang = pAng + n.rel + sway;
      var ex = x + Math.cos(ang) * n.len;
      var ey = y + Math.sin(ang) * n.len;
      var b = n.bend * n.len;
      var cx = (x + ex) * 0.5 - Math.sin(ang) * b;
      var cy = (y + ey) * 0.5 + Math.cos(ang) * b;

      ctx.globalAlpha = baseAlpha * (isDark ? 0.84 : 0.80);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.strokeStyle = pal.branchOut; ctx.lineWidth = n.w + 1.4; ctx.stroke();
      ctx.strokeStyle = pal.branchMain; ctx.lineWidth = n.w * 0.80; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - n.w * 0.16); ctx.quadraticCurveTo(cx, cy - n.w * 0.16, ex, ey - n.w * 0.12);
      ctx.strokeStyle = pal.branchHi; ctx.lineWidth = Math.max(0.75, n.w * 0.26); ctx.stroke();

      // 冬梅枝专属：在枝干转折与上沿自然搭起几团圆润蓬松的软雪团（告别生硬白条与尖刺）
      if (snowCap && n.depth <= 2) {
        var puffCnt = n.depth === 0 ? 2 : 1;
        for (var pi = 0; pi < puffCnt; pi++) {
          var pt = n.depth === 0 ? (0.38 + pi * 0.36) : 0.52;
          var pu = 1 - pt;
          var px = pu * pu * x + 2 * pu * pt * cx + pt * pt * ex;
          var py = pu * pu * y + 2 * pu * pt * cy + pt * pt * ey - n.w * 0.42;
          var pr = Math.max(3.6, n.w * 1.15);
          var sgP = ctx.createRadialGradient(px - pr * 0.2, py - pr * 0.35, 0.8, px, py, pr * 1.35);
          sgP.addColorStop(0, '#ffffff');
          sgP.addColorStop(0.65, isDark ? 'rgba(222,238,255,0.88)' : 'rgba(244,250,255,0.95)');
          sgP.addColorStop(1, 'rgba(186,214,246,0)');
          ctx.fillStyle = sgP;
          ctx.beginPath(); ctx.ellipse(px, py, pr * 1.35, pr * 0.68, ang * 0.35, 0, TAU); ctx.fill();
        }
      }

      for (var i = 0; i < n.items.length; i++) {
        var it = n.items[i], u = 1 - it.t;
        drawList.push({
          it: it,
          x: u * u * x + 2 * u * it.t * cx + it.t * it.t * ex,
          y: u * u * y + 2 * u * it.t * cy + it.t * it.t * ey,
          ang: ang,
          wx: wx
        });
      }
      for (var k = 0; k < n.kids.length; k++) walk(n.kids[k], ex, ey, ang);
    }

    for (var tIdx = 0; tIdx < trees.length; tIdx++) {
      walk(trees[tIdx].root, trees[tIdx].ox, trees[tIdx].oy, 0);
    }
    ctx.restore();
  }

  function marginForBranches(st) {
    var s = st.layout.stage;
    var comp = st.layout.composer;
    var m = comp ? Math.max(145, comp.left - s.left - 18) : s.width * 0.22;
    return clamp(m * 0.48, 86, 132);
  }

  // =========================================================================
  //  🌸 春 · 淡雅水彩骨骼樱枝、凤尾彩蝶、剪影飞燕、三叶草草丛与花粉光尘
  // =========================================================================
  function createSpringScene() {
    var wind = NS.art.createWindField({ baseMean: 13, surgeMax: 125, sustainedMax: 90 });
    var weather = NS.art.createWeatherSystem('spring');
    var sky = createSkySystem();
    var trees = [], grass = [], petals = [], rested = [], butterflies = [], swallows = [];
    var motes = [], bokeh = [], glints = [], ribbons = [], drizzle = [], swirls = [];
    var drawList = [], flowerPts = [];
    var swallowTimer = 11, lastState = null, prevPhase = 'clear';
    var chimeAng = 0, chimeVel = 0, chimeX = 96, chimeY = 92;
    var titmouse = null;

    var BF_THEMES = [
      { a: '#8fd0ff', b: '#e2f5ff', c: '#c8beff', ink: 'rgba(84,122,174,0.56)', glow: '156,216,255' },
      { a: '#ffb4d2', b: '#fff0f6', c: '#ffe0c4', ink: 'rgba(176,102,134,0.50)', glow: '255,194,220' },
      { a: '#ffd68c', b: '#fff8de', c: '#ffc4d6', ink: 'rgba(168,122,74,0.46)', glow: '255,226,160' }
    ];

    function springItemFactory(t, depth, tip) {
      var r = Math.random();
      var kind = tip ? 'blossom' : (r < 0.56 ? 'blossom' : r < 0.86 ? 'leaf' : 'bud');
      return {
        t: t, side: Math.random() < 0.5 ? -1 : 1, off: rand(0.35, 1.1), kind: kind,
        sc: kind === 'blossom' ? rand(0.56, 0.88) : kind === 'leaf' ? rand(0.58, 0.90) : rand(0.7, 1.0),
        ph: rand(0, TAU), sp: rand(1.4, 2.5)
      };
    }

    function buildScenery(st) {
      var s = st.layout.stage;
      var L = marginForBranches(st);
      trees = [
        buildSkeletalTree(s.left - 8, s.top - 10, 1, L, 6.8, 3, springItemFactory),
        buildSkeletalTree(s.right + 8, s.top - 8, -1, L * 0.86, 6.0, 3, springItemFactory)
      ];
      chimeX = s.left + clamp(s.width * 0.085, 68, 128);
      chimeY = s.top + clamp(s.height * 0.105, 72, 102);
      var tmBaseX = s.right - clamp(s.width * 0.085, 74, 124);
      var tmBaseY = s.top + clamp(s.height * 0.095, 62, 92);
      titmouse = {
        x: tmBaseX, y: tmBaseY, baseX: tmBaseX, baseY: tmBaseY,
        fromX: tmBaseX, fromY: tmBaseY, toX: tmBaseX, toY: tmBaseY,
        alt: false, hop: 0, tilt: 0, blink: 0, blinkTimer: rand(2.5, 5.5),
        chirpTimer: rand(6, 12), dir: -1, emotes: []
      };

      grass = [];
      var comp = st.layout.composer;
      var rawZw = comp ? Math.max(0, comp.left - s.left - 8) : Math.min(260, s.width * 0.20);
      var zw = Math.min(280, rawZw);
      if (zw >= 28) {
        var zones = [[s.left, s.left + zw, true]];
        if (!st.layout.bottomRightOccupied) zones.push([s.right - zw, s.right, false]);
        for (var z = 0; z < zones.length; z++) {
          var a = zones[z][0], b = zones[z][1], leftSide = zones[z][2];
          var spanZ = Math.max(1, b - a);
          var cnt = Math.max(8, Math.round(spanZ / 6.0));
          for (var i = 0; i < cnt; i++) {
            var x = rand(a, b);
            var e = leftSide ? (1 - (x - a) / spanZ) : ((x - a) / spanZ);
            var h = rand(26, 74) * (0.44 + 0.72 * e);
            var roll = Math.random();
            var fl = roll < 0.08 + 0.14 * e ? (Math.random() < 0.5 ? 'cosmos' : 'blossom') : (roll < 0.34 ? 'clover' : null);
            grass.push({ x: x, h: h, w: rand(4.0, 7.2), lean: rand(-0.35, 0.35) + (leftSide ? 0.12 : -0.12), ph: rand(0, TAU), tone: Math.random(), fl: fl });
          }
        }
        grass.sort(function (p, q) { return p.h - q.h; });
      }
    }

    function spawnPetal(s, x, y, fromTree) {
      if (petals.length > 96) return;
      var isLeaf = !fromTree && Math.random() < 0.22;
      var z = fromTree ? rand(0.75, 1.15) : (Math.random() < 0.24 ? rand(0.42, 0.62) : rand(0.72, 1.32));
      petals.push({
        x: x, y: y, z: z, vx: rand(-5, 15), vy: rand(6, 20),
        rot: rand(0, TAU), rs: rand(-1.6, 1.6), spin: rand(0, TAU), ss: rand(2.0, 4.2),
        kind: isLeaf ? 'leafSpring' : (Math.random() < 0.6 ? 'petal1' : 'petal2'),
        sz: rand(0.56, 0.88)
      });
    }

    function spawnMote(s, pal, seeded) {
      motes.push({
        x: edgeX(s), y: Math.random() < 0.58 ? rand(s.top, s.top + s.height * 0.45) : rand(s.bottom - s.height * 0.45, s.bottom),
        vx: 0, vy: 0, life: seeded ? rand(0, 6) : 0, max: rand(5.5, 9.5),
        sz: rand(6, 14), col: Math.random() < 0.55 ? pal.moteA : pal.moteB, ph: rand(0, TAU), seed: rand(0, 99)
      });
    }

    function init(st) {
      lastState = st;
      var s = st.layout.stage;
      var pal = getPalette(st, 'spring');
      weather = NS.art.createWeatherSystem('spring');
      prevPhase = weather.getPhase();
      sky.init(st);
      buildScenery(st);

      drizzle = [];
      for (var dr = 0; dr < 42; dr++) {
        drizzle.push({ x: rand(s.left - 40, s.right + 120), y: rand(s.top, s.bottom), len: rand(12, 22), vy: rand(380, 520), vx: rand(-70, -40), a: rand(0.18, 0.36) });
      }

      petals = [];
      var nPet = st.reducedMotion ? 16 : 38;
      for (var i = 0; i < nPet; i++) spawnPetal(s, rand(s.left - 30, s.right + 20), rand(s.top, s.bottom), false);

      rested = [];
      for (var k = 0; k < 3; k++) {
        rested.push({ tNorm: rand(0.08, 0.92), rot: rand(-0.6, 0.6), sc: rand(0.48, 0.68), kind: k === 1 ? 'leafSpring' : 'petal1', life: rand(6, 14) });
      }

      butterflies = [];
      for (var b = 0; b < 3; b++) {
        var onRight = b === 2 && !st.layout.bottomRightOccupied;
        butterflies.push({
          x: onRight ? rand(s.right - s.width * 0.22, s.right - 40) : rand(s.left + 40, s.left + s.width * 0.22),
          y: s.top + s.height * rand(0.48, 0.78),
          vx: 0, vy: 0, tx: 0, ty: 0, ref: -1, mode: 'fly', timer: 0,
          flap: rand(0, TAU), sc: rand(0.88, 1.12), pal: BF_THEMES[b], seed: rand(0, 99)
        });
      }

      swallows = st.reducedMotion ? [] : [
        { x: s.left + Math.min(220, s.width * 0.16), y0: s.top + Math.min(74, s.height * 0.09), dir: 1, sp: 165, t: 0.4, wt: 0, sc: 1.0, y: s.top + Math.min(74, s.height * 0.09), vy: 0 },
        { x: s.left + Math.min(155, s.width * 0.11), y0: s.top + Math.min(104, s.height * 0.13), dir: 1, sp: 158, t: 1.2, wt: 1.9, sc: 0.82, y: s.top + Math.min(104, s.height * 0.13), vy: 0 }
      ];
      swallowTimer = rand(10, 15);
      ribbons = []; glints = []; swirls = [];

      motes = [];
      var nMotes = st.reducedMotion ? 24 : 64;
      for (var m = 0; m < nMotes; m++) spawnMote(s, pal, true);
      bokeh = [];
      for (var bk = 0; bk < 10; bk++) {
        bokeh.push({ x: edgeX(s), y: rand(s.top, s.bottom), r: rand(18, 52), a: rand(0.055, 0.115), col: pal.bokeh[bk % pal.bokeh.length], seed: rand(0, 99) });
      }
    }

    function triggerEvent(name) {
      if (lastState && lastState.reducedMotion) return;
      var s = lastState ? lastState.layout.stage : { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 };
      if (name === 'hover') {
        var hpal = lastState ? getPalette(lastState, 'spring') : null;
        for (var hb = 0; hb < butterflies.length; hb++) {
          var hbf = butterflies[hb];
          hbf.vy = (hbf.vy || 0) - rand(12, 26);
          if (motes.length < 88) motes.push({ x: hbf.x + rand(-8, 8), y: hbf.y + rand(-6, 6), vx: rand(-26, 26), vy: rand(-42, -14), life: 0, max: rand(0.8, 1.4), sz: rand(4.5, 7.5), col: hpal ? hpal.moteB : '248,200,226', ph: rand(0, TAU), seed: rand(0, 99) });
        }
        wind.triggerSurge(0.18, s.width);
        return;
      }
      if (name === 'gust' || name === 'gale' || name === 'blossom_gust') {
        weather.forceState('blossom_gust', true);
        prevPhase = weather.getPhase();
        wind.triggerSurge(1.0, s.width);
        for (var i = 0; i < 2; i++) {
          ribbons.push({ x: s.left - 140 - i * 180, y: rand(s.top + s.height * 0.16, s.top + s.height * 0.72), len: rand(180, 290), amp: rand(16, 28), vx: rand(380, 500), a: rand(0.32, 0.56) });
        }
      } else if (name === 'drizzle' || name === 'spring_drizzle' || name === 'rain') {
        weather.forceState('spring_drizzle', true);
        prevPhase = weather.getPhase();
      } else if (name === 'clear') {
        weather.forceState('clear', true);
        prevPhase = weather.getPhase();
      }
    }

    function pickButterflyTarget(b, s) {
      var n = flowerPts.length / 2;
      if (n && Math.random() < 0.75) { b.ref = ((Math.random() * n) | 0) * 2; }
      else {
        b.ref = -1;
        var leftSide = Math.random() < 0.5;
        b.tx = leftSide ? rand(s.left + 28, s.left + s.width * 0.22) : rand(s.right - s.width * 0.22, s.right - 28);
        b.ty = rand(s.top + s.height * 0.16, s.bottom - 50);
      }
    }

    function update(dt, st) {
      lastState = st;
      var s = st.layout.stage, comp = st.layout.composer, rm = st.reducedMotion;
      var pal = getPalette(st, 'spring');
      var dn = getDayNight(st);
      var mul = rm ? 0.25 : 1;

      var wv = weather.update(dt, rm);
      var curPhase = weather.getPhase();
      if (!rm && curPhase === 'blossom_gust' && prevPhase !== 'blossom_gust') {
        wind.triggerSurge(1.0, s.width);
      }
      prevPhase = curPhase;
      wind.setSustained(rm ? 0 : clamp((wv.wind - 0.14) * 0.85, 0, 0.82));
      wind.update(dt, st.time, s.width);
      sky.update(dt, st, wv.cloudCover, wv.wind);
      // 樱枝玻璃风铃物理摆动（随统一风场与点击摇曳）
      if (!rm) {
        var cw = wind.at(chimeX, chimeY, st.time, s.width)[0];
        var targetAng = clamp(cw * 0.0042 + Math.sin(st.time * 1.4) * 0.04, -0.45, 0.45);
        chimeVel += ((targetAng - chimeAng) * 14 - chimeVel * 2.2) * dt;
        chimeAng = clamp(chimeAng + chimeVel * dt, -0.68, 0.68);
        if (titmouse) {
          if (titmouse.hop > 0) {
            titmouse.hop = Math.max(0, titmouse.hop - dt * 2.1);
            var hp = 1 - titmouse.hop;
            titmouse.x = lerp(titmouse.fromX, titmouse.toX, hp);
            titmouse.y = lerp(titmouse.fromY, titmouse.toY, hp);
          }
          titmouse.tilt = Math.sin(st.time * 1.9) * 0.11;
          titmouse.blinkTimer -= dt;
          if (titmouse.blinkTimer <= 0) { titmouse.blink = 1.0; titmouse.blinkTimer = rand(2.6, 5.8); }
          if (titmouse.blink > 0) titmouse.blink = Math.max(0, titmouse.blink - dt * 6.5);
          titmouse.chirpTimer -= dt;
          if (titmouse.chirpTimer <= 0 && titmouse.hop <= 0) {
            titmouse.fromX = titmouse.x; titmouse.fromY = titmouse.y;
            titmouse.toX = titmouse.x; titmouse.toY = titmouse.y;
            titmouse.hop = 0.65;
            titmouse.chirpTimer = rand(9, 16);
          }
          for (var te = titmouse.emotes.length - 1; te >= 0; te--) {
            titmouse.emotes[te].y -= 20 * dt; titmouse.emotes[te].life -= dt;
            if (titmouse.emotes[te].life <= 0) titmouse.emotes.splice(te, 1);
          }
        }
      } else {
        chimeAng = 0; chimeVel = 0;
      }

      if (!rm && wv.wind > 0.52 && Math.random() < dt * 1.4 && ribbons.length < 3) {
        ribbons.push({ x: s.left - 180, y: rand(s.top + s.height * 0.16, s.top + s.height * 0.72), len: rand(180, 290), amp: rand(16, 28), vx: rand(380, 500), a: rand(0.30, 0.54) });
      }
      // 春风花吹雪专属天象：极淡樱粉柔光气流漩涡掠过天空
      if (!rm && wv.wind > 0.48 && Math.random() < dt * 0.42 && swirls.length < 2) {
        swirls.push({ x: s.left - 90, y: rand(s.top + 90, s.top + s.height * 0.46), vx: rand(165, 235), r: rand(36, 58), rot: rand(0, TAU), life: 4.5, max: 4.5 });
      }
      for (var swr = swirls.length - 1; swr >= 0; swr--) {
        var swO = swirls[swr];
        swO.x += swO.vx * dt; swO.y += Math.sin(st.time * 1.6 + swr) * 18 * dt; swO.rot += dt * 2.8; swO.life -= dt;
        if (swO.life <= 0 || swO.x > s.right + 120) swirls.splice(swr, 1);
      }
      if (!rm && wv.precip > 0.04) {
        var dAct = Math.ceil(drizzle.length * clamp(wv.precip, 0.15, 1));
        for (var dr = 0; dr < dAct; dr++) {
          var dp = drizzle[dr];
          dp.x += dp.vx * dt; dp.y += dp.vy * dt;
          if (dp.y > s.bottom + 10 || dp.x < s.left - 60) {
            dp.x = rand(s.left - 20, s.right + 120); dp.y = rand(s.top - 60, s.top - 6);
          }
        }
      }

      // 樱瓣与嫩叶物理
      for (var i = petals.length - 1; i >= 0; i--) {
        var p = petals[i];
        var pw = wind.at(p.x, p.y, st.time, s.width);
        var flat = Math.abs(Math.cos(p.spin));
        p.vx += (pw[0] * p.z * 0.88 - p.vx) * (0.9 + flat) * dt;
        p.vy += (24 * p.z * (1.1 - flat * 0.45) + pw[1] * 0.6 - p.vy) * 1.3 * dt;
        p.vx += Math.sin(p.spin) * 16 * p.z * dt;
        p.spin += p.ss * dt * (1 + Math.abs(pw[0]) * 0.007) * mul;
        p.rot += p.rs * dt * mul;
        var prevY = p.y;
        p.x += p.vx * dt * mul;
        p.y += p.vy * dt * mul;

        if (comp && p.z > 0.78 && p.z < 1.15 && prevY < comp.top && p.y >= comp.top &&
            p.x > comp.left + 18 && p.x < comp.right - 18 && rested.length < 8 && Math.random() < 0.34) {
          rested.push({ tNorm: (p.x - comp.left) / Math.max(20, comp.width), rot: p.rot, sc: p.sz * p.z, kind: p.kind, life: rand(5, 10) });
          petals.splice(i, 1);
          continue;
        }
        if (p.y > s.bottom + 30 || p.x > s.right + 60 || p.x < s.left - 80) petals.splice(i, 1);
      }

      // 枝头自然飘瓣（阵风扫过时成片飘落）
      var nFl = flowerPts.length / 2;
      if (nFl && !rm) {
        var rate = 0.85 + (wind.state.active ? 6.5 : 0);
        if (Math.random() < rate * dt) {
          var fi = ((Math.random() * nFl) | 0) * 2;
          if (flowerPts[fi + 1] < s.top + s.height * 0.5) spawnPetal(s, flowerPts[fi], flowerPts[fi + 1], true);
        }
      }
      if (petals.length < (rm ? 16 : 38) && Math.random() < dt * 2.2) {
        spawnPetal(s, rand(s.left - 40, s.right - 40), s.top - 16, false);
      }

      // 输入框上沿停瓣遇阵风吹起
      if (comp) {
        for (var r = rested.length - 1; r >= 0; r--) {
          var rp = rested[r];
          rp.life -= dt;
          var rx = comp.left + rp.tNorm * comp.width;
          if (rp.life <= 0 || (!rm && wind.surgeAt(rx, s.width) > 48)) {
            if (!rm) {
              petals.push({ x: rx, y: comp.top - 3, z: 1, vx: wind.at(rx, comp.top, st.time, s.width)[0], vy: rand(-68, -32), rot: rp.rot, rs: rand(-3, 3), spin: 0, ss: rand(4, 6.5), kind: rp.kind, sz: rp.sc });
            }
            rested.splice(r, 1);
          }
        }
      }

      // 凤尾彩蝶寻花落脚（入夜、细雨或强春风时静静合翅栖息樱枝下，飞舞时洒下珠光鳞粉）
      var restingTime = dn.nightness > 0.62 || wv.precip > 0.35 || wv.wind > 0.62;
      for (var b = 0; b < butterflies.length; b++) {
        var bf = butterflies[b];
        bf.sheltering = restingTime && bf.mode === 'perch';
        if (bf.ref >= 0) {
          if (bf.ref + 1 < flowerPts.length) { bf.tx = flowerPts[bf.ref]; bf.ty = flowerPts[bf.ref + 1] - 4; }
          else { bf.ref = -1; pickButterflyTarget(bf, s); }
        } else if (bf.tx === 0) {
          pickButterflyTarget(bf, s);
        }
        if (bf.mode === 'fly') {
          var dx = bf.tx - bf.x, dy = bf.ty - bf.y, d = Math.hypot(dx, dy) || 1;
          var spd = clamp(d * 1.15, 36, 110) * mul;
          var wn1 = wind.noise2(st.time * 0.8 + bf.seed, 1), wn2 = wind.noise2(st.time * 0.8 + bf.seed, 9);
          bf.vx += ((dx / d) * spd + wn1 * 62 * mul - bf.vx) * 2.2 * dt;
          bf.vy += ((dy / d) * spd + wn2 * 62 * mul - bf.vy) * 2.2 * dt;
          bf.x += bf.vx * dt; bf.y += bf.vy * dt + Math.sin(bf.flap) * 0.55 * mul;
          bf.flap += dt * 15.5 * (rm ? 0.25 : 1);
          // 飞舞彩蝶洒下细腻珠光鳞粉微粒
          if (!rm && Math.random() < dt * 4.2 && motes.length < 92) {
            motes.push({ x: bf.x + rand(-5, 5), y: bf.y + rand(-4, 4), vx: -bf.vx * 0.14 + rand(-8, 8), vy: rand(-6, 12), life: 0, max: rand(0.9, 1.6), sz: rand(4.5, 7.5), col: bf.pal.glow, ph: rand(0, TAU), seed: rand(0, 99) });
          }
          if (d < 8 && bf.ref >= 0) { bf.mode = 'perch'; bf.timer = rand(2.8, 6.0); }
          else if (d < 22 && bf.ref < 0) pickButterflyTarget(bf, s);
        } else {
          bf.x = lerp(bf.x, bf.tx, 0.36); bf.y = lerp(bf.y, bf.ty, 0.36);
          bf.vx *= 0.8; bf.vy *= 0.8;
          bf.flap += dt * (restingTime ? 0.7 : 2.4) * (rm ? 0.3 : 1);
          if (!restingTime) bf.timer -= dt;
          if (bf.timer <= 0 && !restingTime) { bf.mode = 'fly'; bf.vy = -52; pickButterflyTarget(bf, s); }
        }
      }

      // 晴空飞燕（稳居高空天幕区，绝不横穿正文；入夜与雨天归巢；点击可加速翻身）
      if (!rm) {
        if (!restingTime) swallowTimer -= dt;
        if (!restingTime && swallowTimer <= 0 && swallows.length === 0) {
          var dir = Math.random() < 0.7 ? 1 : -1;
          var y0 = s.top + rand(34, Math.min(108, s.height * 0.13));
          for (var w = 0; w < 2; w++) {
            var sx = dir > 0 ? s.left - 60 - w * 72 : s.right + 60 + w * 72;
            swallows.push({ x: sx, y0: y0 + w * rand(18, 28), y: y0, vy: 0, dir: dir, sp: rand(160, 205), t: rand(0, 3), wt: rand(0, 5), sc: w ? 0.82 : 1.0, boost: 0 });
          }
          swallowTimer = rand(10, 16);
        }
        for (var swi = swallows.length - 1; swi >= 0; swi--) {
          var sw = swallows[swi];
          if (sw.boost > 0) sw.boost = Math.max(0, sw.boost - dt * 1.1);
          var spMult = 1 + (sw.boost || 0) * 0.72;
          sw.t += dt * spMult; sw.wt += dt * (1 + (sw.boost || 0) * 1.2);
          sw.x += sw.dir * sw.sp * spMult * dt;
          sw.y = sw.y0 + Math.sin(sw.t * 1.35) * 18 + Math.sin(sw.t * 0.6) * 8 - Math.sin((sw.boost || 0) * Math.PI) * 18;
          sw.vy = Math.cos(sw.t * 1.35) * 18 * 1.35;
          if (sw.boost > 0.15 && Math.random() < dt * 14 && motes.length < 96) {
            motes.push({ x: sw.x - sw.dir * 14, y: sw.y + rand(-3, 3), vx: -sw.dir * 26, vy: rand(-10, 10), life: 0, max: 0.75, sz: rand(4.5, 7.5), col: pal.moteB, ph: rand(0, TAU), seed: rand(0, 99) });
          }
          if (sw.x < s.left - 180 || sw.x > s.right + 180) swallows.splice(swi, 1);
        }
      }

      // 氛围光尘、散景、花间星闪与风痕
      for (var mi = motes.length - 1; mi >= 0; mi--) {
        var mt = motes[mi], mw = wind.at(mt.x, mt.y, st.time, s.width);
        mt.vx += (mw[0] * 0.32 + wind.noise2(st.time * 0.4 + mt.seed, 0) * 26 - mt.vx) * dt;
        mt.vy += (mw[1] * 0.36 + wind.noise2(st.time * 0.4 + mt.seed, 5) * 22 - 4 - mt.vy) * dt;
        mt.x += mt.vx * dt * mul; mt.y += mt.vy * dt * mul; mt.life += dt;
        if (mt.life > mt.max || mt.x > s.right + 24) { motes.splice(mi, 1); spawnMote(s, pal, false); }
      }
      for (var bi = 0; bi < bokeh.length; bi++) {
        var bk = bokeh[bi];
        bk.x += (wind.state.base * 0.12 + wind.noise2(st.time * 0.1 + bk.seed, 2) * 5) * dt * mul;
        bk.y += wind.noise2(st.time * 0.1 + bk.seed, 7) * 4 * dt * mul;
        if (bk.x > s.right + 64) bk.x = s.left - 64;
      }
      for (var gi = glints.length - 1; gi >= 0; gi--) { glints[gi].life -= dt; if (glints[gi].life <= 0) glints.splice(gi, 1); }
      if (flowerPts.length && !rm && Math.random() < dt * 2.2 && glints.length < 16) {
        var gk = ((Math.random() * flowerPts.length / 2) | 0) * 2;
        glints.push({ x: flowerPts[gk], y: flowerPts[gk + 1], life: 0.9, max: 0.9, sz: rand(6, 10), col: pal.sparkle });
      }
      for (var ri = ribbons.length - 1; ri >= 0; ri--) {
        ribbons[ri].x += ribbons[ri].vx * dt;
        if (ribbons[ri].x - ribbons[ri].len > s.right + 60) ribbons.splice(ri, 1);
      }
    }

    function drawAnimeButterfly(ctx, st, b, isDark) {
      var open = b.mode === 'fly'
        ? Math.cos(b.flap)
        : (b.sheltering ? (0.24 + 0.08 * Math.cos(b.flap)) : (0.58 + 0.42 * Math.cos(b.flap)));
      var sx = Math.max(0.12, Math.abs(open));
      var head = b.mode === 'fly' ? Math.atan2(b.vy, b.vx) + Math.PI / 2 : Math.sin(b.flap * 0.5) * 0.18;
      var pal = b.pal;
      ctx.save();
      ctx.translate(b.x, b.y);
      var halo = st.bank.getGlow(pal.glow);
      if (halo) { ctx.save(); ctx.globalAlpha *= (isDark ? 0.36 : 0.22); ctx.drawImage(halo.canvas, -22, -22, 44, 44); ctx.restore(); }
      ctx.rotate(clamp(head, -1.1, 1.1) * (b.mode === 'fly' ? 0.35 : 1));
      ctx.scale(b.sc * 0.7, b.sc * 0.7);
      for (var si = 0; si < 2; si++) {
        var side = si === 0 ? -1 : 1;
        ctx.save(); ctx.scale(side * sx, 1);
        ctx.beginPath(); ctx.moveTo(1, -2); ctx.bezierCurveTo(6, -18, 22, -23, 27, -12); ctx.bezierCurveTo(28, -5, 19, 1, 2, 1); ctx.closePath();
        var ug = ctx.createLinearGradient(1, 2, 26, -18);
        ug.addColorStop(0, pal.c); ug.addColorStop(0.5, pal.a); ug.addColorStop(0.88, pal.b); ug.addColorStop(1, '#ffffff');
        ctx.fillStyle = ug; ctx.globalAlpha *= 0.84; ctx.fill();
        ctx.strokeStyle = pal.ink; ctx.lineWidth = 0.82; ctx.stroke();

        ctx.beginPath(); ctx.moveTo(1, 1); ctx.bezierCurveTo(13, 1, 22, 8, 17, 16);
        ctx.quadraticCurveTo(15, 22, 17, 26); ctx.quadraticCurveTo(12, 22, 10, 17); ctx.bezierCurveTo(6, 17, 2, 12, 1, 5); ctx.closePath();
        var lg = ctx.createLinearGradient(1, 2, 18, 24);
        lg.addColorStop(0, pal.a); lg.addColorStop(0.6, pal.b); lg.addColorStop(1, pal.c);
        ctx.fillStyle = lg; ctx.fill();
        ctx.strokeStyle = pal.ink; ctx.lineWidth = 0.76; ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.72)'; ctx.lineWidth = 0.65;
        ctx.beginPath(); ctx.moveTo(3, -1); ctx.quadraticCurveTo(14, -9, 24, -12); ctx.moveTo(3, 3); ctx.quadraticCurveTo(10, 10, 14, 16); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(22, -12, 1.7, 0, TAU); ctx.arc(13, 13.5, 1.35, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = isDark ? '#ece6f8' : pal.ink;
      ctx.beginPath(); ctx.ellipse(0, 2, 1.7, 8.5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.moveTo(-0.8, -7); ctx.bezierCurveTo(-3, -13, -6, -15, -7.5, -14); ctx.moveTo(0.8, -7); ctx.bezierCurveTo(3, -13, 6, -15, 7.5, -14); ctx.stroke();
      ctx.restore();
    }

    function drawAnimeSwallow(ctx, pal, s, isDark) {
      var cyc = s.wt % 2.2, flapping = cyc < 1.25 || (s.boost || 0) > 0.1;
      var w = flapping ? Math.sin(s.wt * 14.5) : 0.36 + Math.sin(s.wt * 2.2) * 0.08;
      var pitch = Math.atan2(s.vy, s.sp) * 0.55 - Math.sin((s.boost || 0) * Math.PI) * 0.28;
      ctx.save();
      ctx.globalAlpha *= (isDark ? 0.86 : 0.78);
      ctx.translate(s.x, s.y); ctx.scale(s.dir * s.sc, s.sc * (1 - Math.sin((s.boost || 0) * Math.PI) * 0.18)); ctx.rotate(pitch);

      function drawWing(th, len, fillCol, hiCol) {
        var tx = 2 + Math.cos(th) * len, ty = -1 + Math.sin(th) * len, nx = -Math.sin(th), ny = Math.cos(th);
        var mx = (2 + tx) * 0.5, my = (-1 + ty) * 0.5;
        ctx.beginPath(); ctx.moveTo(3 + nx * 3.2, -1 + ny * 3.2);
        ctx.quadraticCurveTo(mx + nx * 8.2, my + ny * 8.2, tx, ty);
        ctx.quadraticCurveTo(mx - nx * 1.2, my - ny * 1.2, 1 - nx * 2.4, -1 - ny * 2.4); ctx.closePath();
        ctx.fillStyle = fillCol; ctx.fill();
        if (hiCol) {
          ctx.strokeStyle = hiCol; ctx.lineWidth = 0.95;
          ctx.beginPath(); ctx.moveTo(3 + nx * 2.8, -1 + ny * 2.8); ctx.quadraticCurveTo(mx + nx * 7.4, my + ny * 7.4, tx, ty); ctx.stroke();
        }
      }
      drawWing(Math.PI + 1.28 * w + 0.16, 27, pal.swallowDeep, null);
      ctx.beginPath(); ctx.moveTo(-13, -1); ctx.lineTo(-33, -7.2); ctx.lineTo(-18, 0.5); ctx.lineTo(-33, 6.0); ctx.lineTo(-13, 2); ctx.closePath();
      ctx.fillStyle = pal.swallowTop; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.bezierCurveTo(-5, -6.2, 9, -6.2, 15, -1.6); ctx.lineTo(18.5, -0.5); ctx.lineTo(15, 1.4); ctx.bezierCurveTo(8, 5.2, -5, 4.2, -14, 1.6); ctx.closePath();
      ctx.fillStyle = pal.swallowTop; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-9, 1.8); ctx.bezierCurveTo(-1, 5.0, 8, 4.2, 12.2, 1.4); ctx.bezierCurveTo(7, 1.4, -1, 1.4, -9, 1.8); ctx.closePath();
      ctx.fillStyle = pal.swallowBelly; ctx.fill();
      ctx.fillStyle = pal.swallowThroat; ctx.beginPath(); ctx.ellipse(12, 0.8, 2.5, 1.5, 0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d2b44'; ctx.beginPath(); ctx.arc(12.5, -1.4, 1.1, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(12.8, -1.7, 0.42, 0, TAU); ctx.fill();
      drawWing(Math.PI + 1.28 * w, 30, pal.swallowTop, pal.swallowRim);
      ctx.restore();
    }

    function renderBack(ctx, st) {
      var pal = getPalette(st, 'spring');
      var isDark = st.theme === 'dark';
      var s = st.layout.stage;
      var dn = getDayNight(st);
      var wv = weather.values;
      flowerPts.length = 0;

      sky.render(ctx, st, wv);
      drawHorizonVista(ctx, st, 'spring', isDark, dn);
      drawAmbientWash(ctx, st, pal, isDark, wv.storm);
      drawSunbeams(ctx, st, pal.ray, isDark, wind.noise2, dn.sunAlpha * (1 - wv.cloudCover * 0.8));
      drawKomorebi(ctx, st, pal.ray, isDark, dn.sunAlpha * (1 - wv.cloudCover * 0.85));
      drawBokehOrbs(ctx, st, bokeh, isDark);

      // 春风樱吹雪柔光气流漩涡
      if (swirls.length) {
        ctx.save(); ctx.lineCap = 'round';
        for (var swr2 = 0; swr2 < swirls.length; swr2++) {
          var sw2 = swirls[swr2];
          var swA = Math.sin((sw2.life / sw2.max) * Math.PI) * (isDark ? 0.34 : 0.28);
          ctx.save();
          ctx.translate(sw2.x, sw2.y);
          ctx.rotate(sw2.rot);
          ctx.strokeStyle = 'rgba(255, 194, 218, ' + swA + ')';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          for (var angS = 0; angS < TAU * 1.35; angS += 0.22) {
            var radS = (angS / (TAU * 1.35)) * sw2.r;
            var pxS = Math.cos(angS) * radS, pyS = Math.sin(angS) * radS * 0.65;
            if (angS === 0) ctx.moveTo(pxS, pyS); else ctx.lineTo(pxS, pyS);
          }
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      // 阵风丝带
      if (ribbons.length) {
        ctx.save(); ctx.strokeStyle = pal.windRibbon; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
        var ba = ctx.globalAlpha;
        for (var r = 0; r < ribbons.length; r++) {
          var rb = ribbons[r]; ctx.globalAlpha = ba * rb.a;
          ctx.beginPath(); ctx.moveTo(rb.x - rb.len, rb.y);
          ctx.bezierCurveTo(rb.x - rb.len * 0.65, rb.y - rb.amp, rb.x - rb.len * 0.3, rb.y + rb.amp, rb.x, rb.y - rb.amp * 0.3);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 远景虚化花瓣
      for (var p0 = 0; p0 < petals.length; p0++) {
        var pt0 = petals[p0];
        if (pt0.z < 0.65) {
          var fl0 = Math.cos(pt0.spin);
          drawSprite(ctx, st.bank.getSoft(pt0.kind), pt0.x, pt0.y, pt0.sz * pt0.z, pt0.sz * pt0.z * Math.max(0.16, Math.abs(fl0)), pt0.rot, 0.56);
        }
      }

      // 高空飞燕（装饰模式）
      if (st.showDecor) {
        for (var swi = 0; swi < swallows.length; swi++) drawAnimeSwallow(ctx, pal, swallows[swi], isDark);
      }

      // 顶部两角骨骼樱枝 + 枝头风铃（顶部树枝开关 st.showTrees）
      if (st.showTrees) {
      drawCanopyWash(ctx, st, isDark, '255,204,224', '255,228,240', 1.0);
      renderSkeletalTrees(ctx, trees, wind, st, pal, isDark, drawList);
      // 左上樱枝悬挂玻璃风铃（透明樱粉玻璃罩 + 随风轻摆短册）
      ctx.save();
      ctx.translate(chimeX, chimeY);
      ctx.rotate(chimeAng);
      // 细丝挂绳
      ctx.strokeStyle = isDark ? 'rgba(240,218,228,0.62)' : 'rgba(176,128,144,0.58)';
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 0); ctx.stroke();
      // 晶莹玻璃铃罩
      var bellG = ctx.createRadialGradient(-3, 5, 1, 0, 8, 12);
      bellG.addColorStop(0, isDark ? 'rgba(255,244,250,0.82)' : 'rgba(255,255,255,0.90)');
      bellG.addColorStop(0.55, isDark ? 'rgba(255,196,222,0.42)' : 'rgba(255,192,216,0.46)');
      bellG.addColorStop(1, isDark ? 'rgba(182,226,255,0.28)' : 'rgba(176,220,252,0.34)');
      ctx.fillStyle = bellG;
      ctx.beginPath();
      ctx.moveTo(-9, 13);
      ctx.quadraticCurveTo(-10, 0, 0, 0);
      ctx.quadraticCurveTo(10, 0, 9, 13);
      ctx.quadraticCurveTo(0, 15.5, -9, 13);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = isDark ? 'rgba(255,228,240,0.68)' : 'rgba(216,148,176,0.58)';
      ctx.lineWidth = 0.85; ctx.stroke();
      // 铃舌与轻摆樱粉短册（纸签）
      ctx.fillStyle = isDark ? '#ffe4ee' : '#f49cb8';
      ctx.beginPath(); ctx.arc(0, 14, 1.8, 0, TAU); ctx.fill();
      ctx.save();
      ctx.translate(0, 15);
      ctx.rotate(chimeAng * 0.65);
      ctx.strokeStyle = isDark ? 'rgba(255,220,234,0.55)' : 'rgba(206,142,166,0.52)';
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 6); ctx.stroke();
      ctx.fillStyle = isDark ? 'rgba(255,232,242,0.82)' : 'rgba(255,244,248,0.88)';
      ctx.strokeStyle = isDark ? 'rgba(255,196,220,0.62)' : 'rgba(226,158,184,0.62)';
      ctx.lineWidth = 0.7;
      ctx.fillRect(-3.6, 6, 7.2, 18);
      ctx.strokeRect(-3.6, 6, 7.2, 18);
      // 短册上的迷你樱瓣小点
      ctx.fillStyle = '#f8a8c4';
      ctx.beginPath(); ctx.arc(0, 15, 1.8, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.restore();
      var leafSp = st.bank.get('leafSpring'), budSp = st.bank.get('budSpring'), blSp = st.bank.get('flowerBlossom');
      var passes = ['leaf', 'bud', 'blossom'];
      for (var ps = 0; ps < 3; ps++) {
        var pk = passes[ps];
        for (var di = 0; di < drawList.length; di++) {
          var d = drawList[di], it = d.it;
          if (it.kind !== pk) continue;
          var gust = (d.wx - wind.state.base) * 0.004;
          var fl = st.reducedMotion ? 0 : (Math.sin(st.time * it.sp + it.ph) * 0.18 + gust * (1 + Math.sin(st.time * 8 + it.ph) * 0.5));
          if (pk === 'leaf') {
            var squ = 0.74 + 0.26 * Math.cos(st.time * it.sp * 1.2 + it.ph);
            drawSprite(ctx, leafSp, d.x, d.y, it.sc, it.sc * squ * it.side, d.ang + it.side * it.off + fl, 0.88);
          } else if (pk === 'bud') {
            var ba2 = d.ang + it.side * it.off;
            drawSprite(ctx, budSp, d.x + Math.cos(ba2) * 5, d.y + Math.sin(ba2) * 5, it.sc, it.sc, ba2 + Math.PI / 2 + fl, 0.92);
          } else {
            var fa = d.ang + it.side * 1.35, fx = d.x + Math.cos(fa) * 5 * it.sc, fy = d.y + Math.sin(fa) * 5 * it.sc;
            var tilt = 0.76 + 0.24 * Math.sin(st.time * it.sp * 0.7 + it.ph);
            drawSprite(ctx, blSp, fx, fy, it.sc, it.sc * tilt, it.ph + fl * 0.85, 0.95);
            flowerPts.push(fx, fy);
          }
        }
      }
      }

      // 淡雅水彩底角花草丛（弯曲草叶 + 三叶草 + 格桑花/樱花）
      if (st.showDecor) {
      var blSp = st.bank.get('flowerBlossom');
      ctx.save();
      ctx.globalAlpha *= (isDark ? 0.78 : 0.76);
      var g1 = ctx.createLinearGradient(0, s.bottom, 0, s.bottom - 90);
      g1.addColorStop(0, isDark ? '#4e8a64' : '#76bf88'); g1.addColorStop(0.55, isDark ? '#86ce92' : '#a8dfa8'); g1.addColorStop(1, isDark ? '#d8f7be' : '#e4fad0');
      var g2 = ctx.createLinearGradient(0, s.bottom, 0, s.bottom - 90);
      g2.addColorStop(0, isDark ? '#5c9c72' : '#8acda0'); g2.addColorStop(1, isDark ? '#e6fbd2' : '#eefce0');
      var ink = isDark ? 'rgba(66,118,86,0.34)' : 'rgba(92,152,108,0.24)';
      var clvSp = st.bank.get('clover'), cosSp = st.bank.get('cosmos');
      for (var gi2 = 0; gi2 < grass.length; gi2++) {
        var g = grass[gi2];
        var wx = st.reducedMotion ? wind.state.base : wind.at(g.x, s.bottom - g.h * 0.5, st.time, s.width)[0];
        var bend = g.lean + (wx - wind.state.base * 0.5) * 0.0044 + (st.reducedMotion ? 0 : Math.sin(st.time * 2 + g.ph) * 0.05);
        var tx = g.x + Math.sin(bend) * g.h, ty = s.bottom - Math.cos(bend) * g.h;
        var cx = g.x + Math.sin(bend * 0.42) * g.h * 0.52, cy = s.bottom - g.h * 0.56;
        ctx.beginPath(); ctx.moveTo(g.x - g.w / 2, s.bottom + 4);
        ctx.quadraticCurveTo(cx - g.w * 0.36, cy, tx, ty);
        ctx.quadraticCurveTo(cx + g.w * 0.36, cy, g.x + g.w / 2, s.bottom + 4); ctx.closePath();
        ctx.fillStyle = g.tone < 0.5 ? g1 : g2; ctx.fill();
        ctx.strokeStyle = ink; ctx.lineWidth = 0.55; ctx.stroke();
        if (g.fl === 'clover') {
          drawSprite(ctx, clvSp, lerp(g.x, tx, 0.72), lerp(s.bottom, ty, 0.72), 0.72, 0.72, bend * 0.8, 0.88);
        } else if (g.fl) {
          var bob = Math.sin(st.time * 2.2 + g.ph) * 0.12 + bend * 0.52;
          var fsc = g.fl === 'cosmos' ? 0.78 : 0.58;
          drawSprite(ctx, g.fl === 'cosmos' ? cosSp : blSp, tx, ty, fsc, fsc * (0.84 + 0.16 * Math.cos(st.time * 1.7 + g.ph)), bob, 0.92);
          flowerPts.push(tx, ty);
        }
      }
      ctx.restore();

      // 右上樱枝灵动银喉长尾山雀（栖于顶枝，随 st.showTrees 显示）
      if (st.showTrees && titmouse && dn.nightness < 0.72) {
        var hopArc = Math.sin(titmouse.hop * Math.PI);
        var hopOff = hopArc * 16;
        var sqY = 1 + hopArc * 0.12;
        var sqX = 1 - hopArc * 0.08;
        var tailBob = st.reducedMotion ? 0 : Math.sin(st.time * 3.4) * 0.14;
        var wingFlap = titmouse.hop > 0.05 ? Math.sin(st.time * 34) * 0.65 : Math.sin(st.time * 2.2) * 0.04;
        ctx.save();
        ctx.translate(titmouse.x, titmouse.y - hopOff);
        ctx.scale(titmouse.dir * sqX, sqY);
        ctx.rotate(titmouse.tilt);
        // 细小抓枝爪子
        ctx.strokeStyle = '#6c5a5a'; ctx.lineWidth = 1.25; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-2, 9); ctx.lineTo(-3.5, 13.5); ctx.moveTo(2.5, 9); ctx.lineTo(4, 13.5); ctx.stroke();
        // 纤长灵动黑白长尾羽（随呼吸轻摆）
        ctx.save();
        ctx.translate(-8, 3);
        ctx.rotate(tailBob);
        ctx.strokeStyle = isDark ? '#4a5568' : '#353e4e'; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-10, 4, -18, 9.5); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.moveTo(-2, 1.2); ctx.quadraticCurveTo(-10, 5, -17.5, 10.2); ctx.stroke();
        ctx.restore();
        // 立体球状雪白小胖身（暖白高光 → 浅蓝灰底影）
        var bG = ctx.createRadialGradient(3, -5, 2, 0, 1, 13.5);
        bG.addColorStop(0, '#ffffff');
        bG.addColorStop(0.68, isDark ? '#eef3fa' : '#f8f9fc');
        bG.addColorStop(1, isDark ? '#c6d2e4' : '#dbe2ee');
        ctx.fillStyle = bG;
        ctx.strokeStyle = isDark ? 'rgba(116,132,158,0.62)' : 'rgba(112,122,140,0.48)'; ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(11, -1);
        ctx.bezierCurveTo(11, -10.5, 2, -13.5, -4, -10.5);
        ctx.bezierCurveTo(-11.5, -8, -13.5, 2, -8, 8.5);
        ctx.bezierCurveTo(-2, 12.5, 9.5, 10.5, 11, -1);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        // 头顶蓬松小呆毛
        ctx.strokeStyle = isDark ? '#dce4f2' : '#eef1f7'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(2, -11.5); ctx.quadraticCurveTo(0, -15, -2.5, -14.2); ctx.stroke();
        // 层次感可扇动灰褐小翅膀（含白羽边）
        ctx.save();
        ctx.translate(-2, -1);
        ctx.rotate(-0.18 + wingFlap);
        var wG = ctx.createLinearGradient(-7, -3, 3, 6);
        wG.addColorStop(0, '#9a8e98'); wG.addColorStop(1, '#5d5764');
        ctx.fillStyle = wG;
        ctx.beginPath(); ctx.ellipse(-3.2, 2.5, 7.2, 4.4, -0.22, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.72)'; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.moveTo(-7.5, 3.8); ctx.quadraticCurveTo(-3, 5.2, 1.5, 3.6); ctx.stroke();
        ctx.restore();
        // 灵动眨眼大豆眼 + 粉嫩圆腮红 + 迷你小喙
        if (titmouse.blink > 0.35) {
          ctx.strokeStyle = '#252e3f'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(4.0, -3.5); ctx.lineTo(7.4, -3.5); ctx.stroke();
        } else {
          ctx.fillStyle = '#202838'; ctx.beginPath(); ctx.arc(5.6, -3.6, 1.75, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(6.0, -4.2, 0.65, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,168,196,0.62)'; ctx.beginPath(); ctx.ellipse(3.6, -0.6, 2.2, 1.3, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#5a5056';
        ctx.beginPath(); ctx.moveTo(10.5, -3.2); ctx.lineTo(13.8, -2.2); ctx.lineTo(10.5, -1.0); ctx.closePath(); ctx.fill();
        ctx.restore();
        for (var te2 = 0; te2 < titmouse.emotes.length; te2++) {
          var tem = titmouse.emotes[te2];
          ctx.save();
          ctx.globalAlpha = Math.sin((tem.life / tem.max) * Math.PI) * 0.9;
          ctx.font = '600 13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
          ctx.fillStyle = isDark ? '#ffe4f0' : '#d6789c';
          if (typeof ctx.fillText === 'function') ctx.fillText(tem.text, tem.x, tem.y);
          ctx.restore();
        }
      }
      }

      // 春季专属输入框微饰边：顶边极柔樱粉呼吸微光 + 停瓣接触软影
      var comp = st.layout.composer;
      if (comp) {
        var spPulse = 0.82 + 0.18 * Math.sin(st.time * 1.3);
        ctx.save();
        var spGlow = ctx.createLinearGradient(0, comp.top - 12, 0, comp.top + 8);
        spGlow.addColorStop(0, 'rgba(255,196,220,0)');
        spGlow.addColorStop(0.55, 'rgba(255,188,216,' + ((isDark ? 0.13 : 0.15) * spPulse) + ')');
        spGlow.addColorStop(1, 'rgba(255,196,220,0)');
        ctx.fillStyle = spGlow;
        ctx.fillRect(comp.left + 8, comp.top - 12, Math.max(20, comp.width - 16), 20);
        ctx.restore();
        // 左右上角轻卧的迷你樱花与嫩叶角饰（装饰模式）
        if (st.showDecor) {
          var leafSpC = st.bank.get('leafSpring'), blSpC = st.bank.get('flowerBlossom');
          drawSprite(ctx, leafSpC, comp.left + 10, comp.top - 2, 0.44, 0.44, -0.55, 0.78);
          drawSprite(ctx, blSpC, comp.left + 4, comp.top - 2, 0.46, 0.46, -0.25, 0.88);
          drawSprite(ctx, leafSpC, comp.right - 10, comp.top - 2, -0.44, 0.44, 0.55, 0.78);
          drawSprite(ctx, blSpC, comp.right - 4, comp.top - 2, 0.42, 0.42, 0.35, 0.86);
        }

        for (var rk = 0; rk < rested.length; rk++) {
          var rItem = rested[rk];
          var rx = comp.left + rItem.tNorm * comp.width;
          ctx.save();
          ctx.fillStyle = isDark ? 'rgba(0,0,0,0.22)' : 'rgba(60,42,56,0.09)';
          ctx.beginPath(); ctx.ellipse(rx, comp.top + 0.8, 7 * rItem.sc, 2.0 * rItem.sc, 0, 0, TAU); ctx.fill();
          ctx.restore();
          drawSprite(ctx, st.bank.get(rItem.kind), rx, comp.top - 1.5, rItem.sc, rItem.sc * 0.55, rItem.rot, 0.9);
        }
      }
    }

    function renderFront(ctx, st) {
      var isDark = st.theme === 'dark';
      // 中景清晰花瓣与嫩叶
      for (var i = 0; i < petals.length; i++) {
        var p = petals[i];
        if (p.z < 0.65) continue;
        var fl = Math.cos(p.spin), near = p.z > 1.18;
        var sp = near ? st.bank.getSoft(p.kind) : st.bank.get(p.kind);
        var sc = p.sz * p.z * (near ? 1.28 : 1);
        drawSprite(ctx, sp, p.x, p.y, sc, sc * Math.max(0.15, Math.abs(fl)), p.rot, (near ? 0.74 : 0.94) * (0.72 + 0.28 * Math.abs(fl)));
      }
      // 春日偶发细雨（柔细淡雅斜丝）
      if (weather.values.precip > 0.04) {
        var dAct = Math.ceil(drizzle.length * clamp(weather.values.precip, 0.15, 1));
        ctx.save(); ctx.lineCap = 'round';
        ctx.strokeStyle = isDark ? 'rgba(186, 224, 248, 0.42)' : 'rgba(132, 178, 214, 0.34)';
        ctx.lineWidth = 1.0;
        var baD = ctx.globalAlpha;
        for (var dr = 0; dr < dAct; dr++) {
          var dp = drizzle[dr];
          ctx.globalAlpha = baD * dp.a * weather.values.precip;
          ctx.beginPath(); ctx.moveTo(dp.x, dp.y); ctx.lineTo(dp.x + dp.vx * 0.036, dp.y + dp.len); ctx.stroke();
        }
        ctx.restore();
      }
      // 凤尾彩蝶（装饰模式）
      if (st.showDecor) {
        for (var b = 0; b < butterflies.length; b++) drawAnimeButterfly(ctx, st, butterflies[b], isDark);
      }
      // 花粉光尘粒子
      drawMoteParticles(ctx, st, motes, isDark, 1);
      // 花间星闪
      ctx.save(); ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';
      var baseA = ctx.globalAlpha;
      for (var g = 0; g < glints.length; g++) {
        var gl = glints[g], a = Math.sin((gl.life / gl.max) * Math.PI);
        var spg = st.bank.getGlow(gl.col);
        if (spg) { ctx.globalAlpha = baseA * a; ctx.drawImage(spg.canvas, gl.x - gl.sz, gl.y - gl.sz, gl.sz * 2, gl.sz * 2); }
        ctx.globalAlpha = baseA;
        drawFourPointStar(ctx, gl.x, gl.y, gl.sz * 0.75 * (0.55 + 0.45 * a), '#ffffff', a);
      }
      ctx.restore();
    }

    function onTyping(xNorm) {
      if (!lastState || lastState.reducedMotion) return;
      var comp = lastState.layout.composer;
      if (!comp) return;
      var pal = getPalette(lastState, 'spring');
      var tx = comp.left + comp.radius + clamp(xNorm, 0.06, 0.94) * Math.max(20, comp.width - comp.radius * 2);
      // 敲字时输入框顶边轻迸 2~3 粒柔光花粉与 1 片小樱瓣
      for (var i = 0; i < 3; i++) {
        if (motes.length < 88) {
          motes.push({ x: tx + rand(-14, 14), y: comp.top - 2, vx: rand(-34, 34), vy: rand(-62, -24), life: 0, max: rand(1.1, 1.9), sz: rand(5, 9), col: i % 2 ? pal.moteA : pal.moteB, ph: rand(0, TAU), seed: rand(0, 99) });
        }
      }
      if (petals.length < 96 && Math.random() < 0.65) {
        petals.push({ x: tx + rand(-10, 10), y: comp.top - 3, z: 0.96, vx: rand(-32, 42), vy: rand(-78, -42), rot: rand(0, TAU), rs: rand(-3, 3), spin: rand(0, TAU), ss: rand(4, 6), kind: Math.random() < 0.7 ? 'petal1' : 'petal2', sz: rand(0.46, 0.64) });
      }
      if (glints.length < 20) {
        glints.push({ x: tx + rand(-8, 8), y: comp.top - 4, life: 0.55, max: 0.55, sz: rand(5, 8), col: pal.sparkle });
      }
    }

    function onSend() {
      if (!lastState || lastState.reducedMotion) return;
      var comp = lastState.layout.composer;
      var s = lastState.layout.stage;
      wind.triggerSurge(0.55, s.width);
      if (comp) {
        for (var r = rested.length - 1; r >= 0; r--) {
          var rp = rested[r];
          var rx = comp.left + rp.tNorm * comp.width;
          petals.push({ x: rx, y: comp.top - 3, z: 1, vx: rand(40, 110), vy: rand(-90, -40), rot: rp.rot, rs: rand(-3, 3), spin: 0, ss: rand(4, 6.5), kind: rp.kind, sz: rp.sc });
        }
        rested.length = 0;
        // 发消息时派出一只彩蝶轻盈飞到输入框边角短暂陪伴
        if (butterflies.length) {
          var compBf = butterflies[0];
          compBf.mode = 'fly';
          compBf.ref = -1;
          compBf.tx = Math.random() < 0.5 ? (comp.left + 26) : (comp.right - 26);
          compBf.ty = comp.top - 12;
        }
      }
    }

    function onClick(x, y) {
      if (!lastState || lastState.reducedMotion) return false;
      if (sky.onClick(x, y, lastState)) return true;
      if (!lastState.showDecor) return false;
      var s = lastState.layout.stage;
      var pal = getPalette(lastState, 'spring');
      // 0.5) 点击樱枝玻璃风铃（仅开启顶枝时）
      if (lastState.showTrees && Math.hypot(x - chimeX, y - (chimeY + 14)) <= 36) {
        chimeVel += (x < chimeX ? 3.8 : -3.8);
        for (var cg = 0; cg < 4 && glints.length < 20; cg++) {
          glints.push({ x: chimeX + rand(-18, 18), y: chimeY + rand(0, 32), life: 0.75, max: 0.75, sz: rand(6, 9), col: pal.sparkle });
        }
        if (typeof lastState.onFurin === 'function') lastState.onFurin();
        else if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      // 0.6) 点击右上樱枝小肥啾（仅开启顶枝时）
      if (lastState.showTrees && titmouse && Math.hypot(x - titmouse.x, y - titmouse.y) <= 36) {
        titmouse.fromX = titmouse.x; titmouse.fromY = titmouse.y;
        titmouse.alt = !titmouse.alt;
        titmouse.toX = titmouse.baseX + (titmouse.alt ? -28 : 0);
        titmouse.toY = titmouse.baseY + (titmouse.alt ? 18 : 0);
        titmouse.dir = titmouse.alt ? 1 : -1;
        titmouse.hop = 1.0;
        if (titmouse.emotes.length < 4) titmouse.emotes.push({ text: '♪', x: titmouse.x, y: titmouse.y - 18, life: 1.4, max: 1.4 });
        for (var tp = 0; tp < 4; tp++) spawnPetal(s, titmouse.x + rand(-14, 14), titmouse.y + rand(-6, 10), true);
        if (typeof lastState.onBird === 'function') lastState.onBird();
        return true;
      }
      // 1) 点击彩蝶：欢快振翅加速飞起并洒下一串珠光鳞粉
      for (var b = 0; b < butterflies.length; b++) {
        var bf = butterflies[b];
        if (Math.hypot(x - bf.x, y - bf.y) <= 38) {
          bf.mode = 'fly';
          bf.ref = -1;
          bf.vx = (bf.x < x ? -1 : 1) * rand(85, 145);
          bf.vy = rand(-120, -65);
          pickButterflyTarget(bf, s);
          for (var k = 0; k < 6 && motes.length < 96; k++) {
            motes.push({ x: bf.x + rand(-8, 8), y: bf.y + rand(-8, 8), vx: rand(-45, 45), vy: rand(-55, 20), life: 0, max: rand(1.0, 1.8), sz: rand(5, 9), col: bf.pal.glow, ph: rand(0, TAU), seed: rand(0, 99) });
          }
          if (typeof lastState.onChime === 'function') lastState.onChime();
          return true;
        }
      }
      // 1.5) 点击高空飞燕：轻巧加速翻身并带出一缕淡雅风痕星屑
      for (var swi = 0; swi < swallows.length; swi++) {
        var sw = swallows[swi];
        if (Math.hypot(x - sw.x, y - sw.y) <= 44) {
          sw.boost = 1.0;
          for (var sm = 0; sm < 6 && motes.length < 96; sm++) {
            motes.push({ x: sw.x + rand(-10, 10), y: sw.y + rand(-6, 6), vx: -sw.dir * rand(24, 64), vy: rand(-26, 26), life: 0, max: rand(0.8, 1.4), sz: rand(5, 8.5), col: pal.moteB, ph: rand(0, TAU), seed: rand(0, 99) });
          }
          if (glints.length < 20) glints.push({ x: sw.x, y: sw.y, life: 0.7, max: 0.7, sz: 9, col: pal.sparkle });
          if (typeof lastState.onChime === 'function') lastState.onChime();
          return true;
        }
      }
      // 2) 点击左上/右上樱花枝（仅开启顶枝时）
      if (lastState.showTrees) {
      var hitLeftBranch = x < s.left + 260 && y < s.top + 220;
      var hitRightBranch = x > s.right - 260 && y < s.top + 220;
      if (hitLeftBranch || hitRightBranch) {
        wind.triggerSurge(0.65, s.width);
        for (var p = 0; p < 14; p++) {
          spawnPetal(s, x + rand(-48, 48), y + rand(-24, 34), true);
        }
        if (glints.length < 20) glints.push({ x: x, y: y, life: 0.7, max: 0.7, sz: 9, col: pal.sparkle });
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      }
      return false;
    }

    function onEdgeBrush(x, y, vx, vy) {
      if (!lastState || lastState.reducedMotion) return false;
      var comp = lastState.layout.composer;
      if (!comp || Math.abs(y - comp.top) > 26 || x < comp.left || x > comp.right) return false;
      var pal = getPalette(lastState, 'spring');
      var hit = false;
      var dirVx = clamp(vx * 0.24, -140, 140);
      for (var r = rested.length - 1; r >= 0; r--) {
        var rx = comp.left + rested[r].tNorm * comp.width;
        if (Math.abs(rx - x) <= 68) {
          var rp = rested.splice(r, 1)[0];
          petals.push({ x: rx, y: comp.top - 3, z: 1, vx: dirVx + rand(-28, 28), vy: rand(-82, -38), rot: rp.rot, rs: rand(-3.5, 3.5), spin: rand(0, TAU), ss: rand(4.5, 6.8), kind: rp.kind, sz: rp.sc });
          hit = true;
        }
      }
      if (hit && glints.length < 20) {
        glints.push({ x: x, y: comp.top - 4, life: 0.55, max: 0.55, sz: 7, col: pal.sparkle });
      }
      return hit;
    }

    function onHoldBurst(x, y) {
      if (!lastState || lastState.reducedMotion) return false;
      var s = lastState.layout.stage;
      var pal = getPalette(lastState, 'spring');
      for (var i = 0; i < 14; i++) {
        var a = (i / 14) * TAU;
        if (petals.length < 110) {
          petals.push({ x: x, y: y, z: rand(0.85, 1.18), vx: Math.cos(a) * rand(65, 130), vy: Math.sin(a) * rand(65, 130) - 24, rot: rand(0, TAU), rs: rand(-3.5, 3.5), spin: rand(0, TAU), ss: rand(3.5, 6), kind: i % 2 ? 'petal1' : 'petal2', sz: rand(0.56, 0.84) });
        }
      }
      for (var g = 0; g < 6 && glints.length < 24; g++) {
        glints.push({ x: x + rand(-36, 36), y: y + rand(-36, 36), life: 0.9, max: 0.9, sz: rand(7, 11), col: pal.sparkle });
      }
      if (typeof lastState.onFurin === 'function') lastState.onFurin();
      return true;
    }

    function getAudioState() {
      return { rain: weather.values.precip * 0.65, wind: weather.values.wind * 0.78 };
    }

    function resize(st) { buildScenery(st); sky.init(st); }

    return {
      init: init, resize: resize, update: update, renderBack: renderBack, renderFront: renderFront,
      triggerEvent: triggerEvent, onTyping: onTyping, onSend: onSend, onClick: onClick, onEdgeBrush: onEdgeBrush, onHoldBurst: onHoldBurst, getAudioState: getAudioState,
      getDebugState: function () { return { weatherPhase: weather.getPhase(), petals: petals.length, butterflies: butterflies.length, swallows: swallows.length, swallowBoosted: swallows.some(function (sw) { return (sw.boost || 0) > 0.1; }), chimeX: chimeX, chimeY: chimeY, chimeVel: chimeVel, titmouseX: titmouse ? titmouse.x : 0, titmouseY: titmouse ? titmouse.y : 0, titmouseHop: titmouse ? titmouse.hop : 0, rested: rested.length, hasMeteor: sky.hasMeteor() }; }
    };
  }

  // =========================================================================
  //  🌧️ 夏 · 晴夏萤火拖尾、挤压拉伸青蛙、荷叶波纹 + 偶发雷暴雨（闪电+斜雨）
  // =========================================================================
  function createSummerScene() {
    var wind = NS.art.createWindField({ baseMean: 12, surgeMax: 130, sustainedMax: 165 });
    var weather = NS.art.createWeatherSystem('summer');
    var sky = createSkySystem();
    var rainIntensity = 0;
    var stormIntensity = 0;
    var prevPhase = 'clear';
    var rainDrops = [], ripples = [], splashes = [], fireflies = [], bokeh = [], motes = [], frogEmotes = [], summerTrees = [], summerDrawList = [], summerLeaves = [], vaporPuffs = [], glassDrops = [], mistHalos = [];
    var frog = null, dragonfly = null, koi = null, strider = null, dragonflyTimer = 5, lastState = null, lateCareCooldown = 0;
    var lightning = null, lightningTimer = 2.6, sheetTimer = 1.8, flashAlpha = 0, lightningStrikes = 0;
    var lotusBloom = 0.85, lotusPulse = 0;

    function summerItemFactory(t, depth, tip) {
      return {
        t: t,
        side: Math.random() < 0.5 ? -1 : 1,
        off: rand(0.35, 1.15),
        kind: Math.random() < 0.58 ? 'summerLeafA' : 'summerLeafB',
        sc: tip ? rand(0.68, 0.96) : rand(0.62, 0.94),
        ph: rand(0, TAU),
        sp: rand(1.3, 2.3),
        vine: tip && Math.random() < 0.32 ? { len: rand(44, 78), ph: rand(0, TAU), cnt: 4 } : null
      };
    }

    function buildWillows(st) {
      var s = st.layout.stage;
      var L = marginForBranches(st) * 0.96;
      summerTrees = [
        buildSkeletalTree(s.left - 8, s.top - 10, 1, L, 6.6, 3, summerItemFactory),
        buildSkeletalTree(s.right + 8, s.top - 8, -1, L * 0.88, 6.0, 3, summerItemFactory)
      ];
    }

    function drawWillows(ctx, st, pal, isDark) {
      if (!summerTrees.length) return;
      var s = st.layout.stage;
      var rm = st.reducedMotion;
      drawCanopyWash(ctx, st, isDark, '152,226,168', '192,242,196', 0.92);
      renderSkeletalTrees(ctx, summerTrees, wind, st, pal, isDark, summerDrawList);
      var lfA = st.bank.get('summerLeafA'), lfB = st.bank.get('summerLeafB');
      var vineCount = 0;
      for (var di = 0; di < summerDrawList.length; di++) {
        var d = summerDrawList[di], it = d.it;
        var gust = (d.wx - wind.state.base) * 0.0045;
        var fl = rm ? 0 : (Math.sin(st.time * it.sp + it.ph) * 0.16 + gust * (1 + Math.sin(st.time * 7 + it.ph) * 0.4));
        var squ = 0.78 + 0.22 * Math.cos(st.time * it.sp * 1.1 + it.ph);
        var sp = it.kind === 'summerLeafA' ? lfA : lfB;
        drawSprite(ctx, sp, d.x, d.y, it.sc, it.sc * squ * it.side, d.ang + it.side * it.off + fl, 0.90);
        // 枝梢顺势垂下 2~3 缕轻盈自然小绿藤
        if (it.vine && vineCount < 5) {
          vineCount++;
          var vn = it.vine;
          var swayX = rm ? 0 : (d.wx * 0.28 + stormIntensity * 42 + Math.sin(st.time * 1.6 + vn.ph) * 9);
          var vx1 = d.x + swayX * 0.45, vy1 = d.y + vn.len * 0.52;
          var vx2 = d.x + swayX, vy2 = d.y + vn.len;
          ctx.save();
          ctx.strokeStyle = isDark ? 'rgba(138, 214, 152, 0.62)' : 'rgba(116, 186, 122, 0.64)';
          ctx.lineWidth = 1.15; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.quadraticCurveTo(vx1, vy1, vx2, vy2); ctx.stroke();
          for (var vl = 1; vl <= vn.cnt; vl++) {
            var vt = vl / (vn.cnt + 0.3), vu = 1 - vt;
            var lx = vu * vu * d.x + 2 * vu * vt * vx1 + vt * vt * vx2;
            var ly = vu * vu * d.y + 2 * vu * vt * vy1 + vt * vt * vy2;
            var vDir = vl % 2 === 0 ? 1 : -1;
            drawSprite(ctx, vl % 2 === 0 ? lfA : lfB, lx, ly, 0.34, 0.34 * vDir, Math.PI * 0.5 + vDir * 0.55 + fl * 0.6, 0.86);
          }
          if (rainIntensity > 0.2) {
            ctx.fillStyle = pal.droplet;
            ctx.beginPath(); ctx.arc(vx2, vy2 + 2, 1.9, 0, TAU); ctx.fill();
          }
          ctx.restore();
        }
      }
    }

    function spawnDrop(s, seeded) {
      return {
        x: rand(s.left - 80, s.right + 220),
        y: seeded ? rand(s.top, s.bottom) : rand(s.top - 90, s.top - 10),
        len: rand(16, 30),
        vy: rand(560, 820),
        vx: rand(-125, -75),
        alpha: rand(0.34, 0.72)
      };
    }

    function addRipple(x, y, maxR, countSplash, isPond) {
      if (ripples.length > 68) ripples.shift();
      var pond = !!isPond;
      ripples.push({
        x: x, y: y, r: 2.2,
        maxR: maxR || (pond ? rand(20, 36) : rand(11, 22)),
        a: pond ? 0.94 : 0.78,
        pond: pond
      });
      var ns = countSplash || (pond ? 3 : 2);
      for (var i = 0; i < ns && splashes.length < 60; i++) {
        splashes.push({ x: x, y: y, vx: rand(-48, 48), vy: rand(-92, -36), life: rand(0.20, 0.38), maxLife: 0.38 });
      }
    }

    function buildFractalBolt(x0, y0, x1, y1, jitter, depth) {
      var pts = [[x0, y0], [x1, y1]];
      var j = jitter;
      for (var d = 0; d < depth; d++) {
        var next = [pts[0]];
        for (var i = 0; i < pts.length - 1; i++) {
          var a = pts[i], b = pts[i + 1];
          var mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5;
          var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
          var off = rand(-j, j);
          next.push([mx - (dy / len) * off, my + (dx / len) * off]);
          next.push(b);
        }
        pts = next;
        j *= 0.54;
      }
      return pts;
    }

    function spawnLightning(s, customX) {
      // 4 种二次元风格分形闪电随机轮换：主干分叉巨雷 / 云间横穿游龙 / 双生雷弧 / 远空紫白细电
      var hasCustom = typeof customX === 'number' && isFinite(customX);
      var onLeft = hasCustom ? (customX < s.left + s.width * 0.5) : (Math.random() < 0.5);
      var margin = Math.min(280, s.width * 0.24);
      var styles = hasCustom ? ['fork', 'twin', 'violet'] : ['fork', 'spider', 'twin', 'violet'];
      var style = styles[(lightningStrikes + ((Math.random() * styles.length) | 0)) % styles.length];
      var tints = [
        { outer: '140, 186, 255', mid: '188, 224, 255', core: '#f6fcff', flash: '218, 238, 255' },
        { outer: '166, 152, 255', mid: '212, 198, 255', core: '#faf4ff', flash: '226, 214, 255' },
        { outer: '126, 208, 255', mid: '186, 240, 255', core: '#ffffff', flash: '214, 244, 255' }
      ];
      var tint = style === 'violet' ? tints[1] : tints[(Math.random() * tints.length) | 0];
      var bolts = [];
      var branches = [];
      var sparks = [];
      var originX, originY;

      if (style === 'spider') {
        // 云间横穿游龙电弧（沿顶部暗云层横向撕裂，并垂下细小电须）
        var sx = onLeft ? rand(s.left + 28, s.left + s.width * 0.22) : rand(s.right - s.width * 0.22, s.right - 28);
        var sy = s.top + rand(18, 62);
        var ex = onLeft ? (sx + rand(s.width * 0.26, s.width * 0.44)) : (sx - rand(s.width * 0.26, s.width * 0.44));
        var ey = s.top + rand(48, Math.min(165, s.height * 0.22));
        originX = sx; originY = sy;
        var mainS = buildFractalBolt(sx, sy, ex, ey, 34, 4);
        bolts.push({ pts: mainS, w: 3.0 });
        for (var si = 2; si < mainS.length - 2; si += 3) {
          if (Math.random() < 0.65 && branches.length < 6) {
            var bp = mainS[si];
            var bEndX = bp[0] + rand(-65, 65);
            var bEndY = bp[1] + rand(45, 115);
            branches.push({ pts: buildFractalBolt(bp[0], bp[1], bEndX, bEndY, 16, 3), w: 1.4 });
            sparks.push({ x: bp[0], y: bp[1], r: rand(2.2, 4.2) });
          }
        }
      } else {
        // 纵向 / 斜向分形闪电（fork / twin / violet）
        originX = hasCustom
          ? clamp(customX, s.left + 26, s.right - 26)
          : (onLeft ? rand(s.left + 44, s.left + margin) : rand(s.right - margin, s.right - 44));
        originY = s.top + rand(0, 14);
        var endX = clamp(originX + rand(-110, 110), s.left + 20, s.right - 20);
        var endY = s.top + rand(s.height * 0.36, s.height * 0.62);
        var mainBolt = buildFractalBolt(originX, originY, endX, endY, style === 'violet' ? 38 : 32, 4);
        bolts.push({ pts: mainBolt, w: style === 'violet' ? 2.4 : 3.6 });

        if (style === 'twin') {
          var twinBolt = buildFractalBolt(originX + rand(-24, 24), originY, endX + rand(-55, 55), endY * rand(0.82, 1.04), 30, 4);
          bolts.push({ pts: twinBolt, w: 2.3 });
        }
        // 沿主干分形生长二级与三级细叉 + 分叉节点电弧星点
        for (var bi = 2; bi < mainBolt.length - 3; bi += 2) {
          if (branches.length >= 6 || Math.random() > 0.52) continue;
          var p0 = mainBolt[bi];
          var dirB = Math.random() < 0.5 ? -1 : 1;
          var bLen = rand(55, 125);
          var bEx = clamp(p0[0] + dirB * rand(32, 92), s.left + 14, s.right - 14);
          var bEy = p0[1] + bLen * rand(0.65, 1.05);
          var sub = buildFractalBolt(p0[0], p0[1], bEx, bEy, 15, 3);
          branches.push({ pts: sub, w: 1.55 });
          sparks.push({ x: p0[0], y: p0[1], r: rand(2.2, 4.0) });
          if (branches.length < 7 && sub.length > 3 && Math.random() < 0.5) {
            var sp0 = sub[(sub.length / 2) | 0];
            branches.push({ pts: buildFractalBolt(sp0[0], sp0[1], sp0[0] - dirB * rand(22, 46), sp0[1] + rand(28, 56), 9, 2), w: 0.9 });
          }
        }
      }

      lightning = {
        style: style,
        tint: tint,
        originX: originX,
        originY: originY,
        main: bolts[0].pts,
        bolts: bolts,
        branches: branches,
        sparks: sparks,
        triPulse: Math.random() < 0.45,
        life: 0.72,
        max: 0.72
      };
      flashAlpha = style === 'violet' ? 0.24 : 0.30;
      lightningStrikes++;
      if (frog) {
        frog.startle = 1.0;
        if (frogEmotes.length < 6) {
          frogEmotes.push({ text: '!', x: frog.x + 12, y: frog.y - 42, vx: rand(-6, 8), vy: -24, life: 1.25, max: 1.25, sz: 14, col: '#ffe8a8' });
        }
      }
      if (lastState && typeof lastState.onLightning === 'function') lastState.onLightning();
    }

    function init(st) {
      lastState = st;
      var s = st.layout.stage;
      var pal = getPalette(st, 'summer');
      weather = NS.art.createWeatherSystem('summer');
      prevPhase = weather.getPhase();
      sky.init(st);
      rainIntensity = weather.values.precip;
      stormIntensity = weather.values.storm;
      lightning = null; flashAlpha = 0; lightningTimer = 2.4; sheetTimer = 1.6; lightningStrikes = 0;
      frogEmotes = []; vaporPuffs = []; glassDrops = []; mistHalos = []; summerLeaves = []; lateCareCooldown = 0;
      lotusBloom = 0.85; lotusPulse = 0;
      buildWillows(st);
      var koiAnchor = resolveCornerAnchor(st.layout, true, 118);
      var koiCx = koiAnchor.isRight ? (s.left + 98) : (s.right - 98);
      var koiSpine = [];
      for (var ks = 0; ks < 6; ks++) koiSpine.push({ x: koiCx - ks * 6.2, y: s.bottom - 34 });
      koi = { cx: koiCx, cy: s.bottom - 34, ph: rand(0, TAU), boost: 0, x: koiCx, y: s.bottom - 34, ang: 0, spine: koiSpine, ripTimer: 1.2 };
      strider = { x: s.left + s.width * 0.35, y: s.bottom - 18, vx: 0, vy: 0, dir: 1, timer: rand(2.5, 5.5) };
      wind.setSustained(0);

      var nRain = clamp(Math.round((s.width * s.height) / 11500), 64, 130);
      rainDrops = [];
      for (var i = 0; i < nRain; i++) rainDrops.push(spawnDrop(s, true));
      ripples = []; splashes = [];

      fireflies = [];
      var nFly = clamp(Math.round(s.width / 130), 8, 14);
      for (var f = 0; f < nFly; f++) {
        var fx = edgeX(s), fy = rand(s.top + s.height * 0.42, s.bottom - 30);
        fireflies.push({ x: fx, y: fy, ph: rand(0, TAU), sp: rand(0.55, 1.25), r: rand(2.2, 3.8), vx: rand(-14, 14), vy: rand(-10, 10), trail: [[fx, fy]] });
      }

      bokeh = [];
      for (var bk = 0; bk < 9; bk++) {
        bokeh.push({ x: edgeX(s), y: rand(s.top, s.bottom), r: rand(18, 48), a: rand(0.05, 0.10), col: pal.bokeh[bk % pal.bokeh.length], seed: rand(0, 99) });
      }
      motes = [];
      for (var m = 0; m < 28; m++) {
        motes.push({ x: edgeX(s), y: rand(s.top + s.height * 0.25, s.bottom - 20), vx: 0, vy: 0, life: rand(0, 6), max: rand(5, 9), sz: rand(5, 12), col: Math.random() < 0.5 ? pal.moteA : pal.moteB, ph: rand(0, TAU), seed: rand(0, 99) });
      }

      var anchor = resolveCornerAnchor(st.layout, true, 118);
      frog = {
        homeX: anchor.x, homeY: s.bottom - 26, x: anchor.x, y: s.bottom - 26,
        state: 'idle', timer: rand(2.5, 5.0), hopProgress: 0,
        fromX: anchor.x, fromY: s.bottom - 26, toX: anchor.x, toY: s.bottom - 26,
        dir: anchor.isRight ? -1 : 1, onComposer: false, landSquash: 0,
        croak: 0, croakTimer: rand(4.5, 9.0),
        startle: 0, watchTimer: 0, clickStreak: 0, lastClickTime: -10, composerStayTimer: 0
      };

      var comp = st.layout.composer;
      var dfX = clamp(comp ? comp.left - 34 : s.left + 115, s.left + 28, s.right - 28);
      var dfY = comp ? comp.top - 12 : s.bottom - 88;
      dragonfly = st.reducedMotion ? null : {
        x: dfX, y: dfY, tx: dfX, ty: dfY, vx: 0, vy: 0, dir: 1, phase: 'hover', timer: rand(4, 6)
      };
      dragonflyTimer = rand(10, 16);
    }

    function triggerEvent(name) {
      if (lastState && lastState.reducedMotion) return;
      var s = lastState ? lastState.layout.stage : { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 };
      var comp = lastState ? lastState.layout.composer : null;
      if (name === 'hover') {
        if (frog) { frog.croak = 1; frog.startle = Math.max(frog.startle || 0, 0.6); }
        if (dragonfly) {
          var dfLeft = dragonfly.x < s.left + s.width * 0.5;
          dragonfly.tx = dfLeft ? s.right - 120 : s.left + 120;
          dragonfly.ty = clamp(comp ? comp.top - 16 : s.bottom - 96, s.top + 80, s.bottom - 48);
          dragonfly.phase = 'dart';
        }
        return;
      }
      if (name === 'rain') {
        weather.forceState('rain', true);
        prevPhase = weather.getPhase();
        rainIntensity = 0.88; stormIntensity = 0;
        wind.setSustained(0.24);
        for (var i = 0; i < 6; i++) {
          if (comp) addRipple(rand(comp.left + 20, comp.right - 20), comp.top + 1, rand(10, 18), 2, false);
          addRipple(rand(s.left + 32, s.right - 32), rand(s.bottom - 38, s.bottom - 5), rand(22, 36), 3, true);
        }
      } else if (name === 'storm') {
        weather.forceState('storm', true);
        prevPhase = weather.getPhase();
        rainIntensity = 1.0; stormIntensity = 1.0;
        wind.setSustained(0.88);
        wind.triggerSurge(1.0, s.width);
        spawnLightning(s);
        lightningTimer = rand(1.8, 3.4);
        for (var k = 0; k < 10; k++) {
          if (comp) addRipple(rand(comp.left + 16, comp.right - 16), comp.top + 1, rand(12, 22), 3, false);
          addRipple(rand(s.left + 26, s.right - 26), rand(s.bottom - 40, s.bottom - 5), rand(24, 40), 4, true);
        }
      } else if (name === 'after_rain' || name === 'rainbow') {
        weather.forceState('after_rain', true);
        prevPhase = weather.getPhase();
        rainIntensity = 0; stormIntensity = 0; lightning = null; flashAlpha = 0;
        wind.setSustained(0.1);
      } else if (name === 'clear') {
        weather.forceState('clear', true);
        prevPhase = weather.getPhase();
        rainIntensity = 0; stormIntensity = 0; lightning = null; flashAlpha = 0;
        wind.setSustained(0);
      }
    }

    function update(dt, st) {
      lastState = st;
      var s = st.layout.stage, comp = st.layout.composer, rm = st.reducedMotion;
      var pal = getPalette(st, 'summer');
      var dn = getDayNight(st);
      var wv = weather.update(dt, rm);
      var curPhase = weather.getPhase();
      rainIntensity = rm ? 0 : wv.precip;
      stormIntensity = rm ? 0 : wv.storm;

      if (!rm && curPhase === 'storm' && prevPhase !== 'storm') {
        spawnLightning(s);
        wind.triggerSurge(0.95, s.width);
        lightningTimer = rand(1.8, 3.4);
      }
      // 雷暴雨 / 阵雨转晴仪式感：青蛙收起荷叶伞开心跳一下冒 ♪，输入框边沿升起微光水汽
      if (!rm && curPhase === 'after_rain' && (prevPhase === 'storm' || prevPhase === 'rain')) {
        if (frog && frog.state === 'idle') {
          frog.croak = 0.95;
          frog.state = 'crouch'; frog.timer = 0.26;
          if (frogEmotes.length < 6) {
            frogEmotes.push({ text: '♪', x: frog.x + 12, y: frog.y - 42, vx: rand(-6, 8), vy: -22, life: 1.8, max: 1.8, sz: 14, col: '#b8f4d4' });
          }
        }
      }
      prevPhase = curPhase;
      // 雨后天晴输入框边沿暖阳蒸发微光水汽
      if (!rm && comp && curPhase === 'after_rain' && dn.daylight > 0.35 && Math.random() < dt * 3.2 && vaporPuffs.length < 14) {
        vaporPuffs.push({ x: rand(comp.left + 24, comp.right - 24), y: comp.top - 2, vx: rand(-8, 12), vy: rand(-24, -14), r: rand(4, 8), life: 1.6, max: 1.6 });
      }
      for (var vp = vaporPuffs.length - 1; vp >= 0; vp--) {
        var vpf = vaporPuffs[vp];
        vpf.x += vpf.vx * dt; vpf.y += vpf.vy * dt; vpf.r += dt * 4.5; vpf.life -= dt;
        if (vpf.life <= 0) vaporPuffs.splice(vp, 1);
      }
      // 荷花昼开夜合微演变（晴朗白昼舒展花瓣露出金蕊，入夜或雷暴雨温柔合拢成花苞）
      var targetBloom = (dn.daylight > 0.35 && stormIntensity < 0.35) ? clamp(dn.daylight * (1 - rainIntensity * 0.45), 0.2, 1.0) : 0.08;
      lotusBloom = lerp(lotusBloom, targetBloom, Math.min(1, dt * 1.4));
      if (lotusPulse > 0) lotusPulse = Math.max(0, lotusPulse - dt * 1.6);
      if (!rm && lotusBloom > 0.55 && Math.random() < dt * 0.65 && motes.length < 40) {
        var laP = resolveCornerAnchor(st.layout, true, 118);
        motes.push({ x: laP.x + (laP.isRight ? 46 : -46) + rand(-6, 6), y: s.bottom - 38, vx: rand(-8, 8), vy: rand(-18, -8), life: 0, max: 2.2, sz: rand(4.5, 7), col: '255,232,144', ph: rand(0, TAU), seed: rand(0, 99) });
      }
      if (lateCareCooldown > 0) lateCareCooldown = Math.max(0, lateCareCooldown - dt);
      // 窗沿雨珠滑落（严格限制在屏幕最左右边缘 36px 内，营造坐窗听雨沉浸感）
      if (!rm && rainIntensity > 0.35 && glassDrops.length < 4 && Math.random() < dt * 0.75) {
        var leftEdge = Math.random() < 0.5;
        glassDrops.push({
          x: leftEdge ? rand(s.left + 8, s.left + 32) : rand(s.right - 32, s.right - 8),
          y: rand(s.top + 80, s.top + s.height * 0.48),
          r: rand(2.6, 4.2), pause: rand(0.6, 1.5), vy: rand(28, 56), ph: rand(0, TAU), trail: []
        });
      }
      for (var gd = glassDrops.length - 1; gd >= 0; gd--) {
        var drp = glassDrops[gd];
        if (drp.pause > 0) { drp.pause -= dt; }
        else {
          drp.trail.push([drp.x, drp.y]);
          if (drp.trail.length > 14) drp.trail.shift();
          drp.x += Math.sin(st.time * 4.2 + drp.ph) * 8 * dt;
          drp.y += drp.vy * dt;
        }
        if (drp.y > s.bottom - 20 || rainIntensity < 0.1) glassDrops.splice(gd, 1);
      }
      for (var mh = mistHalos.length - 1; mh >= 0; mh--) {
        mistHalos[mh].r += dt * 62; mistHalos[mh].life -= dt;
        if (mistHalos[mh].life <= 0) mistHalos.splice(mh, 1);
      }
      // 点击夏日顶角树枝飘落的翠绿树叶物理
      for (var slv = summerLeaves.length - 1; slv >= 0; slv--) {
        var lfS = summerLeaves[slv];
        var wS = wind.at(lfS.x, lfS.y, st.time, s.width);
        lfS.vx = lerp(lfS.vx, wS[0] * 0.72 + Math.sin(lfS.ph) * 20, dt * 1.8);
        lfS.vy = lerp(lfS.vy, 34 + stormIntensity * 28, dt * 1.5);
        lfS.ph += dt * 3.0; lfS.rot += lfS.vr * dt;
        lfS.x += lfS.vx * dt; lfS.y += lfS.vy * dt;
        if (lfS.y > s.bottom + 24 || lfS.x > s.right + 40 || lfS.x < s.left - 40) summerLeaves.splice(slv, 1);
      }
      // 晴天荷塘水面轻盈滑行的小水黾（每次蹬水荡开两圈清澈小涟漪）
      if (strider && !rm && rainIntensity < 0.25) {
        strider.x += strider.vx * dt; strider.y += strider.vy * dt;
        strider.vx *= Math.pow(0.08, dt); strider.vy *= Math.pow(0.08, dt);
        strider.y = clamp(strider.y, s.bottom - 36, s.bottom - 10);
        if (strider.x < s.left + 40) { strider.x = s.left + 40; strider.dir = 1; }
        if (strider.x > s.right - 40) { strider.x = s.right - 40; strider.dir = -1; }
        strider.timer -= dt;
        if (strider.timer <= 0) {
          if (Math.random() < 0.35) strider.dir *= -1;
          strider.vx = strider.dir * rand(110, 175);
          strider.vy = rand(-18, 18);
          addRipple(strider.x - strider.dir * 6, strider.y + 2, 14, 0, true);
          addRipple(strider.x + strider.dir * 4, strider.y + 2, 11, 0, true);
          strider.timer = rand(2.2, 4.6);
        }
      }
      // 左下角 6 节脊柱 S 形柔波游动的水墨锦鲤（自然带起水纹涟漪）
      if (koi && !rm) {
        if (koi.boost > 0) koi.boost = Math.max(0, koi.boost - dt * 1.4);
        var prevKx = koi.x, prevKy = koi.y;
        koi.ph += dt * (0.68 + koi.boost * 1.85);
        koi.x = koi.cx + Math.cos(koi.ph) * 48;
        koi.y = koi.cy + Math.sin(koi.ph * 2) * 15;
        koi.ang = Math.atan2(koi.y - prevKy, koi.x - prevKx);
        if (koi.spine && koi.spine.length) {
          koi.spine[0].x = koi.x; koi.spine[0].y = koi.y;
          var segD = 6.2;
          for (var siK = 1; siK < koi.spine.length; siK++) {
            var pA = koi.spine[siK - 1], pB = koi.spine[siK];
            var dxK = pB.x - pA.x, dyK = pB.y - pA.y, dK = Math.hypot(dxK, dyK) || 0.001;
            var wag = Math.sin(st.time * (5.2 + koi.boost * 9) - siK * 0.85) * (0.12 * siK);
            var aK = Math.atan2(dyK, dxK) + wag * dt * 8;
            pB.x = pA.x + Math.cos(aK) * segD;
            pB.y = pA.y + Math.sin(aK) * segD;
          }
        }
        koi.ripTimer -= dt;
        if (koi.ripTimer <= 0) {
          addRipple(koi.x, koi.y, 16, 0);
          koi.ripTimer = rand(2.2, 3.8);
        }
      }

      wind.setSustained(rm ? 0 : clamp((wv.wind - 0.1) * 0.95, 0, 0.9));
      wind.update(dt, st.time, s.width);
      sky.update(dt, st, wv.cloudCover, wv.wind);

      // 雷暴雨阶段自动触发分叉闪电与偶发云层远闪
      if (rm) {
        lightning = null; flashAlpha = 0;
      } else if (stormIntensity > 0.52 || curPhase === 'storm') {
        lightningTimer -= dt;
        if (lightningTimer <= 0) {
          spawnLightning(s);
          wind.triggerSurge(0.9, s.width);
          lightningTimer = rand(1.8, 3.4);
        }
        sheetTimer -= dt;
        if (sheetTimer <= 0 && !lightning) {
          flashAlpha = Math.max(flashAlpha, 0.12);
          sheetTimer = rand(2.2, 4.5);
        }
      }

      // 闪电衰减
      if (lightning) { lightning.life -= dt; if (lightning.life <= 0) lightning = null; }
      flashAlpha = Math.max(0, flashAlpha - dt * 0.52);

      // 雨丝与输入框上沿/底边碰撞水花
      if (rainIntensity > 0.02) {
        var frac = 0.55 * rainIntensity + 0.45 * stormIntensity;
        var activeCount = Math.ceil(rainDrops.length * clamp(frac, 0.1, 1));
        var extraWind = -stormIntensity * 220;
        for (var i = 0; i < activeCount; i++) {
          var rd = rainDrops[i];
          var prevY = rd.y;
          rd.x += (rd.vx + extraWind) * dt;
          rd.y += rd.vy * (1 + stormIntensity * 0.35) * dt;
          if (comp && prevY <= comp.top && rd.y >= comp.top && rd.x >= comp.left + 10 && rd.x <= comp.right - 10) {
            if (Math.random() < (0.62 + stormIntensity * 0.25)) addRipple(rd.x, comp.top + 1, rand(8, 17), stormIntensity > 0.4 ? 3 : 2);
            rainDrops[i] = spawnDrop(s, false);
            continue;
          }
          if (rd.y >= s.bottom - 4) {
            if (Math.random() < (0.72 + stormIntensity * 0.24)) {
              addRipple(rd.x, rand(s.bottom - 38, s.bottom - 4), rand(20, 38), stormIntensity > 0.4 ? 4 : 3, true);
            }
            rainDrops[i] = spawnDrop(s, false);
          } else if (rd.x < s.left - 80) {
            rainDrops[i] = spawnDrop(s, false);
          }
        }
      }

      // 雨天底部池塘持续雨滴波纹（确保整个池塘水面随时可见清晰灵动的同心雨环）
      if (!rm && rainIntensity > 0.12 && Math.random() < dt * (6.0 + stormIntensity * 7.5)) {
        addRipple(rand(s.left + 20, s.right - 20), rand(s.bottom - 44, s.bottom - 4), rand(24, 44), stormIntensity > 0.4 ? 3 : 2, true);
      }

      for (var r = ripples.length - 1; r >= 0; r--) {
        var rpU = ripples[r];
        var isP = rpU.pond;
        var progU = clamp(rpU.r / (rpU.maxR || 28), 0, 1);
        // 真实水波物理：扩散初期较快，外扩后柔和减速消散
        var expandSpd = (isP ? 28 : 34) * (1 - 0.38 * progU) + stormIntensity * 9;
        rpU.r += dt * expandSpd;
        rpU.a -= dt * (isP ? 0.68 : 1.15);
        if (rpU.a <= 0 || rpU.r >= rpU.maxR) ripples.splice(r, 1);
      }
      for (var sp = splashes.length - 1; sp >= 0; sp--) {
        var sl = splashes[sp];
        sl.vy += 340 * dt; sl.x += sl.vx * dt; sl.y += sl.vy * dt; sl.life -= dt;
        if (sl.life <= 0) splashes.splice(sp, 1);
      }

      // 挤压拉伸动漫青蛙状态机（雷暴时顶着小荷叶伞低蹲，闪电时微抖，连点可跳上输入框陪伴）
      var anchor = resolveCornerAnchor(st.layout, true, 118);
      frog.homeX = anchor.x; frog.homeY = s.bottom - 26;
      frog.landSquash = Math.max(0, frog.landSquash - dt * 3.8);
      frog.startle = Math.max(0, (frog.startle || 0) - dt * 2.4);
      if (frog.watchTimer > 0) frog.watchTimer = Math.max(0, frog.watchTimer - dt);
      if (frog.composerStayTimer > 0) frog.composerStayTimer = Math.max(0, frog.composerStayTimer - dt);
      for (var fe = frogEmotes.length - 1; fe >= 0; fe--) {
        var fm = frogEmotes[fe];
        fm.x += fm.vx * dt; fm.y += fm.vy * dt; fm.life -= dt;
        if (fm.life <= 0) frogEmotes.splice(fe, 1);
      }
      if (frog.state === 'idle') {
        frog.timer -= dt;
        if (frog.timer <= 0) {
          if (frog.onComposer && frog.composerStayTimer > 0) {
            frog.state = 'blink'; frog.timer = 0.24;
          } else if (!rm && stormIntensity < 0.45 && Math.random() < (rainIntensity > 0.3 ? 0.56 : 0.38)) {
            frog.state = 'crouch'; frog.timer = 0.38;
          } else {
            frog.state = 'blink'; frog.timer = 0.24;
          }
        }
      } else if (frog.state === 'blink') {
        frog.timer -= dt;
        if (frog.timer <= 0) { frog.state = 'idle'; frog.timer = rand(2.2, 4.8); }
      } else if (frog.state === 'crouch') {
        frog.timer -= dt;
        if (frog.timer <= 0) {
          frog.state = 'jump'; frog.hopProgress = 0;
          frog.fromX = frog.x; frog.fromY = frog.y;
          if (!frog.onComposer && comp && Math.random() < 0.58) {
            frog.toX = anchor.isRight ? (comp.right - 44) : (comp.left + 44);
            frog.toY = comp.top + 3; frog.onComposer = true;
          } else {
            var altX = frog.onComposer ? frog.homeX : clamp(frog.homeX + (anchor.isRight ? -rand(70, 140) : rand(70, 140)), s.left + 50, s.right - 50);
            frog.toX = frog.onComposer ? frog.homeX : altX;
            frog.toY = frog.homeY; frog.onComposer = false;
          }
          frog.dir = frog.toX >= frog.fromX ? 1 : -1;
        }
      } else if (frog.state === 'jump') {
        frog.hopProgress += dt * 1.48;
        var t = clamp(frog.hopProgress, 0, 1);
        frog.x = lerp(frog.fromX, frog.toX, t);
        var arcH = 56 + Math.abs(frog.toY - frog.fromY) * 0.35;
        frog.y = lerp(frog.fromY, frog.toY, t) - Math.sin(t * Math.PI) * arcH;
        if (t >= 1) {
          frog.x = frog.toX; frog.y = frog.toY; frog.landSquash = 1.0;
          addRipple(frog.x, frog.y + 4, 20, 3);
          frog.state = 'idle'; frog.timer = rand(3.5, 6.5);
        }
      }

      // 萌蛙偶发鼓腮轻鸣（夏夜或细雨中最活跃）
      if (frog.croak > 0) frog.croak = Math.max(0, frog.croak - dt * 1.45);
      if (!rm && frog.state === 'idle' && stormIntensity < 0.45) {
        frog.croakTimer -= dt * (rainIntensity > 0.2 || dn.nightness > 0.4 ? 1.4 : 0.8);
        if (frog.croakTimer <= 0) {
          frog.croak = 1.0;
          frog.croakTimer = rand(5.0, 10.0);
        }
      }

      // 拖尾萤火虫（水平与垂直越界都清空旧尾迹，杜绝穿屏直线）
      var mul = rm ? 0.25 : 1;
      for (var f = 0; f < fireflies.length; f++) {
        var ff = fireflies[f];
        ff.ph += dt * ff.sp * mul;
        ff.x += (Math.cos(ff.ph * 0.72) * 18 + ff.vx * 0.45) * dt * mul;
        ff.y += (Math.sin(ff.ph) * 13 + ff.vy * 0.45) * dt * mul;
        if (ff.x < s.left + 12) { ff.x = s.right - 16; ff.trail.length = 0; }
        if (ff.x > s.right - 12) { ff.x = s.left + 16; ff.trail.length = 0; }
        if (ff.y < s.top + s.height * 0.32) { ff.y = s.bottom - 24; ff.trail.length = 0; }
        if (ff.y > s.bottom - 14) { ff.y = s.top + s.height * 0.48; ff.trail.length = 0; }
        ff.trail.push([ff.x, ff.y]);
        if (ff.trail.length > 9) ff.trail.shift();
      }

      // 水雾微光粒子与散景
      for (var m = motes.length - 1; m >= 0; m--) {
        var mt = motes[m];
        mt.x += (wind.state.base * 0.25 + wind.noise2(st.time * 0.35 + mt.seed, 1) * 16) * dt * mul;
        mt.y += (-6 + wind.noise2(st.time * 0.35 + mt.seed, 6) * 12) * dt * mul;
        mt.life += dt;
        if (mt.life > mt.max || mt.y < s.top) {
          motes[m] = { x: edgeX(s), y: rand(s.bottom - 140, s.bottom - 10), vx: 0, vy: 0, life: 0, max: rand(5, 9), sz: rand(5, 12), col: Math.random() < 0.5 ? pal.moteA : pal.moteB, ph: rand(0, TAU), seed: rand(0, 99) };
        }
      }
      for (var bi = 0; bi < bokeh.length; bi++) {
        bokeh[bi].x += (wind.state.base * 0.1 + wind.noise2(st.time * 0.1 + bokeh[bi].seed, 2) * 5) * dt * mul;
        if (bokeh[bi].x > s.right + 60) bokeh[bi].x = s.left - 60;
      }

      // 晴夏白昼蜻蜓（入夜或下雨时离开；悬停 8 字轻舞，闪避时转向俯冲并洒下水蓝微光）
      if (!rm && rainIntensity < 0.2 && dn.daylight > 0.42) {
        if (!dragonfly) {
          dragonflyTimer -= dt;
          if (dragonflyTimer <= 0) {
            var targetX = clamp(comp ? comp.left - 34 : s.left + 115, s.left + 28, s.right - 28);
            var targetY = comp ? comp.top - 12 : s.bottom - 88;
            dragonfly = { x: s.left - 40, y: targetY - 70, tx: targetX, ty: targetY, vx: 80, vy: 20, dir: 1, phase: 'enter', timer: rand(4.0, 6.5) };
            dragonflyTimer = rand(12, 20);
          }
        } else {
          var prevDx = dragonfly.x, prevDy = dragonfly.y;
          if (dragonfly.phase === 'enter' || dragonfly.phase === 'dart') {
            var dfSpd = dragonfly.phase === 'dart' ? 7.2 : 2.6;
            dragonfly.x = lerp(dragonfly.x, dragonfly.tx, Math.min(1, dt * dfSpd));
            dragonfly.y = lerp(dragonfly.y, dragonfly.ty, Math.min(1, dt * dfSpd));
            if (dragonfly.phase === 'dart' && Math.random() < dt * 16 && motes.length < 44) {
              motes.push({ x: dragonfly.x, y: dragonfly.y, vx: rand(-18, 18), vy: rand(-12, 12), life: 0, max: 0.75, sz: rand(4, 7), col: pal.moteA, ph: rand(0, TAU), seed: rand(0, 99) });
            }
            if (Math.hypot(dragonfly.x - dragonfly.tx, dragonfly.y - dragonfly.ty) < 6) {
              dragonfly.phase = 'hover';
              dragonfly.timer = rand(4.5, 7.0);
            }
          } else if (dragonfly.phase === 'hover') {
            dragonfly.timer -= dt;
            if (dragonfly.timer <= 0) dragonfly.phase = 'exit';
          } else {
            dragonfly.x += 170 * dt; dragonfly.y -= 65 * dt;
            if (dragonfly.x > s.right + 60 || dragonfly.y < s.top - 60) dragonfly = null;
          }
          if (dragonfly) {
            dragonfly.vx = (dragonfly.x - prevDx) / Math.max(0.004, dt);
            dragonfly.vy = (dragonfly.y - prevDy) / Math.max(0.004, dt);
            if (Math.abs(dragonfly.vx) > 12) dragonfly.dir = dragonfly.vx >= 0 ? 1 : -1;
          }
        }
      } else if ((rainIntensity > 0.35 || dn.daylight <= 0.42) && dragonfly) {
        dragonfly.phase = 'exit';
        dragonfly.dir = 1;
        dragonfly.x += 220 * dt; dragonfly.y -= 80 * dt;
        if (dragonfly.x > s.right + 60) dragonfly = null;
      }
    }

    function renderBack(ctx, st) {
      var pal = getPalette(st, 'summer');
      var isDark = st.theme === 'dark';
      var s = st.layout.stage, comp = st.layout.composer;
      var dn = getDayNight(st);
      var wv = weather.values;
      sky.render(ctx, st, {
        cloudCover: wv.cloudCover,
        storm: wv.storm,
        rainbow: wv.rainbow,
        aurora: wv.aurora,
        fog: wv.fog,
        flashAlpha: flashAlpha
      });
      drawHorizonVista(ctx, st, 'summer', isDark, dn);
      drawAmbientWash(ctx, st, pal, isDark, wv.storm);

      // 晴天散景与柔和阳光光束（随昼夜与云量自然渐隐）
      if (stormIntensity < 0.6) {
        drawBokehOrbs(ctx, st, bokeh, isDark);
        drawSunbeams(ctx, st, [216, 246, 255], isDark, wind.noise2, (1 - rainIntensity * 0.75) * 0.75 * dn.sunAlpha);
        drawKomorebi(ctx, st, [218, 252, 224], isDark, (1 - rainIntensity * 0.8) * dn.sunAlpha);
      }

      // 阵雨/雷暴雨天空薄雾（淡雅半透明，确保正文清晰）
      if (rainIntensity > 0.02 || stormIntensity > 0.02) {
        var mc = stormIntensity > 0.3 ? pal.stormMist : pal.rainMist;
        var mistA = (0.10 * rainIntensity + 0.14 * stormIntensity) * (isDark ? 0.9 : 1.0);
        var rg = ctx.createLinearGradient(0, s.top, 0, s.top + s.height * 0.55);
        rg.addColorStop(0, 'rgba(' + mc[0] + ',' + mc[1] + ',' + mc[2] + ',' + mistA + ')');
        rg.addColorStop(1, 'rgba(' + mc[0] + ',' + mc[1] + ',' + mc[2] + ',0)');
        ctx.fillStyle = rg;
        ctx.fillRect(s.left, s.top, s.width, s.height * 0.55);
      }

      // 雷暴雨柔光云闪 + 多形态二次元分形渐细闪电（主干分叉/云间游龙/双生雷弧/远空紫电）
      if (flashAlpha > 0.005) {
        var fCol = (lightning && lightning.tint) ? lightning.tint.flash : '220, 234, 255';
        ctx.save();
        var fg = ctx.createLinearGradient(0, s.top, 0, s.top + s.height * 0.58);
        fg.addColorStop(0, 'rgba(' + fCol + ', ' + flashAlpha + ')');
        fg.addColorStop(0.55, 'rgba(' + fCol + ', ' + (flashAlpha * 0.42) + ')');
        fg.addColorStop(1, 'rgba(' + fCol + ', 0)');
        ctx.fillStyle = fg;
        ctx.fillRect(s.left, s.top, s.width, s.height * 0.58);
        if (lightning) {
          var lx = lightning.originX, ly = lightning.originY + 10, lr = Math.max(s.width * 0.30, 240);
          var frg = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
          frg.addColorStop(0, 'rgba(' + fCol + ', ' + (flashAlpha * 1.25) + ')');
          frg.addColorStop(0.5, 'rgba(' + fCol + ', ' + (flashAlpha * 0.42) + ')');
          frg.addColorStop(1, 'rgba(' + fCol + ', 0)');
          ctx.fillStyle = frg;
          ctx.fillRect(s.left, s.top, s.width, Math.min(s.height, lr + 24));
        }
        ctx.restore();
      }
      if (lightning) {
        var lk = lightning.life / lightning.max;
        var flicker = lightning.triPulse
          ? (lk > 0.78 ? 1.0 : lk > 0.66 ? 0.22 : lk > 0.52 ? 0.94 : lk > 0.40 ? 0.25 : lk > 0.26 ? 0.80 : lk / 0.26)
          : (lk > 0.72 ? 1.0 : lk > 0.56 ? 0.26 : lk > 0.38 ? 0.92 : lk / 0.38);
        var lt = lightning.tint;
        ctx.save();
        ctx.globalAlpha *= flicker;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        // 破云起电光团
        var orgG = ctx.createRadialGradient(lightning.originX, lightning.originY, 2, lightning.originX, lightning.originY, 64);
        orgG.addColorStop(0, 'rgba(255,255,255,0.82)');
        orgG.addColorStop(0.4, 'rgba(' + lt.mid + ',0.38)');
        orgG.addColorStop(1, 'rgba(' + lt.outer + ',0)');
        ctx.fillStyle = orgG;
        ctx.beginPath(); ctx.arc(lightning.originX, lightning.originY, 64, 0, TAU); ctx.fill();

        function strokeTaperedBolt(pts, baseW) {
          var segs = pts.length - 1;
          for (var i = 0; i < segs; i++) {
            var taper = 1 - (i / Math.max(1, segs)) * 0.68;
            var wC = Math.max(0.75, baseW * taper);
            ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
            ctx.strokeStyle = 'rgba(' + lt.outer + ',' + (isDark ? 0.26 : 0.28) + ')';
            ctx.lineWidth = wC * 4.6; ctx.stroke();
            ctx.strokeStyle = 'rgba(' + lt.mid + ',0.68)';
            ctx.lineWidth = wC * 2.1; ctx.stroke();
            ctx.strokeStyle = lt.core;
            ctx.lineWidth = wC; ctx.stroke();
          }
        }
        for (var miB = 0; miB < lightning.bolts.length; miB++) {
          strokeTaperedBolt(lightning.bolts[miB].pts, lightning.bolts[miB].w);
        }
        for (var bi = 0; bi < lightning.branches.length; bi++) {
          strokeTaperedBolt(lightning.branches[bi].pts, lightning.branches[bi].w);
        }
        // 分叉节点电弧闪耀星点
        for (var spL = 0; spL < lightning.sparks.length; spL++) {
          var sk = lightning.sparks[spL];
          drawFourPointStar(ctx, sk.x, sk.y, sk.r * 2.4, lt.core, 0.85);
        }
        ctx.restore();
      }

      // 顶部两角夏枝（顶部树枝开关 st.showTrees）
      if (st.showTrees) {
        drawWillows(ctx, st, pal, isDark);
      }

      // 底角荷叶粉荷与锦鲤（地上装饰模式 st.showDecor）
      if (st.showDecor) {

      // 角落荷叶与粉荷（随风与雨滴自然轻晃）
      var anchor = resolveCornerAnchor(st.layout, true, 118);
      var bobFreq = stormIntensity > 0.3 ? 6.0 : (rainIntensity > 0.2 ? 4.0 : 1.3);
      var bobAmp = stormIntensity > 0.3 ? 3.4 : (rainIntensity > 0.2 ? 2.2 : 1.0);
      var bob = st.reducedMotion ? 0 : Math.sin(st.time * bobFreq) * bobAmp;
      var leafSp = st.bank.get('lotusLeaf'), budSp = st.bank.get('lotusBud');
      drawSprite(ctx, leafSp, anchor.x, s.bottom - 18 + bob, anchor.isRight ? 0.96 : -0.96, 0.96, bob * 0.008, isDark ? 0.88 : 0.90);
      // 荷叶上随风轻晃的晶莹露珠
      if (!st.reducedMotion) {
        var dewX = anchor.x + (anchor.isRight ? -24 : 24) + Math.sin(st.time * 1.6) * 2.5;
        var dewY = s.bottom - 20 + bob * 0.95 + Math.cos(st.time * 1.6) * 0.8;
        ctx.save();
        ctx.fillStyle = isDark ? 'rgba(202,246,255,0.68)' : 'rgba(232,250,255,0.88)';
        ctx.beginPath(); ctx.ellipse(dewX, dewY, 3.6, 2.5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(dewX - 1.1, dewY - 0.8, 1.0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      // 活态昼开夜合水彩粉荷（白昼舒展露金蕊，入夜/雷暴温柔合拢成花苞）
      var lbx = anchor.x + (anchor.isRight ? 46 : -46);
      var lby = s.bottom - 20 + bob * 0.8;
      var openAmt = clamp(lotusBloom + lotusPulse * 0.35, 0.05, 1.0);
      ctx.save();
      ctx.translate(lbx, lby);
      ctx.rotate(Math.sin(st.time * 1.4) * (0.04 + stormIntensity * 0.08));
      // 柔和绿萼托
      ctx.fillStyle = isDark ? '#589e70' : '#6cb482';
      ctx.beginPath(); ctx.ellipse(0, -1, 12, 4.5, 0, 0, TAU); ctx.fill();
      // 外层与内层可动态舒展的淡粉水彩花瓣
      var petalAngles = [-0.82, -0.44, 0, 0.44, 0.82];
      for (var piL = 0; piL < petalAngles.length; piL++) {
        var paL = petalAngles[piL] * (0.30 + 0.70 * openAmt);
        var isCenter = piL === 2;
        var pLen = isCenter ? 22 : (Math.abs(piL - 2) === 1 ? 20 : 17.5);
        var pW = isCenter ? 7.2 : 6.4;
        ctx.save();
        ctx.rotate(paL);
        var pgL = ctx.createLinearGradient(0, 0, 0, -pLen);
        pgL.addColorStop(0, pal.budB);
        pgL.addColorStop(0.55, pal.budA);
        pgL.addColorStop(1, isDark ? '#ffcce0' : '#f28fb4');
        ctx.fillStyle = pgL;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-pW, -pLen * 0.35, -pW * 0.72, -pLen * 0.85, 0, -pLen);
        ctx.bezierCurveTo(pW * 0.72, -pLen * 0.85, pW, -pLen * 0.35, 0, 0);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(218,128,162,0.34)'; ctx.lineWidth = 0.65; ctx.stroke();
        ctx.restore();
      }
      // 盛开时露出的暖金花蕊微光
      if (openAmt > 0.38) {
        var stA = clamp((openAmt - 0.38) / 0.52, 0, 1);
        ctx.fillStyle = 'rgba(255, 224, 126, ' + (stA * 0.92) + ')';
        ctx.beginPath(); ctx.arc(0, -9.5, 4.2 * stA, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255, 252, 224, ' + (stA * 0.95) + ')';
        for (var sd = -1; sd <= 1; sd++) {
          ctx.beginPath(); ctx.arc(sd * 2.6, -12.2, 1.0 * stA, 0, TAU); ctx.fill();
        }
      }
      ctx.restore();

      var oppX = anchor.isRight ? (s.left + 88) : (s.right - 88);
      if (anchor.isRight || !st.layout.bottomRightOccupied) {
        // 水底多节脊柱 S 形柔波游动的红白水墨小锦鲤（纱翼胸鳍 + 飘逸分叉尾鳍 + 淡雅红白花纹）
        if (koi && koi.spine && koi.spine.length >= 6) {
          var spK = koi.spine;
          var radii = [5.2, 6.2, 5.4, 3.8, 2.2, 1.0];
          var leftPts = [], rightPts = [];
          for (var ki = 0; ki < spK.length; ki++) {
            var kCur = spK[ki];
            var kNext = ki === 0 ? spK[1] : spK[ki - 1];
            var ka = ki === 0 ? Math.atan2(kCur.y - kNext.y, kCur.x - kNext.x) : Math.atan2(kNext.y - kCur.y, kNext.x - kCur.x);
            var nxK = -Math.sin(ka), nyK = Math.cos(ka);
            leftPts.push([kCur.x + nxK * radii[ki], kCur.y + nyK * radii[ki]]);
            rightPts.push([kCur.x - nxK * radii[ki], kCur.y - nyK * radii[ki]]);
          }
          ctx.save();
          ctx.globalAlpha *= (isDark ? 0.68 : 0.74);
          // 1) 柔和飘逸的半透明双侧胸鳍（锚在第 1 节）
          var hAng = Math.atan2(spK[0].y - spK[1].y, spK[0].x - spK[1].x);
          var finSw = st.reducedMotion ? 0 : Math.sin(st.time * (5.2 + koi.boost * 9)) * 0.24;
          for (var fSide = -1; fSide <= 1; fSide += 2) {
            ctx.save();
            ctx.translate(spK[1].x, spK[1].y);
            ctx.rotate(hAng + fSide * (1.15 + finSw));
            ctx.fillStyle = isDark ? 'rgba(255, 224, 214, 0.45)' : 'rgba(255, 232, 224, 0.62)';
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(6, fSide * 5, 11, fSide * 2); ctx.quadraticCurveTo(5, -fSide * 2, 0, 0); ctx.fill();
            ctx.restore();
          }
          // 2) 飘逸薄纱分叉尾鳍（锚在第 5 节尾端）
          var tAng = Math.atan2(spK[5].y - spK[4].y, spK[5].x - spK[4].x);
          var tailSw = st.reducedMotion ? 0 : Math.sin(st.time * (5.6 + koi.boost * 10) - 3.2) * 0.28;
          ctx.save();
          ctx.translate(spK[5].x, spK[5].y);
          ctx.rotate(tAng + tailSw);
          var tfG = ctx.createLinearGradient(0, 0, 14, 0);
          tfG.addColorStop(0, isDark ? 'rgba(255, 168, 150, 0.78)' : 'rgba(248, 140, 124, 0.72)');
          tfG.addColorStop(1, 'rgba(255, 220, 212, 0.14)');
          ctx.fillStyle = tfG;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(8, -8, 14, -7);
          ctx.quadraticCurveTo(8, 0, 14, 7);
          ctx.quadraticCurveTo(8, 8, 0, 0);
          ctx.closePath(); ctx.fill();
          ctx.restore();
          // 3) 顺滑水滴流线鱼身（乳白珠光）
          ctx.fillStyle = isDark ? '#fbf2ec' : '#fffaf6';
          ctx.strokeStyle = isDark ? 'rgba(180,140,130,0.35)' : 'rgba(190,130,120,0.32)'; ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(spK[0].x + Math.cos(hAng) * 5.2, spK[0].y + Math.sin(hAng) * 5.2);
          for (var l1 = 0; l1 < leftPts.length; l1++) ctx.lineTo(leftPts[l1][0], leftPts[l1][1]);
          for (var r1 = rightPts.length - 1; r1 >= 0; r1--) ctx.lineTo(rightPts[r1][0], rightPts[r1][1]);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          // 4) 红白锦鲤朱红水彩斑纹 + 精致黑眸
          ctx.fillStyle = isDark ? 'rgba(248, 118, 96, 0.88)' : 'rgba(240, 102, 82, 0.84)';
          ctx.beginPath(); ctx.arc(spK[1].x, spK[1].y, 4.4, 0, TAU); ctx.arc(spK[3].x, spK[3].y, 3.0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#242428';
          var eyeN = [-Math.sin(hAng) * 2.8, Math.cos(hAng) * 2.8];
          ctx.beginPath();
          ctx.arc(spK[0].x + eyeN[0], spK[0].y + eyeN[1], 0.9, 0, TAU);
          ctx.arc(spK[0].x - eyeN[0], spK[0].y - eyeN[1], 0.9, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        drawSprite(ctx, leafSp, oppX, s.bottom - 12 - bob * 0.6, anchor.isRight ? -0.68 : 0.68, 0.68, 0, 0.78);
      }
      }

      // 夏季专属输入框微饰边：晴天顶边清透水波焦散微光纹，雨天无缝过渡为沿边晶莹小水珠
      if (comp) {
        var causticVis = clamp(1 - rainIntensity * 1.4, 0, 1) * (0.45 + 0.55 * dn.daylight);
        if (causticVis > 0.05) {
          ctx.save();
          var sgTop = ctx.createLinearGradient(0, comp.top - 10, 0, comp.top + 8);
          sgTop.addColorStop(0, 'rgba(148,224,248,0)');
          sgTop.addColorStop(0.55, 'rgba(148,224,248,' + ((isDark ? 0.14 : 0.16) * causticVis) + ')');
          sgTop.addColorStop(1, 'rgba(148,224,248,0)');
          ctx.fillStyle = sgTop;
          ctx.fillRect(comp.left + 8, comp.top - 10, Math.max(20, comp.width - 16), 18);
          ctx.strokeStyle = isDark ? 'rgba(182,240,255,' + (0.28 * causticVis) + ')' : 'rgba(126,204,234,' + (0.34 * causticVis) + ')';
          ctx.lineWidth = 1.25; ctx.lineCap = 'round';
          var cSpan = Math.max(40, comp.width - comp.radius * 2);
          for (var ciC = 0; ciC < 5; ciC++) {
            var cxC = comp.left + comp.radius + ((ciC + 0.5) / 5) * cSpan + (st.reducedMotion ? 0 : Math.sin(st.time * 1.4 + ciC * 1.6) * 14);
            ctx.beginPath();
            ctx.moveTo(cxC - 22, comp.top + 0.5);
            ctx.quadraticCurveTo(cxC, comp.top - 2.5 + Math.sin(st.time * 2.2 + ciC) * 1.2, cxC + 22, comp.top + 0.5);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
      // 输入框上沿小水珠
      if (comp && rainIntensity > 0.15) {
        ctx.save(); ctx.globalAlpha *= rainIntensity * 0.8;
        for (var i = 0; i < 8; i++) {
          var bx = comp.left + comp.radius + ((i + 0.5) / 8) * (comp.width - comp.radius * 2);
          var br = 2.0 + (i % 3) * 0.75;
          ctx.fillStyle = pal.droplet;
          ctx.beginPath(); ctx.ellipse(bx, comp.top + 0.5, br * 1.3, br, 0, Math.PI, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.beginPath(); ctx.arc(bx - br * 0.35, comp.top - br * 0.35, br * 0.32, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }

      // 雨后天晴输入框边沿暖阳蒸发微光水汽
      if (vaporPuffs.length) {
        ctx.save();
        for (var vp2 = 0; vp2 < vaporPuffs.length; vp2++) {
          var vpf2 = vaporPuffs[vp2];
          var va = Math.sin((vpf2.life / vpf2.max) * Math.PI) * (isDark ? 0.18 : 0.24);
          ctx.fillStyle = 'rgba(232, 248, 255, ' + va + ')';
          ctx.beginPath(); ctx.arc(vpf2.x, vpf2.y, vpf2.r, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
    }

    function renderFront(ctx, st) {
      var pal = getPalette(st, 'summer');
      var isDark = st.theme === 'dark';

      // 斜向清透动漫雨丝（雷暴时更密更斜）
      if (rainIntensity > 0.02) {
        var frac = 0.55 * rainIntensity + 0.45 * stormIntensity;
        var activeCount = Math.ceil(rainDrops.length * clamp(frac, 0.1, 1));
        var extraDx = -stormIntensity * 8.5;
        ctx.save(); ctx.lineCap = 'round';
        var ba = ctx.globalAlpha;
        for (var i = 0; i < activeCount; i++) {
          var rd = rainDrops[i];
          var dx = rd.vx * 0.042 + extraDx;
          var dy = rd.len * (1.3 + stormIntensity * 0.45);
          ctx.globalAlpha = ba * clamp(rd.alpha * (1.15 + stormIntensity * 0.3) * rainIntensity, 0, 0.88);
          ctx.strokeStyle = stormIntensity > 0.4 ? pal.stormRain : pal.rainStroke;
          ctx.lineWidth = stormIntensity > 0.4 ? 1.75 : 1.45;
          ctx.beginPath(); ctx.moveTo(rd.x, rd.y); ctx.lineTo(rd.x + dx, rd.y + dy); ctx.stroke();

          ctx.strokeStyle = pal.rainHighlight; ctx.lineWidth = 0.65;
          ctx.beginPath(); ctx.moveTo(rd.x + dx * 0.38, rd.y + dy * 0.38); ctx.lineTo(rd.x + dx, rd.y + dy); ctx.stroke();
        }
        ctx.restore();
      }

      // 真实淡雅水面涟漪：细透折射主波 + 弯月高光弧 + 三重谐波内环 + 撞击回弹水柱 + 微水雾珠
      ctx.save();
      var baseA = ctx.globalAlpha;
      // 雨天池塘表面极淡的横向水光微澜
      if (rainIntensity > 0.12) {
        var stgR = st.layout.stage;
        var shimA = baseA * clamp(rainIntensity * 0.22, 0, 0.20);
        ctx.strokeStyle = isDark ? 'rgba(204, 240, 255, 0.28)' : 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 0.8;
        ctx.lineCap = 'round';
        for (var sh = 0; sh < 7; sh++) {
          var shX = stgR.left + ((sh + 0.5) / 7) * stgR.width + Math.sin(st.time * 0.9 + sh * 2.1) * 18;
          var shY = stgR.bottom - 10 - (sh % 3) * 11;
          var shLen = 14 + Math.sin(st.time * 1.8 + sh * 1.4) * 7;
          ctx.globalAlpha = shimA * (0.45 + 0.55 * Math.abs(Math.sin(st.time * 1.2 + sh)));
          ctx.beginPath(); ctx.moveTo(shX - shLen, shY); ctx.lineTo(shX + shLen, shY); ctx.stroke();
        }
      }
      for (var r = 0; r < ripples.length; r++) {
        var rp = ripples[r];
        var prog = clamp(rp.r / (rp.maxR || 28), 0, 1);
        var fade = Math.pow(1 - prog, 1.35) * clamp(rp.a, 0, 1);
        if (fade <= 0.01) continue;
        var ry = rp.r * 0.30;
        var lw = rp.pond ? lerp(1.15, 0.42, prog) : lerp(0.95, 0.38, prog);

        // 1) 主波纹：淡雅清透水色（远比粗蓝圈更自然真实）
        ctx.globalAlpha = baseA * fade * (rp.pond ? (isDark ? 0.44 : 0.36) : 0.42);
        ctx.strokeStyle = rp.pond
          ? (isDark ? 'rgba(182, 232, 255, 0.82)' : 'rgba(84, 152, 198, 0.72)')
          : pal.ripple;
        ctx.lineWidth = lw;
        ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rp.r, ry, 0, 0, TAU); ctx.stroke();

        if (rp.pond) {
          // 2) 折射弯月高光弧（模拟水面波峰受光，增强真实液态质感）
          ctx.globalAlpha = baseA * fade * (isDark ? 0.36 : 0.52);
          ctx.strokeStyle = isDark ? 'rgba(232, 248, 255, 0.85)' : 'rgba(255, 255, 255, 0.92)';
          ctx.lineWidth = lw * 0.78;
          ctx.beginPath(); ctx.ellipse(rp.x, rp.y + 0.55, rp.r * 0.98, ry * 0.96, 0, 0.18, Math.PI - 0.18); ctx.stroke();
          ctx.globalAlpha = baseA * fade * (isDark ? 0.20 : 0.30);
          ctx.beginPath(); ctx.ellipse(rp.x, rp.y - 0.45, rp.r * 0.97, ry * 0.95, 0, Math.PI + 0.45, TAU - 0.45); ctx.stroke();

          // 3) 跟随第二道细柔谐波内环
          if (prog > 0.14 && rp.r > 6) {
            ctx.globalAlpha = baseA * fade * (isDark ? 0.28 : 0.24);
            ctx.strokeStyle = isDark ? 'rgba(208, 244, 255, 0.82)' : 'rgba(112, 174, 214, 0.78)';
            ctx.lineWidth = Math.max(0.4, lw * 0.65);
            ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rp.r * 0.60, ry * 0.60, 0, 0, TAU); ctx.stroke();
            ctx.globalAlpha = baseA * fade * (isDark ? 0.24 : 0.38);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
            ctx.lineWidth = 0.55;
            ctx.beginPath(); ctx.ellipse(rp.x, rp.y + 0.35, rp.r * 0.59, ry * 0.58, 0, 0.32, Math.PI - 0.32); ctx.stroke();
          }

          // 4) 第三道极淡余韵内圈
          if (prog > 0.34 && rp.r > 12) {
            ctx.globalAlpha = baseA * fade * 0.16;
            ctx.strokeStyle = isDark ? 'rgba(220, 246, 255, 0.75)' : 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth = 0.48;
            ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rp.r * 0.30, ry * 0.30, 0, 0, TAU); ctx.stroke();
          }

          // 5) 雨滴刚落水时的纤细回弹水柱（Worthington jet）与顶珠
          if (prog < 0.22) {
            var jetP = prog / 0.22;
            var jetH = Math.sin(jetP * Math.PI) * 5.8;
            ctx.globalAlpha = baseA * (1 - jetP) * (isDark ? 0.55 : 0.48);
            ctx.strokeStyle = isDark ? 'rgba(222, 246, 255, 0.90)' : 'rgba(148, 202, 232, 0.88)';
            ctx.lineWidth = 0.85;
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(rp.x, rp.y); ctx.lineTo(rp.x, rp.y - jetH); ctx.stroke();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
            ctx.beginPath(); ctx.arc(rp.x, rp.y - jetH, 0.95, 0, TAU); ctx.fill();
          }
        }
      }
      // 细碎半透明水雾珠（带微竖向拉伸，更像真实溅起的水花）
      for (var sp = 0; sp < splashes.length; sp++) {
        var sl = splashes[sp];
        var slA = clamp(sl.life / sl.maxLife, 0, 1);
        ctx.globalAlpha = baseA * slA * (isDark ? 0.58 : 0.48);
        ctx.fillStyle = isDark ? 'rgba(218, 246, 255, 0.88)' : 'rgba(132, 192, 226, 0.82)';
        ctx.beginPath(); ctx.ellipse(sl.x, sl.y, 0.95, 1.35, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = baseA * slA * 0.65;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath(); ctx.arc(sl.x - 0.2, sl.y - 0.35, 0.45, 0, TAU); ctx.fill();
      }
      ctx.restore();

      // 青蛙、蜻蜓、水黾与树枝落叶（装饰模式）
      if (st.showDecor) {
      // 挤压拉伸二次元青蛙 + 雷暴雨侧手举荷叶伞 + 闪电惊抖 + 鼓腮轻鸣声波 + 深夜打瞌睡闭眼
      var dnF = getDayNight(st);
      var frogSleeping = dnF.nightness > 0.65 && (frog.state === 'idle' || frog.state === 'blink') && frog.croak <= 0.05 && stormIntensity < 0.35 && rainIntensity < 0.35;
      var frogHasUmbrella = frog.state !== 'jump' && (stormIntensity > 0.35 || rainIntensity > 0.35);
      var frogKey = frog.state === 'jump' ? 'frogJump' : frog.state === 'crouch' ? 'frogCrouch' : (frog.state === 'blink' || frogSleeping) ? 'frogBlink' : 'frogIdle';
      var breath = (frog.state === 'idle' || frog.state === 'blink') ? (1 + (frogSleeping ? 0.016 : 0.024) * Math.sin(st.time * (frogSleeping ? 1.8 : 3.1))) : 1;
      var stormDuck = frogHasUmbrella ? 0.90 : 1;
      var startleJit = (frog.startle || 0) > 0.05 ? Math.sin(st.time * 52) * 2.6 * frog.startle : 0;
      var croakPuff = frog.croak > 0 ? Math.sin(frog.croak * Math.PI) : 0;
      var sqX = 1 + frog.landSquash * 0.16 + croakPuff * 0.08 + (frog.state === 'jump' ? -0.08 : 0);
      var sqY = (1 - frog.landSquash * 0.14 + croakPuff * 0.04 + (frog.state === 'jump' ? 0.1 : 0)) * breath * stormDuck;
      var frogOnRightSide = frog.x > st.layout.stage.left + st.layout.stage.width * 0.5;
      var watchTilt = (frog.watchTimer > 0 && (frog.state === 'idle' || frog.state === 'blink') && !frogSleeping) ? ((frogOnRightSide ? -0.065 : 0.065) * clamp(frog.watchTimer, 0, 1)) : 0;
      drawSprite(ctx, st.bank.get(frogKey), frog.x + startleJit, frog.y, 0.86 * sqX * (frog.state === 'jump' ? frog.dir : 1), 0.86 * sqY, frogSleeping ? Math.sin(st.time * 1.1) * 0.04 : (startleJit * 0.03 + watchTilt), 0.96);
      // 雨天/雷暴雨时青蛙用右侧小手稳稳举起荷叶伞（眨眼/蹲蓄力切换表情时保持打伞不消失）
      if (frogHasUmbrella) {
        ctx.save();
        var crouchDip = frog.state === 'crouch' ? 2.6 : 0;
        var handX = frog.x + startleJit + 13.5 * sqX;
        var handY = frog.y - 10.5 * sqY + crouchDip;
        var swayU = Math.sin(st.time * 4.2) * 0.055 + stormIntensity * 0.04;
        ctx.translate(handX, handY);
        ctx.rotate(swayU);

        // 1) 荷叶柄：从青蛙右侧小手出发，优雅地绕过右侧脸颊外缘向上托举伞面
        ctx.strokeStyle = isDark ? '#4a9868' : '#3e8c5c';
        ctx.lineWidth = 2.1; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.quadraticCurveTo(6.5, -13, -7, -27);
        ctx.stroke();
        // 叶柄浅亮侧边高光
        ctx.strokeStyle = isDark ? 'rgba(164, 232, 184, 0.55)' : 'rgba(184, 242, 198, 0.65)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-0.5, 1);
        ctx.quadraticCurveTo(5.6, -13, -7.4, -26.5);
        ctx.stroke();

        // 2) 青蛙握住伞柄的圆润小绿爪
        ctx.fillStyle = isDark ? '#8cd89e' : '#9ee4ad';
        ctx.strokeStyle = isDark ? 'rgba(42, 92, 60, 0.65)' : 'rgba(56, 112, 74, 0.52)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(0.5, 0, 3.6, 2.6, -0.35, 0, TAU);
        ctx.fill(); ctx.stroke();

        // 3) 居中遮在青蛙头顶的波浪边荷叶伞面
        ctx.save();
        ctx.translate(-12.5, -28.5);
        ctx.rotate(-0.08 + Math.sin(st.time * 5.0) * 0.03);
        // 荷叶伞底暗面（增加立体层次）
        ctx.fillStyle = isDark ? 'rgba(46, 102, 68, 0.88)' : 'rgba(64, 134, 88, 0.78)';
        ctx.beginPath();
        ctx.ellipse(0, 1.5, 22.5, 4.6, 0, 0, TAU);
        ctx.fill();
        // 荷叶伞顶穹顶（带柔和波浪边）
        var uGrad = ctx.createLinearGradient(-10, -13, 12, 5);
        uGrad.addColorStop(0, isDark ? '#8ae0a4' : '#a4ebb8');
        uGrad.addColorStop(0.55, isDark ? '#62bc82' : '#74ce92');
        uGrad.addColorStop(1, isDark ? '#429060' : '#4fa66e');
        ctx.fillStyle = uGrad;
        ctx.beginPath();
        ctx.moveTo(-24, 2.2);
        ctx.bezierCurveTo(-18, -11.5, -6, -14.5, 0, -14.2);
        ctx.bezierCurveTo(8, -14.0, 19, -10.5, 24, 2.0);
        ctx.quadraticCurveTo(16, -0.8, 10, 2.4);
        ctx.quadraticCurveTo(3, -1.2, -3, 2.2);
        ctx.quadraticCurveTo(-11, -1.0, -17, 2.3);
        ctx.quadraticCurveTo(-21, 0.8, -24, 2.2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isDark ? 'rgba(34, 78, 52, 0.72)' : 'rgba(50, 106, 70, 0.55)';
        ctx.lineWidth = 0.95; ctx.stroke();

        // 荷叶中心小叶脐与放射叶脉
        ctx.strokeStyle = isDark ? 'rgba(196, 248, 212, 0.42)' : 'rgba(232, 255, 238, 0.56)';
        ctx.lineWidth = 0.75;
        var veins = [[-17, 0.5], [-9, -0.2], [0, 0.2], [9, -0.1], [17, 0.4]];
        for (var vi = 0; vi < veins.length; vi++) {
          ctx.beginPath();
          ctx.moveTo(0, -10.2);
          ctx.quadraticCurveTo(veins[vi][0] * 0.52, -6.5, veins[vi][0], veins[vi][1]);
          ctx.stroke();
        }
        ctx.fillStyle = isDark ? '#b4f2c6' : '#dcfce6';
        ctx.beginPath(); ctx.ellipse(0, -10.2, 2.1, 1.1, 0, 0, TAU); ctx.fill();

        // 伞面柔白受光高光
        ctx.fillStyle = 'rgba(248, 255, 252, 0.58)';
        ctx.beginPath(); ctx.ellipse(-8.5, -7.8, 5.2, 1.7, -0.34, 0, TAU); ctx.fill();

        // 伞檐垂挂的晶莹小水滴（随雨滴落微颤）
        var dropY = 3.0 + (st.time * 2.2 % 1) * 3.8;
        var dropA = 1 - Math.pow((st.time * 2.2 % 1), 1.6);
        ctx.fillStyle = isDark ? 'rgba(198, 242, 255, ' + (0.72 * dropA) + ')' : 'rgba(130, 198, 236, ' + (0.68 * dropA) + ')';
        ctx.beginPath(); ctx.ellipse(21.5, dropY, 1.15, 1.75, 0.1, 0, TAU); ctx.fill();

        // 伞顶偶发溅起的细小雨花
        var tipPhase = (st.time * 3.4) % 1;
        if (tipPhase < 0.35) {
          var tp = tipPhase / 0.35;
          ctx.fillStyle = 'rgba(244, 252, 255, ' + ((1 - tp) * 0.75) + ')';
          ctx.beginPath(); ctx.arc(-4 - tp * 4.5, -13 - Math.sin(tp * Math.PI) * 4.5, 0.9, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(-2 + tp * 3.8, -13.2 - Math.sin(tp * Math.PI) * 3.8, 0.75, 0, TAU); ctx.fill();
        }
        ctx.restore();
        ctx.restore();
      }
      // 青蛙浮动小表情（闪电惊吓 ! / 跳上输入框陪伴 ♪）
      if (frogEmotes.length) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (var fe2 = 0; fe2 < frogEmotes.length; fe2++) {
          var fem = frogEmotes[fe2];
          ctx.globalAlpha = Math.sin((fem.life / fem.max) * Math.PI) * 0.92;
          ctx.font = '700 ' + fem.sz + 'px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
          ctx.fillStyle = isDark ? fem.col : (fem.text === '!' ? '#d9822b' : '#4a9a74');
          if (typeof ctx.fillText === 'function') ctx.fillText(fem.text, fem.x, fem.y);
        }
        ctx.restore();
      }
      if (croakPuff > 0.05) {
        ctx.save();
        // 鼓起的淡奶绿小鸣囊
        ctx.fillStyle = isDark ? 'rgba(218, 252, 214, 0.82)' : 'rgba(232, 252, 224, 0.86)';
        ctx.beginPath(); ctx.ellipse(frog.x, frog.y - 10, 6.5 + croakPuff * 4.5, 4.0 + croakPuff * 2.8, 0, 0, TAU); ctx.fill();
        // 两道轻盈扩散的二次元声波弧
        var sideC = frog.x > st.layout.stage.left + st.layout.stage.width * 0.5 ? -1 : 1;
        var waveP = 1 - frog.croak;
        ctx.strokeStyle = isDark ? 'rgba(196, 242, 224, 0.72)' : 'rgba(110, 176, 152, 0.65)';
        ctx.lineWidth = 1.4; ctx.lineCap = 'round';
        for (var wi = 0; wi < 2; wi++) {
          var wp = clamp(waveP * 1.3 - wi * 0.24, 0, 1);
          if (wp <= 0 || wp >= 1) continue;
          ctx.globalAlpha = Math.sin(wp * Math.PI) * 0.85;
          var wr = 8 + wp * 16;
          var ang0 = sideC < 0 ? Math.PI * 0.85 : -Math.PI * 0.35;
          var ang1 = sideC < 0 ? Math.PI * 1.35 : Math.PI * 0.15;
          ctx.beginPath();
          ctx.arc(frog.x + sideC * 16, frog.y - 26, wr, ang0, ang1);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 灵动晴天二次元蜻蜓（8 字轻舞 + 随飞向自然俯仰转向 + 四片错相高频虹彩薄翼）
      if (dragonfly) {
        var hoverX = st.reducedMotion ? 0 : (dragonfly.phase === 'hover' ? Math.sin(st.time * 2.2) * 5.0 : 0);
        var hoverY = st.reducedMotion ? 0 : (dragonfly.phase === 'hover' ? (Math.sin(st.time * 4.4) * 2.4 + Math.sin(st.time * 13) * 0.9) : Math.sin(st.time * 16) * 1.2);
        var dfDir = dragonfly.dir || 1;
        var dfPitch = st.reducedMotion ? 0 : clamp((dragonfly.vy || 0) * 0.0012 * dfDir + Math.sin(st.time * 3.1) * 0.06, -0.32, 0.32);
        var dfx = dragonfly.x + hoverX, dfy = dragonfly.y + hoverY;
        var dfHalo = st.bank.getGlow('164,238,255');
        if (dfHalo) {
          ctx.save(); ctx.globalAlpha *= (isDark ? 0.24 : 0.14);
          ctx.drawImage(dfHalo.canvas, dfx - 20, dfy - 20, 40, 40);
          ctx.restore();
        }
        drawSprite(ctx, st.bank.get('dragonfly'), dfx, dfy, 0.92 * dfDir, 0.92, dfPitch, 0.95);
        if (!st.reducedMotion) {
          ctx.save();
          ctx.translate(dfx, dfy);
          ctx.rotate(dfPitch);
          ctx.scale(dfDir * 0.92, 0.92);
          var wb1 = Math.sin(st.time * 46);
          var wb2 = Math.sin(st.time * 46 + 0.95);
          // 前后两对错相扇动的琉璃虹彩薄翼（锚在胸背 (5.5, -1)）
          ctx.fillStyle = isDark ? 'rgba(208, 246, 255, 0.34)' : 'rgba(176, 232, 252, 0.38)';
          ctx.strokeStyle = isDark ? 'rgba(230, 250, 255, 0.42)' : 'rgba(130, 198, 228, 0.45)';
          ctx.lineWidth = 0.65;
          // 前翼（上摆）
          ctx.save();
          ctx.translate(5, -1);
          ctx.rotate(-0.42 + wb1 * 0.38);
          ctx.beginPath(); ctx.ellipse(-11, -3, 12.5, 3.0, -0.18, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.restore();
          // 后翼（错相轻盈扇动）
          ctx.save();
          ctx.translate(3, -0.5);
          ctx.rotate(-0.18 + wb2 * 0.34);
          ctx.beginPath(); ctx.ellipse(-10.5, -2.5, 11.0, 2.7, -0.10, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.restore();
          ctx.restore();
        }
      }

      // 晴天荷塘水面滑行的小水黾
      if (strider && rainIntensity < 0.25) {
        ctx.save();
        ctx.translate(strider.x, strider.y);
        ctx.scale(strider.dir, 1);
        ctx.strokeStyle = isDark ? 'rgba(182,226,238,0.68)' : 'rgba(66,98,112,0.62)';
        ctx.lineWidth = 0.9; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-4, 0); ctx.lineTo(5, 0);
        ctx.moveTo(0, 0); ctx.lineTo(-9, -4.5); ctx.moveTo(0, 0); ctx.lineTo(-9, 4.5);
        ctx.moveTo(2, 0); ctx.lineTo(10, -4.0); ctx.moveTo(2, 0); ctx.lineTo(10, 4.0);
        ctx.stroke();
        ctx.restore();
      }
      // 点击夏日绿荫枝飘落的翠绿树叶（顶部树枝开关 st.showTrees）
      if (st.showTrees && summerLeaves.length) {
        var lfASp = st.bank.get('summerLeafA'), lfBSp = st.bank.get('summerLeafB');
        for (var slv2 = 0; slv2 < summerLeaves.length; slv2++) {
          var l2 = summerLeaves[slv2];
          drawSprite(ctx, l2.kind === 'summerLeafA' ? lfASp : lfBSp, l2.x, l2.y, l2.sz, l2.sz * (0.45 + 0.55 * Math.abs(Math.cos(l2.ph))), l2.rot, 0.92);
        }
      }
      }
      // 水雾光尘粒子
      drawMoteParticles(ctx, st, motes, isDark, 1 - stormIntensity * 0.5);

      // 带渐细柔光拖尾的吉卜力风萤火虫（黄昏渐亮，入夜漫舞盛放）
      var dn = getDayNight(st);
      var nightBoost = clamp(0.38 + dn.duskness * 0.42 + dn.nightness * 0.85, 0.38, 1.25);
      var flyVis = (isDark ? 0.94 : 0.72) * nightBoost * (1 - rainIntensity * 0.62);
      if (flyVis > 0.08) {
        ctx.save(); ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';
        var bA2 = ctx.globalAlpha;
        var fGlow = st.bank.getGlow(pal.fireflyGlow);
        ctx.lineCap = 'round';
        for (var f = 0; f < fireflies.length; f++) {
          var ff = fireflies[f];
          var glowA = flyVis * (0.32 + 0.68 * Math.pow(0.5 + 0.5 * Math.sin(st.time * ff.sp * 1.6 + ff.ph), 2));
          if (ff.trail.length > 2) {
            for (var ti = 1; ti < ff.trail.length; ti++) {
              var fracT = ti / (ff.trail.length - 1);
              ctx.strokeStyle = 'rgba(' + pal.fireflyGlow + ',' + (glowA * 0.48 * fracT * fracT) + ')';
              ctx.lineWidth = Math.max(0.6, ff.r * 0.95 * fracT);
              ctx.beginPath();
              ctx.moveTo(ff.trail[ti - 1][0], ff.trail[ti - 1][1]);
              ctx.lineTo(ff.trail[ti][0], ff.trail[ti][1]);
              ctx.stroke();
            }
          }
          if (fGlow) {
            var gr = ff.r * 4.8;
            ctx.globalAlpha = bA2 * glowA;
            ctx.drawImage(fGlow.canvas, ff.x - gr, ff.y - gr, gr * 2, gr * 2);
          }
        }
        ctx.restore();
      }

      // 屏幕最左右边缘晶莹窗沿雨珠与长按虹光水雾环
      if (glassDrops.length) {
        ctx.save();
        for (var gdi = 0; gdi < glassDrops.length; gdi++) {
          var drp2 = glassDrops[gdi];
          if (drp2.trail.length > 1) {
            ctx.strokeStyle = isDark ? 'rgba(186,228,255,0.22)' : 'rgba(134,186,226,0.24)';
            ctx.lineWidth = 1.2; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(drp2.trail[0][0], drp2.trail[0][1]);
            for (var ti2 = 1; ti2 < drp2.trail.length; ti2++) ctx.lineTo(drp2.trail[ti2][0], drp2.trail[ti2][1]);
            ctx.stroke();
          }
          ctx.fillStyle = isDark ? 'rgba(202,238,255,0.52)' : 'rgba(154,206,244,0.56)';
          ctx.beginPath(); ctx.ellipse(drp2.x, drp2.y, drp2.r * 0.78, drp2.r * 1.15, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.beginPath(); ctx.arc(drp2.x - drp2.r * 0.25, drp2.y - drp2.r * 0.35, drp2.r * 0.28, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
      if (mistHalos.length) {
        ctx.save();
        var rbCols = ['255,176,192', '255,224,168', '168,236,204', '166,214,255', '208,184,255'];
        for (var mhi = 0; mhi < mistHalos.length; mhi++) {
          var mh2 = mistHalos[mhi];
          var mha = Math.sin((mh2.life / mh2.max) * Math.PI) * (isDark ? 0.38 : 0.34);
          for (var ci3 = 0; ci3 < rbCols.length; ci3++) {
            ctx.strokeStyle = 'rgba(' + rbCols[ci3] + ',' + mha + ')';
            ctx.lineWidth = 3.2;
            ctx.beginPath(); ctx.arc(mh2.x, mh2.y, Math.max(4, mh2.r - ci3 * 3.5), 0, TAU); ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    function onTyping(xNorm) {
      if (!lastState || lastState.reducedMotion) return;
      var comp = lastState.layout.composer;
      if (!comp) return;
      var tx = comp.left + comp.radius + clamp(xNorm, 0.06, 0.94) * Math.max(20, comp.width - comp.radius * 2);
      addRipple(tx, comp.top + 1, rand(11, 18), 3);
      if (frog && frog.state === 'idle') {
        frog.watchTimer = 3.2;
        if (lastState.calendar && lastState.calendar.isLateNight && lateCareCooldown <= 0 && frogEmotes.length < 6) {
          lateCareCooldown = 60;
          frogEmotes.push({ text: Math.random() < 0.5 ? '☕' : '🌙', x: frog.x + 12, y: frog.y - 44, vx: 4, vy: -18, life: 2.4, max: 2.4, sz: 14, col: '#ffe8b6' });
        }
      }
    }

    function onSend() {
      if (!lastState || lastState.reducedMotion) return;
      var comp = lastState.layout.composer;
      if (!comp) return;
      for (var i = 0; i < 4; i++) {
        var tx = comp.left + comp.radius + ((i + 0.5) / 4) * Math.max(20, comp.width - comp.radius * 2);
        addRipple(tx, comp.top + 1, rand(14, 22), 2);
      }
      if (frog && frog.state === 'idle') {
        frog.watchTimer = 4.5;
        frog.croak = 0.85;
        if (frogEmotes.length < 6) {
          frogEmotes.push({ text: '♪', x: frog.x + 10, y: frog.y - 40, vx: rand(-6, 8), vy: -22, life: 1.5, max: 1.5, sz: 13, col: '#b8f4d4' });
        }
      }
    }

    function onClick(x, y) {
      if (!lastState || lastState.reducedMotion) return false;
      if (sky.onClick(x, y, lastState)) return true;
      var s = lastState.layout.stage, comp = lastState.layout.composer;
      var anchor = resolveCornerAnchor(lastState.layout, true, 118);
      if (!lastState.showDecor) {
        if ((stormIntensity > 0.35 || weather.getPhase() === 'storm') && y < s.top + Math.max(170, s.height * 0.28)) {
          spawnLightning(s, x);
          wind.triggerSurge(0.9, s.width);
          return true;
        }
        return false;
      }
      // 1) 点击青蛙：鼓腮“呱”一声并立刻抛物线跳走；连点直接跃上输入框边缘陪你几秒并冒出 ♪
      if (frog && Math.hypot(x - frog.x, y - (frog.y - 14)) <= 46) {
        var nowT = lastState.time || 0;
        frog.clickStreak = (nowT - (frog.lastClickTime || -10) < 2.2) ? (frog.clickStreak + 1) : 1;
        frog.lastClickTime = nowT;
        frog.croak = 1.0;
        if (typeof lastState.onCroak === 'function') lastState.onCroak();
        addRipple(frog.x, frog.y + 4, 24, 5);
        frog.state = 'jump';
        frog.hopProgress = 0;
        frog.fromX = frog.x;
        frog.fromY = frog.y;
        if (!frog.onComposer && comp && (frog.clickStreak >= 2 || Math.random() < 0.72)) {
          frog.toX = anchor.isRight ? (comp.right - 44) : (comp.left + 44);
          frog.toY = comp.top + 3;
          frog.onComposer = true;
          frog.composerStayTimer = 6.5;
          if (frogEmotes.length < 6) {
            frogEmotes.push({ text: '♪', x: frog.toX, y: frog.toY - 38, vx: rand(-8, 10), vy: -22, life: 1.8, max: 1.8, sz: 14, col: '#b8f4d4' });
          }
        } else if (frog.onComposer) {
          frog.toX = frog.homeX;
          frog.toY = frog.homeY;
          frog.onComposer = false;
          frog.composerStayTimer = 0;
        } else {
          var shift = anchor.isRight ? -rand(95, 165) : rand(95, 165);
          frog.toX = clamp(frog.x + shift, s.left + 50, s.right - 50);
          frog.toY = frog.homeY;
        }
        frog.dir = frog.toX >= frog.fromX ? 1 : -1;
        return true;
      }
      // 2) 点击悬停蜻蜓：敏捷“咻”地闪避换位并洒下微光
      if (dragonfly && Math.hypot(x - dragonfly.x, y - dragonfly.y) <= 44) {
        var onLeftNow = dragonfly.x < s.left + s.width * 0.5;
        dragonfly.tx = onLeftNow
          ? clamp(comp ? comp.right + 34 : s.right - 115, s.left + 32, s.right - 32)
          : clamp(comp ? comp.left - 34 : s.left + 115, s.left + 32, s.right - 32);
        dragonfly.ty = clamp((comp ? comp.top - 16 : s.bottom - 96) + rand(-34, 18), s.top + 80, s.bottom - 48);
        dragonfly.phase = 'dart';
        var palD = getPalette(lastState, 'summer');
        for (var dm = 0; dm < 4 && motes.length < 44; dm++) {
          motes.push({ x: dragonfly.x + rand(-8, 8), y: dragonfly.y + rand(-6, 6), vx: rand(-30, 30), vy: rand(-30, 10), life: 0, max: 1.2, sz: rand(5, 8), col: palD.moteB, ph: rand(0, TAU), seed: rand(0, 99) });
        }
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      // 3) 雷暴雨天点击顶部厚乌云：手动“引雷”在点击位置劈下分叉闪电！
      if ((stormIntensity > 0.35 || weather.getPhase() === 'storm') && y < s.top + Math.max(170, s.height * 0.28)) {
        spawnLightning(s, x);
        wind.triggerSurge(0.9, s.width);
        return true;
      }
      // 3.5) 点击顶部两角绿荫树枝（仅开启顶枝时）
      if (lastState.showTrees && ((x < s.left + 250 && y < s.top + 210) || (x > s.right - 250 && y < s.top + 210))) {
        wind.triggerSurge(0.55, s.width);
        var palW = getPalette(lastState, 'summer');
        for (var slk = 0; slk < 9 && summerLeaves.length < 36; slk++) {
          summerLeaves.push({ x: x + rand(-46, 46), y: y + rand(-18, 32), vx: rand(-22, 42), vy: rand(12, 34), rot: rand(0, TAU), vr: rand(-2.2, 2.2), ph: rand(0, TAU), sz: rand(0.52, 0.82), kind: slk % 2 ? 'summerLeafA' : 'summerLeafB' });
        }
        for (var wm = 0; wm < 6 && motes.length < 44; wm++) {
          motes.push({ x: x + rand(-28, 28), y: y + rand(-12, 28), vx: rand(-24, 34), vy: rand(8, 36), life: 0, max: 1.5, sz: rand(5, 8.5), col: palW.moteA, ph: rand(0, TAU), seed: rand(0, 99) });
        }
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      // 3.6) 点击左下角小锦鲤：甩尾加速并荡开一圈清澈水波
      if (koi && Math.hypot(x - koi.x, y - koi.y) <= 44) {
        koi.boost = 1.0;
        addRipple(koi.x, koi.y, 24, 3);
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      // 4) 点击角落荷叶/粉荷 或 雨天水洼/输入框雨沿：粉荷舒展轻颤并溅起水波涟漪
      if (Math.hypot(x - anchor.x, y - (s.bottom - 22)) <= 78) {
        lotusPulse = 1.0;
        addRipple(x, s.bottom - 8, 22, 4);
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      if (rainIntensity > 0.15 && (y > s.bottom - 90 || (comp && Math.abs(y - comp.top) < 28 && x >= comp.left && x <= comp.right))) {
        var ry = y > s.bottom - 90 ? Math.min(s.bottom - 5, y) : (comp.top + 1);
        addRipple(x, ry, 22, 4);
        addRipple(x + rand(-18, 18), ry, 15, 2);
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      return false;
    }

    function onEdgeBrush(x, y, vx, vy) {
      if (!lastState || lastState.reducedMotion || rainIntensity <= 0.15) return false;
      var comp = lastState.layout.composer;
      if (!comp || Math.abs(y - comp.top) > 26 || x < comp.left || x > comp.right) return false;
      addRipple(x, comp.top + 1, rand(12, 20), 3);
      var dirVx = clamp(vx * 0.16, -90, 90);
      for (var i = 0; i < 3 && splashes.length < 48; i++) {
        splashes.push({ x: x + rand(-10, 10), y: comp.top, vx: dirVx + rand(-25, 25), vy: rand(-78, -32), life: 0.30, maxLife: 0.32 });
      }
      return true;
    }

    function onHoldBurst(x, y) {
      if (!lastState || lastState.reducedMotion) return false;
      mistHalos.push({ x: x, y: y, r: 10, life: 1.25, max: 1.25 });
      addRipple(x, y, 28, 6);
      if (typeof lastState.onChime === 'function') lastState.onChime();
      return true;
    }

    function getAudioState() {
      return { rain: rainIntensity, wind: weather.values.wind };
    }

    function resize(st) {
      lastState = st; ripples = []; splashes = [];
      sky.init(st);
      buildWillows(st);
      var s = st.layout.stage;
      var comp = st.layout.composer;
      var anchor = resolveCornerAnchor(st.layout, true, 118);
      if (koi) { koi.cx = anchor.isRight ? (s.left + 92) : (s.right - 92); koi.cy = s.bottom - 34; }
      if (frog) {
        frog.homeX = anchor.x; frog.homeY = s.bottom - 26;
        if (frog.onComposer) {
          if (comp) {
            frog.x = anchor.isRight ? (comp.right - 44) : (comp.left + 44);
            frog.y = comp.top + 3;
          } else {
            frog.onComposer = false; frog.state = 'idle';
            frog.x = frog.homeX; frog.y = frog.homeY;
          }
        } else if (frog.state !== 'jump') {
          frog.x = frog.homeX; frog.y = frog.homeY;
        }
      }
      if (dragonfly) {
        dragonfly.tx = clamp(comp ? comp.left - 34 : s.left + 115, s.left + 28, s.right - 28);
        dragonfly.ty = comp ? comp.top - 12 : s.bottom - 88;
        if (dragonfly.phase === 'hover') { dragonfly.x = dragonfly.tx; dragonfly.y = dragonfly.ty; }
      }
    }

    return {
      init: init, resize: resize, update: update, renderBack: renderBack, renderFront: renderFront,
      triggerEvent: triggerEvent, onTyping: onTyping, onSend: onSend, onClick: onClick, onEdgeBrush: onEdgeBrush, onHoldBurst: onHoldBurst, getAudioState: getAudioState,
      getDebugState: function () {
        return {
          weatherPhase: weather.getPhase(),
          rainIntensity: rainIntensity,
          stormIntensity: stormIntensity,
          rainbow: weather.values.rainbow,
          hasLightning: !!lightning,
          lightningStrikes: lightningStrikes,
          ripples: ripples.length,
          koiX: koi ? koi.x : 0,
          koiY: koi ? koi.y : 0,
          koiBoost: koi ? koi.boost : 0,
          lotusBloom: lotusBloom,
          summerLeaves: summerLeaves.length,
          mistHalos: mistHalos.length,
          frogState: frog ? frog.state : null,
          frogX: frog ? frog.x : 0,
          frogY: frog ? frog.y : 0,
          frogOnComposer: frog ? !!frog.onComposer : false,
          frogHasUmbrella: !!(frog && frog.state !== 'jump' && (stormIntensity > 0.35 || rainIntensity > 0.35)),
          frogEmotes: frogEmotes.length,
          hasDragonfly: !!dragonfly,
          dragonflyX: dragonfly ? dragonfly.x : 0,
          dragonflyY: dragonfly ? dragonfly.y : 0,
          dragonflyPhase: dragonfly ? dragonfly.phase : null
        };
      }
    };
  }

  // =========================================================================
  //  🍂 秋 · 骨骼枫杏枝、芒草摇曳、金色尘埃叶屑、南飞大雁 + 偶发大风
  // =========================================================================
  function createAutumnScene() {
    var wind = NS.art.createWindField({ baseMean: 18, surgeMax: 180, sustainedMax: 230 });
    var weather = NS.art.createWeatherSystem('autumn');
    var sky = createSkySystem();
    var trees = [], reeds = [], leaves = [], settled = [], ribbons = [], motes = [], bokeh = [], flecks = [], mistDrops = [], lanterns = [], catEmotes = [];
    var drawList = [], leafPts = [];
    var geese = null, cat = null, geeseTimer = 11, lanternTimer = 4, gust = 0, prevPhase = 'clear', lastState = null;

    function autumnItemFactory(t, depth, tip) {
      var roll = Math.random();
      var kind = tip ? (roll < 0.6 ? 'maple' : 'ginkgo') : (roll < 0.48 ? 'maple' : roll < 0.86 ? 'ginkgo' : 'birch');
      return { t: t, side: Math.random() < 0.5 ? -1 : 1, off: rand(0.4, 1.15), kind: kind, sc: rand(0.56, 0.86), ph: rand(0, TAU), sp: rand(1.4, 2.6) };
    }

    function buildScenery(st) {
      var s = st.layout.stage;
      var L = marginForBranches(st);
      trees = [
        buildSkeletalTree(s.left - 8, s.top - 10, 1, L * 1.0, 6.8, 3, autumnItemFactory),
        buildSkeletalTree(s.right + 8, s.top - 8, -1, L * 0.88, 6.0, 3, autumnItemFactory)
      ];

      // 底角柔和秋日芒草/狗尾巴草（窄屏自适应防重叠、零 NaN）
      reeds = [];
      var comp = st.layout.composer;
      var rawZw = comp ? Math.max(0, comp.left - s.left - 12) : Math.min(220, s.width * 0.18);
      var zw = Math.min(240, rawZw);
      if (zw >= 26) {
        var zones = [[s.left + 6, s.left + zw, true]];
        if (!st.layout.bottomRightOccupied) zones.push([s.right - zw, s.right - 6, false]);
        for (var z = 0; z < zones.length; z++) {
          var a = zones[z][0], b = zones[z][1], leftSide = zones[z][2];
          var spanR = Math.max(1, b - a);
          var cnt = Math.max(6, Math.round(spanR / 14));
          for (var i = 0; i < cnt; i++) {
            var x = rand(a, b);
            var e = leftSide ? (1 - (x - a) / spanR) : ((x - a) / spanR);
            reeds.push({ x: x, h: rand(44, 96) * (0.45 + 0.7 * e), lean: rand(-0.22, 0.28) + (leftSide ? 0.15 : -0.15), ph: rand(0, TAU), plume: Math.random() < 0.62 });
          }
        }
      }
    }

    function spawnLeaf(s, seeded, fromX, fromY) {
      if (leaves.length > 82) return;
      var z = fromX !== undefined ? rand(0.75, 1.15) : (Math.random() < 0.24 ? rand(0.45, 0.64) : rand(0.72, 1.28));
      var roll = Math.random();
      var kind = roll < 0.46 ? 'ginkgo' : roll < 0.84 ? 'maple' : 'birch';
      leaves.push({
        x: fromX !== undefined ? fromX : (seeded ? rand(s.left - 30, s.right + 30) : rand(s.left - 80, s.left + s.width * 0.75)),
        y: fromY !== undefined ? fromY : (seeded ? rand(s.top - 15, s.bottom) : rand(s.top - 36, s.top + s.height * 0.22)),
        z: z, vx: rand(22, 58) * z, vy: rand(22, 48) * z,
        rot: rand(0, TAU), vr: rand(-2.0, 2.0), flipPh: rand(0, TAU), flipSpd: rand(1.6, 3.2),
        sz: rand(0.56, 0.90), alpha: rand(0.76, 0.94), kind: kind
      });
    }

    function spawnRibbon(s, isGale) {
      ribbons.push({
        x: s.left - rand(140, 260), y: rand(s.top + s.height * 0.12, s.bottom - s.height * 0.16),
        len: rand(190, 340), amp: rand(16, 34), vx: rand(420, 620) * (isGale ? 1.2 : 1), a: rand(0.36, 0.66), gale: !!isGale
      });
    }

    function spawnGeese(s, immediate) {
      geese = {
        x: immediate ? (s.left + Math.min(220, s.width * 0.16)) : (s.left - 45),
        y: s.top + rand(34, Math.min(104, s.height * 0.13)),
        speed: rand(44, 58), wingT: 0, boost: 0,
        birds: [[0, 0], [-28, -12], [-26, 13], [-56, -22], [-54, 24], [-86, -32]]
      };
    }

    function drawAnimeGoose(ctx, pal, x, y, sc, wingPhase, isDark, duskGlow) {
      // 平滑连续振翅 + 偶发滑翔（告别两帧硬切）
      var cyc = wingPhase % (TAU * 2.2);
      var gliding = cyc > TAU * 1.65;
      var w = gliding ? (0.28 + Math.sin(wingPhase * 0.6) * 0.08) : Math.sin(wingPhase);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sc, sc);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // 后翼
      var tipX = -4 - w * 4, tipY = -12 * w - 2;
      ctx.beginPath();
      ctx.moveTo(2, -1);
      ctx.quadraticCurveTo(-2, tipY * 0.85, tipX, tipY);
      ctx.quadraticCurveTo(-8, tipY * 0.35, -6, 1);
      ctx.closePath();
      ctx.fillStyle = isDark ? '#98a6c4' : '#6c7790';
      ctx.fill();
      // 身体与修长颈部
      ctx.beginPath();
      ctx.moveTo(-14, 1);
      ctx.quadraticCurveTo(-2, -3.5, 11, -1.5);
      ctx.lineTo(17, -2.5);
      ctx.lineTo(19, -1.4);
      ctx.lineTo(13, 0.5);
      ctx.quadraticCurveTo(0, 3.2, -14, 1);
      ctx.closePath();
      ctx.fillStyle = pal.goose || (isDark ? '#b4c0d8' : '#58627a');
      ctx.fill();
      // 前翼（黄昏时染上一缕暖金轮廓光）
      var fTipX = -6 - w * 3, fTipY = -14 * w;
      ctx.beginPath();
      ctx.moveTo(4, -0.5);
      ctx.quadraticCurveTo(-1, fTipY * 0.9, fTipX, fTipY);
      ctx.quadraticCurveTo(-9, fTipY * 0.35, -7, 1.4);
      ctx.closePath();
      ctx.fillStyle = pal.goose || (isDark ? '#c2cee4' : '#616c84');
      ctx.fill();
      if (duskGlow > 0.15) {
        ctx.strokeStyle = 'rgba(255, 206, 152, ' + (0.65 * duskGlow) + ')';
        ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.moveTo(4, -0.5); ctx.quadraticCurveTo(-1, fTipY * 0.9, fTipX, fTipY); ctx.stroke();
      }
      ctx.restore();
    }

    function init(st) {
      lastState = st;
      var s = st.layout.stage;
      var pal = getPalette(st, 'autumn');
      weather = NS.art.createWeatherSystem('autumn');
      prevPhase = weather.getPhase();
      sky.init(st);
      buildScenery(st);

      mistDrops = [];
      for (var md = 0; md < 34; md++) {
        mistDrops.push({ x: rand(s.left - 30, s.right + 80), y: rand(s.top, s.bottom), len: rand(10, 18), vy: rand(340, 460), vx: rand(-60, -30), a: rand(0.14, 0.28) });
      }

      leaves = [];
      var count = st.reducedMotion ? 16 : 36;
      for (var i = 0; i < count; i++) spawnLeaf(s, true);

      settled = [];
      for (var k = 0; k < 5; k++) {
        settled.push({ tNorm: rand(0.06, 0.94), rot: rand(-0.7, 0.7), scale: rand(0.56, 0.76), kind: k % 2 === 0 ? 'ginkgo' : 'maple' });
      }

      ribbons = []; flecks = []; lanterns = []; catEmotes = [];
      lanternTimer = 3.5;
      var catAnchor = resolveCornerAnchor(st.layout, true, 96);
      cat = { x: catAnchor.x, y: s.bottom - 18, isRight: catAnchor.isRight, perk: 0, happy: 0, blink: 0, blinkTimer: rand(2.5, 5.5), earTwitch: 0, earTimer: rand(3, 7), tailPh: rand(0, TAU) };
      gust = st.reducedMotion ? 0 : 0.14;
      wind.setSustained(0);

      if (st.reducedMotion) geese = null;
      else spawnGeese(s, true);
      geeseTimer = rand(14, 21);

      motes = [];
      for (var m = 0; m < (st.reducedMotion ? 20 : 52); m++) {
        motes.push({ x: edgeX(s), y: rand(s.top, s.bottom), vx: 0, vy: 0, life: rand(0, 6), max: rand(5, 9), sz: rand(5, 13), col: Math.random() < 0.6 ? pal.moteA : pal.moteB, ph: rand(0, TAU), seed: rand(0, 99) });
      }
      bokeh = [];
      for (var bk = 0; bk < 9; bk++) {
        bokeh.push({ x: edgeX(s), y: rand(s.top, s.bottom), r: rand(18, 50), a: rand(0.055, 0.11), col: pal.bokeh[bk % pal.bokeh.length], seed: rand(0, 99) });
      }
    }

    function triggerEvent(name) {
      if (lastState && lastState.reducedMotion) return;
      var s = lastState ? lastState.layout.stage : { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 };
      if (name === 'hover') {
        if (geese) geese.boost = Math.max(geese.boost || 0, 0.6);
        else spawnLeaf(s, false, rand(s.left, s.right * 0.6), rand(s.top + 40, s.bottom * 0.6));
        return;
      }
      if (name === 'gust' || name === 'gale') {
        var isGale = name === 'gale';
        weather.forceState('gale', true);
        prevPhase = weather.getPhase();
        gust = isGale ? 0.96 : 0.88;
        wind.setSustained(isGale ? 0.95 : 0.78);
        wind.triggerSurge(isGale ? 1.25 : 1.0, s.width);
        for (var i = 0; i < (isGale ? 4 : 3); i++) {
          ribbons.push({
            x: rand(s.left + s.width * 0.15, s.left + s.width * 0.88),
            y: rand(s.top + s.height * 0.16, s.bottom - s.height * 0.18),
            len: rand(200, 340), amp: rand(16, 32), vx: rand(440, 620), a: rand(0.45, 0.74), gale: isGale
          });
        }
        for (var j = 0; j < (isGale ? 16 : 8); j++) {
          spawnLeaf(s, false, s.left - rand(10, 120), rand(s.top, s.bottom * 0.7));
        }
      } else if (name === 'mist' || name === 'autumn_mist') {
        weather.forceState('autumn_mist', true);
        prevPhase = weather.getPhase();
      } else if (name === 'clear') {
        weather.forceState('clear', true);
        prevPhase = weather.getPhase();
      }
    }

    function update(dt, st) {
      lastState = st;
      var s = st.layout.stage, comp = st.layout.composer, rm = st.reducedMotion;
      var pal = getPalette(st, 'autumn');
      var dn = getDayNight(st);
      var mul = rm ? 0.22 : 1;
      var wv = weather.update(dt, rm);
      var curPhase = weather.getPhase();

      if (!rm && curPhase === 'gale' && prevPhase !== 'gale') {
        wind.triggerSurge(1.15, s.width);
      }
      prevPhase = curPhase;

      // 由统一气象系统平滑驱动微风 / 偶发大风 / 微凉秋雾
      if (rm) {
        gust = 0; wind.setSustained(0);
      } else {
        gust = lerp(gust, wv.wind, Math.min(1, dt * 1.8));
        wind.setSustained(clamp((gust - 0.16) * 1.15, 0, 0.96));
        if (gust > 0.56) {
          if (Math.random() < dt * 2.8 && ribbons.length < 5) spawnRibbon(s, gust > 0.75);
          if (Math.random() < dt * 10 && flecks.length < 44) {
            flecks.push({ x: s.left - 10, y: rand(s.top + 30, s.bottom - 30), vx: rand(240, 440), vy: rand(-28, 36), r: rand(1.4, 3.0), rot: rand(0, TAU), col: Math.random() < 0.55 ? pal.ginkgoA : pal.mapleB, life: rand(1.4, 2.8), max: 2.8 });
          }
        }
        if (wv.precip > 0.05) {
          var mAct = Math.ceil(mistDrops.length * clamp(wv.precip * 2.5, 0.2, 1));
          for (var md = 0; md < mAct; md++) {
            var mp = mistDrops[md];
            mp.x += mp.vx * dt; mp.y += mp.vy * dt;
            if (mp.y > s.bottom + 10 || mp.x < s.left - 60) {
              mp.x = rand(s.left - 20, s.right + 100); mp.y = rand(s.top - 50, s.top - 6);
            }
          }
        }
      }
      wind.update(dt, st.time, s.width);
      sky.update(dt, st, wv.cloudCover, wv.wind);

      // 大风中停在输入框上的落叶会被风吹得滑移颤抖，并陆续卷起飞走
      if (!rm && gust > 0.50 && settled.length > 0) {
        for (var si = settled.length - 1; si >= 0; si--) {
          settled[si].tNorm += dt * gust * 0.065;
          if (settled[si].tNorm > 0.98) {
            var slid = settled.splice(si, 1)[0];
            if (comp) {
              var slx = comp.right - comp.radius;
              leaves.push({ x: slx, y: comp.top - 4, z: 1, vx: rand(140, 240), vy: rand(-70, -24), rot: slid.rot, vr: rand(2.4, 4.6), flipPh: rand(0, TAU), flipSpd: 3.6, sz: slid.scale, alpha: 0.92, kind: slid.kind });
            }
          }
        }
      }
      if (gust > 0.58 && settled.length > 0 && Math.random() < dt * 4.5) {
        var lifted = settled.shift();
        if (comp) {
          var lx = comp.left + comp.radius + lifted.tNorm * Math.max(20, comp.width - comp.radius * 2);
          leaves.push({ x: lx, y: comp.top - 4, z: 1, vx: rand(150, 260), vy: rand(-85, -30), rot: lifted.rot, vr: rand(2.4, 4.6), flipPh: rand(0, TAU), flipSpd: 3.6, sz: lifted.scale, alpha: 0.92, kind: lifted.kind });
        }
      }

      // 落叶物理（受统一风场驱动）
      for (var i = leaves.length - 1; i >= 0; i--) {
        var lf = leaves[i], wv = wind.at(lf.x, lf.y, st.time, s.width);
        lf.flipPh += dt * lf.flipSpd * (1 + gust * 1.1) * mul;
        lf.rot += (lf.vr + gust * 2.2) * dt * mul;
        lf.vx = lerp(lf.vx, wv[0] * lf.z * 0.95 + 18, dt * 2.2);
        lf.vy = lerp(lf.vy, (32 + wv[1] * 0.7) * lf.z * (1 - gust * 0.25), dt * 1.8);
        var prevY = lf.y;
        lf.x += lf.vx * dt * mul; lf.y += lf.vy * dt * mul;

        if (comp && gust < 0.45 && settled.length < 8 && prevY <= comp.top && lf.y >= comp.top &&
            lf.x > comp.left + comp.radius && lf.x < comp.right - comp.radius && Math.random() < 0.28) {
          settled.push({ tNorm: (lf.x - (comp.left + comp.radius)) / Math.max(20, comp.width - comp.radius * 2), rot: clamp(lf.rot % 1.4, -0.7, 0.7), scale: clamp(lf.sz, 0.52, 0.74), kind: lf.kind });
          leaves.splice(i, 1);
          continue;
        }
        if (lf.y > s.bottom + 36 || lf.x > s.right + 80 || lf.x < s.left - 140) leaves.splice(i, 1);
      }

      // 枝头自然脱落 + 大风卷叶补充
      if (!rm && leafPts.length && Math.random() < (0.8 + gust * 7.5) * dt) {
        var li = ((Math.random() * leafPts.length / 2) | 0) * 2;
        spawnLeaf(s, false, leafPts[li], leafPts[li + 1]);
      }
      if (leaves.length < (rm ? 16 : (34 + Math.round(gust * 24))) && Math.random() < dt * (2.5 + gust * 6)) {
        spawnLeaf(s, false);
      }

      for (var ri = ribbons.length - 1; ri >= 0; ri--) {
        ribbons[ri].x += ribbons[ri].vx * dt;
        if (ribbons[ri].x - ribbons[ri].len > s.right + 60) ribbons.splice(ri, 1);
      }
      for (var fi = flecks.length - 1; fi >= 0; fi--) {
        var flk = flecks[fi];
        flk.x += flk.vx * dt; flk.y += (flk.vy + Math.sin(st.time * 6 + fi) * 24) * dt; flk.rot += 5 * dt; flk.life -= dt;
        if (flk.life <= 0 || flk.x > s.right + 20) flecks.splice(fi, 1);
      }

      if (!rm) {
        // 秋夜 / 黄昏远空缓缓升起的淡雅暖橙孔明灯（分布在左右天空留白，不挡正中正文）
        if (dn.nightness > 0.38 || dn.duskness > 0.45) {
          lanternTimer -= dt;
          if (lanternTimer <= 0 && lanterns.length < 2) {
            var onLeftL = Math.random() < 0.5;
            var lx0 = onLeftL ? rand(s.left + 44, s.left + Math.min(220, s.width * 0.20)) : rand(s.right - Math.min(220, s.width * 0.20), s.right - 44);
            lanterns.push({ x: lx0, y: s.bottom - rand(40, 120), vx: rand(-6, 6), vy: rand(-20, -13), sc: rand(0.75, 1.05), ph: rand(0, TAU), glow: 0 });
            lanternTimer = rand(8, 14);
          }
        }
        for (var lni = lanterns.length - 1; lni >= 0; lni--) {
          var ln = lanterns[lni];
          ln.x += (ln.vx + Math.sin(st.time * 0.8 + ln.ph) * 8 + wind.state.base * 0.14) * dt;
          ln.y += ln.vy * dt;
          ln.vy = lerp(ln.vy, -16, dt * 0.6);
          if (ln.glow > 0) ln.glow = Math.max(0, ln.glow - dt * 1.2);
          if (ln.y < s.top - 48) lanterns.splice(lni, 1);
        }
        if (geese) {
          if (geese.boost > 0) geese.boost = Math.max(0, geese.boost - dt * 0.9);
          var gBoost = geese.boost || 0;
          geese.wingT += dt * (4.4 + gust * 2.4 + gBoost * 4.8);
          geese.x += geese.speed * (1 + gBoost * 0.65) * dt;
          geese.y += Math.sin(st.time * (0.45 + gust * 1.1)) * (4 + gust * 6) * dt - Math.sin(gBoost * Math.PI) * 14 * dt;
          if (gBoost > 0.15 && Math.random() < dt * 12 && motes.length < 80) {
            motes.push({ x: geese.x - 14, y: geese.y + rand(-6, 6), vx: -28, vy: rand(-10, 10), life: 0, max: 0.9, sz: rand(5, 8.5), col: pal.moteA, ph: rand(0, TAU), seed: rand(0, 99) });
          }
          if (geese.x > s.right + 140) geese = null;
        } else if (dn.nightness < 0.72) {
          geeseTimer -= dt;
          if (geeseTimer <= 0) { spawnGeese(s, false); geeseTimer = rand(14, 22); }
        }
      }

      for (var mi = motes.length - 1; mi >= 0; mi--) {
        var mt = motes[mi], mw = wind.at(mt.x, mt.y, st.time, s.width);
        mt.x += (mw[0] * 0.4 + wind.noise2(st.time * 0.35 + mt.seed, 0) * 18) * dt * mul;
        mt.y += (mw[1] * 0.35 + wind.noise2(st.time * 0.35 + mt.seed, 5) * 14 - 3) * dt * mul;
        mt.life += dt;
        if (mt.life > mt.max || mt.x > s.right + 24) {
          motes[mi] = { x: edgeX(s), y: rand(s.top, s.bottom), vx: 0, vy: 0, life: 0, max: rand(5, 9), sz: rand(5, 13), col: Math.random() < 0.6 ? pal.moteA : pal.moteB, ph: rand(0, TAU), seed: rand(0, 99) };
        }
      }
      for (var bi = 0; bi < bokeh.length; bi++) {
        bokeh[bi].x += (wind.state.base * 0.14 + gust * 20) * dt * mul;
        if (bokeh[bi].x > s.right + 60) bokeh[bi].x = s.left - 60;
      }
      if (cat && !rm) {
        if (cat.perk > 0) cat.perk = Math.max(0, cat.perk - dt * 1.4);
        if (cat.happy > 0) cat.happy = Math.max(0, cat.happy - dt);
        // 静思感应：用户超过 20 秒未操作时小橘猫安静闭眼打盹并偶尔冒出小 z
        cat.sleeping = (st.idleSeconds || 0) > 20 && cat.happy <= 0 && cat.perk <= 0;
        if (cat.sleeping && Math.random() < dt * 0.45 && catEmotes.length < 3) {
          catEmotes.push({ text: 'z', x: cat.x + 12, y: cat.y - 24, vy: -14, life: 1.8, max: 1.8 });
        }
        cat.blinkTimer -= dt;
        if (cat.blinkTimer <= 0) { cat.blink = 1.0; cat.blinkTimer = rand(2.8, 6.0); }
        if (cat.blink > 0) cat.blink = Math.max(0, cat.blink - dt * 6.5);
        cat.earTimer -= dt;
        if (cat.earTimer <= 0) { cat.earTwitch = 1.0; cat.earTimer = rand(3.5, 7.5); }
        if (cat.earTwitch > 0) cat.earTwitch = Math.max(0, cat.earTwitch - dt * 5.0);
        cat.tailPh += dt * (cat.sleeping ? 0.8 : (2.2 + cat.perk * 5.2 + (st.activity || 0) * 1.8));
      }
      for (var ce = catEmotes.length - 1; ce >= 0; ce--) {
        catEmotes[ce].y += catEmotes[ce].vy * dt; catEmotes[ce].life -= dt;
        if (catEmotes[ce].life <= 0) catEmotes.splice(ce, 1);
      }
    }

    function renderBack(ctx, st) {
      var pal = getPalette(st, 'autumn');
      var isDark = st.theme === 'dark';
      var s = st.layout.stage, comp = st.layout.composer;
      var dn = getDayNight(st);
      var wv = weather.values;
      leafPts.length = 0;

      sky.render(ctx, st, wv);
      drawHorizonVista(ctx, st, 'autumn', isDark, dn);
      drawAmbientWash(ctx, st, pal, isDark, wv.storm);
      // 秋日黄昏专属唯美天象：琥珀橘 × 蔷薇粉水彩火烧云晚霞带
      var duskCloudVis = clamp(dn.duskness * 1.15 + dn.dawnness * 0.65, 0, 1) * (1 - wv.storm * 0.6);
      if (duskCloudVis > 0.06) {
        ctx.save();
        var dcBands = [
          { y: s.top + s.height * 0.08, h: 36, col: '255,164,118', spd: 12, ph: 0.4 },
          { y: s.top + s.height * 0.14, h: 28, col: '248,144,158', spd: 9, ph: 2.1 },
          { y: s.top + s.height * 0.19, h: 22, col: '255,204,136', spd: 14, ph: 3.8 }
        ];
        for (var dc = 0; dc < dcBands.length; dc++) {
          var dcb = dcBands[dc];
          var drift = st.reducedMotion ? 0 : Math.sin(st.time * 0.15 + dcb.ph) * 28;
          var cxD = s.left + s.width * (0.28 + dc * 0.22) + drift;
          var rxD = Math.min(s.width * 0.34, 380);
          ctx.save();
          ctx.translate(cxD, dcb.y);
          ctx.scale(1, dcb.h / rxD);
          var dcg = ctx.createRadialGradient(0, 0, rxD * 0.1, 0, 0, rxD);
          var da = duskCloudVis * (isDark ? 0.24 : 0.26);
          dcg.addColorStop(0, 'rgba(' + dcb.col + ',' + da + ')');
          dcg.addColorStop(0.55, 'rgba(' + dcb.col + ',' + (da * 0.45) + ')');
          dcg.addColorStop(1, 'rgba(' + dcb.col + ',0)');
          ctx.fillStyle = dcg;
          ctx.beginPath(); ctx.arc(0, 0, rxD, 0, TAU); ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
      drawSunbeams(ctx, st, pal.ray, isDark, wind.noise2, 0.9 * dn.sunAlpha * (1 - wv.cloudCover * 0.78));
      drawKomorebi(ctx, st, pal.ray, isDark, dn.sunAlpha * (1 - wv.cloudCover * 0.8));
      drawBokehOrbs(ctx, st, bokeh, isDark);

      // 阵风/大风风痕丝带
      if (ribbons.length) {
        ctx.save(); ctx.lineCap = 'round';
        var ba = ctx.globalAlpha;
        for (var r = 0; r < ribbons.length; r++) {
          var rb = ribbons[r];
          ctx.strokeStyle = rb.gale ? pal.galeRibbon : pal.windRibbon;
          ctx.lineWidth = rb.gale ? 2.0 : 1.5;
          ctx.globalAlpha = ba * rb.a * clamp(gust + 0.25, 0.2, 1);
          ctx.beginPath(); ctx.moveTo(rb.x - rb.len, rb.y);
          ctx.bezierCurveTo(rb.x - rb.len * 0.66, rb.y - rb.amp, rb.x - rb.len * 0.32, rb.y + rb.amp, rb.x, rb.y - rb.amp * 0.35);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 孔明灯、大雁、秋枝、芒草与小橘猫（装饰模式）
      if (st.showDecor) {
      // 秋夜远空暖橙孔明灯（柔和光晕 + 底部暖烛火）
      if (lanterns.length) {
        ctx.save();
        for (var lni2 = 0; lni2 < lanterns.length; lni2++) {
          var ln2 = lanterns[lni2];
          var swayL = Math.sin(st.time * 1.2 + ln2.ph) * 0.06;
          var gl = 1 + ln2.glow * 0.65;
          var lh = st.bank.getGlow('255,198,120');
          if (lh) {
            ctx.save(); ctx.globalAlpha *= (isDark ? 0.42 : 0.28) * gl;
            var hr = 36 * ln2.sc * gl;
            ctx.drawImage(lh.canvas, ln2.x - hr, ln2.y - hr, hr * 2, hr * 2);
            ctx.restore();
          }
          ctx.save();
          ctx.translate(ln2.x, ln2.y);
          ctx.rotate(swayL);
          ctx.scale(ln2.sc, ln2.sc);
          var lgL = ctx.createLinearGradient(0, -14, 0, 12);
          lgL.addColorStop(0, '#ffba7a');
          lgL.addColorStop(0.55, '#ffd898');
          lgL.addColorStop(1, '#fff6d4');
          ctx.fillStyle = lgL;
          ctx.beginPath();
          ctx.moveTo(-7, 10);
          ctx.quadraticCurveTo(-11, -2, -8, -12);
          ctx.quadraticCurveTo(0, -16, 8, -12);
          ctx.quadraticCurveTo(11, -2, 7, 10);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(214,126,64,0.45)'; ctx.lineWidth = 0.75; ctx.stroke();
          ctx.fillStyle = '#fff9e6';
          ctx.beginPath(); ctx.arc(0, 7.5, 2.6 + ln2.glow * 1.2, 0, TAU); ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 高空人字形南飞大雁（平滑连续展翅与滑翔；大风中逆风起伏振翅）
      if (geese) {
        ctx.save();
        ctx.globalAlpha *= (isDark ? 0.86 : 0.80);
        for (var b = 0; b < geese.birds.length; b++) {
          var off = geese.birds[b];
          var ph = geese.wingT + b * 0.75;
          var sc = b === 0 ? 0.92 : (0.76 + (b % 2) * 0.08);
          var headwindBob = Math.sin(ph) * (2.2 + gust * 3.0);
          drawAnimeGoose(ctx, pal, geese.x + off[0], geese.y + off[1] + headwindBob, sc, ph, isDark, Math.max(dn.duskness, (geese.boost || 0) * 0.85));
        }
        ctx.restore();
      }

      // 骨骼秋枫银杏枝 + 暖金秋叶云底衬（顶部树枝开关 st.showTrees）
      if (st.showTrees) {
      drawCanopyWash(ctx, st, isDark, '252,186,118', '246,152,112', 0.95);
      renderSkeletalTrees(ctx, trees, wind, st, pal, isDark, drawList);
      for (var di = 0; di < drawList.length; di++) {
        var d = drawList[di], it = d.it;
        var fl = st.reducedMotion ? 0 : (Math.sin(st.time * it.sp + it.ph) * 0.22 + (d.wx - wind.state.base) * 0.005);
        var lx = d.x + Math.cos(d.ang + it.side * it.off) * 5, ly = d.y + Math.sin(d.ang + it.side * it.off) * 5;
        drawSprite(ctx, st.bank.get(it.kind), lx, ly, it.sc, it.sc * (0.78 + 0.22 * Math.cos(st.time * it.sp + it.ph)), d.ang + fl, 0.9);
        leafPts.push(lx, ly);
      }
      }

      // 底角摇曳秋日芒草
      ctx.save(); ctx.lineCap = 'round';
      ctx.globalAlpha *= (isDark ? 0.76 : 0.74);
      for (var ri = 0; ri < reeds.length; ri++) {
        var rd = reeds[ri];
        var wx = st.reducedMotion ? wind.state.base : wind.at(rd.x, s.bottom - rd.h * 0.5, st.time, s.width)[0];
        var bend = rd.lean + (wx - wind.state.base * 0.4) * 0.0046 + (st.reducedMotion ? 0 : Math.sin(st.time * 2.1 + rd.ph) * 0.05);
        var tx = rd.x + Math.sin(bend) * rd.h, ty = s.bottom - Math.cos(bend) * rd.h;
        var cx = rd.x + Math.sin(bend * 0.45) * rd.h * 0.5, cy = s.bottom - rd.h * 0.55;
        ctx.strokeStyle = pal.reedA; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(rd.x, s.bottom + 2); ctx.quadraticCurveTo(cx, cy, tx, ty); ctx.stroke();
        if (rd.plume) {
          // 蓬松多层羽状秋日芒草穗
          ctx.save(); ctx.translate(tx, ty); ctx.rotate(bend * 0.88);
          ctx.fillStyle = pal.reedB;
          ctx.beginPath(); ctx.ellipse(0, -10, 4.4, 13.5, 0, 0, TAU); ctx.fill();
          ctx.globalAlpha *= 0.72;
          ctx.beginPath(); ctx.ellipse(-2.8, -8, 2.8, 9.5, -0.22, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.ellipse(2.8, -11, 2.6, 9.0, 0.20, 0, TAU); ctx.fill();
          ctx.fillStyle = isDark ? 'rgba(255,244,218,0.55)' : 'rgba(255,250,236,0.72)';
          ctx.beginPath(); ctx.ellipse(0, -14, 2.2, 6.5, 0, 0, TAU); ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();

      // 芒草丛中灵动水彩小橘猫（蓬松颊毛 + 虎斑纹 + 奶油嘴套胡须 + 搭边小肉爪 + 眨眼/眯眼笑 + 抖耳 + 柔波摇尾）
      if (cat) {
        var dirC = cat.isRight ? -1 : 1;
        var tailSway1 = st.reducedMotion ? 0 : Math.sin(cat.tailPh) * 8;
        var tailSway2 = st.reducedMotion ? 0 : Math.sin(cat.tailPh - 1.1) * 11;
        var earPerk = cat.perk * 2.8;
        var earTw = Math.sin(cat.earTwitch * Math.PI) * 0.24;
        var breathC = st.reducedMotion ? 0 : Math.sin(st.time * 2.1) * 1.0;
        var headTilt = st.reducedMotion ? 0 : (Math.sin(st.time * 0.9) * 0.06 + (cat.perk > 0.1 ? -dirC * 0.08 * cat.perk : 0));
        ctx.save();
        ctx.translate(cat.x, cat.y + breathC);
        // 1) 柔和 S 形摇摆虎斑橘尾（奶油白尾尖）
        var tx0 = -dirC * 14, ty0 = 10;
        var tcx = -dirC * 28, tcy = -2 + tailSway1;
        var tex = -dirC * 24 + tailSway2 * 0.4, tey = -22 + tailSway2 * 0.65;
        ctx.strokeStyle = isDark ? '#d98a4a' : '#df8d48'; ctx.lineWidth = 5.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx0, ty0); ctx.quadraticCurveTo(tcx, tcy, tex, tey); ctx.stroke();
        ctx.strokeStyle = '#fff3e2'; ctx.lineWidth = 4.2;
        ctx.beginPath(); ctx.moveTo(lerp(tcx, tex, 0.72), lerp(tcy, tey, 0.72)); ctx.lineTo(tex, tey); ctx.stroke();
        // 2) 圆润暖橘身躯 + 奶油白胸毛
        var bodyG = ctx.createRadialGradient(-2, 4, 2, 0, 10, 22);
        bodyG.addColorStop(0, '#fbd09c'); bodyG.addColorStop(0.65, isDark ? '#e8a264' : '#f2aa64'); bodyG.addColorStop(1, '#cf7d40');
        ctx.fillStyle = bodyG;
        ctx.strokeStyle = 'rgba(136,78,38,0.45)'; ctx.lineWidth = 0.85;
        ctx.beginPath(); ctx.ellipse(0, 12, 18.5, 14, 0, Math.PI, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff5e8';
        ctx.beginPath(); ctx.ellipse(0, 12, 9.5, 8.5, 0, Math.PI, TAU); ctx.fill();
        // 3) 微微歪头、带蓬松颊毛的二次元小猫头
        ctx.save();
        ctx.translate(0, -4 - earPerk * 0.5);
        ctx.rotate(headTilt);
        // 左右可微抖的尖尖小猫耳
        for (var es = -1; es <= 1; es += 2) {
          ctx.save();
          ctx.translate(es * 8.5, -8.5);
          ctx.rotate(es === 1 ? earTw : 0);
          ctx.fillStyle = isDark ? '#e8a264' : '#f2aa64';
          ctx.strokeStyle = 'rgba(136,78,38,0.45)'; ctx.lineWidth = 0.85;
          ctx.beginPath(); ctx.moveTo(-es * 5, 1); ctx.quadraticCurveTo(es * 2, -13 - earPerk, es * 5.5, -13 - earPerk); ctx.quadraticCurveTo(es * 6, -3, es * 3, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#f9c4cc';
          ctx.beginPath(); ctx.moveTo(-es * 2.5, 0); ctx.lineTo(es * 3.8, -9.5 - earPerk * 0.7); ctx.lineTo(es * 2.2, 2); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        // 蓬松圆润小猫脸（含左右颊毛尖）
        var hG = ctx.createRadialGradient(-3, -5, 2, 0, 0, 16);
        hG.addColorStop(0, '#fde0b6'); hG.addColorStop(0.65, isDark ? '#eba86c' : '#f5b16d'); hG.addColorStop(1, '#d68546');
        ctx.fillStyle = hG;
        ctx.strokeStyle = 'rgba(136,78,38,0.45)'; ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(0, -13);
        ctx.bezierCurveTo(11, -13, 15.5, -5, 14.5, 2);
        ctx.lineTo(16.2, 3.8); ctx.lineTo(13.5, 5.5);
        ctx.bezierCurveTo(10, 11.5, -10, 11.5, -13.5, 5.5);
        ctx.lineTo(-16.2, 3.8); ctx.lineTo(-14.5, 2);
        ctx.bezierCurveTo(-15.5, -5, -11, -13, 0, -13);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        // 奶油白小嘴套 + 额头精致虎斑 M 纹
        ctx.fillStyle = '#fff6ea';
        ctx.beginPath(); ctx.ellipse(0, 4.8, 7.6, 5.2, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(176,94,38,0.58)'; ctx.lineWidth = 1.25; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -11.8); ctx.lineTo(0, -7.8);
        ctx.moveTo(-3.8, -11.2); ctx.lineTo(-2.6, -8.0);
        ctx.moveTo(3.8, -11.2); ctx.lineTo(2.6, -8.0);
        ctx.stroke();
        // 灵动双眼（开心笑眼 ^ ^ / 眨眼 — — / 琥珀亮眼追落叶）
        var lookX = st.reducedMotion ? 0 : Math.sin(st.time * 0.9) * 1.4;
        var lookY = st.reducedMotion ? 0 : Math.cos(st.time * 0.7) * 0.6;
        if (cat.happy > 0.05) {
          ctx.strokeStyle = '#483022'; ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(-5.2, 0.2, 2.8, Math.PI * 1.15, Math.PI * 1.85);
          ctx.moveTo(2.6, -0.8);
          ctx.arc(5.2, 0.2, 2.8, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        } else if (cat.sleeping) {
          ctx.strokeStyle = '#483022'; ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(-5.2, -1.2, 2.5, Math.PI * 0.15, Math.PI * 0.85);
          ctx.moveTo(7.4, -0.2);
          ctx.arc(5.2, -1.2, 2.5, Math.PI * 0.15, Math.PI * 0.85);
          ctx.stroke();
        } else if (cat.blink > 0.35) {
          ctx.strokeStyle = '#483022'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(-7.6, -0.5); ctx.lineTo(-2.8, -0.5); ctx.moveTo(2.8, -0.5); ctx.lineTo(7.6, -0.5); ctx.stroke();
        } else {
          ctx.fillStyle = '#4a3220';
          ctx.beginPath(); ctx.arc(-5.2 + lookX, -0.6 + lookY, 2.35, 0, TAU); ctx.arc(5.2 + lookX, -0.6 + lookY, 2.35, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(-5.9 + lookX, -1.5 + lookY, 0.9, 0, TAU); ctx.arc(4.5 + lookX, -1.5 + lookY, 0.9, 0, TAU); ctx.fill();
        }
        // 小粉鼻 + 甜美小猫嘴 ω + 细柔胡须 + 暖粉腮红
        ctx.fillStyle = '#f28fa2'; ctx.beginPath(); ctx.moveTo(-1.8, 2.4); ctx.lineTo(1.8, 2.4); ctx.lineTo(0, 4.2); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#6c4836'; ctx.lineWidth = 0.95;
        ctx.beginPath(); ctx.moveTo(-3.2, 5.2); ctx.quadraticCurveTo(-1.6, 6.8, 0, 5.0); ctx.quadraticCurveTo(1.6, 6.8, 3.2, 5.2); ctx.stroke();
        ctx.fillStyle = 'rgba(255,158,176,0.45)';
        ctx.beginPath(); ctx.ellipse(-8.6, 3.0, 2.4, 1.3, 0, 0, TAU); ctx.ellipse(8.6, 3.0, 2.4, 1.3, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(130,86,58,0.45)'; ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-10, 2.8); ctx.lineTo(-17, 1.8); ctx.moveTo(-10, 4.8); ctx.lineTo(-16.5, 5.6);
        ctx.moveTo(10, 2.8); ctx.lineTo(17, 1.8); ctx.moveTo(10, 4.8); ctx.lineTo(16.5, 5.6);
        ctx.stroke();
        ctx.restore();
        // 4) 搭在底边的小奶油肉爪
        ctx.fillStyle = '#fff5e8'; ctx.strokeStyle = 'rgba(136,78,38,0.4)'; ctx.lineWidth = 0.75;
        ctx.beginPath(); ctx.ellipse(-7.5, 13.5, 4.2, 3.0, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(7.5, 13.5, 4.2, 3.0, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.restore();
        if (catEmotes.length) {
          ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          for (var ce2 = 0; ce2 < catEmotes.length; ce2++) {
            var cem = catEmotes[ce2];
            ctx.globalAlpha = Math.sin((cem.life / cem.max) * Math.PI) * 0.9;
            ctx.font = '600 14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
            ctx.fillStyle = isDark ? '#ffe4b4' : '#d68242';
            if (typeof ctx.fillText === 'function') ctx.fillText(cem.text, cem.x, cem.y);
          }
          ctx.restore();
        }
      }
      }

      // 秋季专属输入框微饰边：暖金落日顶边轮廓光 + 停叶接触软影
      if (comp) {
        var auPulse = 0.84 + 0.16 * Math.sin(st.time * 1.1);
        ctx.save();
        var auGlow = ctx.createLinearGradient(0, comp.top - 11, 0, comp.top + 8);
        auGlow.addColorStop(0, 'rgba(255,196,126,0)');
        auGlow.addColorStop(0.55, 'rgba(252,186,112,' + ((isDark ? 0.14 : 0.16) * auPulse) + ')');
        auGlow.addColorStop(1, 'rgba(255,196,126,0)');
        ctx.fillStyle = auGlow;
        ctx.fillRect(comp.left + 8, comp.top - 11, Math.max(20, comp.width - 16), 19);
        ctx.restore();
        if (st.showDecor) {
          drawSprite(ctx, st.bank.get('ginkgo'), comp.left + 8, comp.top - 2, 0.44, 0.44, -0.45, 0.82);
          drawSprite(ctx, st.bank.get('maple'), comp.right - 8, comp.top - 2, 0.44, 0.44, 0.42, 0.84);
        }

        for (var k = 0; k < settled.length; k++) {
          var sl = settled[k];
          var sx = comp.left + comp.radius + sl.tNorm * Math.max(20, comp.width - comp.radius * 2);
          var shiver = st.reducedMotion ? 0 : Math.sin(st.time * (3 + gust * 12) + k) * (0.03 + gust * 0.16);
          ctx.save();
          ctx.fillStyle = isDark ? 'rgba(0,0,0,0.24)' : 'rgba(62,42,24,0.10)';
          ctx.beginPath(); ctx.ellipse(sx, comp.top + 0.8, 9 * sl.scale, 2.2 * sl.scale, 0, 0, TAU); ctx.fill();
          ctx.restore();
          drawSprite(ctx, st.bank.get(sl.kind), sx, comp.top - 2, sl.scale, sl.scale * 0.72, sl.rot + shiver, 0.88);
        }
      }
    }

    function renderFront(ctx, st) {
      var isDark = st.theme === 'dark';
      // 3D 翻滚景深秋叶
      for (var i = 0; i < leaves.length; i++) {
        var lf = leaves[i];
        var far = lf.z < 0.65, near = lf.z > 1.15;
        var sp = (far || near) ? st.bank.getSoft(lf.kind) : st.bank.get(lf.kind);
        var fx = 0.36 + 0.64 * Math.abs(Math.cos(lf.flipPh));
        var fy = 0.62 + 0.38 * Math.abs(Math.sin(lf.flipPh * 0.75));
        var sc = lf.sz * lf.z * (near ? 1.24 : 1);
        drawSprite(ctx, sp, lf.x, lf.y, sc * fx, sc * fy, lf.rot, lf.alpha * (far ? 0.56 : near ? 0.78 : 0.94));
      }
      // 大风卷起的金色碎叶屑
      if (flecks.length) {
        ctx.save(); var ba = ctx.globalAlpha;
        for (var fi = 0; fi < flecks.length; fi++) {
          var fk = flecks[fi];
          ctx.globalAlpha = ba * clamp(fk.life / fk.max, 0, 1) * 0.8;
          ctx.fillStyle = fk.col;
          ctx.save(); ctx.translate(fk.x, fk.y); ctx.rotate(fk.rot);
          ctx.fillRect(-fk.r, -fk.r * 0.55, fk.r * 2, fk.r * 1.1);
          ctx.restore();
        }
        ctx.restore();
      }
      // 秋雾微雨细丝
      if (weather.values.precip > 0.05) {
        var mAct = Math.ceil(mistDrops.length * clamp(weather.values.precip * 2.5, 0.2, 1));
        ctx.save(); ctx.lineCap = 'round';
        ctx.strokeStyle = isDark ? 'rgba(184, 200, 222, 0.34)' : 'rgba(148, 166, 188, 0.28)';
        ctx.lineWidth = 0.95;
        var baM = ctx.globalAlpha;
        for (var md = 0; md < mAct; md++) {
          var mp = mistDrops[md];
          ctx.globalAlpha = baM * mp.a * clamp(weather.values.precip * 2.8, 0, 1);
          ctx.beginPath(); ctx.moveTo(mp.x, mp.y); ctx.lineTo(mp.x + mp.vx * 0.036, mp.y + mp.len); ctx.stroke();
        }
        ctx.restore();
      }
      // 金色秋日光尘粒子
      drawMoteParticles(ctx, st, motes, isDark, 1);
    }

    function onTyping(xNorm) {
      if (!lastState || lastState.reducedMotion) return;
      var comp = lastState.layout.composer;
      if (!comp) return;
      var pal = getPalette(lastState, 'autumn');
      var tx = comp.left + comp.radius + clamp(xNorm, 0.06, 0.94) * Math.max(20, comp.width - comp.radius * 2);
      for (var i = 0; i < 4 && flecks.length < 56; i++) {
        flecks.push({ x: tx + rand(-14, 14), y: comp.top - 2, vx: rand(-46, 66), vy: rand(-78, -28), r: rand(1.4, 2.8), rot: rand(0, TAU), col: i % 2 ? pal.ginkgoA : pal.mapleB, life: rand(0.6, 1.2), max: 1.2 });
      }
    }

    function onSend() {
      if (!lastState || lastState.reducedMotion) return;
      var comp = lastState.layout.composer;
      var s = lastState.layout.stage;
      wind.triggerSurge(0.65, s.width);
      if (comp && settled.length > 0) {
        var take = Math.min(3, settled.length);
        for (var i = 0; i < take; i++) {
          var lifted = settled.shift();
          var lx = comp.left + comp.radius + lifted.tNorm * Math.max(20, comp.width - comp.radius * 2);
          leaves.push({ x: lx, y: comp.top - 4, z: 1, vx: rand(110, 210), vy: rand(-88, -36), rot: lifted.rot, vr: rand(2.2, 4.2), flipPh: rand(0, TAU), flipSpd: 3.4, sz: lifted.scale, alpha: 0.92, kind: lifted.kind });
        }
      }
    }

    function onClick(x, y) {
      if (!lastState || lastState.reducedMotion) return false;
      if (sky.onClick(x, y, lastState)) return true;
      var s = lastState.layout.stage;
      var pal = getPalette(lastState, 'autumn');
      if (!lastState.showDecor) {
        if ((gust > 0.45 || weather.getPhase() === 'gale') && y < s.top + s.height * 0.48) {
          wind.triggerSurge(0.95, s.width);
          ribbons.push({ x: x + 120, y: y, len: rand(200, 300), amp: rand(18, 30), vx: rand(460, 620), a: 0.62, gale: true });
          for (var gl0 = 0; gl0 < 7; gl0++) spawnLeaf(s, false, x + rand(-48, 48), y + rand(-24, 24));
          for (var gf0 = 0; gf0 < 8 && flecks.length < 56; gf0++) {
            flecks.push({ x: x + rand(-24, 24), y: y + rand(-18, 18), vx: rand(120, 260), vy: rand(-45, 45), r: rand(1.5, 2.8), rot: rand(0, TAU), col: gf0 % 2 ? pal.ginkgoA : pal.mapleB, life: rand(0.9, 1.6), max: 1.6 });
          }
          if (typeof lastState.onChime === 'function') lastState.onChime();
          return true;
        }
        return false;
      }
      // 0.5) 点击秋夜孔明灯：暖光亮起加速上浮并洒下金色微星
      for (var lni3 = 0; lni3 < lanterns.length; lni3++) {
        var ln3 = lanterns[lni3];
        if (Math.hypot(x - ln3.x, y - ln3.y) <= 36) {
          ln3.glow = 1.0;
          ln3.vy = -44;
          for (var lm = 0; lm < 5 && motes.length < 80; lm++) {
            motes.push({ x: ln3.x + rand(-10, 10), y: ln3.y + rand(-6, 12), vx: rand(-22, 22), vy: rand(-34, -8), life: 0, max: 1.5, sz: rand(5, 8.5), col: '255,220,148', ph: rand(0, TAU), seed: rand(0, 99) });
          }
          if (typeof lastState.onChime === 'function') lastState.onChime();
          return true;
        }
      }
      // 1) 点击高空南飞大雁：雁群振翅提速并泛起淡雅暖金风痕微光
      if (geese) {
        for (var gb = 0; gb < geese.birds.length; gb++) {
          var bo = geese.birds[gb];
          if (Math.hypot(x - (geese.x + bo[0]), y - (geese.y + bo[1])) <= 46) {
            geese.boost = 1.0;
            for (var gm = 0; gm < 6 && motes.length < 80; gm++) {
              motes.push({ x: geese.x + rand(-24, 8), y: geese.y + rand(-12, 12), vx: -rand(24, 58), vy: rand(-18, 18), life: 0, max: rand(0.9, 1.5), sz: rand(5, 8.5), col: pal.moteA, ph: rand(0, TAU), seed: rand(0, 99) });
            }
            if (typeof lastState.onChime === 'function') lastState.onChime();
            return true;
          }
        }
      }
      // 2) 点击左上/右上枫杏枝（仅开启顶枝时）
      if (lastState.showTrees && ((x < s.left + 260 && y < s.top + 220) || (x > s.right - 260 && y < s.top + 220))) {
        wind.triggerSurge(0.72, s.width);
        for (var i = 0; i < 10; i++) {
          spawnLeaf(s, false, x + rand(-46, 46), y + rand(-20, 32));
        }
        for (var f = 0; f < 6 && flecks.length < 56; f++) {
          flecks.push({ x: x + rand(-24, 24), y: y + rand(-12, 24), vx: rand(40, 140), vy: rand(-20, 40), r: rand(1.5, 2.8), rot: rand(0, TAU), col: f % 2 ? pal.ginkgoA : pal.mapleB, life: rand(0.9, 1.6), max: 1.6 });
        }
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      // 2.5) 点击芒草丛小橘猫：竖耳朵开心眯眼笑 ^ ^、翘尾巴并冒出音符 ♪
      if (cat && Math.hypot(x - cat.x, y - (cat.y - 6)) <= 40) {
        cat.perk = 1.0;
        cat.happy = 2.2;
        if (catEmotes.length < 4) catEmotes.push({ text: Math.random() < 0.5 ? '♪' : '♥', x: cat.x, y: cat.y - 34, vy: -22, life: 1.7, max: 1.7 });
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      // 3) 点击底角秋日芒草：吹散一团轻盈白色芒草绒毛随风飘远
      if (y > s.bottom - 125 && (x < s.left + 250 || x > s.right - 250)) {
        wind.triggerSurge(0.55, s.width);
        for (var m = 0; m < 10 && motes.length < 80; m++) {
          motes.push({ x: x + rand(-28, 28), y: y + rand(-18, 12), vx: rand(30, 95), vy: rand(-62, -18), life: 0, max: rand(2.2, 4.0), sz: rand(5, 9), col: '255,250,236', ph: rand(0, TAU), seed: rand(0, 99) });
        }
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      // 4) 秋日大风时点击高空空白处：唤起一阵局部旋风卷起红叶碎屑
      if ((gust > 0.45 || weather.getPhase() === 'gale') && y < s.top + s.height * 0.48) {
        wind.triggerSurge(0.95, s.width);
        ribbons.push({ x: x + 120, y: y, len: rand(200, 300), amp: rand(18, 30), vx: rand(460, 620), a: 0.62, gale: true });
        for (var gl = 0; gl < 7; gl++) {
          spawnLeaf(s, false, x + rand(-48, 48), y + rand(-24, 24));
        }
        for (var gf = 0; gf < 8 && flecks.length < 56; gf++) {
          flecks.push({ x: x + rand(-24, 24), y: y + rand(-18, 18), vx: rand(120, 260), vy: rand(-45, 45), r: rand(1.5, 2.8), rot: rand(0, TAU), col: gf % 2 ? pal.ginkgoA : pal.mapleB, life: rand(0.9, 1.6), max: 1.6 });
        }
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      return false;
    }

    function onEdgeBrush(x, y, vx, vy) {
      if (!lastState || lastState.reducedMotion) return false;
      var comp = lastState.layout.composer;
      if (!comp || Math.abs(y - comp.top) > 26 || x < comp.left || x > comp.right) return false;
      var pal = getPalette(lastState, 'autumn');
      var hit = false;
      var dirVx = clamp(vx * 0.28, -180, 180);
      var spanW = Math.max(20, comp.width - comp.radius * 2);
      for (var k = settled.length - 1; k >= 0; k--) {
        var lx = comp.left + comp.radius + settled[k].tNorm * spanW;
        if (Math.abs(lx - x) <= 72) {
          var lifted = settled.splice(k, 1)[0];
          leaves.push({ x: lx, y: comp.top - 4, z: 1, vx: dirVx + rand(-30, 30), vy: rand(-90, -38), rot: lifted.rot, vr: rand(-4, 4), flipPh: rand(0, TAU), flipSpd: 3.8, sz: lifted.scale, alpha: 0.92, kind: lifted.kind });
          hit = true;
        }
      }
      if (hit) {
        for (var f = 0; f < 4 && flecks.length < 56; f++) {
          flecks.push({ x: x + rand(-16, 16), y: comp.top - 3, vx: dirVx + rand(-40, 40), vy: rand(-74, -24), r: rand(1.4, 2.6), rot: rand(0, TAU), col: f % 2 ? pal.ginkgoA : pal.mapleB, life: 0.85, max: 1.0 });
        }
      }
      return hit;
    }

    function onHoldBurst(x, y) {
      if (!lastState || lastState.reducedMotion) return false;
      var s = lastState.layout.stage;
      var pal = getPalette(lastState, 'autumn');
      for (var i = 0; i < 12; i++) {
        var a = (i / 12) * TAU;
        if (leaves.length < 96) {
          leaves.push({ x: x, y: y, z: rand(0.82, 1.16), vx: Math.cos(a) * rand(80, 150), vy: Math.sin(a) * rand(70, 130) - 24, rot: rand(0, TAU), vr: rand(-3.5, 3.5), flipPh: rand(0, TAU), flipSpd: 3.4, sz: rand(0.58, 0.88), alpha: 0.92, kind: i % 2 ? 'ginkgo' : 'maple' });
        }
      }
      for (var f = 0; f < 10 && flecks.length < 64; f++) {
        flecks.push({ x: x + rand(-18, 18), y: y + rand(-18, 18), vx: rand(-90, 140), vy: rand(-90, 40), r: rand(1.6, 3.0), rot: rand(0, TAU), col: f % 2 ? pal.ginkgoA : pal.mapleB, life: 1.2, max: 1.2 });
      }
      if (typeof lastState.onChime === 'function') lastState.onChime();
      return true;
    }

    function getAudioState() {
      return { rain: weather.values.precip * 0.55, wind: gust };
    }

    function resize(st) {
      buildScenery(st); sky.init(st);
      var s = st.layout.stage;
      var ca = resolveCornerAnchor(st.layout, true, 96);
      if (cat) { cat.x = ca.x; cat.y = s.bottom - 18; cat.isRight = ca.isRight; }
    }

    return {
      init: init, resize: resize, update: update, renderBack: renderBack, renderFront: renderFront,
      triggerEvent: triggerEvent, onTyping: onTyping, onSend: onSend, onClick: onClick, onEdgeBrush: onEdgeBrush, onHoldBurst: onHoldBurst, getAudioState: getAudioState,
      getDebugState: function () {
        return { weatherPhase: weather.getPhase(), gust: gust, settledLeaves: settled.length, flecks: flecks.length, geeseCount: geese ? geese.birds.length : 0, geeseX: geese ? geese.x : 0, geeseY: geese ? geese.y : 0, geeseBoost: geese ? (geese.boost || 0) : 0, lanterns: lanterns.length, catX: cat ? cat.x : 0, catY: cat ? cat.y : 0, catPerk: cat ? cat.perk : 0, ribbons: ribbons.length };
      }
    };
  }

  // =========================================================================
  //  ❄️ 冬 · Antigravity 霜雪输入框、绳索物理红围巾雪人、冰晶闪光 + 偶发暴风雪
  // =========================================================================
  function createWinterScene() {
    var wind = NS.art.createWindField({ baseMean: 10, surgeMax: 160, sustainedMax: 240 });
    var weather = NS.art.createWeatherSystem('winter');
    var sky = createSkySystem();
    var trees = [], crystals = [], dust = [], bokeh = [], stars = [], shakePuffs = [], ribbons = [], snowPile = [], breathPuffs = [], emoteBubbles = [], plumPetals = [];
    var drawList = [], scarfNodes = [], scarfShortNodes = [];
    var frostLevel = 0.55, blizzardIntensity = 0, prevPhase = 'snow';
    var shakeTimer = 7, shakeAmt = 0, happyTimer = 0, wakeTimer = 0, sleepZTimer = 1.2, snowmanSleeping = false;
    var blinkTimer = 3.5, blinkAmt = 0, breathTimer = 2.6, snowmanX = 0, lastState = null;
    var clickStreak = 0, lastClickTime = -10, spinTimer = 0, huddleAmt = 0;
    var hatStyle = 0, watchTimer = 0, waveTimer = 0, bunnyHop = 0, lateCareCooldown = 0;
    var burstStars = [], miniBall = null, ballTimer = 12;
    var prevKnotX = 0, prevKnotY = 0, hasPrevKnot = false;

    function winterItemFactory(t, depth, tip) {
      var r = Math.random();
      // 踏雪红梅：疏落有致，花朵与花苞交替点缀在冷墨梅枝间
      var kind = tip ? (r < 0.68 ? 'plum' : 'bud') : (r < 0.34 ? 'plum' : r < 0.72 ? 'bud' : 'none');
      return { t: t, side: Math.random() < 0.5 ? -1 : 1, off: rand(0.35, 1.1), kind: kind, sc: kind === 'plum' ? rand(0.62, 0.92) : rand(0.70, 1.0), ph: rand(0, TAU), sp: rand(1.2, 2.1) };
    }

    function buildScenery(st) {
      var s = st.layout.stage;
      var L = marginForBranches(st) * 0.92;
      trees = [
        buildSkeletalTree(s.left - 8, s.top - 8, 1, L, 6.0, 3, winterItemFactory),
        buildSkeletalTree(s.right + 8, s.top - 8, -1, L * 0.86, 5.4, 3, winterItemFactory)
      ];
      snowmanX = resolveCornerAnchor(st.layout, true, 82).x;
    }

    function computeSnowmanPose(st) {
      var s = st.layout.stage;
      var spinP = spinTimer > 0 ? clamp(1 - spinTimer / 1.15, 0, 1) : 0;
      var hopY = spinTimer > 0 ? -Math.sin(spinP * Math.PI) * 18 : 0;
      var spinSx = spinTimer > 0 ? (0.35 + 0.65 * Math.abs(Math.cos(spinP * TAU))) : 1;
      var happyBounce = (happyTimer > 0.05 && !st.reducedMotion) ? Math.sin(happyTimer * 8.5) * 0.035 * clamp(happyTimer, 0, 1) : 0;
      var huddleShiver = huddleAmt > 0.05 && !st.reducedMotion ? Math.sin(st.time * 28) * 0.022 * huddleAmt : 0;
      var watchLean = (!snowmanSleeping && watchTimer > 0 && !st.reducedMotion)
        ? ((snowmanX > s.left + s.width * 0.5 ? -0.055 : 0.055) * clamp(watchTimer, 0, 1))
        : 0;
      var baseSway = snowmanSleeping
        ? (0.075 + Math.sin(st.time * 0.85) * 0.014)
        : (huddleAmt * 0.08 + huddleShiver + watchLean + Math.sin(st.time * 1.2) * 0.025 + Math.sin(st.time * 36) * 0.09 * shakeAmt);
      var sway = st.reducedMotion ? (snowmanSleeping ? 0.07 : 0) : baseSway;
      var sc = 0.94;
      var scX = sc * (1 + huddleAmt * 0.035 - happyBounce) * spinSx;
      var scY = sc * (1 - huddleAmt * 0.065 + happyBounce);
      // 精灵锚点在 (48, 116.56)，围巾结在 (55.5, 73.4) -> 局部坐标 (+7.5, -43.2)
      var lx = 7.5 * scX, ly = -43.2 * scY;
      var cA = Math.cos(sway), sA = Math.sin(sway);
      var baseY = s.bottom - 2 + hopY;
      return {
        spinP: spinP, hopY: hopY, sway: sway, scX: scX, scY: scY,
        knotX: snowmanX + lx * cA - ly * sA,
        knotY: baseY + lx * sA + ly * cA
      };
    }

    function initScarf(ax, ay) {
      scarfNodes = [];
      scarfShortNodes = [];
      for (var i = 0; i < 7; i++) {
        scarfNodes.push({ x: ax + i * 3.8, y: ay + i * 5.2, px: ax + i * 3.8, py: ay + i * 5.2 });
      }
      for (var j = 0; j < 4; j++) {
        scarfShortNodes.push({ x: ax - j * 1.2, y: ay + j * 5.6, px: ax - j * 1.2, py: ay + j * 5.6 });
      }
      prevKnotX = ax; prevKnotY = ay; hasPrevKnot = true;
    }

    function spawnCrystal(s, seeded) {
      var rDepth = Math.random();
      var z = rDepth < 0.30 ? rand(0.38, 0.62) : (rDepth < 0.82 ? rand(0.68, 1.05) : rand(1.14, 1.46));
      var isFluff = Math.random() < 0.68;
      var kind = isFluff ? 'snowCrystal3' : (Math.random() < 0.55 ? 'snowCrystal1' : 'snowCrystal2');
      return {
        x: seeded ? rand(s.left - 40, s.right + 40) : rand(s.left - 160, s.right + 50),
        y: seeded ? rand(s.top - 10, s.bottom) : rand(s.top - 40, s.top - 6),
        z: z, vx: rand(-10, 14), vy: rand(16, 38) * z,
        rot: rand(0, TAU), vr: rand(-0.45, 0.45),
        swayPh: rand(0, TAU), swaySpd: rand(0.75, 1.85), swayAmp: rand(10, 26) * z,
        tumblePh: rand(0, TAU), tumbleSpd: rand(0.6, 1.6),
        sz: isFluff ? rand(0.30, 0.62) : rand(0.34, 0.64),
        alpha: rand(0.58, 0.90),
        kind: kind,
        isFluff: isFluff
      };
    }

    function init(st) {
      lastState = st;
      var s = st.layout.stage;
      var pal = getPalette(st, 'winter');
      weather = NS.art.createWeatherSystem('winter');
      prevPhase = weather.getPhase();
      sky.init(st);
      buildScenery(st);

      var nCrys = st.reducedMotion ? 18 : 48;
      var nDust = st.reducedMotion ? 32 : 112;
      crystals = [];
      for (var i = 0; i < nCrys; i++) crystals.push(spawnCrystal(s, true));

      dust = [];
      for (var d = 0; d < nDust; d++) {
        var dz = rand(0.45, 1.15);
        dust.push({
          x: rand(s.left, s.right), y: rand(s.top, s.bottom),
          z: dz, r: rand(1.4, 3.6) * dz,
          vy: rand(14, 34) * dz, vx: rand(-6, 12),
          ph: rand(0, TAU), swaySpd: rand(0.65, 1.55),
          a: rand(0.36, 0.82)
        });
      }

      bokeh = [];
      for (var b = 0; b < 10; b++) {
        bokeh.push({ x: edgeX(s), y: rand(s.top, s.bottom), r: rand(16, 42), a: rand(0.06, 0.12), col: pal.bokeh[b % pal.bokeh.length], seed: rand(0, 99) });
      }

      stars = [];
      for (var k = 0; k < 12; k++) {
        var onLeft = k < 6;
        stars.push({
          x: onLeft ? rand(s.left + 20, s.left + Math.min(260, s.width * 0.24)) : rand(s.right - Math.min(260, s.width * 0.24), s.right - 20),
          y: rand(s.top + 24, s.top + Math.min(260, s.height * 0.36)),
          r: rand(3.5, 6.8), ph: rand(0, TAU), sp: rand(0.8, 1.7)
        });
      }

      frostLevel = 0.55;
      blizzardIntensity = 0;
      wind.setSustained(0);
      shakeTimer = rand(6, 11); shakeAmt = 0; happyTimer = 0; wakeTimer = 0; sleepZTimer = 0.35; snowmanSleeping = false;
      blinkTimer = rand(2.5, 5.5); blinkAmt = 0; breathTimer = rand(2.0, 4.5);
      clickStreak = 0; lastClickTime = -10; spinTimer = 0; huddleAmt = 0;
      hatStyle = (st.calendar && st.calendar.isChristmas) ? 1 : 0;
      watchTimer = 0; waveTimer = 0; bunnyHop = 0; lateCareCooldown = 0; burstStars = []; plumPetals = []; miniBall = null; ballTimer = rand(12, 20);
      shakePuffs = []; ribbons = []; breathPuffs = []; emoteBubbles = [];
      // 初始输入框微雪堆积（借鉴 greywen/web-weather SnowPile，限高 <= 11px 绝不挡字）
      snowPile = [];
      for (var sp0 = 0; sp0 < 22; sp0++) {
        snowPile.push({ tNorm: rand(0.03, 0.97), r: rand(3.2, 6.2), life: rand(0.7, 1.0) });
      }
      var initPose = computeSnowmanPose(st);
      initScarf(initPose.knotX, initPose.knotY);
    }

    function triggerEvent(name) {
      if (lastState && lastState.reducedMotion) return;
      var s = lastState ? lastState.layout.stage : { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 };
      if (name === 'hover') {
        blinkTimer = 0.06;
        emoteBubbles.push({ text: '♥', x: snowmanX + 14, y: s.bottom - 104, vx: rand(-6, 10), vy: -22, life: 1.6, max: 1.6, sz: 13, col: '#ffb8ce' });
        return;
      }
      if (name === 'blizzard' || name === 'storm' || name === 'gust') {
        weather.forceState('blizzard', true);
        prevPhase = weather.getPhase();
        blizzardIntensity = 0.95;
        wind.setSustained(0.95);
        wind.triggerSurge(1.2, s.width);
        for (var i = 0; i < 4; i++) {
          ribbons.push({ x: rand(s.left, s.left + s.width * 0.9), y: rand(s.top + 40, s.bottom - 40), len: rand(220, 380), amp: rand(10, 22), vx: rand(480, 680), a: rand(0.34, 0.58) });
        }
      } else if (name === 'clear_frost' || name === 'aurora') {
        weather.forceState('clear_frost', true);
        prevPhase = weather.getPhase();
        blizzardIntensity = 0;
        wind.setSustained(0);
      } else if (name === 'snow' || name === 'clear') {
        weather.forceState('snow', true);
        prevPhase = weather.getPhase();
        blizzardIntensity = 0;
        wind.setSustained(0);
      }
    }

    function stepScarfChain(nodes, segLen, dt, st, ax, ay, wv, inertiaX, inertiaY, whipX, phaseOff, windScale) {
      var step = Math.min(dt, 0.033);
      var damp = Math.pow(0.90, step * 60);
      var accScale = step * step * 18;
      var windX = wv[0] * (1.25 * windScale) + blizzardIntensity * (155 * windScale);
      var liftY = -blizzardIntensity * (42 * windScale) - Math.min(34, Math.abs(wv[0]) * 0.25);
      for (var i = 1; i < nodes.length; i++) {
        var nd = nodes[i];
        var vx = (nd.x - nd.px) * damp;
        var vy = (nd.y - nd.py) * damp;
        nd.px = nd.x; nd.py = nd.y;
        var frac = i / (nodes.length - 1);
        var freq = 3.2 + blizzardIntensity * 8.5 + shakeAmt * 7.0;
        var waveAmp = (22 + blizzardIntensity * 95 + shakeAmt * 85) * frac;
        var wave = Math.sin(st.time * freq - i * 0.85 + phaseOff) * waveAmp;
        var fx = windX + whipX * frac + wave * 0.35 + inertiaX * (0.55 + 0.45 * frac);
        var fy = 138 + liftY + wave * 0.55 + inertiaY * (0.55 + 0.45 * frac);
        nd.x += vx + fx * accScale;
        nd.y += vy + fy * accScale;
      }
      for (var iter = 0; iter < 5; iter++) {
        nodes[0].x = ax; nodes[0].y = ay;
        for (var j = 1; j < nodes.length; j++) {
          var a = nodes[j - 1], b = nodes[j];
          var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
          var diff = (d - segLen) / d;
          if (j === 1) { b.x -= dx * diff; b.y -= dy * diff; }
          else { a.x += dx * diff * 0.38; a.y += dy * diff * 0.38; b.x -= dx * diff * 0.62; b.y -= dy * diff * 0.62; }
        }
      }
    }

    function updateScarf(dt, st, pose) {
      var ax = pose.knotX, ay = pose.knotY;
      if (!scarfNodes.length || !scarfShortNodes.length) initScarf(ax, ay);
      var s = st.layout.stage;
      var wv = st.reducedMotion ? [10, 0] : wind.at(ax, ay, st.time, s.width);
      // 真实联动雪人动作惯性（跳起/抖雪/转圈/点头时围巾自然甩动滞后）
      var invDt = 1 / Math.max(0.008, dt);
      var kdx = hasPrevKnot ? (ax - prevKnotX) : 0;
      var kdy = hasPrevKnot ? (ay - prevKnotY) : 0;
      prevKnotX = ax; prevKnotY = ay; hasPrevKnot = true;
      var inertiaX = st.reducedMotion ? 0 : clamp(-kdx * invDt * 2.2, -320, 320);
      var inertiaY = st.reducedMotion ? 0 : clamp(-kdy * invDt * 2.4, -320, 320);
      var spinWhip = spinTimer > 0 ? Math.cos(pose.spinP * TAU) * 300 : 0;
      var shakeWhip = shakeAmt > 0.02 ? Math.sin(st.time * 34) * shakeAmt * 260 : 0;
      var whipX = st.reducedMotion ? 0 : (spinWhip + shakeWhip);

      stepScarfChain(scarfNodes, 6.2, dt, st, ax, ay, wv, inertiaX, inertiaY, whipX, 0, 1.0);
      stepScarfChain(scarfShortNodes, 5.6, dt, st, ax - 1.5, ay + 1.5, wv, inertiaX * 0.8, inertiaY * 0.9, whipX * 0.65 - 24, 1.4, 0.52);
    }

    function update(dt, st) {
      lastState = st;
      var s = st.layout.stage, rm = st.reducedMotion;
      var mul = rm ? 0.24 : 1;
      var wv = weather.update(dt, rm);
      var curPhase = weather.getPhase();

      if (!rm && curPhase === 'blizzard' && prevPhase !== 'blizzard') {
        wind.triggerSurge(1.15, s.width);
      }
      if (!rm && prevPhase === 'blizzard' && curPhase !== 'blizzard') {
        // 暴风雪转晴仪式感：雪人立刻抖落积雪、露暖心笑眼、撒星屑雪粉
        shakeAmt = 1.0;
        happyTimer = Math.max(happyTimer, 2.8);
        waveTimer = Math.max(waveTimer, 2.2);
        shakeTimer = rand(8, 13);
        for (var cSp = 0; cSp < 14 && shakePuffs.length < 72; cSp++) {
          shakePuffs.push({ x: snowmanX + rand(-22, 22), y: s.bottom - rand(72, 102), vx: rand(-65, 65), vy: rand(-70, -18), r: rand(1.6, 3.3), life: rand(0.55, 0.95), maxLife: 0.95 });
        }
        emoteBubbles.push({ text: '♥', x: snowmanX + 14, y: s.bottom - 104, vx: rand(-6, 10), vy: -24, life: 1.9, max: 1.9, sz: 14, col: '#ffb8ce' });
      }
      prevPhase = curPhase;

      // 由统一气象系统驱动：静谧飘雪 ↔ 偶发暴风雪 ↔ 晴冷星雪（夜现极光）
      if (rm) {
        blizzardIntensity = 0; wind.setSustained(0);
      } else {
        blizzardIntensity = lerp(blizzardIntensity, wv.storm, Math.min(1, dt * 1.4));
        wind.setSustained(clamp(blizzardIntensity * 0.96, 0, 0.96));
        if (blizzardIntensity > 0.48 && Math.random() < dt * 2.8 && ribbons.length < 5) {
          ribbons.push({ x: s.left - 240, y: rand(s.top + 30, s.bottom - 30), len: rand(220, 380), amp: rand(10, 22), vx: rand(480, 680), a: rand(0.30, 0.56) });
        }
      }
      wind.update(dt, st.time, s.width);
      sky.update(dt, st, wv.cloudCover, wv.wind);

      frostLevel = Math.min(1, frostLevel + dt * (0.045 + blizzardIntensity * 0.09));
      snowmanX = resolveCornerAnchor(st.layout, true, 82).x;
      var comp = st.layout.composer;
      var dn = getDayNight(st);

      // 动态积雪微融物理（借鉴 greywen/web-weather：晴朗白昼缓慢微融，飘雪/暴风雪自动堆厚）
      var meltRate = (dn.daylight > 0.58 && blizzardIntensity < 0.12 && weather.getPhase() === 'clear_frost') ? 0.035 : 0.004;
      for (var pi = snowPile.length - 1; pi >= 0; pi--) {
        snowPile[pi].life -= dt * meltRate;
        if (snowPile[pi].life <= 0.05) snowPile.splice(pi, 1);
      }

      for (var i = 0; i < crystals.length; i++) {
        var c = crystals[i], wvC = wind.at(c.x, c.y, st.time, s.width);
        c.swayPh += c.swaySpd * (1 + blizzardIntensity * 0.8) * dt * mul;
        c.tumblePh += c.tumbleSpd * (1 + blizzardIntensity * 1.1) * dt * mul;
        c.rot += c.vr * (1 + blizzardIntensity * 1.5) * dt * mul;
        var flutterX = Math.sin(c.swayPh) * c.swayAmp * (1 - blizzardIntensity * 0.45);
        var floatMod = 1 + 0.18 * Math.cos(c.swayPh * 0.85) * (1 - blizzardIntensity * 0.6);
        c.vx = lerp(c.vx, wvC[0] * c.z * (0.62 + blizzardIntensity * 0.72) + flutterX, dt * 2.0);
        c.vy = lerp(c.vy, (21 + blizzardIntensity * 46) * c.z * floatMod, dt * 1.6);
        var prevY = c.y;
        c.x += c.vx * dt * mul; c.y += c.vy * dt * mul;
        // 雪花落在输入框上沿时形成圆润动态小雪包（就近融合避免冗余叠堆）
        if (!rm && comp && prevY <= comp.top && c.y >= comp.top) {
          var rimInset = Math.min(comp.radius, 18) * 0.45;
          var rimL = comp.left + rimInset, rimR = comp.right - rimInset;
          if (c.x > rimL && c.x < rimR && Math.random() < (0.42 + blizzardIntensity * 0.35)) {
            var tn = (c.x - rimL) / Math.max(40, rimR - rimL);
            var merged = false;
            for (var mp = 0; mp < snowPile.length; mp++) {
              if (Math.abs(snowPile[mp].tNorm - tn) < 0.025) {
                snowPile[mp].life = Math.min(1.0, snowPile[mp].life + 0.35);
                snowPile[mp].r = Math.min(7.2, snowPile[mp].r + 0.5);
                merged = true;
                break;
              }
            }
            if (!merged) {
              if (snowPile.length >= 96) snowPile.shift();
              snowPile.push({ tNorm: tn, r: rand(3.5, 6.4), life: 1.0 });
            }
            crystals[i] = spawnCrystal(s, false);
            continue;
          }
        }
        if (c.y > s.bottom + 24 || c.x > s.right + 60) crystals[i] = spawnCrystal(s, false);
      }

      var dustActive = Math.ceil(dust.length * (0.60 + 0.40 * blizzardIntensity));
      for (var d = 0; d < dustActive; d++) {
        var p = dust[d], dw = wind.at(p.x, p.y, st.time, s.width);
        p.ph += (p.swaySpd || 0.9) * dt * mul;
        var dVx = dw[0] * (p.z || 0.8) * (0.48 + blizzardIntensity * 0.92) + Math.sin(p.ph) * 11 * (p.z || 0.8);
        var dVy = p.vy * (1 + blizzardIntensity * 1.35) * (0.90 + 0.14 * Math.cos(p.ph * 0.8));
        p.vx = dVx;
        p.x += dVx * dt * mul;
        p.y += dVy * dt * mul;
        if (p.y > s.bottom + 10 || p.x > s.right + 20) {
          p.y = Math.random() < blizzardIntensity * 0.5 ? rand(s.top, s.bottom) : s.top - 10;
          p.x = Math.random() < blizzardIntensity * 0.5 ? s.left - 10 : rand(s.left - 50, s.right);
        }
      }

      for (var b = 0; b < bokeh.length; b++) {
        bokeh[b].x += (wind.state.base * 0.1 + blizzardIntensity * 30) * dt * mul;
        bokeh[b].y += 10 * dt * mul;
        if (bokeh[b].y > s.bottom + 42) { bokeh[b].y = s.top - 42; bokeh[b].x = edgeX(s); }
        if (bokeh[b].x > s.right + 42) bokeh[b].x = s.left - 42;
      }

      for (var ri = ribbons.length - 1; ri >= 0; ri--) {
        ribbons[ri].x += ribbons[ri].vx * dt;
        if (ribbons[ri].x - ribbons[ri].len > s.right + 60) ribbons.splice(ri, 1);
      }

      // 雪人昼夜作息（夜晚安睡飘 zZ、暴风雪微缩护围巾、连击 3 次开心转圈蹦跳、清晨呵气 + 绳索红围巾物理）
      snowmanSleeping = dn.nightness > 0.62 && wakeTimer <= 0 && happyTimer <= 0 && spinTimer <= 0 && blizzardIntensity < 0.55;
      var wantHuddle = (!snowmanSleeping && blizzardIntensity > 0.38 && happyTimer <= 0 && spinTimer <= 0) ? clamp((blizzardIntensity - 0.32) * 1.45, 0, 1) : 0;
      huddleAmt = lerp(huddleAmt, wantHuddle, Math.min(1, dt * 3.5));
      if (!rm) {
        wakeTimer = Math.max(0, wakeTimer - dt);
        happyTimer = Math.max(0, happyTimer - dt);
        spinTimer = Math.max(0, spinTimer - dt);
        watchTimer = Math.max(0, watchTimer - dt);
        waveTimer = Math.max(0, waveTimer - dt);
        bunnyHop = Math.max(0, bunnyHop - dt * 2.2);
        lateCareCooldown = Math.max(0, lateCareCooldown - dt);
        shakeAmt = Math.max(0, shakeAmt - dt * 2.2);
        if (snowmanSleeping) {
          sleepZTimer -= dt;
          if (sleepZTimer <= 0 && emoteBubbles.length < 6) {
            emoteBubbles.push({ text: Math.random() < 0.5 ? 'z' : 'Z', x: snowmanX + rand(12, 22), y: s.bottom - 94, vx: rand(6, 14), vy: rand(-24, -18), life: 2.2, max: 2.2, sz: Math.random() < 0.5 ? 11 : 14, col: '#dceaff' });
            sleepZTimer = rand(1.15, 1.8);
          }
        } else {
          shakeTimer -= dt;
          if (shakeTimer <= 0) {
            shakeAmt = 1.0; happyTimer = Math.max(happyTimer, 1.4); shakeTimer = rand(7, 13);
            for (var sp = 0; sp < 8; sp++) {
              shakePuffs.push({ x: snowmanX + rand(-18, 18), y: s.bottom - rand(76, 98), vx: rand(-42, 42), vy: rand(-46, -14), r: rand(1.6, 3.2), life: rand(0.5, 0.9), maxLife: 0.9 });
            }
          }
          blinkTimer -= dt;
          if (blinkTimer <= 0) { blinkAmt = 1.0; blinkTimer = rand(2.8, 6.2); }
          if (blinkAmt > 0) blinkAmt = Math.max(0, blinkAmt - dt * 6.5);
          breathTimer -= dt * (dn.dawnness > 0.35 ? 1.6 : 1.0);
          if (breathTimer <= 0 && breathPuffs.length < 6) {
            breathPuffs.push({ x: snowmanX - 5, y: s.bottom - 62, vx: rand(-8, 12), vy: rand(-16, -10), r: rand(2.5, 4.2), life: 1.4, max: 1.4 });
            breathTimer = rand(3.2, 6.0);
          }
        }
      }
      for (var bp = breathPuffs.length - 1; bp >= 0; bp--) {
        var bfP = breathPuffs[bp];
        bfP.x += (bfP.vx + wind.state.base * 0.22) * dt; bfP.y += bfP.vy * dt; bfP.r += dt * 3.8; bfP.life -= dt;
        if (bfP.life <= 0) breathPuffs.splice(bp, 1);
      }
      for (var eb = emoteBubbles.length - 1; eb >= 0; eb--) {
        var em = emoteBubbles[eb];
        em.x += (em.vx + Math.sin(st.time * 3 + eb) * 8) * dt;
        em.y += em.vy * dt;
        em.life -= dt;
        if (em.life <= 0) emoteBubbles.splice(eb, 1);
      }
      for (var q = shakePuffs.length - 1; q >= 0; q--) {
        var pf = shakePuffs[q];
        pf.vy += 60 * dt; pf.x += pf.vx * dt; pf.y += pf.vy * dt; pf.life -= dt;
        if (pf.life <= 0) shakePuffs.splice(q, 1);
      }
      for (var bs = burstStars.length - 1; bs >= 0; bs--) {
        var bsr = burstStars[bs];
        bsr.x += bsr.vx * dt; bsr.y += bsr.vy * dt; bsr.vx *= Math.pow(0.4, dt); bsr.vy *= Math.pow(0.4, dt); bsr.life -= dt;
        if (bsr.life <= 0) burstStars.splice(bs, 1);
      }
      // 点击冬梅枝飘落的红梅花瓣物理
      for (var pp = plumPetals.length - 1; pp >= 0; pp--) {
        var pl = plumPetals[pp];
        var pw = wind.at(pl.x, pl.y, st.time, s.width);
        pl.vx = lerp(pl.vx, pw[0] * 0.7 + Math.sin(pl.ph) * 18, dt * 1.8);
        pl.vy = lerp(pl.vy, 36 + blizzardIntensity * 28, dt * 1.5);
        pl.ph += dt * 3.2; pl.rot += pl.vr * dt;
        pl.x += pl.vx * dt; pl.y += pl.vy * dt;
        if (pl.y > s.bottom + 24 || pl.x > s.right + 40 || pl.x < s.left - 40) plumPetals.splice(pp, 1);
      }
      // 闲暇静雪时雪人偶尔滚出一颗小雪球推给身边的小雪兔
      if (!rm && !snowmanSleeping && blizzardIntensity < 0.35) {
        var bDirM = snowmanX > s.left + s.width * 0.5 ? -1 : 1;
        var targetBx = snowmanX + bDirM * 48;
        if (!miniBall) {
          ballTimer -= dt;
          if (ballTimer <= 0) {
            miniBall = { x: snowmanX + bDirM * 16, y: s.bottom - 9, tx: targetBx, vx: bDirM * 46, r: 4.2 };
            waveTimer = Math.max(waveTimer, 1.1);
            ballTimer = rand(15, 24);
          }
        } else {
          miniBall.x += miniBall.vx * dt;
          if ((miniBall.vx > 0 && miniBall.x >= miniBall.tx) || (miniBall.vx < 0 && miniBall.x <= miniBall.tx)) {
            bunnyHop = 1.0;
            emoteBubbles.push({ text: '♥', x: targetBx, y: s.bottom - 42, vx: rand(-6, 6), vy: -22, life: 1.6, max: 1.6, sz: 13, col: '#ffb8ce' });
            miniBall = null;
          }
        }
      } else {
        miniBall = null;
      }

      updateScarf(dt, st, computeSnowmanPose(st));
    }

    function drawComposerSnowRim(ctx, st, pal) {
      var comp = st.layout.composer;
      if (!comp) return;
      var f = frostLevel;
      var left = comp.left + Math.min(comp.radius, 18) * 0.45;
      var right = comp.right - Math.min(comp.radius, 18) * 0.45;
      var w = Math.max(40, right - left), y = comp.top;

      ctx.save();
      var glowG = ctx.createLinearGradient(0, y - 16, 0, y + 10);
      glowG.addColorStop(0, 'rgba(176,214,255,0)');
      glowG.addColorStop(0.55, 'rgba(170,210,255,' + (0.11 * f) + ')');
      glowG.addColorStop(1, 'rgba(170,210,255,0)');
      ctx.fillStyle = glowG;
      ctx.fillRect(comp.left, y - 16, comp.width, 26);

      var frostSp = st.bank.get('frostCorner');
      drawSprite(ctx, frostSp, comp.left - 2, y - 3, 0.72, 0.72, 0, 0.5 * f);
      drawSprite(ctx, frostSp, comp.right + 2, y - 3, -0.72, 0.72, 0, 0.5 * f);

      var ridgeH = 4.0 + 3.2 * f;
      ctx.beginPath(); ctx.moveTo(left, y + 1);
      var segs = 7;
      for (var i = 0; i < segs; i++) {
        var x0 = left + (w * i) / segs, x1 = left + (w * (i + 1)) / segs, xm = (x0 + x1) * 0.5;
        var hump = ridgeH * (0.62 + 0.38 * Math.sin(i * 1.9 + 0.6));
        ctx.quadraticCurveTo(xm, y - hump, x1, y + 0.5);
      }
      ctx.lineTo(right, y + 3);
      ctx.quadraticCurveTo((left + right) * 0.5, y + 5, left, y + 3); ctx.closePath();

      // 输入框雪堆底部极淡接触软影（增加真实落在输入框卡片上的立体感）
      var shG = ctx.createLinearGradient(0, y + 1, 0, y + 7);
      shG.addColorStop(0, st.theme === 'dark' ? 'rgba(0,0,0,0.22)' : 'rgba(56,78,112,0.11)');
      shG.addColorStop(1, 'rgba(56,78,112,0)');
      ctx.fillStyle = shG;
      ctx.fillRect(left, y + 1, w, 6);

      var rg = ctx.createLinearGradient(0, y - ridgeH, 0, y + 4);
      rg.addColorStop(0, pal.ridgeTop); rg.addColorStop(0.75, pal.ridgeMid); rg.addColorStop(1, pal.ridgeShadow);
      ctx.fillStyle = rg; ctx.fill();
      ctx.strokeStyle = pal.frostStroke; ctx.lineWidth = 0.8; ctx.stroke();

      // 动态实时堆积的小雪包层（严格限高 <= 11px，打字可踩散）
      if (snowPile.length) {
        ctx.fillStyle = pal.ridgeTop;
        ctx.beginPath();
        for (var pi = 0; pi < snowPile.length; pi++) {
          var pf = snowPile[pi];
          var px = left + pf.tNorm * w;
          var pr = Math.min(6.4, pf.r * pf.life);
          ctx.moveTo(px - pr, y + 1);
          ctx.arc(px, y + 1, pr, Math.PI, 0);
        }
        ctx.fill();
      }

      for (var k = 0; k < 4; k++) {
        var sx = left + w * (0.14 + k * 0.24);
        var al = 0.35 + 0.65 * Math.abs(Math.sin(st.time * 1.5 + k * 1.7));
        drawFourPointStar(ctx, sx, y - ridgeH * 0.55, 4.2, pal.snowHighlight, al * f);
      }
      ctx.restore();
    }

    function drawScarfRibbon(ctx, nodes, pal, wBase, wTip, dimAlpha) {
      if (!nodes || nodes.length < 2) return;
      ctx.save();
      if (dimAlpha !== undefined) ctx.globalAlpha *= dimAlpha;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // 逐段柔和渐变宽度的顺滑二次贝塞尔飘带（告别生硬等宽折线）
      for (var i = 0; i < nodes.length - 1; i++) {
        var p0 = nodes[i], p1 = nodes[i + 1];
        var mx = i === 0 ? p0.x : (nodes[i - 1].x + p0.x) * 0.5;
        var my = i === 0 ? p0.y : (nodes[i - 1].y + p0.y) * 0.5;
        var ex = i === nodes.length - 2 ? p1.x : (p0.x + p1.x) * 0.5;
        var ey = i === nodes.length - 2 ? p1.y : (p0.y + p1.y) * 0.5;
        var w = lerp(wBase, wTip, (i + 0.5) / (nodes.length - 1));
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.quadraticCurveTo(p0.x, p0.y, ex, ey);
        ctx.strokeStyle = pal.scarfB; ctx.lineWidth = w + 2.2; ctx.stroke();
        ctx.strokeStyle = pal.scarfA; ctx.lineWidth = w; ctx.stroke();
      }
      // 奶油白双针织条纹 + 末端柔软流苏
      var tail = nodes[nodes.length - 1], prev = nodes[nodes.length - 2];
      var ang = Math.atan2(tail.y - prev.y, tail.x - prev.x);
      var nx = -Math.sin(ang), ny = Math.cos(ang);
      var halfW = wTip * 0.48;
      ctx.strokeStyle = pal.scarfStripe; ctx.lineWidth = 1.35;
      ctx.beginPath();
      var sx1 = lerp(prev.x, tail.x, 0.25), sy1 = lerp(prev.y, tail.y, 0.25);
      var sx2 = lerp(prev.x, tail.x, 0.62), sy2 = lerp(prev.y, tail.y, 0.62);
      ctx.moveTo(sx1 - nx * halfW, sy1 - ny * halfW); ctx.lineTo(sx1 + nx * halfW, sy1 + ny * halfW);
      ctx.moveTo(sx2 - nx * halfW, sy2 - ny * halfW); ctx.lineTo(sx2 + nx * halfW, sy2 + ny * halfW);
      for (var f = -1; f <= 1; f++) {
        var bx = tail.x + nx * f * (halfW * 0.72), by = tail.y + ny * f * (halfW * 0.72);
        var fa = ang + f * 0.14;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(fa) * 5.8, by + Math.sin(fa) * 5.8);
      }
      ctx.stroke();
      ctx.restore();
    }

    function drawRopeScarf(ctx, pal, pose) {
      if (scarfNodes.length < 2) return;
      // 先画里层较短垂坠围巾尾，再画外层随风/动作飘扬主围巾尾，最后盖上圆润围巾结严丝合缝贴合脖颈
      drawScarfRibbon(ctx, scarfShortNodes, pal, 5.2, 6.8, 0.88);
      drawScarfRibbon(ctx, scarfNodes, pal, 5.8, 8.2, 1.0);
      ctx.save();
      var kx = pose.knotX, ky = pose.knotY;
      ctx.translate(kx, ky);
      ctx.rotate(pose.sway);
      ctx.fillStyle = pal.scarfB;
      ctx.beginPath(); ctx.ellipse(0, 0, 5.8, 4.6, 0.15, 0, TAU); ctx.fill();
      ctx.fillStyle = pal.scarfA;
      ctx.beginPath(); ctx.ellipse(-0.5, -0.5, 4.7, 3.6, 0.15, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,235,235,0.36)';
      ctx.beginPath(); ctx.ellipse(-1.4, -1.6, 2.0, 1.1, -0.2, 0, TAU); ctx.fill();
      ctx.restore();
    }

    function renderBack(ctx, st) {
      var pal = getPalette(st, 'winter');
      var isDark = st.theme === 'dark';
      var s = st.layout.stage;
      var dnW = getDayNight(st);
      sky.render(ctx, st, weather.values);
      drawHorizonVista(ctx, st, 'winter', isDark, dnW);
      drawAmbientWash(ctx, st, pal, isDark, weather.values.storm);
      drawBokehOrbs(ctx, st, bokeh, isDark);

      // 暴风雪薄寒雾
      if (blizzardIntensity > 0.02) {
        var bm = pal.blizzardMist;
        var bg = ctx.createLinearGradient(s.left, s.top, s.right, s.bottom);
        bg.addColorStop(0, 'rgba(' + bm[0] + ',' + bm[1] + ',' + bm[2] + ',' + (0.14 * blizzardIntensity) + ')');
        bg.addColorStop(0.5, 'rgba(' + bm[0] + ',' + bm[1] + ',' + bm[2] + ',' + (0.05 * blizzardIntensity) + ')');
        bg.addColorStop(1, 'rgba(' + bm[0] + ',' + bm[1] + ',' + bm[2] + ',' + (0.12 * blizzardIntensity) + ')');
        ctx.fillStyle = bg; ctx.fillRect(s.left, s.top, s.width, s.height);
      }

      // 顶部霜花与淡雅骨骼冬枝（点缀浅珊瑚雪果）
      var frostSp = st.bank.get('frostCorner');
      drawSprite(ctx, frostSp, s.left, s.top, 0.96, 0.96, 0, isDark ? 0.68 : 0.68);
      drawSprite(ctx, frostSp, s.right, s.top, -0.96, 0.96, 0, isDark ? 0.68 : 0.68);

      // 踏雪红梅枝（顶部树枝开关 st.showTrees）
      if (st.showTrees) {
      drawCanopyWash(ctx, st, isDark, '210,228,252', '252,218,228', 0.82);
      renderSkeletalTrees(ctx, trees, wind, st, pal, isDark, drawList, { snowCap: true });
      var plumSp = st.bank.get('winterPlum'), pBudSp = st.bank.get('winterPlumBud');
      for (var di = 0; di < drawList.length; di++) {
        var d = drawList[di], it = d.it;
        if (it.kind === 'none') continue;
        var flW = st.reducedMotion ? 0 : Math.sin(st.time * it.sp + it.ph) * 0.10;
        if (it.kind === 'bud') {
          var baW = d.ang + it.side * it.off;
          drawSprite(ctx, pBudSp, d.x + Math.cos(baW) * 5, d.y + Math.sin(baW) * 5, it.sc, it.sc, baW + Math.PI / 2 + flW, 0.94);
        } else {
          var faW = d.ang + it.side * 1.25;
          drawSprite(ctx, plumSp, d.x + Math.cos(faW) * 5 * it.sc, d.y + Math.sin(faW) * 5 * it.sc, it.sc, it.sc, it.ph + flW, 0.96);
        }
      }
      }

      // 钻石尘冬日星芒
      for (var k = 0; k < stars.length; k++) {
        var sr = stars[k];
        var al = 0.26 + 0.64 * Math.abs(Math.sin(st.time * sr.sp + sr.ph));
        drawFourPointStar(ctx, sr.x, sr.y, sr.r, isDark ? '#e4f2ff' : '#8cbcf2', al);
      }

      drawComposerSnowRim(ctx, st, pal);

      // 小雪人与小雪兔（装饰模式）
      if (st.showDecor) {
      // 灵动动漫小雪人（夜晚歪头熟睡飘 zZ、暴风雪缩身帽顶落雪眯眼 > <、连击开心蹦跳转圈 + 真实惯性双尾红围巾）
      var bodySp = st.bank.get('snowmanBody');
      var pose = computeSnowmanPose(st);
      var hopY = pose.hopY, sway = pose.sway, scX = pose.scX, scY = pose.scY;
      ctx.save();
      ctx.translate(snowmanX, s.bottom - 2 + hopY);
      ctx.rotate(sway);
      drawSprite(ctx, bodySp, 0, 0, scX, scY, 0, 0.96);
      // 统一动态渲染 3 款贴合头型的雪人帽子（彻底杜绝旧毛球穿帮或错位）
      ctx.save();
      ctx.scale(scX, scY);
      var pomBob = st.reducedMotion ? 0 : Math.sin(st.time * 4.5 + shakeAmt * 12) * (1.2 + shakeAmt * 2.5);
      if (hatStyle === 0) {
        // 0) 贴合圆头微斜的淡蓝针织毛线帽 + 弯曲毛绒帽檐 + 灵动毛球
        ctx.save();
        ctx.translate(0, -72);
        ctx.rotate(-0.07);
        var hg0 = ctx.createLinearGradient(-16, -20, 16, 4);
        hg0.addColorStop(0, '#b8d6fa'); hg0.addColorStop(0.55, pal.hatMain); hg0.addColorStop(1, '#6f94ca');
        ctx.fillStyle = hg0;
        ctx.beginPath();
        ctx.moveTo(-17.5, 2);
        ctx.bezierCurveTo(-18, -16, 18, -16, 17.5, 2);
        ctx.quadraticCurveTo(0, -2.5, -17.5, 2);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.40)'; ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(-9, 0); ctx.quadraticCurveTo(-7, -9, -3, -13);
        ctx.moveTo(0, -1); ctx.lineTo(0, -13.5);
        ctx.moveTo(9, 0); ctx.quadraticCurveTo(7, -9, 3, -13);
        ctx.stroke();
        ctx.strokeStyle = pal.snowmanInk; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(-17.5, 2); ctx.bezierCurveTo(-18, -16, 18, -16, 17.5, 2); ctx.stroke();
        // 贴合额头弧度的蓬松弯帽檐
        ctx.fillStyle = pal.hatTrim;
        ctx.beginPath();
        ctx.moveTo(-19.5, 1.5);
        ctx.quadraticCurveTo(0, -4.5, 19.5, 1.5);
        ctx.quadraticCurveTo(20.5, 6.2, 16.5, 6.4);
        ctx.quadraticCurveTo(0, 1.8, -16.5, 6.4);
        ctx.quadraticCurveTo(-20.5, 6.2, -19.5, 1.5);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        // 蓬松微晃毛球
        ctx.fillStyle = pal.hatTrim;
        ctx.beginPath(); ctx.arc(pomBob * 0.4, -15.5 + pomBob * 0.2, 5.2, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.beginPath(); ctx.arc(-1.5 + pomBob * 0.4, -17.0 + pomBob * 0.2, 1.8, 0, TAU); ctx.fill();
        if (huddleAmt > 0.12) {
          ctx.globalAlpha *= clamp(huddleAmt * 0.92, 0, 0.90);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(pomBob * 0.4, -16.5, 4.4, Math.PI * 1.08, Math.PI * 1.92); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.ellipse(-8.5, -10.2, 5.4, 2.0, -0.35, 0, TAU); ctx.ellipse(8.5, -10.2, 5.4, 2.0, 0.35, 0, TAU); ctx.fill();
        }
        ctx.restore();
      } else if (hatStyle === 1) {
        // 1) 圣诞暖红软垂尖帽（自然贴合头顶弧度 + 垂坠白毛球）
        ctx.save();
        ctx.translate(0, -72);
        var shg = ctx.createLinearGradient(-16, -24, 18, 4);
        shg.addColorStop(0, '#f46b7c'); shg.addColorStop(1, '#d64558');
        ctx.fillStyle = shg;
        ctx.beginPath();
        ctx.moveTo(-18, 2);
        ctx.bezierCurveTo(-15, -19, 8, -24, 22, -10 + pomBob * 0.6);
        ctx.bezierCurveTo(14, -8, 12, -3, 18, 2);
        ctx.quadraticCurveTo(0, -2.5, -18, 2);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(130,36,52,0.45)'; ctx.lineWidth = 0.85; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(120,145,180,0.35)';
        ctx.beginPath();
        ctx.moveTo(-19.5, 1.5); ctx.quadraticCurveTo(0, -4.5, 19.5, 1.5);
        ctx.quadraticCurveTo(20, 6.2, 16, 6.4); ctx.quadraticCurveTo(0, 1.8, -16, 6.4);
        ctx.quadraticCurveTo(-20, 6.2, -19.5, 1.5); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(22.5, -9.5 + pomBob * 0.6, 4.8, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.restore();
      } else {
        // 2) 萌系小鹿角 + 奶油白暖绒耳罩（完全露着圆润白雪小脑袋，清爽不穿帮）
        ctx.strokeStyle = '#9a6e4c'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-9, -75); ctx.quadraticCurveTo(-17, -87, -21, -94);
        ctx.moveTo(-15, -85); ctx.lineTo(-9, -90);
        ctx.moveTo(9, -75); ctx.quadraticCurveTo(17, -87, 21, -94);
        ctx.moveTo(15, -85); ctx.lineTo(9, -90);
        ctx.stroke();
        ctx.strokeStyle = pal.scarfA; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, -63, 19.0, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
        ctx.fillStyle = '#fff6f0'; ctx.strokeStyle = pal.scarfB; ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.ellipse(-18.5, -62, 4.6, 6.2, -0.1, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(18.5, -62, 4.6, 6.2, 0.1, 0, TAU); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
      // 发消息陪伴打气：小红手套俏皮挥动叠层
      if (waveTimer > 0.05 && !snowmanSleeping && !st.reducedMotion) {
        ctx.save();
        ctx.scale(scX, scY);
        var wAng = -0.35 + Math.sin(st.time * 16) * 0.34;
        ctx.translate(-22, -40);
        ctx.rotate(wAng);
        ctx.strokeStyle = pal.twig; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-14, -12); ctx.stroke();
        ctx.fillStyle = pal.scarfA;
        ctx.beginPath(); ctx.ellipse(-15.5, -13.5, 4.4, 3.5, -0.5, 0, TAU); ctx.fill();
        ctx.restore();
      }
      // 精确对齐精灵双眼坐标 (±6.8, -62.56)：睡眠 ︶ ︶ / 开心 ^ ^ / 暴雪 > < / 眨眼 — —
      if (snowmanSleeping || happyTimer > 0.05 || blinkAmt > 0.35 || huddleAmt > 0.45) {
        ctx.save();
        ctx.scale(scX, scY);
        var ey = -62.6, ex = 6.8;
        ctx.fillStyle = pal.snowMid || '#f4f9ff';
        ctx.beginPath(); ctx.arc(-ex, ey, 3.8, 0, TAU); ctx.arc(ex, ey, 3.8, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#2a3d5c'; ctx.lineWidth = 1.95; ctx.lineCap = 'round';
        ctx.beginPath();
        if (happyTimer > 0.05) {
          ctx.arc(-ex, ey + 1.4, 3.2, Math.PI * 1.15, Math.PI * 1.85);
          ctx.moveTo(ex - 2.9, ey + 0.1);
          ctx.arc(ex, ey + 1.4, 3.2, Math.PI * 1.15, Math.PI * 1.85);
        } else if (snowmanSleeping) {
          ctx.arc(-ex, ey - 1.2, 3.0, Math.PI * 0.15, Math.PI * 0.85);
          ctx.moveTo(ex + 2.7, ey + 0.1);
          ctx.arc(ex, ey - 1.2, 3.0, Math.PI * 0.15, Math.PI * 0.85);
        } else if (huddleAmt > 0.45) {
          ctx.moveTo(-ex - 2.6, ey - 2.0); ctx.lineTo(-ex + 2.2, ey); ctx.lineTo(-ex - 2.6, ey + 2.0);
          ctx.moveTo(ex + 2.6, ey - 2.0); ctx.lineTo(ex - 2.2, ey); ctx.lineTo(ex + 2.6, ey + 2.0);
        } else {
          ctx.moveTo(-ex - 2.8, ey); ctx.lineTo(-ex + 2.8, ey);
          ctx.moveTo(ex - 2.8, ey); ctx.lineTo(ex + 2.8, ey);
        }
        ctx.stroke();
        ctx.restore();
      }
      if (shakeAmt > 0.25 && !st.reducedMotion) {
        drawFourPointStar(ctx, -24, -46, 5.5 * shakeAmt, '#ffffff', shakeAmt * 0.9);
        drawFourPointStar(ctx, 26, -74, 4.8 * shakeAmt, '#e0f2ff', shakeAmt * 0.85);
      }
      ctx.restore();
      // 睡眠 zZ / 被吵醒 ? / 开心 ♥ 浮动表情气泡
      if (emoteBubbles.length) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (var eb = 0; eb < emoteBubbles.length; eb++) {
          var em = emoteBubbles[eb];
          var ea = Math.sin((em.life / em.max) * Math.PI) * (isDark ? 0.92 : 0.85);
          ctx.globalAlpha = ea;
          ctx.font = '600 ' + em.sz + 'px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
          ctx.fillStyle = isDark ? em.col : (em.text === '♥' ? '#e87898' : '#5878a8');
          if (typeof ctx.fillText === 'function') ctx.fillText(em.text, em.x, em.y);
        }
        ctx.restore();
      }
      // 冬日寒气小团白雾
      if (breathPuffs.length) {
        ctx.save();
        for (var bp = 0; bp < breathPuffs.length; bp++) {
          var bfP = breathPuffs[bp];
          var baP = Math.sin((bfP.life / bfP.max) * Math.PI) * (isDark ? 0.32 : 0.42);
          ctx.fillStyle = 'rgba(236, 246, 255, ' + baP + ')';
          ctx.beginPath(); ctx.arc(bfP.x, bfP.y, bfP.r, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
      drawRopeScarf(ctx, pal, pose);
      // 雪人滚向小雪兔的迷你小雪球
      if (miniBall) {
        ctx.save();
        var mbG = ctx.createRadialGradient(miniBall.x - 1.2, miniBall.y - 1.5, 0.6, miniBall.x, miniBall.y, miniBall.r);
        mbG.addColorStop(0, '#ffffff'); mbG.addColorStop(1, '#c8dff8');
        ctx.fillStyle = mbG; ctx.strokeStyle = pal.snowmanInk; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.arc(miniBall.x, miniBall.y, miniBall.r, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      // 重绘软萌正侧面 Q 版雪团兔（圆润梨形绒球身 + 粉嫩大垂软耳 + 薄荷绿小领结 + 樱桃亮眼 + 弹性蹦跳）
      var bunnyDir = snowmanX > s.left + s.width * 0.5 ? -1 : 1;
      var bunnyX = snowmanX + bunnyDir * (48 - huddleAmt * 8);
      var bHopArc = Math.sin(bunnyHop * Math.PI);
      var bunnyY = s.bottom - 15 - bHopArc * 16;
      var bSqX = 1 - bHopArc * 0.10 + huddleAmt * 0.05;
      var bSqY = 1 + bHopArc * 0.14 - huddleAmt * 0.06;
      var bBreath = st.reducedMotion ? 0 : Math.sin(st.time * 2.6 + 1.1) * 0.025;
      var earWig = st.reducedMotion ? 0 : Math.sin(st.time * 2.8) * 0.09;
      ctx.save();
      ctx.fillStyle = isDark ? 'rgba(10,18,36,0.28)' : 'rgba(130,156,192,0.22)';
      ctx.beginPath(); ctx.ellipse(bunnyX, s.bottom - 3, 13.5 * (1 - bHopArc * 0.25), 3.4, 0, 0, TAU); ctx.fill();
      ctx.translate(bunnyX, bunnyY);
      ctx.scale(bSqX, bSqY + bBreath);
      // 1) 圆滚滚蓬松大兔耳（自然微斜向两侧，带柔粉内耳）
      var bGrad = ctx.createRadialGradient(-3, -6, 2, 0, 0, 16);
      bGrad.addColorStop(0, '#ffffff');
      bGrad.addColorStop(0.68, pal.snowMid || '#f2f7ff');
      bGrad.addColorStop(1, isDark ? '#aec6e6' : '#cfe0f6');
      for (var es = -1; es <= 1; es += 2) {
        ctx.save();
        ctx.translate(es * 5.2, -10.5);
        ctx.rotate(es * (0.22 + huddleAmt * 0.32) + (es < 0 ? earWig : -earWig * 0.8));
        ctx.fillStyle = bGrad; ctx.strokeStyle = pal.snowmanInk; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(0, -6.5, 3.6, 8.2, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,186,208,0.82)';
        ctx.beginPath(); ctx.ellipse(0, -6.2, 1.85, 5.4, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      // 2) 圆润 Q 版梨形雪团身体（一体化软萌玩偶感）
      ctx.fillStyle = bGrad; ctx.strokeStyle = pal.snowmanInk; ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(0, -12.5);
      ctx.bezierCurveTo(9.5, -12.5, 11.5, -4, 12.2, 3.5);
      ctx.bezierCurveTo(13, 11, 7, 13, 0, 13);
      ctx.bezierCurveTo(-7, 13, -13, 11, -12.2, 3.5);
      ctx.bezierCurveTo(-11.5, -4, -9.5, -12.5, 0, -12.5);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // 3) 淡薄荷绿迷你蝴蝶结小领结（与雪人红围巾成对呼应）
      ctx.fillStyle = '#8ad8c4'; ctx.strokeStyle = 'rgba(72,148,130,0.45)'; ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(0, 2.5); ctx.lineTo(-5.2, 0.2); ctx.lineTo(-4.8, 4.8); ctx.closePath();
      ctx.moveTo(0, 2.5); ctx.lineTo(5.2, 0.2); ctx.lineTo(4.8, 4.8); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c8f5e8'; ctx.beginPath(); ctx.arc(0, 2.5, 1.6, 0, TAU); ctx.fill();
      // 4) 樱桃红亮晶晶圆眼睛 + 粉嫩小兔鼻嘴 ω + 软粉腮红 + 两只小团爪
      if (huddleAmt > 0.48) {
        ctx.strokeStyle = '#c84862'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-6.2, -5.8); ctx.lineTo(-3.4, -4.4); ctx.lineTo(-6.2, -3.0);
        ctx.moveTo(6.2, -5.8); ctx.lineTo(3.4, -4.4); ctx.lineTo(6.2, -3.0);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#d64866';
        ctx.beginPath(); ctx.arc(-4.6, -4.8, 1.9, 0, TAU); ctx.arc(4.6, -4.8, 1.9, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(-5.2, -5.5, 0.72, 0, TAU); ctx.arc(4.0, -5.5, 0.72, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#f28ea4'; ctx.beginPath(); ctx.arc(0, -2.5, 1.25, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#9a6878'; ctx.lineWidth = 0.85; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-2.2, -0.6); ctx.quadraticCurveTo(-1.1, 0.8, 0, -0.8); ctx.quadraticCurveTo(1.1, 0.8, 2.2, -0.6); ctx.stroke();
      ctx.fillStyle = 'rgba(255,168,192,0.58)';
      ctx.beginPath(); ctx.ellipse(-7.4, -2.0, 2.2, 1.2, 0, 0, TAU); ctx.ellipse(7.4, -2.0, 2.2, 1.2, 0, 0, TAU); ctx.fill();
      // 小团爪
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = pal.snowmanInk; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.ellipse(-5.5, 8.8, 2.8, 2.0, -0.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(5.5, 8.8, 2.8, 2.0, 0.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
      }
    }

    function renderFront(ctx, st) {
      var pal = getPalette(st, 'winter');

      // 暴风雪风雾流线
      if (ribbons.length) {
        ctx.save(); ctx.strokeStyle = pal.windRibbon; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
        var ba = ctx.globalAlpha;
        for (var r = 0; r < ribbons.length; r++) {
          var rb = ribbons[r]; ctx.globalAlpha = ba * rb.a * clamp(blizzardIntensity + 0.2, 0.2, 1);
          ctx.beginPath(); ctx.moveTo(rb.x - rb.len, rb.y);
          ctx.bezierCurveTo(rb.x - rb.len * 0.65, rb.y - rb.amp, rb.x - rb.len * 0.3, rb.y + rb.amp, rb.x, rb.y - rb.amp * 0.25);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 轻柔羽化雪粉绒粒（带景深透明度与暴风雪风向动态拉丝，告别生硬小圆点）
      var fluffSp = st.bank.get('snowFluff');
      var dustActive = Math.ceil(dust.length * (0.60 + 0.40 * blizzardIntensity));
      for (var d = 0; d < dustActive; d++) {
        var p = dust[d];
        var dAl = p.a * (0.76 + 0.24 * Math.sin(st.time * 1.4 + p.ph)) * ((p.z || 0.8) < 0.65 ? 0.62 : 0.92);
        var fSc = p.r * 0.145;
        var stretch = blizzardIntensity > 0.25 ? (1 + blizzardIntensity * 0.75) : 1;
        var fAng = blizzardIntensity > 0.25 ? Math.atan2(p.vy * (1 + blizzardIntensity * 1.35), p.vx || 1) : 0;
        drawSprite(ctx, fluffSp, p.x, p.y, fSc * stretch, fSc, fAng, dAl);
      }

      // 三层景深自然飘雪（68% 柔绒雪团 + 32% 极细冰晶雪花，带 3D 翻滚透视与远近景深虚化）
      for (var i = 0; i < crystals.length; i++) {
        var c = crystals[i];
        var far = c.z < 0.64, near = c.z > 1.12;
        var sp = (far || near) ? st.bank.getSoft(c.kind) : st.bank.get(c.kind);
        var sc = c.sz * c.z * (near ? 1.28 : 1);
        var tumble = c.isFluff ? (0.86 + 0.14 * Math.abs(Math.cos(c.tumblePh))) : (0.62 + 0.38 * Math.abs(Math.cos(c.tumblePh)));
        var depthA = far ? 0.48 : near ? 0.62 : 0.88;
        drawSprite(ctx, sp, c.x, c.y, sc, sc * tumble, c.rot, c.alpha * depthA);
      }

      // 点击冬梅枝飘落的红梅花朵（顶部树枝开关 st.showTrees）
      if (st.showTrees && plumPetals.length) {
        var plumSpF = st.bank.get('winterPlum');
        for (var pp2 = 0; pp2 < plumPetals.length; pp2++) {
          var pl2 = plumPetals[pp2];
          drawSprite(ctx, plumSpF, pl2.x, pl2.y, pl2.sz, pl2.sz * (0.72 + 0.28 * Math.abs(Math.cos(pl2.ph))), pl2.rot, 0.92);
        }
      }
      // 雪人抖落的雪粉与长按钻石星芒冰晶
      if (shakePuffs.length) {
        ctx.save(); var bA2 = ctx.globalAlpha;
        for (var q = 0; q < shakePuffs.length; q++) {
          var pf = shakePuffs[q];
          ctx.globalAlpha = bA2 * clamp(pf.life / pf.maxLife, 0, 1) * 0.9;
          ctx.fillStyle = pal.snowHighlight;
          ctx.beginPath(); ctx.arc(pf.x, pf.y, pf.r, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
      if (burstStars.length) {
        for (var bs2 = 0; bs2 < burstStars.length; bs2++) {
          var bsr2 = burstStars[bs2];
          var bsa = Math.sin((bsr2.life / bsr2.max) * Math.PI);
          drawFourPointStar(ctx, bsr2.x, bsr2.y, bsr2.sz * (0.6 + 0.5 * bsa), st.theme === 'dark' ? '#e8f5ff' : '#7cb8f6', bsa * 0.92);
        }
      }
    }

    function onTyping(xNorm) {
      if (!lastState || lastState.reducedMotion) return;
      var comp = lastState.layout.composer;
      if (!comp) return;
      var left = comp.left + Math.min(comp.radius, 18) * 0.45;
      var w = Math.max(40, (comp.right - Math.min(comp.radius, 18) * 0.45) - left);
      var tn = clamp(xNorm, 0.06, 0.94);
      var tx = left + tn * w;
      // 踩雪微交互：局部压散附近积雪并向上迸出晶莹雪粉
      for (var pi = snowPile.length - 1; pi >= 0; pi--) {
        if (Math.abs(snowPile[pi].tNorm - tn) < 0.06) {
          snowPile[pi].life -= 0.35;
          if (snowPile[pi].life <= 0.12) snowPile.splice(pi, 1);
        }
      }
      for (var sp = 0; sp < 5 && shakePuffs.length < 64; sp++) {
        shakePuffs.push({ x: tx + rand(-14, 14), y: comp.top - 2, vx: rand(-48, 48), vy: rand(-74, -26), r: rand(1.4, 3.0), life: rand(0.42, 0.78), maxLife: 0.78 });
      }
      if (!snowmanSleeping) {
        watchTimer = Math.max(watchTimer, 3.2);
        if (lastState.calendar && lastState.calendar.isLateNight && lateCareCooldown <= 0 && emoteBubbles.length < 6) {
          lateCareCooldown = 60;
          var sT = lastState.layout.stage;
          emoteBubbles.push({ text: Math.random() < 0.5 ? '☕' : '🌙', x: snowmanX + 14, y: sT.bottom - 106, vx: 4, vy: -18, life: 2.4, max: 2.4, sz: 14, col: '#ffe8b6' });
        }
      }
    }

    function onSend() {
      if (!lastState || lastState.reducedMotion) return;
      var comp = lastState.layout.composer;
      var s = lastState.layout.stage;
      wind.triggerSurge(0.7, s.width);
      happyTimer = Math.max(happyTimer, 2.2); // 发消息时小雪人开心笑眼 ^ ^ 并挥手打气
      watchTimer = Math.max(watchTimer, 5.2);
      waveTimer = Math.max(waveTimer, 2.6);
      if (comp) {
        // 发送消息时一阵清风吹散部分堆积雪粉
        for (var pi = snowPile.length - 1; pi >= 0; pi--) {
          if (Math.random() < 0.45) snowPile.splice(pi, 1);
        }
        for (var i = 0; i < 10 && shakePuffs.length < 64; i++) {
          var sx = rand(comp.left + 20, comp.right - 20);
          shakePuffs.push({ x: sx, y: comp.top - 3, vx: rand(45, 130), vy: rand(-72, -24), r: rand(1.5, 3.1), life: rand(0.5, 0.9), maxLife: 0.9 });
        }
      }
    }

    function onClick(x, y) {
      if (!lastState || lastState.reducedMotion) return false;
      if (sky.onClick(x, y, lastState)) return true;
      if (!lastState.showDecor) return false;
      var s = lastState.layout.stage;
      // 0.4) 点击雪人身边小雪兔：欢快蹦一下冒 ♥ + 轻脆踩雪声
      var bDirC = snowmanX > s.left + s.width * 0.5 ? -1 : 1;
      var bxC = snowmanX + bDirC * (44 - huddleAmt * 7);
      if (Math.hypot(x - bxC, y - (s.bottom - 14)) <= 28) {
        bunnyHop = 1.0;
        emoteBubbles.push({ text: '♥', x: bxC, y: s.bottom - 34, vx: rand(-6, 6), vy: -22, life: 1.6, max: 1.6, sz: 13, col: '#ffb8ce' });
        if (typeof lastState.onSnowStep === 'function') lastState.onSnowStep();
        return true;
      }
      // 0.5) 点击雪人帽子区域（y 在雪人头顶帽冠区）：换装彩蛋（淡蓝毛线帽 ↔ 圣诞暖红帽 ↔ 萌系鹿角耳罩）
      if (Math.hypot(x - snowmanX, y - (s.bottom - 86)) <= 24) {
        hatStyle = (hatStyle + 1) % 3;
        happyTimer = Math.max(happyTimer, 2.2);
        shakeAmt = 0.75;
        for (var hs = 0; hs < 8 && shakePuffs.length < 72; hs++) {
          shakePuffs.push({ x: snowmanX + rand(-20, 20), y: s.bottom - rand(76, 104), vx: rand(-55, 55), vy: rand(-68, -22), r: rand(1.6, 3.2), life: rand(0.5, 0.9), maxLife: 0.9 });
        }
        emoteBubbles.push({ text: '✦', x: snowmanX + 14, y: s.bottom - 108, vx: rand(-6, 10), vy: -26, life: 1.8, max: 1.8, sz: 14, col: '#ffe89e' });
        if (typeof lastState.onSnowStep === 'function') lastState.onSnowStep();
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      // 1) 点击小雪人：睡着时轻柔吵醒冒 ?；暴风雪时抖落厚雪露暖心笑脸；连续点击 3 次开心转圈蹦跳抛星屑！
      if (Math.hypot(x - snowmanX, y - (s.bottom - 56)) <= 58) {
        var nowT = lastState.time || 0;
        shakeAmt = 1.0;
        var puffCnt = blizzardIntensity > 0.35 ? 16 : 12;
        for (var sp = 0; sp < puffCnt && shakePuffs.length < 72; sp++) {
          shakePuffs.push({ x: snowmanX + rand(-22, 22), y: s.bottom - rand(72, 102), vx: rand(-62, 62), vy: rand(-70, -18), r: rand(1.6, 3.4), life: rand(0.55, 0.95), maxLife: 0.95 });
        }
        if (snowmanSleeping) {
          wakeTimer = 4.2;
          snowmanSleeping = false;
          blinkAmt = 1.0;
          clickStreak = 1;
          lastClickTime = nowT;
          emoteBubbles.push({ text: '?', x: snowmanX + 16, y: s.bottom - 102, vx: rand(4, 10), vy: -22, life: 1.8, max: 1.8, sz: 15, col: '#ffe8b6' });
        } else {
          clickStreak = (nowT - lastClickTime < 1.9) ? (clickStreak + 1) : 1;
          lastClickTime = nowT;
          if (clickStreak >= 3) {
            clickStreak = 0;
            spinTimer = 1.15;
            happyTimer = 3.2;
            bunnyHop = 1.0;
            for (var sp2 = 0; sp2 < 10 && shakePuffs.length < 72; sp2++) {
              shakePuffs.push({ x: snowmanX + rand(-28, 28), y: s.bottom - rand(52, 106), vx: rand(-90, 90), vy: rand(-95, -35), r: rand(1.8, 3.6), life: rand(0.65, 1.05), maxLife: 1.05 });
            }
            emoteBubbles.push({ text: '★', x: snowmanX - 16, y: s.bottom - 108, vx: -12, vy: -28, life: 2.0, max: 2.0, sz: 15, col: '#ffe89e' });
            emoteBubbles.push({ text: '♥', x: snowmanX + 16, y: s.bottom - 106, vx: 12, vy: -26, life: 2.0, max: 2.0, sz: 15, col: '#ffb8ce' });
          } else {
            happyTimer = blizzardIntensity > 0.35 ? 3.0 : 2.4;
            emoteBubbles.push({ text: '♥', x: snowmanX + 14, y: s.bottom - 102, vx: rand(-6, 10), vy: -24, life: 1.9, max: 1.9, sz: 14, col: '#ffb8ce' });
          }
        }
        if (typeof lastState.onSnowStep === 'function') lastState.onSnowStep();
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      // 1.5) 点击左上/右上踏雪红梅枝（仅开启顶枝时）
      if (lastState.showTrees && ((x < s.left + 260 && y < s.top + 220) || (x > s.right - 260 && y < s.top + 220))) {
        wind.triggerSurge(0.62, s.width);
        for (var pm = 0; pm < 9 && plumPetals.length < 36; pm++) {
          plumPetals.push({ x: x + rand(-46, 46), y: y + rand(-18, 32), vx: rand(-22, 42), vy: rand(12, 34), rot: rand(0, TAU), vr: rand(-2.2, 2.2), ph: rand(0, TAU), sz: rand(0.46, 0.72) });
        }
        for (var spB = 0; spB < 10 && shakePuffs.length < 72; spB++) {
          shakePuffs.push({ x: x + rand(-36, 36), y: y + rand(-16, 24), vx: rand(-38, 48), vy: rand(-18, 28), r: rand(1.5, 3.0), life: rand(0.55, 0.95), maxLife: 0.95 });
        }
        if (typeof lastState.onSnowStep === 'function') lastState.onSnowStep();
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      // 2) 暴风雪时点击高空空白处：唤起一阵局部风雪旋涡
      if ((blizzardIntensity > 0.35 || weather.getPhase() === 'blizzard') && y < s.top + s.height * 0.48) {
        wind.triggerSurge(0.95, s.width);
        ribbons.push({ x: x + 140, y: y, len: rand(220, 340), amp: rand(12, 22), vx: rand(480, 660), a: 0.56 });
        for (var bp = 0; bp < 12 && shakePuffs.length < 72; bp++) {
          shakePuffs.push({ x: x + rand(-28, 28), y: y + rand(-22, 22), vx: rand(80, 220), vy: rand(-48, 48), r: rand(1.5, 3.2), life: rand(0.55, 0.95), maxLife: 0.95 });
        }
        if (typeof lastState.onSnowStep === 'function') lastState.onSnowStep();
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      return false;
    }

    function onEdgeBrush(x, y, vx, vy) {
      if (!lastState || lastState.reducedMotion) return false;
      var comp = lastState.layout.composer;
      if (!comp || Math.abs(y - comp.top) > 26 || x < comp.left || x > comp.right) return false;
      var left = comp.left + Math.min(comp.radius, 18) * 0.45;
      var w = Math.max(40, (comp.right - Math.min(comp.radius, 18) * 0.45) - left);
      var tn = clamp((x - left) / w, 0, 1);
      var dirVx = clamp(vx * 0.25, -160, 160);
      for (var pi = snowPile.length - 1; pi >= 0; pi--) {
        if (Math.abs(snowPile[pi].tNorm - tn) < 0.08) {
          snowPile[pi].life -= 0.28;
          if (snowPile[pi].life <= 0.12) snowPile.splice(pi, 1);
        }
      }
      for (var sp = 0; sp < 5 && shakePuffs.length < 72; sp++) {
        shakePuffs.push({ x: x + rand(-18, 18), y: comp.top - 2, vx: dirVx + rand(-36, 36), vy: rand(-78, -28), r: rand(1.5, 3.1), life: rand(0.45, 0.85), maxLife: 0.85 });
      }
      return true;
    }

    function onHoldBurst(x, y) {
      if (!lastState || lastState.reducedMotion) return false;
      for (var i = 0; i < 12; i++) {
        var a = (i / 12) * TAU;
        burstStars.push({ x: x, y: y, vx: Math.cos(a) * rand(55, 115), vy: Math.sin(a) * rand(55, 115), sz: rand(5.5, 9.5), life: 1.15, max: 1.15 });
      }
      if (typeof lastState.onSnowStep === 'function') lastState.onSnowStep();
      if (typeof lastState.onChime === 'function') lastState.onChime();
      return true;
    }

    function getAudioState() {
      return { rain: 0, wind: clamp(0.14 + blizzardIntensity * 0.86, 0, 1) };
    }

    function resize(st) {
      lastState = st;
      sky.init(st);
      buildScenery(st);
      var p = computeSnowmanPose(st);
      initScarf(p.knotX, p.knotY);
    }

    return {
      init: init, resize: resize, update: update, renderBack: renderBack, renderFront: renderFront,
      triggerEvent: triggerEvent, onTyping: onTyping, onSend: onSend, onClick: onClick, onEdgeBrush: onEdgeBrush, onHoldBurst: onHoldBurst, getAudioState: getAudioState,
      getDebugState: function () {
        return {
          weatherPhase: weather.getPhase(),
          frostLevel: frostLevel,
          blizzardIntensity: blizzardIntensity,
          aurora: weather.values.aurora,
          snowPile: snowPile.length,
          shakePuffs: shakePuffs.length,
          snowmanSleeping: snowmanSleeping,
          snowmanHuddling: huddleAmt > 0.25,
          snowmanSpinning: spinTimer > 0,
          snowmanHatStyle: hatStyle,
          snowmanWaving: waveTimer > 0,
          bunnyHop: bunnyHop,
          plumPetals: plumPetals.length,
          burstStars: burstStars.length,
          snowmanClickStreak: clickStreak,
          emoteBubbles: emoteBubbles.length,
          snowmanX: snowmanX,
          crystals: crystals.length
        };
      }
    };
  }

  function createScene(season) {
    if (season === 'spring') return createSpringScene();
    if (season === 'summer') return createSummerScene();
    if (season === 'autumn') return createAutumnScene();
    return createWinterScene();
  }

  NS.scenes = {
    SEASONS: SEASONS,
    createScene: createScene
  };
})(typeof window !== 'undefined' ? window : globalThis);
