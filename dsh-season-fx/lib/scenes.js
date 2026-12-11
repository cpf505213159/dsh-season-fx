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
      meteor = null;
      meteorTimer = rand(10, 18);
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
      }
      if (moonPulse > 0) moonPulse = Math.max(0, moonPulse - dt * 1.6);
      if (st.reducedMotion) { meteor = null; return; }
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

    function drawCrescentMoon(ctx, x, y, r, alpha, isDark) {
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha *= alpha;
      // 柔和外月晕
      var halo = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 4.2);
      halo.addColorStop(0, isDark ? 'rgba(255, 246, 214, 0.32)' : 'rgba(232, 238, 255, 0.28)');
      halo.addColorStop(0.45, isDark ? 'rgba(186, 210, 255, 0.12)' : 'rgba(180, 198, 240, 0.11)');
      halo.addColorStop(1, 'rgba(186, 210, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(x, y, r * 4.2, 0, TAU); ctx.fill();

      // 纯几何弦月路径（无 destination-out 副作用）
      ctx.translate(x, y);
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

      // 2) 阴云/雷暴/暴风雪天幕压暗（即使白天遇雷暴雨也会乌云压境）
      if (cloud > 0.22 || storm > 0.05) {
        var cA = (cloud * 0.22 + storm * 0.26) * (isDark ? 1.15 : 0.92);
        var cr = isDark ? [12, 18, 36] : [46, 58, 86];
        var ch = s.height * (0.42 + storm * 0.16);
        var cg = ctx.createLinearGradient(0, s.top, 0, s.top + ch);
        cg.addColorStop(0, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',' + clamp(cA, 0, 0.54) + ')');
        cg.addColorStop(0.58, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',' + clamp(cA * 0.35, 0, 0.22) + ')');
        cg.addColorStop(1, 'rgba(' + cr[0] + ',' + cr[1] + ',' + cr[2] + ',0)');
        ctx.fillStyle = cg;
        ctx.fillRect(s.left, s.top, s.width, ch);
      }

      // 2.5) 白昼晴朗太阳柔晕 + 二次元对角镜头光斑（借鉴 greywen/web-weather SunEffect）
      var sunVis = dn.sunAlpha * clamp(1 - cloud * 1.15, 0, 1);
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

      // 5) 夜空星辰、柔和弦月与偶发流星（遇厚云/雷暴自动淡隐）
      var clearSky = 1 - cloud * 0.82;
      var starVis = dn.starAlpha * clearSky;
      if (starVis > 0.02 && stars.length) {
        ctx.save();
        var ba = ctx.globalAlpha;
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
        drawCrescentMoon(ctx, mx, my, 16 + moonPulse * 2.5, clamp(moonVis + moonPulse * 0.3, 0, 1), isDark);
        if (moonPulse > 0.04) {
          drawFourPointStar(ctx, mx - 18, my - 10, 8 * moonPulse, '#fff8dc', moonPulse * 0.9);
        }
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

  function drawAmbientWash(ctx, st, pal, isDark) {
    var s = st.layout.stage;
    var dn = getDayNight(st);
    var dayFade = 0.45 + 0.55 * dn.daylight;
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
    rg.addColorStop(0, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',' + ((isDark ? 0.12 : 0.14) * pulse * dayFade) + ')');
    rg.addColorStop(0.55, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',' + ((isDark ? 0.04 : 0.05) * dayFade) + ')');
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

  /* ---------- 共享骨骼树枝生成与随风逐节渲染 ---------- */
  function buildSkeletalTree(ox, oy, dir, baseLen, baseW, maxDepth, itemFactory) {
    function grow(node) {
      var cnt = node.depth === 0 ? 2 : node.depth === 1 ? 3 : 4;
      for (var i = 0; i < cnt; i++) node.items.push(itemFactory(rand(0.28, 0.96), node.depth, false));
      if (node.depth >= maxDepth) {
        node.items.push(itemFactory(1.0, node.depth, true));
        node.items.push(itemFactory(0.84, node.depth, true));
        return;
      }
      var k = node.depth === 0 ? 3 : 2;
      for (var j = 0; j < k; j++) {
        var f = j / (k - 1) - 0.5;
        var droop = 0.20 + node.depth * 0.08;
        var ch = {
          rel: f * rand(0.84, 1.16) + (dir > 0 ? droop : -droop) * rand(0.5, 1.0),
          len: node.len * rand(0.60, 0.77),
          w: Math.max(1.2, node.w * 0.62),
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

  function renderSkeletalTrees(ctx, trees, wind, st, pal, isDark, drawList) {
    drawList.length = 0;
    var s = st.layout.stage;
    var rm = st.reducedMotion;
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

      ctx.globalAlpha = baseAlpha * (isDark ? 0.78 : 0.75);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.strokeStyle = pal.branchOut; ctx.lineWidth = n.w + 1.2; ctx.stroke();
      ctx.strokeStyle = pal.branchMain; ctx.lineWidth = n.w * 0.78; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - n.w * 0.15); ctx.quadraticCurveTo(cx, cy - n.w * 0.15, ex, ey - n.w * 0.1);
      ctx.strokeStyle = pal.branchHi; ctx.lineWidth = Math.max(0.65, n.w * 0.24); ctx.stroke();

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
    var m = comp ? Math.max(135, comp.left - s.left - 24) : s.width * 0.20;
    return clamp(m * 0.42, 74, 114);
  }

  // =========================================================================
  //  🌸 春 · 淡雅水彩骨骼樱枝、凤尾彩蝶、剪影飞燕、三叶草草丛与花粉光尘
  // =========================================================================
  function createSpringScene() {
    var wind = NS.art.createWindField({ baseMean: 13, surgeMax: 125, sustainedMax: 90 });
    var weather = NS.art.createWeatherSystem('spring');
    var sky = createSkySystem();
    var trees = [], grass = [], petals = [], rested = [], butterflies = [], swallows = [];
    var motes = [], bokeh = [], glints = [], ribbons = [], drizzle = [];
    var drawList = [], flowerPts = [];
    var swallowTimer = 11, lastState = null, prevPhase = 'clear';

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
      ribbons = []; glints = [];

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

      if (!rm && wv.wind > 0.52 && Math.random() < dt * 1.4 && ribbons.length < 3) {
        ribbons.push({ x: s.left - 180, y: rand(s.top + s.height * 0.16, s.top + s.height * 0.72), len: rand(180, 290), amp: rand(16, 28), vx: rand(380, 500), a: rand(0.30, 0.54) });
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

      // 凤尾彩蝶寻花落脚（入夜或细雨时静静栖息花梢，飞舞时洒下珠光鳞粉）
      var restingTime = dn.nightness > 0.62 || wv.precip > 0.35;
      for (var b = 0; b < butterflies.length; b++) {
        var bf = butterflies[b];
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
          bf.flap += dt * (restingTime ? 0.9 : 2.4) * (rm ? 0.3 : 1);
          if (!restingTime) bf.timer -= dt;
          if (bf.timer <= 0 && !restingTime) { bf.mode = 'fly'; bf.vy = -52; pickButterflyTarget(bf, s); }
        }
      }

      // 晴空飞燕（稳居高空天幕区，绝不横穿正文；入夜与雨天归巢）
      if (!rm) {
        if (!restingTime) swallowTimer -= dt;
        if (!restingTime && swallowTimer <= 0 && swallows.length === 0) {
          var dir = Math.random() < 0.7 ? 1 : -1;
          var y0 = s.top + rand(34, Math.min(108, s.height * 0.13));
          for (var w = 0; w < 2; w++) {
            var sx = dir > 0 ? s.left - 60 - w * 72 : s.right + 60 + w * 72;
            swallows.push({ x: sx, y0: y0 + w * rand(18, 28), y: y0, vy: 0, dir: dir, sp: rand(160, 205), t: rand(0, 3), wt: rand(0, 5), sc: w ? 0.82 : 1.0 });
          }
          swallowTimer = rand(10, 16);
        }
        for (var swi = swallows.length - 1; swi >= 0; swi--) {
          var sw = swallows[swi];
          sw.t += dt; sw.wt += dt; sw.x += sw.dir * sw.sp * dt;
          sw.y = sw.y0 + Math.sin(sw.t * 1.35) * 18 + Math.sin(sw.t * 0.6) * 8;
          sw.vy = Math.cos(sw.t * 1.35) * 18 * 1.35;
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
      var open = b.mode === 'fly' ? Math.cos(b.flap) : 0.58 + 0.42 * Math.cos(b.flap);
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
      var cyc = s.wt % 2.2, flapping = cyc < 1.25;
      var w = flapping ? Math.sin(s.wt * 14.5) : 0.36 + Math.sin(s.wt * 2.2) * 0.08;
      var pitch = Math.atan2(s.vy, s.sp) * 0.55;
      ctx.save();
      ctx.globalAlpha *= (isDark ? 0.86 : 0.78);
      ctx.translate(s.x, s.y); ctx.scale(s.dir * s.sc, s.sc); ctx.rotate(pitch);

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
      drawAmbientWash(ctx, st, pal, isDark);
      drawSunbeams(ctx, st, pal.ray, isDark, wind.noise2, dn.sunAlpha * (1 - wv.cloudCover * 0.8));
      drawBokehOrbs(ctx, st, bokeh, isDark);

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

      // 高空剪影飞燕
      for (var swi = 0; swi < swallows.length; swi++) drawAnimeSwallow(ctx, pal, swallows[swi], isDark);

      // 骨骼樱枝 + 花叶花苞
      renderSkeletalTrees(ctx, trees, wind, st, pal, isDark, drawList);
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

      // 淡雅水彩底角花草丛（弯曲草叶 + 三叶草 + 格桑花/樱花）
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

      // 输入框上沿停瓣
      var comp = st.layout.composer;
      if (comp) {
        for (var rk = 0; rk < rested.length; rk++) {
          var rItem = rested[rk];
          drawSprite(ctx, st.bank.get(rItem.kind), comp.left + rItem.tNorm * comp.width, comp.top - 1.5, rItem.sc, rItem.sc * 0.55, rItem.rot, 0.9);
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
      // 凤尾彩蝶
      for (var b = 0; b < butterflies.length; b++) drawAnimeButterfly(ctx, st, butterflies[b], isDark);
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
      }
    }

    function onClick(x, y) {
      if (!lastState || lastState.reducedMotion) return false;
      if (sky.onClick(x, y, lastState)) return true;
      var s = lastState.layout.stage;
      var pal = getPalette(lastState, 'spring');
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
      // 2) 点击左上/右上樱花枝：枝条微震，簌簌飘落一阵樱吹雪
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
      return false;
    }

    function getAudioState() {
      return { rain: weather.values.precip * 0.65, wind: weather.values.wind * 0.78 };
    }

    function resize(st) { buildScenery(st); sky.init(st); }

    return {
      init: init, resize: resize, update: update, renderBack: renderBack, renderFront: renderFront,
      triggerEvent: triggerEvent, onTyping: onTyping, onSend: onSend, onClick: onClick, getAudioState: getAudioState,
      getDebugState: function () { return { weatherPhase: weather.getPhase(), petals: petals.length, butterflies: butterflies.length, swallows: swallows.length, rested: rested.length, hasMeteor: sky.hasMeteor() }; }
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
    var rainDrops = [], ripples = [], splashes = [], fireflies = [], bokeh = [], motes = [];
    var frog = null, dragonfly = null, dragonflyTimer = 5, lastState = null;
    var lightning = null, lightningTimer = 2.6, sheetTimer = 1.8, flashAlpha = 0;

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

    function addRipple(x, y, maxR, countSplash) {
      if (ripples.length > 52) ripples.shift();
      ripples.push({ x: x, y: y, r: 1.8, maxR: maxR || rand(10, 22), a: 0.74 });
      var ns = countSplash || 2;
      for (var i = 0; i < ns && splashes.length < 48; i++) {
        splashes.push({ x: x, y: y, vx: rand(-42, 42), vy: rand(-82, -32), life: rand(0.18, 0.36), maxLife: 0.36 });
      }
    }

    function spawnLightning(s) {
      // 在左上或右上留白天空区生成淡雅二次元多叉闪电（绝不压在正中正文上）
      var onLeft = Math.random() < 0.5;
      var margin = Math.min(270, s.width * 0.23);
      var x = onLeft ? rand(s.left + 44, s.left + margin) : rand(s.right - margin, s.right - 44);
      var y = s.top;
      var mainPts = [[x, y]];
      var branches = [];
      var targetY = s.top + rand(s.height * 0.36, s.height * 0.58);
      while (y < targetY) {
        y += rand(20, 42);
        x += rand(-28, 28);
        x = onLeft ? clamp(x, s.left + 16, s.left + margin + 36) : clamp(x, s.right - margin - 36, s.right - 16);
        mainPts.push([x, y]);
        if (branches.length < 4 && y > s.top + 48 && Math.random() < 0.48) {
          var bx = x, by = y, bPts = [[bx, by]];
          var bDir = Math.random() < 0.5 ? -1 : 1;
          var segs = 3 + ((Math.random() * 2) | 0);
          var minBX = onLeft ? s.left + 12 : s.right - margin - 40;
          var maxBX = onLeft ? s.left + margin + 40 : s.right - 12;
          for (var k = 0; k < segs; k++) {
            bx = clamp(bx + bDir * rand(14, 30) + rand(-6, 6), minBX, maxBX);
            by += rand(16, 32);
            bPts.push([bx, by]);
            // 偶发三级细叉（严格限制在侧边天空留白内）
            if (k === 1 && branches.length < 4 && Math.random() < 0.42) {
              var tx1 = clamp(bx - bDir * rand(10, 20), minBX, maxBX);
              var tx2 = clamp(bx - bDir * rand(16, 28), minBX, maxBX);
              branches.push([[bx, by], [tx1, by + rand(14, 24)], [tx2, by + rand(26, 40)]]);
            }
          }
          branches.push(bPts);
        }
      }
      lightning = { main: mainPts, branches: branches, life: 0.68, max: 0.68 };
      flashAlpha = 0.22; // 柔和云层瞬闪，兼具戏剧感又不刺眼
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
      lightning = null; flashAlpha = 0; lightningTimer = 2.4; sheetTimer = 1.6;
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
        croak: 0, croakTimer: rand(4.5, 9.0)
      };

      var comp = st.layout.composer;
      var dfX = clamp(comp ? comp.left - 34 : s.left + 115, s.left + 28, s.right - 28);
      var dfY = comp ? comp.top - 12 : s.bottom - 88;
      dragonfly = st.reducedMotion ? null : {
        x: dfX, y: dfY, tx: dfX, ty: dfY, phase: 'hover', timer: rand(4, 6)
      };
      dragonflyTimer = rand(10, 16);
    }

    function triggerEvent(name) {
      if (lastState && lastState.reducedMotion) return;
      var s = lastState ? lastState.layout.stage : { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 };
      var comp = lastState ? lastState.layout.composer : null;
      if (name === 'rain') {
        weather.forceState('rain', true);
        prevPhase = weather.getPhase();
        rainIntensity = 0.88; stormIntensity = 0;
        wind.setSustained(0.24);
        for (var i = 0; i < 6; i++) {
          if (comp) addRipple(rand(comp.left + 20, comp.right - 20), comp.top + 1, rand(10, 18), 2);
          addRipple(rand(s.left + 40, s.right - 40), s.bottom - 6, rand(12, 22), 2);
        }
      } else if (name === 'storm') {
        weather.forceState('storm', true);
        prevPhase = weather.getPhase();
        rainIntensity = 1.0; stormIntensity = 1.0;
        wind.setSustained(0.88);
        wind.triggerSurge(1.0, s.width);
        spawnLightning(s);
        lightningTimer = rand(1.8, 3.4);
        for (var k = 0; k < 8; k++) {
          if (comp) addRipple(rand(comp.left + 16, comp.right - 16), comp.top + 1, rand(12, 22), 3);
          addRipple(rand(s.left + 30, s.right - 30), s.bottom - 6, rand(14, 24), 3);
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
      prevPhase = curPhase;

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
            if (Math.random() < (0.42 + stormIntensity * 0.25)) addRipple(rd.x, s.bottom - 5, rand(11, 22), stormIntensity > 0.4 ? 3 : 2);
            rainDrops[i] = spawnDrop(s, false);
          } else if (rd.x < s.left - 80) {
            rainDrops[i] = spawnDrop(s, false);
          }
        }
      }

      for (var r = ripples.length - 1; r >= 0; r--) {
        ripples[r].r += dt * (36 + stormIntensity * 14);
        ripples[r].a -= dt * 1.4;
        if (ripples[r].a <= 0 || ripples[r].r >= ripples[r].maxR) ripples.splice(r, 1);
      }
      for (var sp = splashes.length - 1; sp >= 0; sp--) {
        var sl = splashes[sp];
        sl.vy += 340 * dt; sl.x += sl.vx * dt; sl.y += sl.vy * dt; sl.life -= dt;
        if (sl.life <= 0) splashes.splice(sp, 1);
      }

      // 挤压拉伸动漫青蛙状态机（雷暴时乖巧躲在荷叶上低蹲）
      var anchor = resolveCornerAnchor(st.layout, true, 118);
      frog.homeX = anchor.x; frog.homeY = s.bottom - 26;
      frog.landSquash = Math.max(0, frog.landSquash - dt * 3.8);
      if (frog.state === 'idle') {
        frog.timer -= dt;
        if (frog.timer <= 0) {
          if (!rm && stormIntensity < 0.45 && Math.random() < (rainIntensity > 0.3 ? 0.56 : 0.38)) {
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

      // 晴夏白昼蜻蜓（入夜或下雨时离开）
      if (!rm && rainIntensity < 0.2 && dn.daylight > 0.42) {
        if (!dragonfly) {
          dragonflyTimer -= dt;
          if (dragonflyTimer <= 0) {
            var targetX = clamp(comp ? comp.left - 34 : s.left + 115, s.left + 28, s.right - 28);
            var targetY = comp ? comp.top - 12 : s.bottom - 88;
            dragonfly = { x: s.left - 40, y: targetY - 70, tx: targetX, ty: targetY, phase: 'enter', timer: rand(3.5, 5.5) };
            dragonflyTimer = rand(12, 20);
          }
        } else {
          if (dragonfly.phase === 'enter') {
            dragonfly.x = lerp(dragonfly.x, dragonfly.tx, dt * 2.6);
            dragonfly.y = lerp(dragonfly.y, dragonfly.ty, dt * 2.6);
            if (Math.hypot(dragonfly.x - dragonfly.tx, dragonfly.y - dragonfly.ty) < 6) dragonfly.phase = 'hover';
          } else if (dragonfly.phase === 'hover') {
            dragonfly.timer -= dt;
            if (dragonfly.timer <= 0) dragonfly.phase = 'exit';
          } else {
            dragonfly.x += 170 * dt; dragonfly.y -= 65 * dt;
            if (dragonfly.x > s.right + 60 || dragonfly.y < s.top - 60) dragonfly = null;
          }
        }
      } else if ((rainIntensity > 0.35 || dn.daylight <= 0.42) && dragonfly) {
        dragonfly.phase = 'exit';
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
      sky.render(ctx, st, wv);
      drawAmbientWash(ctx, st, pal, isDark);

      // 晴天散景与柔和阳光光束（随昼夜与云量自然渐隐）
      if (stormIntensity < 0.6) {
        drawBokehOrbs(ctx, st, bokeh, isDark);
        drawSunbeams(ctx, st, [216, 246, 255], isDark, wind.noise2, (1 - rainIntensity * 0.75) * 0.75 * dn.sunAlpha);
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

      // 雷暴雨柔光云闪 + 二次元分叉闪电（仅出现在左上/右上天空留白）
      if (flashAlpha > 0.005) {
        ctx.save();
        var fg = ctx.createLinearGradient(0, s.top, 0, s.top + s.height * 0.58);
        fg.addColorStop(0, 'rgba(220, 234, 255, ' + flashAlpha + ')');
        fg.addColorStop(0.55, 'rgba(220, 234, 255, ' + (flashAlpha * 0.42) + ')');
        fg.addColorStop(1, 'rgba(220, 234, 255, 0)');
        ctx.fillStyle = fg;
        ctx.fillRect(s.left, s.top, s.width, s.height * 0.58);
        if (lightning && lightning.main && lightning.main.length) {
          var lx = lightning.main[0][0], ly = s.top + 10, lr = Math.max(s.width * 0.28, 220);
          var frg = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
          frg.addColorStop(0, 'rgba(232, 244, 255, ' + (flashAlpha * 1.15) + ')');
          frg.addColorStop(0.5, 'rgba(216, 232, 255, ' + (flashAlpha * 0.4) + ')');
          frg.addColorStop(1, 'rgba(216, 232, 255, 0)');
          ctx.fillStyle = frg;
          ctx.fillRect(s.left, s.top, s.width, Math.min(s.height, lr + 20));
        }
        ctx.restore();
      }
      if (lightning) {
        var lk = lightning.life / lightning.max;
        // 双脉冲自然闪烁曲线（主闪 → 微暗 → 二次电弧复亮 → 淡出）
        var flicker = lk > 0.72 ? 1.0 : (lk > 0.56 ? 0.28 : (lk > 0.38 ? 0.92 : lk / 0.38));
        ctx.save();
        ctx.globalAlpha *= flicker;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        function strokeBolt(pts, wOuter, wMid, wCore) {
          ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
          for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          ctx.strokeStyle = isDark ? 'rgba(148, 178, 255, 0.24)' : 'rgba(128, 158, 232, 0.26)';
          ctx.lineWidth = wOuter; ctx.stroke();
          ctx.strokeStyle = pal.lightningGlow;
          ctx.lineWidth = wMid; ctx.stroke();
          ctx.strokeStyle = isDark ? '#ffffff' : pal.lightning;
          ctx.lineWidth = wCore; ctx.stroke();
        }
        strokeBolt(lightning.main, 13.0, 5.5, 2.2);
        for (var bi = 0; bi < lightning.branches.length; bi++) strokeBolt(lightning.branches[bi], 7.0, 3.2, 1.15);
        ctx.restore();
      }

      // 角落荷叶与粉荷（随风与雨滴自然轻晃）
      var anchor = resolveCornerAnchor(st.layout, true, 118);
      var bobFreq = stormIntensity > 0.3 ? 6.0 : (rainIntensity > 0.2 ? 4.0 : 1.3);
      var bobAmp = stormIntensity > 0.3 ? 3.4 : (rainIntensity > 0.2 ? 2.2 : 1.0);
      var bob = st.reducedMotion ? 0 : Math.sin(st.time * bobFreq) * bobAmp;
      var leafSp = st.bank.get('lotusLeaf'), budSp = st.bank.get('lotusBud');
      drawSprite(ctx, leafSp, anchor.x, s.bottom - 18 + bob, anchor.isRight ? 0.96 : -0.96, 0.96, bob * 0.008, isDark ? 0.88 : 0.90);
      drawSprite(ctx, budSp, anchor.x + (anchor.isRight ? 46 : -46), s.bottom - 20 + bob * 0.8, 0.88, 0.88, Math.sin(st.time * 1.4) * (0.04 + stormIntensity * 0.08), 0.92);

      var oppX = anchor.isRight ? (s.left + 88) : (s.right - 88);
      if (anchor.isRight || !st.layout.bottomRightOccupied) {
        drawSprite(ctx, leafSp, oppX, s.bottom - 12 - bob * 0.6, anchor.isRight ? -0.68 : 0.68, 0.68, 0, 0.78);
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

      // 同心涟漪与溅射水珠
      ctx.save();
      var baseA = ctx.globalAlpha;
      for (var r = 0; r < ripples.length; r++) {
        var rp = ripples[r];
        ctx.globalAlpha = baseA * clamp(rp.a, 0, 1);
        ctx.strokeStyle = pal.ripple; ctx.lineWidth = 1.05;
        ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.32, 0, 0, TAU); ctx.stroke();
      }
      for (var sp = 0; sp < splashes.length; sp++) {
        var sl = splashes[sp];
        ctx.globalAlpha = baseA * clamp(sl.life / sl.maxLife, 0, 1) * 0.82;
        ctx.fillStyle = pal.droplet;
        ctx.beginPath(); ctx.arc(sl.x, sl.y, 1.5, 0, TAU); ctx.fill();
      }
      ctx.restore();

      // 挤压拉伸二次元青蛙 + 偶发鼓腮轻鸣声波 + 深夜打瞌睡闭眼
      var dnF = getDayNight(st);
      var frogSleeping = dnF.nightness > 0.65 && frog.state === 'idle' && frog.croak <= 0.05 && stormIntensity < 0.35;
      var frogKey = frog.state === 'jump' ? 'frogJump' : frog.state === 'crouch' ? 'frogCrouch' : (frog.state === 'blink' || frogSleeping) ? 'frogBlink' : 'frogIdle';
      var breath = frog.state === 'idle' ? (1 + (frogSleeping ? 0.016 : 0.024) * Math.sin(st.time * (frogSleeping ? 1.8 : 3.1))) : 1;
      var stormDuck = (frog.state === 'idle' && stormIntensity > 0.45) ? 0.88 : 1;
      var croakPuff = frog.croak > 0 ? Math.sin(frog.croak * Math.PI) : 0;
      var sqX = 1 + frog.landSquash * 0.16 + croakPuff * 0.08 + (frog.state === 'jump' ? -0.08 : 0);
      var sqY = (1 - frog.landSquash * 0.14 + croakPuff * 0.04 + (frog.state === 'jump' ? 0.1 : 0)) * breath * stormDuck;
      drawSprite(ctx, st.bank.get(frogKey), frog.x, frog.y, 0.86 * sqX * (frog.state === 'jump' ? frog.dir : 1), 0.86 * sqY, frogSleeping ? Math.sin(st.time * 1.1) * 0.04 : 0, 0.96);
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

      // 晴天蜻蜓 + 实时高频扇动虹彩透明双翅
      if (dragonfly) {
        var hoverY = st.reducedMotion ? 0 : Math.sin(st.time * 12) * 1.4;
        var dfRot = st.reducedMotion ? 0 : Math.sin(st.time * 3) * 0.05;
        var dfx = dragonfly.x, dfy = dragonfly.y + hoverY;
        if (!st.reducedMotion) {
          ctx.save();
          ctx.translate(dfx, dfy - 2);
          ctx.rotate(dfRot);
          var wb = Math.sin(st.time * 48);
          ctx.fillStyle = isDark ? 'rgba(202, 240, 255, 0.24)' : 'rgba(168, 220, 248, 0.28)';
          for (var side = -1; side <= 1; side += 2) {
            ctx.save();
            ctx.rotate(side * (0.22 + wb * 0.22));
            ctx.beginPath(); ctx.ellipse(side * 12, -2, 13, 3.2, side * -0.15, 0, TAU); ctx.fill();
            ctx.beginPath(); ctx.ellipse(side * 10, 3, 10, 2.6, side * 0.12, 0, TAU); ctx.fill();
            ctx.restore();
          }
          ctx.restore();
        }
        drawSprite(ctx, st.bank.get('dragonfly'), dfx, dfy, 0.82, 0.82, dfRot, 0.88);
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
    }

    function onTyping(xNorm) {
      if (!lastState || lastState.reducedMotion) return;
      var comp = lastState.layout.composer;
      if (!comp) return;
      var tx = comp.left + comp.radius + clamp(xNorm, 0.06, 0.94) * Math.max(20, comp.width - comp.radius * 2);
      addRipple(tx, comp.top + 1, rand(11, 18), 3);
    }

    function onSend() {
      if (!lastState || lastState.reducedMotion) return;
      var comp = lastState.layout.composer;
      if (!comp) return;
      for (var i = 0; i < 4; i++) {
        var tx = comp.left + comp.radius + ((i + 0.5) / 4) * Math.max(20, comp.width - comp.radius * 2);
        addRipple(tx, comp.top + 1, rand(14, 22), 2);
      }
    }

    function onClick(x, y) {
      if (!lastState || lastState.reducedMotion) return false;
      if (sky.onClick(x, y, lastState)) return true;
      var s = lastState.layout.stage, comp = lastState.layout.composer;
      var anchor = resolveCornerAnchor(lastState.layout, true, 118);
      // 1) 点击青蛙：鼓腮“呱”一声并立刻抛物线跳走！
      if (frog && Math.hypot(x - frog.x, y - (frog.y - 14)) <= 46) {
        frog.croak = 1.0;
        if (typeof lastState.onCroak === 'function') lastState.onCroak();
        addRipple(frog.x, frog.y + 4, 24, 5);
        frog.state = 'jump';
        frog.hopProgress = 0;
        frog.fromX = frog.x;
        frog.fromY = frog.y;
        if (!frog.onComposer && comp) {
          frog.toX = anchor.isRight ? (comp.right - 44) : (comp.left + 44);
          frog.toY = comp.top + 3;
          frog.onComposer = true;
        } else if (frog.onComposer) {
          frog.toX = frog.homeX;
          frog.toY = frog.homeY;
          frog.onComposer = false;
        } else {
          var shift = anchor.isRight ? -rand(95, 165) : rand(95, 165);
          frog.toX = clamp(frog.x + shift, s.left + 50, s.right - 50);
          frog.toY = frog.homeY;
        }
        frog.dir = frog.toX >= frog.fromX ? 1 : -1;
        return true;
      }
      // 2) 点击角落荷叶/粉荷：溅起露珠涟漪
      if (Math.hypot(x - anchor.x, y - (s.bottom - 22)) <= 72) {
        addRipple(x, s.bottom - 8, 22, 4);
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      return false;
    }

    function getAudioState() {
      return { rain: rainIntensity, wind: weather.values.wind };
    }

    function resize(st) {
      lastState = st; ripples = []; splashes = [];
      sky.init(st);
      var s = st.layout.stage;
      var comp = st.layout.composer;
      var anchor = resolveCornerAnchor(st.layout, true, 118);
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
      triggerEvent: triggerEvent, onTyping: onTyping, onSend: onSend, onClick: onClick, getAudioState: getAudioState,
      getDebugState: function () {
        return {
          weatherPhase: weather.getPhase(),
          rainIntensity: rainIntensity,
          stormIntensity: stormIntensity,
          rainbow: weather.values.rainbow,
          hasLightning: !!lightning,
          ripples: ripples.length,
          frogState: frog ? frog.state : null,
          frogX: frog ? frog.x : 0,
          frogY: frog ? frog.y : 0,
          hasDragonfly: !!dragonfly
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
    var trees = [], reeds = [], leaves = [], settled = [], ribbons = [], motes = [], bokeh = [], flecks = [], mistDrops = [];
    var drawList = [], leafPts = [];
    var geese = null, geeseTimer = 11, gust = 0, prevPhase = 'clear', lastState = null;

    function autumnItemFactory(t, depth, tip) {
      var roll = Math.random();
      var kind = tip ? (roll < 0.6 ? 'maple' : 'ginkgo') : (roll < 0.48 ? 'maple' : roll < 0.86 ? 'ginkgo' : 'birch');
      return { t: t, side: Math.random() < 0.5 ? -1 : 1, off: rand(0.4, 1.15), kind: kind, sc: rand(0.56, 0.86), ph: rand(0, TAU), sp: rand(1.4, 2.6) };
    }

    function buildScenery(st) {
      var s = st.layout.stage;
      var L = marginForBranches(st);
      trees = [
        buildSkeletalTree(s.left - 8, s.top - 10, 1, L * 0.96, 6.4, 3, autumnItemFactory),
        buildSkeletalTree(s.right + 8, s.top - 8, -1, L * 0.78, 5.4, 2, autumnItemFactory)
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
        speed: rand(44, 58), wingT: 0,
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

      ribbons = []; flecks = [];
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

      // 大风吹起输入框上沿停留的落叶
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
        if (geese) {
          geese.wingT += dt * 4.4;
          geese.x += geese.speed * dt;
          geese.y += Math.sin(st.time * 0.45) * 4 * dt;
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
    }

    function renderBack(ctx, st) {
      var pal = getPalette(st, 'autumn');
      var isDark = st.theme === 'dark';
      var s = st.layout.stage, comp = st.layout.composer;
      var dn = getDayNight(st);
      var wv = weather.values;
      leafPts.length = 0;

      sky.render(ctx, st, wv);
      drawAmbientWash(ctx, st, pal, isDark);
      drawSunbeams(ctx, st, pal.ray, isDark, wind.noise2, 0.9 * dn.sunAlpha * (1 - wv.cloudCover * 0.78));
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

      // 高空人字形南飞大雁（平滑连续展翅与滑翔）
      if (geese) {
        ctx.save();
        ctx.globalAlpha *= (isDark ? 0.86 : 0.80);
        for (var b = 0; b < geese.birds.length; b++) {
          var off = geese.birds[b];
          var ph = geese.wingT + b * 0.75;
          var sc = b === 0 ? 0.92 : (0.76 + (b % 2) * 0.08);
          drawAnimeGoose(ctx, pal, geese.x + off[0], geese.y + off[1] + Math.sin(ph) * 2.2, sc, ph, isDark, dn.duskness);
        }
        ctx.restore();
      }

      // 骨骼秋枫银杏枝
      renderSkeletalTrees(ctx, trees, wind, st, pal, isDark, drawList);
      for (var di = 0; di < drawList.length; di++) {
        var d = drawList[di], it = d.it;
        var fl = st.reducedMotion ? 0 : (Math.sin(st.time * it.sp + it.ph) * 0.22 + (d.wx - wind.state.base) * 0.005);
        var lx = d.x + Math.cos(d.ang + it.side * it.off) * 5, ly = d.y + Math.sin(d.ang + it.side * it.off) * 5;
        drawSprite(ctx, st.bank.get(it.kind), lx, ly, it.sc, it.sc * (0.78 + 0.22 * Math.cos(st.time * it.sp + it.ph)), d.ang + fl, 0.9);
        leafPts.push(lx, ly);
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

      // 输入框上沿停留落叶
      if (comp) {
        for (var k = 0; k < settled.length; k++) {
          var sl = settled[k];
          var sx = comp.left + comp.radius + sl.tNorm * Math.max(20, comp.width - comp.radius * 2);
          var shiver = st.reducedMotion ? 0 : Math.sin(st.time * (3 + gust * 12) + k) * (0.03 + gust * 0.16);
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
      // 1) 点击左上/右上枫杏枝：阵风微拂并洒下一片翻滚红枫银杏
      if ((x < s.left + 260 && y < s.top + 220) || (x > s.right - 260 && y < s.top + 220)) {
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
      // 2) 点击底角秋日芒草：吹散一团轻盈白色芒草绒毛随风飘远
      if (y > s.bottom - 125 && (x < s.left + 250 || x > s.right - 250)) {
        wind.triggerSurge(0.55, s.width);
        for (var m = 0; m < 10 && motes.length < 80; m++) {
          motes.push({ x: x + rand(-28, 28), y: y + rand(-18, 12), vx: rand(30, 95), vy: rand(-62, -18), life: 0, max: rand(2.2, 4.0), sz: rand(5, 9), col: '255,250,236', ph: rand(0, TAU), seed: rand(0, 99) });
        }
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      return false;
    }

    function getAudioState() {
      return { rain: weather.values.precip * 0.55, wind: gust };
    }

    function resize(st) { buildScenery(st); sky.init(st); }

    return {
      init: init, resize: resize, update: update, renderBack: renderBack, renderFront: renderFront,
      triggerEvent: triggerEvent, onTyping: onTyping, onSend: onSend, onClick: onClick, getAudioState: getAudioState,
      getDebugState: function () {
        return { weatherPhase: weather.getPhase(), gust: gust, settledLeaves: settled.length, flecks: flecks.length, geeseCount: geese ? geese.birds.length : 0, ribbons: ribbons.length };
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
    var trees = [], crystals = [], dust = [], bokeh = [], stars = [], shakePuffs = [], ribbons = [], snowPile = [], breathPuffs = [], emoteBubbles = [];
    var drawList = [], scarfNodes = [];
    var frostLevel = 0.55, blizzardIntensity = 0, prevPhase = 'snow';
    var shakeTimer = 7, shakeAmt = 0, happyTimer = 0, wakeTimer = 0, sleepZTimer = 1.2, snowmanSleeping = false;
    var blinkTimer = 3.5, blinkAmt = 0, breathTimer = 2.6, snowmanX = 0, lastState = null;

    function winterItemFactory(t, depth, tip) {
      return { t: t, side: Math.random() < 0.5 ? -1 : 1, off: rand(0.4, 1.1), kind: tip ? 'berry' : 'crystal', sc: rand(0.45, 0.75), ph: rand(0, TAU) };
    }

    function buildScenery(st) {
      var s = st.layout.stage;
      var L = marginForBranches(st) * 0.85;
      trees = [
        buildSkeletalTree(s.left - 8, s.top - 8, 1, L, 5.4, 2, winterItemFactory),
        buildSkeletalTree(s.right + 8, s.top - 8, -1, L * 0.86, 4.8, 2, winterItemFactory)
      ];
      snowmanX = resolveCornerAnchor(st.layout, true, 82).x;
    }

    function initScarf(ax, ay) {
      scarfNodes = [];
      for (var i = 0; i < 6; i++) {
        scarfNodes.push({ x: ax + i * 7.5, y: ay + i * 3.0, px: ax + i * 7.5, py: ay + i * 3.0 });
      }
    }

    function spawnCrystal(s, seeded) {
      var z = Math.random() < 0.25 ? rand(0.45, 0.65) : rand(0.72, 1.25);
      return {
        x: seeded ? rand(s.left - 40, s.right + 40) : rand(s.left - 140, s.right + 40),
        y: seeded ? rand(s.top - 10, s.bottom) : rand(s.top - 36, s.top - 6),
        z: z, vx: rand(-8, 14), vy: rand(22, 46) * z,
        rot: rand(0, TAU), vr: rand(-0.65, 0.65),
        sz: rand(0.38, 0.74), alpha: rand(0.66, 0.94),
        kind: pick(['snowCrystal1', 'snowCrystal2', 'snowCrystal3'])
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

      var nCrys = st.reducedMotion ? 16 : 38;
      var nDust = st.reducedMotion ? 26 : 86;
      crystals = [];
      for (var i = 0; i < nCrys; i++) crystals.push(spawnCrystal(s, true));

      dust = [];
      for (var d = 0; d < nDust; d++) {
        dust.push({ x: rand(s.left, s.right), y: rand(s.top, s.bottom), r: rand(1.1, 2.8), vy: rand(16, 36), vx: rand(-6, 12), ph: rand(0, TAU), a: rand(0.42, 0.85) });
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
      shakePuffs = []; ribbons = []; breathPuffs = []; emoteBubbles = [];
      // 初始输入框微雪堆积（借鉴 greywen/web-weather SnowPile，限高 <= 11px 绝不挡字）
      snowPile = [];
      for (var sp0 = 0; sp0 < 22; sp0++) {
        snowPile.push({ tNorm: rand(0.03, 0.97), r: rand(3.2, 6.2), life: rand(0.7, 1.0) });
      }
      initScarf(snowmanX + 9, s.bottom - 48);
    }

    function triggerEvent(name) {
      if (lastState && lastState.reducedMotion) return;
      var s = lastState ? lastState.layout.stage : { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 };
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

    function updateScarf(dt, st, ax, ay) {
      if (!scarfNodes.length) initScarf(ax, ay);
      var s = st.layout.stage;
      var wv = st.reducedMotion ? [14, 0] : wind.at(ax, ay, st.time, s.width);
      scarfNodes[0].x = ax; scarfNodes[0].y = ay;
      var segLen = 7.4;
      // 帧率无关 Verlet 阻尼与加速度（60Hz / 120Hz 表现一致）
      var step = Math.min(dt, 0.033);
      var damp = Math.pow(0.88, step * 60);
      var accScale = step * step * 16;
      for (var i = 1; i < scarfNodes.length; i++) {
        var nd = scarfNodes[i];
        var vx = (nd.x - nd.px) * damp;
        var vy = (nd.y - nd.py) * damp;
        nd.px = nd.x; nd.py = nd.y;
        var wave = Math.sin(st.time * (3.5 + blizzardIntensity * 9) - i * 0.8) * (42 + blizzardIntensity * 120);
        nd.x += vx + (Math.max(24, wv[0] * 1.45) + 45) * accScale;
        nd.y += vy + (55 + wave * 0.35 - blizzardIntensity * 38) * accScale;
      }
      for (var iter = 0; iter < 4; iter++) {
        scarfNodes[0].x = ax; scarfNodes[0].y = ay;
        for (var j = 1; j < scarfNodes.length; j++) {
          var a = scarfNodes[j - 1], b = scarfNodes[j];
          var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
          var diff = (d - segLen) / d;
          if (j === 1) { b.x -= dx * diff; b.y -= dy * diff; }
          else { a.x += dx * diff * 0.4; a.y += dy * diff * 0.4; b.x -= dx * diff * 0.6; b.y -= dy * diff * 0.6; }
        }
      }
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
        shakeTimer = 0.8; // 暴风雪停歇后雪人抖一抖雪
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
        c.rot += c.vr * (1 + blizzardIntensity * 1.8) * dt * mul;
        c.vx = lerp(c.vx, wvC[0] * c.z * (0.65 + blizzardIntensity * 0.65), dt * 1.8);
        c.vy = lerp(c.vy, (26 + blizzardIntensity * 48) * c.z, dt * 1.5);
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

      var dustActive = Math.ceil(dust.length * (0.55 + 0.45 * blizzardIntensity));
      for (var d = 0; d < dustActive; d++) {
        var p = dust[d], dw = wind.at(p.x, p.y, st.time, s.width);
        p.ph += dt * 0.9 * mul;
        p.x += (dw[0] * (0.45 + blizzardIntensity * 0.9) + Math.sin(p.ph) * 8) * dt * mul;
        p.y += (p.vy * (1 + blizzardIntensity * 1.4)) * dt * mul;
        if (p.y > s.bottom + 8 || p.x > s.right + 16) {
          p.y = Math.random() < blizzardIntensity * 0.5 ? rand(s.top, s.bottom) : s.top - 8;
          p.x = Math.random() < blizzardIntensity * 0.5 ? s.left - 8 : rand(s.left - 40, s.right);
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

      // 雪人昼夜作息（夜晚安睡飘 zZ、清晨呵气、偶发抖雪、眨眼与笑眼 + 绳索红围巾物理）
      snowmanSleeping = dn.nightness > 0.62 && wakeTimer <= 0 && happyTimer <= 0 && blizzardIntensity < 0.55;
      if (!rm) {
        wakeTimer = Math.max(0, wakeTimer - dt);
        happyTimer = Math.max(0, happyTimer - dt);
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

      updateScarf(dt, st, snowmanX + 10 * 0.92, s.bottom - 2 - 47 * 0.92);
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
      glowG.addColorStop(0.55, 'rgba(170,210,255,' + (0.22 * f) + ')');
      glowG.addColorStop(1, 'rgba(170,210,255,0)');
      ctx.fillStyle = glowG;
      ctx.fillRect(comp.left, y - 16, comp.width, 26);

      var frostSp = st.bank.get('frostCorner');
      drawSprite(ctx, frostSp, comp.left - 2, y - 3, 0.72, 0.72, 0, 0.82 * f);
      drawSprite(ctx, frostSp, comp.right + 2, y - 3, -0.72, 0.72, 0, 0.82 * f);

      var ridgeH = 5.5 + 4.8 * f;
      ctx.beginPath(); ctx.moveTo(left, y + 1);
      var segs = 7;
      for (var i = 0; i < segs; i++) {
        var x0 = left + (w * i) / segs, x1 = left + (w * (i + 1)) / segs, xm = (x0 + x1) * 0.5;
        var hump = ridgeH * (0.62 + 0.38 * Math.sin(i * 1.9 + 0.6));
        ctx.quadraticCurveTo(xm, y - hump, x1, y + 0.5);
      }
      ctx.lineTo(right, y + 3);
      ctx.quadraticCurveTo((left + right) * 0.5, y + 5, left, y + 3); ctx.closePath();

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
          var pr = Math.min(8.5, pf.r * pf.life);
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

    function drawRopeScarf(ctx, pal) {
      if (scarfNodes.length < 2) return;
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(scarfNodes[0].x, scarfNodes[0].y);
      for (var i = 1; i < scarfNodes.length; i++) ctx.lineTo(scarfNodes[i].x, scarfNodes[i].y);
      ctx.strokeStyle = pal.scarfB; ctx.lineWidth = 9.2; ctx.stroke();
      ctx.strokeStyle = pal.scarfA; ctx.lineWidth = 6.8; ctx.stroke();

      // 奶油白条纹与末尾流苏
      var tail = scarfNodes[scarfNodes.length - 1], prev = scarfNodes[scarfNodes.length - 2];
      var ang = Math.atan2(tail.y - prev.y, tail.x - prev.x);
      var nx = -Math.sin(ang), ny = Math.cos(ang);
      ctx.strokeStyle = pal.scarfStripe; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(prev.x - nx * 3.4, prev.y - ny * 3.4); ctx.lineTo(prev.x + nx * 3.4, prev.y + ny * 3.4);
      for (var f = -1; f <= 1; f++) {
        ctx.moveTo(tail.x + nx * f * 2.6, tail.y + ny * f * 2.6);
        ctx.lineTo(tail.x + Math.cos(ang) * 6.5 + nx * f * 3.0, tail.y + Math.sin(ang) * 6.5 + ny * f * 3.0);
      }
      ctx.stroke();
      ctx.restore();
    }

    function renderBack(ctx, st) {
      var pal = getPalette(st, 'winter');
      var isDark = st.theme === 'dark';
      var s = st.layout.stage;
      sky.render(ctx, st, weather.values);
      drawAmbientWash(ctx, st, pal, isDark);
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

      renderSkeletalTrees(ctx, trees, wind, st, pal, isDark, drawList);
      var berrySp = st.bank.get('winterBerry'), c3 = st.bank.get('snowCrystal3');
      for (var di = 0; di < drawList.length; di++) {
        var d = drawList[di], it = d.it;
        if (it.kind === 'berry') drawSprite(ctx, berrySp, d.x, d.y + 4, it.sc, it.sc, 0, 0.88);
        else drawSprite(ctx, c3, d.x, d.y, it.sc * 0.55, it.sc * 0.55, st.time * 0.2 + it.ph, 0.65);
      }

      // 钻石尘冬日星芒
      for (var k = 0; k < stars.length; k++) {
        var sr = stars[k];
        var al = 0.26 + 0.64 * Math.abs(Math.sin(st.time * sr.sp + sr.ph));
        drawFourPointStar(ctx, sr.x, sr.y, sr.r, isDark ? '#e4f2ff' : '#8cbcf2', al);
      }

      drawComposerSnowRim(ctx, st, pal);

      // 灵动动漫小雪人（夜晚歪头熟睡飘 zZ、白天眨眼/笑眼 ^ ^/寒冬呵气 + 绳索物理红围巾）
      var bodySp = st.bank.get('snowmanBody');
      var baseSway = snowmanSleeping
        ? (0.075 + Math.sin(st.time * 0.85) * 0.014)
        : (Math.sin(st.time * 1.2) * 0.025 + Math.sin(st.time * 36) * 0.09 * shakeAmt);
      var sway = st.reducedMotion ? (snowmanSleeping ? 0.07 : 0) : baseSway;
      var sc = 0.92;
      ctx.save();
      ctx.translate(snowmanX, s.bottom - 2);
      ctx.rotate(sway);
      drawSprite(ctx, bodySp, 0, 0, sc, sc, 0, 0.96);
      // 睡眠闭眼 ︶ ︶ / 开心笑眼 ^ ^ / 眨眼动画叠加层
      if (snowmanSleeping || happyTimer > 0.05 || blinkAmt > 0.35) {
        ctx.save();
        ctx.scale(sc, sc);
        ctx.fillStyle = pal.snowBodyTop || '#f4f9ff';
        ctx.beginPath(); ctx.arc(-9, -69, 4.3, 0, TAU); ctx.arc(9, -69, 4.3, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#2d3a52'; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
        ctx.beginPath();
        if (happyTimer > 0.05) {
          ctx.arc(-9, -67.5, 3.6, Math.PI * 1.15, Math.PI * 1.85);
          ctx.moveTo(5.6, -68.8);
          ctx.arc(9, -67.5, 3.6, Math.PI * 1.15, Math.PI * 1.85);
        } else if (snowmanSleeping) {
          ctx.arc(-9, -70.5, 3.4, Math.PI * 0.15, Math.PI * 0.85);
          ctx.moveTo(12.2, -69.2);
          ctx.arc(9, -70.5, 3.4, Math.PI * 0.15, Math.PI * 0.85);
        } else {
          ctx.moveTo(-12, -69); ctx.lineTo(-6, -69);
          ctx.moveTo(6, -69); ctx.lineTo(12, -69);
        }
        ctx.stroke();
        ctx.restore();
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
      drawRopeScarf(ctx, pal);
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

      // 细雪尘粒子（暴风雪时加密斜飘）
      ctx.save();
      var baseA = ctx.globalAlpha;
      var dustActive = Math.ceil(dust.length * (0.55 + 0.45 * blizzardIntensity));
      for (var d = 0; d < dustActive; d++) {
        var p = dust[d];
        ctx.globalAlpha = baseA * p.a * (0.72 + 0.28 * Math.sin(st.time * 1.4 + p.ph));
        ctx.fillStyle = pal.snowDust;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
      }
      ctx.restore();

      // 三层景深六角冰晶雪花
      for (var i = 0; i < crystals.length; i++) {
        var c = crystals[i];
        var far = c.z < 0.66, near = c.z > 1.12;
        var sp = (far || near) ? st.bank.getSoft(c.kind) : st.bank.get(c.kind);
        var sc = c.sz * c.z * (near ? 1.25 : 1);
        drawSprite(ctx, sp, c.x, c.y, sc, sc, c.rot, c.alpha * (far ? 0.56 : near ? 0.78 : 0.94));
      }

      // 雪人抖落的雪粉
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
    }

    function onSend() {
      if (!lastState || lastState.reducedMotion) return;
      var comp = lastState.layout.composer;
      var s = lastState.layout.stage;
      wind.triggerSurge(0.7, s.width);
      happyTimer = Math.max(happyTimer, 1.8); // 发消息时小雪人开心笑眼 ^ ^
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
      var s = lastState.layout.stage;
      // 点击小雪人：睡着时轻柔吵醒冒 ? 气泡，醒着时开心笑眼 ^ ^ + 撒雪粉 + 冒 ♥ 气泡
      if (Math.hypot(x - snowmanX, y - (s.bottom - 56)) <= 58) {
        shakeAmt = 1.0;
        for (var sp = 0; sp < 12 && shakePuffs.length < 64; sp++) {
          shakePuffs.push({ x: snowmanX + rand(-22, 22), y: s.bottom - rand(72, 102), vx: rand(-55, 55), vy: rand(-62, -18), r: rand(1.6, 3.2), life: rand(0.55, 0.95), maxLife: 0.95 });
        }
        if (snowmanSleeping) {
          wakeTimer = 4.2;
          snowmanSleeping = false;
          blinkAmt = 1.0;
          emoteBubbles.push({ text: '?', x: snowmanX + 16, y: s.bottom - 102, vx: rand(4, 10), vy: -22, life: 1.8, max: 1.8, sz: 15, col: '#ffe8b6' });
        } else {
          happyTimer = 2.4;
          emoteBubbles.push({ text: '♥', x: snowmanX + 14, y: s.bottom - 102, vx: rand(-6, 10), vy: -24, life: 1.9, max: 1.9, sz: 14, col: '#ffb8ce' });
        }
        if (typeof lastState.onChime === 'function') lastState.onChime();
        return true;
      }
      return false;
    }

    function getAudioState() {
      return { rain: 0, wind: clamp(0.14 + blizzardIntensity * 0.86, 0, 1) };
    }

    function resize(st) {
      lastState = st;
      sky.init(st);
      buildScenery(st);
      var s = st.layout.stage;
      initScarf(snowmanX + 10 * 0.92, s.bottom - 2 - 47 * 0.92);
    }

    return {
      init: init, resize: resize, update: update, renderBack: renderBack, renderFront: renderFront,
      triggerEvent: triggerEvent, onTyping: onTyping, onSend: onSend, onClick: onClick, getAudioState: getAudioState,
      getDebugState: function () {
        return {
          weatherPhase: weather.getPhase(),
          frostLevel: frostLevel,
          blizzardIntensity: blizzardIntensity,
          aurora: weather.values.aurora,
          snowPile: snowPile.length,
          shakePuffs: shakePuffs.length,
          snowmanSleeping: snowmanSleeping,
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
