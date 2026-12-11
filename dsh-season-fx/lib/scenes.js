/* dsh-season-fx v3 · scenes.js
 * 四季唯美动漫生态状态机与分层渲染器（春 / 夏 / 秋 / 冬）。
 * 边框 + 输入框聚光构图，支持无输入框降级、右下角挂件避让与 prefers-reduced-motion。
 */
(function (global) {
  'use strict';

  var NS = global.__DSH_SEASON_FX__ = global.__DSH_SEASON_FX__ || {};
  var SEASONS = ['spring', 'summer', 'autumn', 'winter'];

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function getPalette(state, season) {
    var art = NS.art;
    var theme = state.theme === 'dark' ? 'dark' : 'light';
    return art.PALETTES[theme][season];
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

  function drawAmbientWash(ctx, st, pal, isDark) {
    var s = st.layout.stage;
    // 顶部极淡氛围渐变（中心阅读区保持清透）
    var tc = pal.tint;
    var lg = ctx.createLinearGradient(s.left, s.top, s.left, s.bottom);
    lg.addColorStop(0, 'rgba(' + tc[0] + ',' + tc[1] + ',' + tc[2] + ',' + (isDark ? 0.06 : 0.08) + ')');
    lg.addColorStop(0.35, 'rgba(' + tc[0] + ',' + tc[1] + ',' + tc[2] + ',0)');
    lg.addColorStop(0.76, 'rgba(' + tc[0] + ',' + tc[1] + ',' + tc[2] + ',0)');
    lg.addColorStop(1, 'rgba(' + tc[0] + ',' + tc[1] + ',' + tc[2] + ',' + (isDark ? 0.09 : 0.11) + ')');
    ctx.fillStyle = lg;
    ctx.fillRect(s.left, s.top, s.width, s.height);

    // 底部/输入框下方柔和呼吸光晕
    var gc = pal.glow;
    var cx = st.layout.composer ? (st.layout.composer.left + st.layout.composer.right) * 0.5 : (s.left + s.width * 0.5);
    var cy = s.bottom + 20;
    var rad = Math.max(s.width * 0.52, 420);
    var pulse = 0.88 + 0.12 * Math.sin(st.time * 0.55);
    var rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    rg.addColorStop(0, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',' + ((isDark ? 0.14 : 0.16) * pulse) + ')');
    rg.addColorStop(0.55, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',' + (isDark ? 0.05 : 0.06) + ')');
    rg.addColorStop(1, 'rgba(' + gc[0] + ',' + gc[1] + ',' + gc[2] + ',0)');
    ctx.fillStyle = rg;
    ctx.fillRect(s.left, s.top, s.width, s.height);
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

  function applyMouseBreeze(p, mouse, strength) {
    if (!mouse || !mouse.active) return;
    var dx = p.x - mouse.x;
    var dy = p.y - mouse.y;
    var distSq = dx * dx + dy * dy;
    if (distSq < 9200 && distSq > 1) {
      var dist = Math.sqrt(distSq);
      var f = (1 - dist / 96) * strength;
      p.vx = (p.vx || 0) + (dx / dist) * f * 18 + clamp(mouse.vx * 0.12, -35, 35) * f;
      p.vy = (p.vy || 0) + (dy / dist) * f * 10 + clamp(mouse.vy * 0.08, -25, 25) * f;
    }
  }

  // 解析角落锚点（如果右下角被其它固定挂件占用，自动镜像到左下角或内缩）
  function resolveCornerAnchor(layout, preferRight, insetX) {
    var s = layout.stage;
    var useRight = preferRight && !layout.bottomRightOccupied;
    var x = useRight ? (s.right - insetX) : (s.left + insetX);
    return { x: x, y: s.bottom, isRight: useRight };
  }

  // =========================================================================
  //  🌸 春 · 樱枝、绿叶花丛、蝴蝶、燕子与蒲公英
  // =========================================================================
  function createSpringScene() {
    var petals = [];
    var dandelions = [];
    var butterflies = [];
    var swallows = [];
    var settledPetals = [];
    var swallowTimer = 2.2;

    function spawnPetal(s, seeded) {
      // 略微偏向左右边栏与全幅疏落分布，中间阅读区保持轻盈
      var x = rand(s.left - 30, s.right + 30);
      var isLeaf = Math.random() < 0.28;
      var depth = rand(0.55, 1.15);
      return {
        x: x,
        y: seeded ? rand(s.top - 20, s.bottom) : rand(s.top - 36, s.top - 8),
        vx: rand(-14, 22) * depth,
        vy: rand(22, 46) * depth,
        rot: rand(0, Math.PI * 2),
        vr: rand(-1.4, 1.4),
        flipPhase: rand(0, Math.PI * 2),
        flipSpeed: rand(1.4, 3.0),
        swayPhase: rand(0, Math.PI * 2),
        swayAmp: rand(14, 34),
        scale: (isLeaf ? rand(0.52, 0.85) : rand(0.46, 0.88)) * depth,
        alpha: rand(0.68, 0.94),
        kind: isLeaf ? 'leafSpring' : (Math.random() < 0.6 ? 'petal1' : 'petal2')
      };
    }

    function init(st) {
      var s = st.layout.stage;
      var area = Math.max(1, s.width * s.height);
      var count = clamp(Math.round(area / 36000), 22, 46);
      if (st.reducedMotion) count = Math.round(count * 0.45);

      petals = [];
      for (var i = 0; i < count; i++) petals.push(spawnPetal(s, true));

      dandelions = [];
      for (var d = 0; d < 9; d++) {
        dandelions.push({
          x: rand(s.left, s.right),
          y: rand(s.top + s.height * 0.15, s.bottom - 40),
          vx: rand(6, 16),
          vy: rand(-5, 6),
          ph: rand(0, Math.PI * 2),
          r: rand(2.2, 3.8),
          a: rand(0.42, 0.72)
        });
      }

      // 3 只绕花丛翩跹起舞的动漫彩蝶
      var bAnchors = [
        { cx: s.left + 135, cy: s.bottom - 105, kind: 'butterflyBlue' },
        { cx: s.right - 145, cy: s.bottom - 115, kind: 'butterflyPink' },
        { cx: s.left + 210, cy: s.top + 130, kind: 'butterflyPink' }
      ];
      butterflies = [];
      for (var b = 0; b < bAnchors.length; b++) {
        var ba = bAnchors[b];
        butterflies.push({
          x: ba.cx + rand(-30, 30),
          y: ba.cy + rand(-25, 25),
          homeX: ba.cx,
          homeY: ba.cy,
          vx: 0,
          vy: 0,
          t: rand(0, 6.28),
          flapT: rand(0, 6.28),
          flapSpd: rand(8.5, 11.5),
          orbitR: rand(34, 66),
          scale: rand(0.72, 0.94),
          kind: ba.kind
        });
      }

      // 初始放 1 对燕子处于上空左侧开阔天空区（降载模式下不生成静态悬空飞鸟）
      swallows = st.reducedMotion ? [] : [{
        x: s.left + Math.min(240, s.width * 0.16),
        y: s.top + s.height * 0.23,
        dir: 1,
        speed: 118,
        wavePh: 0.4,
        wingT: 0,
        scale: 0.88
      }, {
        x: s.left + Math.min(180, s.width * 0.115),
        y: s.top + s.height * 0.275,
        dir: 1,
        speed: 112,
        wavePh: 1.1,
        wingT: 2.1,
        scale: 0.72
      }];
      swallowTimer = rand(10, 15);

      // 输入框上沿点缀的 3 片落瓣
      settledPetals = [];
      for (var k = 0; k < 3; k++) {
        settledPetals.push({
          tNorm: rand(0.08, 0.92),
          rot: rand(-0.6, 0.6),
          scale: rand(0.45, 0.65),
          kind: k === 1 ? 'leafSpring' : 'petal1',
          life: rand(6, 14)
        });
      }
    }

    function update(dt, st) {
      var s = st.layout.stage;
      var rm = st.reducedMotion;
      var mul = rm ? 0.25 : 1;

      // 更新樱瓣与嫩叶
      for (var i = 0; i < petals.length; i++) {
        var p = petals[i];
        p.swayPhase += dt * 1.4 * mul;
        p.flipPhase += dt * p.flipSpeed * mul;
        p.rot += p.vr * dt * mul;
        applyMouseBreeze(p, st.mouse, 0.7);
        p.vx = lerp(p.vx, Math.sin(p.swayPhase) * p.swayAmp + 8, dt * 1.5);
        p.x += p.vx * dt * mul;
        p.y += p.vy * dt * mul;
        if (p.y > s.bottom + 24 || p.x > s.right + 50 || p.x < s.left - 50) {
          petals[i] = spawnPetal(s, false);
        }
      }

      // 蒲公英绒絮
      for (var d = 0; d < dandelions.length; d++) {
        var dn = dandelions[d];
        dn.ph += dt * 0.9 * mul;
        dn.x += (dn.vx + Math.sin(dn.ph) * 6) * dt * mul;
        dn.y += (dn.vy + Math.cos(dn.ph * 0.8) * 5) * dt * mul;
        if (dn.x > s.right + 20) dn.x = s.left - 20;
        if (dn.y < s.top) dn.y = s.bottom - 20;
        if (dn.y > s.bottom) dn.y = s.top + 20;
      }

      // 蝴蝶绕花丛翩跹 + 鼠标轻惊扰
      var brAnchor = resolveCornerAnchor(st.layout, true, 130);
      var homes = [
        [s.left + 128, s.bottom - 95],
        [brAnchor.isRight ? brAnchor.x - 10 : s.left + 230, s.bottom - 108],
        [s.left + 195, s.top + 115]
      ];
      for (var b = 0; b < butterflies.length; b++) {
        var bf = butterflies[b];
        bf.homeX = homes[b][0];
        bf.homeY = homes[b][1];
        bf.t += dt * (rm ? 0.25 : 0.95);
        bf.flapT += dt * bf.flapSpd * (rm ? 0.3 : 1);
        var tx = bf.homeX + Math.cos(bf.t) * bf.orbitR + Math.sin(bf.t * 1.9) * 18;
        var ty = bf.homeY + Math.sin(bf.t * 1.35) * (bf.orbitR * 0.56);
        bf.vx += (tx - bf.x) * 2.2 * dt;
        bf.vy += (ty - bf.y) * 2.2 * dt;
        applyMouseBreeze(bf, st.mouse, 1.35);
        bf.vx *= Math.pow(0.28, dt);
        bf.vy *= Math.pow(0.28, dt);
        bf.x += bf.vx * dt;
        bf.y += bf.vy * dt;
      }

      // 燕子周期掠过上方
      if (!rm) {
        swallowTimer -= dt;
        if (swallowTimer <= 0 && swallows.length === 0) {
          var dir = Math.random() < 0.65 ? 1 : -1;
          var startX = dir === 1 ? s.left - 60 : s.right + 60;
          var baseY = s.top + rand(s.height * 0.10, s.height * 0.24);
          swallows.push({ x: startX, y: baseY, dir: dir, speed: rand(115, 150), wavePh: rand(0, 6.28), wingT: 0, scale: rand(0.76, 0.9) });
          if (Math.random() < 0.72) {
            swallows.push({ x: startX - dir * 56, y: baseY + rand(18, 34), dir: dir, speed: rand(110, 145), wavePh: rand(0, 6.28), wingT: 1.8, scale: rand(0.64, 0.76) });
          }
          swallowTimer = rand(10, 16);
        }
        for (var w = swallows.length - 1; w >= 0; w--) {
          var sw = swallows[w];
          sw.wingT += dt * 7.5;
          sw.wavePh += dt * 1.4;
          sw.x += sw.dir * sw.speed * dt;
          sw.y += Math.sin(sw.wavePh) * 18 * dt;
          if ((sw.dir === 1 && sw.x > s.right + 100) || (sw.dir === -1 && sw.x < s.left - 100)) {
            swallows.splice(w, 1);
          }
        }
      }
    }

    function renderBack(ctx, st) {
      var pal = getPalette(st, 'spring');
      var isDark = st.theme === 'dark';
      var s = st.layout.stage;
      drawAmbientWash(ctx, st, pal, isDark);

      // 左上角柔和春日暖阳光束
      ctx.save();
      var rc = pal.ray;
      var rayG = ctx.createRadialGradient(s.left + 40, s.top + 20, 10, s.left + 90, s.top + 80, 340);
      rayG.addColorStop(0, 'rgba(' + rc[0] + ',' + rc[1] + ',' + rc[2] + ',' + (isDark ? 0.14 : 0.22) + ')');
      rayG.addColorStop(1, 'rgba(' + rc[0] + ',' + rc[1] + ',' + rc[2] + ',0)');
      ctx.fillStyle = rayG;
      ctx.fillRect(s.left, s.top, 420, 360);
      ctx.restore();

      // 左上 / 右上摇曳樱花嫩绿枝条
      var branch = st.bank.get('branchSpring');
      var sway1 = Math.sin(st.time * 0.9) * 0.035;
      var sway2 = Math.sin(st.time * 0.8 + 1.4) * 0.03;
      drawSprite(ctx, branch, s.left - 8, s.top - 6, 0.96, 0.96, sway1, isDark ? 0.88 : 0.92);
      drawSprite(ctx, branch, s.right + 8, s.top - 4, -0.78, 0.78, -sway2, isDark ? 0.82 : 0.86);

      // 左下 / 右下角花丛（自动避让右下角挂件）
      var bush = st.bank.get('bushSpring');
      var bushSway = Math.sin(st.time * 1.1) * 0.02;
      drawSprite(ctx, bush, s.left + 106, s.bottom + 4, 0.96, 0.96, bushSway, isDark ? 0.9 : 0.94);
      if (!st.layout.bottomRightOccupied) {
        drawSprite(ctx, bush, s.right - 102, s.bottom + 6, -0.84, 0.84, -bushSway, isDark ? 0.86 : 0.9);
      }

      // 输入框上沿点缀的小花瓣
      var comp = st.layout.composer;
      if (comp) {
        for (var k = 0; k < settledPetals.length; k++) {
          var spItem = settledPetals[k];
          var sx = comp.left + comp.radius + spItem.tNorm * Math.max(20, comp.width - comp.radius * 2);
          drawSprite(ctx, st.bank.get(spItem.kind), sx, comp.top - 2, spItem.scale, spItem.scale * 0.72, spItem.rot, 0.84);
        }
      }

      // 高空剪影飞燕
      var swGlide = st.bank.get('swallowGlide');
      var swBeat = st.bank.get('swallowBeat');
      for (var w = 0; w < swallows.length; w++) {
        var sw = swallows[w];
        var isBeating = Math.sin(sw.wingT) > 0.25;
        var pitch = Math.cos(sw.wavePh) * 0.09 * sw.dir;
        drawSprite(ctx, isBeating ? swBeat : swGlide, sw.x, sw.y, sw.scale * sw.dir, sw.scale, pitch, isDark ? 0.92 : 0.88);
      }
    }

    function renderFront(ctx, st) {
      var pal = getPalette(st, 'spring');
      // 飘浮蒲公英绒絮
      for (var d = 0; d < dandelions.length; d++) {
        var dn = dandelions[d];
        ctx.save();
        ctx.globalAlpha = dn.a * (0.7 + 0.3 * Math.sin(st.time * 1.5 + dn.ph));
        ctx.strokeStyle = pal.dandelion;
        ctx.lineWidth = 0.7;
        for (var k = 0; k < 6; k++) {
          var a = (k * Math.PI) / 3 + dn.ph * 0.2;
          ctx.beginPath();
          ctx.moveTo(dn.x, dn.y);
          ctx.lineTo(dn.x + Math.cos(a) * dn.r * 2.1, dn.y + Math.sin(a) * dn.r * 2.1);
          ctx.stroke();
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(dn.x, dn.y, 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3D 翻滚飘落樱瓣与嫩叶
      for (var i = 0; i < petals.length; i++) {
        var p = petals[i];
        var sp = st.bank.get(p.kind);
        var flipX = 0.42 + 0.58 * Math.abs(Math.cos(p.flipPhase));
        var flipY = 0.65 + 0.35 * Math.sin(p.flipPhase * 0.8);
        drawSprite(ctx, sp, p.x, p.y, p.scale * flipX, p.scale * flipY, p.rot, p.alpha);
      }

      // 双翼3D扇动彩蝶
      for (var b = 0; b < butterflies.length; b++) {
        var bf = butterflies[b];
        var wingSp = st.bank.get(bf.kind);
        var flap = 0.28 + 0.72 * Math.abs(Math.sin(bf.flapT));
        var tilt = clamp(bf.vx * 0.008, -0.35, 0.35);
        ctx.save();
        ctx.translate(bf.x, bf.y);
        ctx.rotate(tilt);
        // 左右双翼独立镜像缩放
        drawSprite(ctx, wingSp, 0, 0, bf.scale * flap, bf.scale, 0, 0.95);
        drawSprite(ctx, wingSp, 0, 0, -bf.scale * flap, bf.scale, 0, 0.95);
        // 纤细蝶身与触须
        ctx.fillStyle = st.theme === 'dark' ? '#dce8ff' : '#4a4158';
        ctx.beginPath();
        ctx.ellipse(0, 1, 1.4 * bf.scale, 6.2 * bf.scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-0.5, -4 * bf.scale);
        ctx.quadraticCurveTo(-4 * bf.scale, -11 * bf.scale, -6 * bf.scale, -12 * bf.scale);
        ctx.moveTo(0.5, -4 * bf.scale);
        ctx.quadraticCurveTo(4 * bf.scale, -11 * bf.scale, 6 * bf.scale, -12 * bf.scale);
        ctx.stroke();
        ctx.restore();
      }
    }

    function resize(st) {
      var s = st.layout.stage;
      for (var i = 0; i < petals.length; i++) {
        if (petals[i].x > s.right + 40 || petals[i].x < s.left - 40) petals[i].x = rand(s.left, s.right);
        if (petals[i].y > s.bottom + 24) petals[i].y = rand(s.top, s.bottom);
      }
    }

    return {
      init: init,
      resize: resize,
      update: update,
      renderBack: renderBack,
      renderFront: renderFront,
      getDebugState: function () {
        return { petals: petals.length, butterflies: butterflies.length, swallows: swallows.length };
      }
    };
  }

  // =========================================================================
  //  🌧️ 夏 · 间歇阵雨、涟漪水花、荷叶青蛙、萤火虫与蜻蜓
  // =========================================================================
  function createSummerScene() {
    var weatherPhase = 'clear'; // 'clear' | 'shower_in' | 'rain' | 'shower_out'
    var weatherTimer = 18;
    var rainIntensity = 0;
    var rainDrops = [];
    var ripples = [];
    var splashes = [];
    var fireflies = [];
    var frog = null;
    var dragonfly = null;
    var dragonflyTimer = 4;

    function spawnDrop(s, seeded) {
      return {
        x: rand(s.left - 40, s.right + 140),
        y: seeded ? rand(s.top, s.bottom) : rand(s.top - 80, s.top - 10),
        len: rand(14, 26),
        vy: rand(520, 740),
        vx: rand(-115, -75),
        alpha: rand(0.35, 0.72)
      };
    }

    function addRipple(x, y, maxR) {
      if (ripples.length > 42) ripples.shift();
      ripples.push({ x: x, y: y, r: 1.5, maxR: maxR || rand(10, 20), a: 0.72 });
      if (splashes.length < 36) {
        for (var i = 0; i < 2; i++) {
          splashes.push({
            x: x,
            y: y,
            vx: rand(-34, 34),
            vy: rand(-68, -28),
            life: rand(0.18, 0.34),
            maxLife: 0.34
          });
        }
      }
    }

    var lastState = null;

    function init(st) {
      lastState = st;
      var s = st.layout.stage;
      weatherPhase = 'clear';
      weatherTimer = rand(18, 26);
      rainIntensity = 0;

      var nRain = clamp(Math.round((s.width * s.height) / 16500), 46, 92);
      rainDrops = [];
      for (var i = 0; i < nRain; i++) rainDrops.push(spawnDrop(s, true));
      ripples = [];
      splashes = [];

      fireflies = [];
      var nFly = clamp(Math.round(s.width / 135), 8, 14);
      for (var f = 0; f < nFly; f++) {
        fireflies.push({
          x: rand(s.left + 30, s.right - 30),
          y: rand(s.top + s.height * 0.42, s.bottom - 28),
          ph: rand(0, 6.28),
          sp: rand(0.55, 1.25),
          r: rand(2.2, 3.8),
          vx: rand(-12, 12),
          vy: rand(-8, 8)
        });
      }

      var anchor = resolveCornerAnchor(st.layout, true, 120);
      frog = {
        homeX: anchor.x,
        homeY: s.bottom - 26,
        x: anchor.x,
        y: s.bottom - 26,
        state: 'idle', // 'idle' | 'blink' | 'crouch' | 'jump'
        timer: rand(2.5, 5.0),
        hopProgress: 0,
        fromX: anchor.x,
        fromY: s.bottom - 26,
        toX: anchor.x,
        toY: s.bottom - 26,
        dir: anchor.isRight ? -1 : 1,
        onComposer: false
      };

      // 初始让一只精致蜻蜓轻停在左侧荷叶/输入框角附近（降载模式下不生成高频悬停蜻蜓）
      var comp = st.layout.composer;
      dragonfly = st.reducedMotion ? null : {
        x: comp ? comp.left - 34 : s.left + 115,
        y: comp ? comp.top - 12 : s.bottom - 88,
        tx: comp ? comp.left - 34 : s.left + 115,
        ty: comp ? comp.top - 12 : s.bottom - 88,
        phase: 'hover',
        timer: rand(4, 6)
      };
      dragonflyTimer = rand(10, 16);
    }

    function triggerEvent(name) {
      if (name === 'rain') {
        if (lastState && lastState.reducedMotion) return;
        weatherPhase = 'rain';
        weatherTimer = 16;
        rainIntensity = 0.92;
        if (lastState && lastState.layout) {
          var s = lastState.layout.stage;
          var comp = lastState.layout.composer;
          for (var i = 0; i < 6; i++) {
            if (comp) addRipple(rand(comp.left + 20, comp.right - 20), comp.top + 1, rand(10, 18));
            addRipple(rand(s.left + 40, s.right - 40), s.bottom - 6, rand(12, 22));
          }
        }
      }
    }

    function update(dt, st) {
      var s = st.layout.stage;
      var comp = st.layout.composer;
      var rm = st.reducedMotion;

      // 晴 ↔ 间歇阵雨状态机
      if (rm) {
        weatherPhase = 'clear';
        rainIntensity = 0;
      } else {
        weatherTimer -= dt;
        if (weatherPhase === 'clear') {
          rainIntensity = Math.max(0, rainIntensity - dt * 0.4);
          if (weatherTimer <= 0) {
            weatherPhase = 'shower_in';
            weatherTimer = 3.2;
          }
        } else if (weatherPhase === 'shower_in') {
          rainIntensity = clamp(rainIntensity + dt * 0.42, 0, 1);
          if (rainIntensity >= 0.98 || weatherTimer <= 0) {
            rainIntensity = 1;
            weatherPhase = 'rain';
            weatherTimer = rand(14, 20);
          }
        } else if (weatherPhase === 'rain') {
          rainIntensity = 1;
          if (weatherTimer <= 0) {
            weatherPhase = 'shower_out';
            weatherTimer = 3.6;
          }
        } else if (weatherPhase === 'shower_out') {
          rainIntensity = clamp(rainIntensity - dt * 0.3, 0, 1);
          if (rainIntensity <= 0.02 || weatherTimer <= 0) {
            rainIntensity = 0;
            weatherPhase = 'clear';
            weatherTimer = rand(20, 28);
          }
        }
      }

      // 雨丝与输入框上沿/底边碰撞水花
      if (rainIntensity > 0.02) {
        var activeCount = Math.ceil(rainDrops.length * rainIntensity);
        for (var i = 0; i < activeCount; i++) {
          var rd = rainDrops[i];
          var prevY = rd.y;
          rd.x += rd.vx * dt;
          rd.y += rd.vy * dt;

          // 命中输入框顶部边缘 -> 溅起水花与小涟漪
          if (comp && prevY <= comp.top && rd.y >= comp.top && rd.x >= comp.left + 10 && rd.x <= comp.right - 10) {
            if (Math.random() < 0.65) addRipple(rd.x, comp.top + 1, rand(8, 15));
            rainDrops[i] = spawnDrop(s, false);
            continue;
          }
          // 命中屏幕底边
          if (rd.y >= s.bottom - 4) {
            if (Math.random() < 0.45) addRipple(rd.x, s.bottom - 5, rand(11, 21));
            rainDrops[i] = spawnDrop(s, false);
          } else if (rd.x < s.left - 40) {
            rainDrops[i] = spawnDrop(s, false);
          }
        }
      }

      // 水波纹与溅射小水珠
      for (var r = ripples.length - 1; r >= 0; r--) {
        var rp = ripples[r];
        rp.r += dt * 36;
        rp.a -= dt * 1.45;
        if (rp.a <= 0 || rp.r >= rp.maxR) ripples.splice(r, 1);
      }
      for (var sp = splashes.length - 1; sp >= 0; sp--) {
        var sl = splashes[sp];
        sl.vy += 320 * dt;
        sl.x += sl.vx * dt;
        sl.y += sl.vy * dt;
        sl.life -= dt;
        if (sl.life <= 0) splashes.splice(sp, 1);
      }

      // 青蛙动作状态机（眨眼 / 蓄力起跳 / 跨底边或跳上输入框边角）
      var anchor = resolveCornerAnchor(st.layout, true, 120);
      frog.homeX = anchor.x;
      frog.homeY = s.bottom - 26;
      if (frog.state === 'idle') {
        frog.timer -= dt;
        if (frog.timer <= 0) {
          if (!rm && Math.random() < (rainIntensity > 0.3 ? 0.58 : 0.36)) {
            frog.state = 'crouch';
            frog.timer = 0.42;
          } else {
            frog.state = 'blink';
            frog.timer = 0.24;
          }
        }
      } else if (frog.state === 'blink') {
        frog.timer -= dt;
        if (frog.timer <= 0) {
          frog.state = 'idle';
          frog.timer = rand(2.2, 4.8);
        }
      } else if (frog.state === 'crouch') {
        frog.timer -= dt;
        if (frog.timer <= 0) {
          frog.state = 'jump';
          frog.hopProgress = 0;
          frog.fromX = frog.x;
          frog.fromY = frog.y;
          if (!frog.onComposer && comp && Math.random() < 0.6) {
            frog.toX = anchor.isRight ? (comp.right - 44) : (comp.left + 44);
            frog.toY = comp.top + 3;
            frog.onComposer = true;
          } else {
            var altX = frog.onComposer
              ? frog.homeX
              : clamp(frog.homeX + (anchor.isRight ? -rand(70, 140) : rand(70, 140)), s.left + 50, s.right - 50);
            frog.toX = frog.onComposer ? frog.homeX : altX;
            frog.toY = frog.homeY;
            frog.onComposer = false;
          }
          frog.dir = frog.toX >= frog.fromX ? 1 : -1;
        }
      } else if (frog.state === 'jump') {
        frog.hopProgress += dt * 1.45;
        var t = clamp(frog.hopProgress, 0, 1);
        frog.x = lerp(frog.fromX, frog.toX, t);
        var arcH = 54 + Math.abs(frog.toY - frog.fromY) * 0.35;
        frog.y = lerp(frog.fromY, frog.toY, t) - Math.sin(t * Math.PI) * arcH;
        if (t >= 1) {
          frog.x = frog.toX;
          frog.y = frog.toY;
          addRipple(frog.x, frog.y + 4, 18);
          frog.state = 'idle';
          frog.timer = rand(3.5, 6.5);
        }
      }

      // 萤火虫（晴天与深色下更亮）
      for (var f = 0; f < fireflies.length; f++) {
        var ff = fireflies[f];
        ff.ph += dt * ff.sp * (rm ? 0.3 : 1);
        ff.x += (Math.cos(ff.ph * 0.7) * 14 + ff.vx * 0.4) * dt * (rm ? 0.25 : 1);
        ff.y += (Math.sin(ff.ph) * 10 + ff.vy * 0.4) * dt * (rm ? 0.25 : 1);
        if (ff.x < s.left + 12) ff.x = s.right - 16;
        if (ff.x > s.right - 12) ff.x = s.left + 16;
        if (ff.y < s.top + s.height * 0.35) ff.y = s.bottom - 24;
        if (ff.y > s.bottom - 14) ff.y = s.top + s.height * 0.5;
      }

      // 晴天偶发蜻蜓悬停
      if (!rm && rainIntensity < 0.2) {
        if (!dragonfly) {
          dragonflyTimer -= dt;
          if (dragonflyTimer <= 0) {
            var targetX = comp ? comp.left + 32 : s.left + 120;
            var targetY = comp ? comp.top - 16 : s.bottom - 95;
            dragonfly = {
              x: s.left - 40,
              y: targetY - 70,
              tx: targetX,
              ty: targetY,
              phase: 'enter',
              timer: rand(3.5, 5.5)
            };
            dragonflyTimer = rand(12, 20);
          }
        } else {
          if (dragonfly.phase === 'enter') {
            dragonfly.x = lerp(dragonfly.x, dragonfly.tx, dt * 2.6);
            dragonfly.y = lerp(dragonfly.y, dragonfly.ty, dt * 2.6);
            if (Math.hypot(dragonfly.x - dragonfly.tx, dragonfly.y - dragonfly.ty) < 6) {
              dragonfly.phase = 'hover';
            }
          } else if (dragonfly.phase === 'hover') {
            dragonfly.timer -= dt;
            if (dragonfly.timer <= 0) dragonfly.phase = 'exit';
          } else {
            dragonfly.x += 170 * dt;
            dragonfly.y -= 65 * dt;
            if (dragonfly.x > s.right + 60 || dragonfly.y < s.top - 60) dragonfly = null;
          }
        }
      }
    }

    function renderBack(ctx, st) {
      var pal = getPalette(st, 'summer');
      var isDark = st.theme === 'dark';
      var s = st.layout.stage;
      var comp = st.layout.composer;
      drawAmbientWash(ctx, st, pal, isDark);

      // 下雨时顶部微凉雨雾
      if (rainIntensity > 0.02) {
        var rm = pal.rainMist;
        var rg = ctx.createLinearGradient(0, s.top, 0, s.top + s.height * 0.45);
        rg.addColorStop(0, 'rgba(' + rm[0] + ',' + rm[1] + ',' + rm[2] + ',' + (0.14 * rainIntensity) + ')');
        rg.addColorStop(1, 'rgba(' + rm[0] + ',' + rm[1] + ',' + rm[2] + ',0)');
        ctx.fillStyle = rg;
        ctx.fillRect(s.left, s.top, s.width, s.height * 0.45);
      }

      // 角落荷叶与粉荷花苞（雨天轻颤）
      var anchor = resolveCornerAnchor(st.layout, true, 120);
      var bob = Math.sin(st.time * (rainIntensity > 0.2 ? 4.2 : 1.3)) * (rainIntensity > 0.2 ? 2.4 : 1.0);
      var leafSp = st.bank.get('lotusLeaf');
      var budSp = st.bank.get('lotusBud');
      drawSprite(ctx, leafSp, anchor.x, s.bottom - 18 + bob, anchor.isRight ? 0.96 : -0.96, 0.96, 0, isDark ? 0.9 : 0.94);
      drawSprite(ctx, budSp, anchor.x + (anchor.isRight ? 46 : -46), s.bottom - 20 + bob * 0.8, 0.88, 0.88, Math.sin(st.time * 1.1) * 0.04, 0.94);

      // 对角点缀小荷叶
      var oppX = anchor.isRight ? (s.left + 88) : (s.right - 88);
      if (anchor.isRight || !st.layout.bottomRightOccupied) {
        drawSprite(ctx, leafSp, oppX, s.bottom - 12 - bob * 0.6, anchor.isRight ? -0.68 : 0.68, 0.68, 0, 0.78);
      }

      // 下雨时输入框顶部边缘的晶莹小水珠
      if (comp && rainIntensity > 0.15) {
        ctx.save();
        ctx.globalAlpha = rainIntensity * 0.82;
        for (var i = 0; i < 7; i++) {
          var bx = comp.left + comp.radius + ((i + 0.5) / 7) * (comp.width - comp.radius * 2);
          var br = 2.0 + (i % 3) * 0.8;
          ctx.fillStyle = pal.droplet;
          ctx.beginPath();
          ctx.ellipse(bx, comp.top + 0.5, br * 1.3, br, 0, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.beginPath();
          ctx.arc(bx - br * 0.35, comp.top - br * 0.35, br * 0.32, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function renderFront(ctx, st) {
      var pal = getPalette(st, 'summer');
      var isDark = st.theme === 'dark';

      // 斜向清透动漫雨丝
      if (rainIntensity > 0.02) {
        var activeCount = Math.ceil(rainDrops.length * rainIntensity);
        ctx.save();
        ctx.lineCap = 'round';
        for (var i = 0; i < activeCount; i++) {
          var rd = rainDrops[i];
          var dx = rd.vx * 0.042;
          var dy = rd.len * 1.35;
          ctx.globalAlpha = clamp(rd.alpha * 1.25 * rainIntensity, 0, 0.92);
          ctx.strokeStyle = pal.rainStroke;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(rd.x, rd.y);
          ctx.lineTo(rd.x + dx, rd.y + dy);
          ctx.stroke();

          ctx.strokeStyle = pal.rainHighlight;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(rd.x + dx * 0.35, rd.y + dy * 0.35);
          ctx.lineTo(rd.x + dx, rd.y + dy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 涟漪与水花
      ctx.save();
      for (var r = 0; r < ripples.length; r++) {
        var rp = ripples[r];
        ctx.globalAlpha = clamp(rp.a, 0, 1);
        ctx.strokeStyle = pal.ripple;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.32, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (var sp = 0; sp < splashes.length; sp++) {
        var sl = splashes[sp];
        ctx.globalAlpha = clamp(sl.life / sl.maxLife, 0, 1) * 0.85;
        ctx.fillStyle = pal.droplet;
        ctx.beginPath();
        ctx.arc(sl.x, sl.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 主角动漫青蛙
      var frogKey = frog.state === 'jump'
        ? 'frogJump'
        : frog.state === 'crouch'
          ? 'frogCrouch'
          : frog.state === 'blink'
            ? 'frogBlink'
            : 'frogIdle';
      var breath = frog.state === 'idle' ? (1 + 0.025 * Math.sin(st.time * 3.2)) : 1;
      var frogScale = 0.86;
      drawSprite(
        ctx,
        st.bank.get(frogKey),
        frog.x,
        frog.y,
        frogScale * (frog.state === 'jump' ? frog.dir : 1),
        frogScale * breath,
        0,
        0.97
      );

      // 晴天偶发蜻蜓
      if (dragonfly) {
        var hoverY = st.reducedMotion ? 0 : Math.sin(st.time * 12) * 1.5;
        drawSprite(ctx, st.bank.get('dragonfly'), dragonfly.x, dragonfly.y + hoverY, 0.82, 0.82, st.reducedMotion ? 0 : Math.sin(st.time * 3) * 0.06, 0.9);
      }

      // 暖光萤火虫
      var flyVis = (isDark ? 0.95 : 0.72) * (1 - rainIntensity * 0.55);
      if (flyVis > 0.08) {
        for (var f = 0; f < fireflies.length; f++) {
          var ff = fireflies[f];
          var glowA = flyVis * (0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(st.time * ff.sp * 1.6 + ff.ph), 2));
          var gr = ff.r * 5.2;
          var fg = ctx.createRadialGradient(ff.x, ff.y, 0, ff.x, ff.y, gr);
          fg.addColorStop(0, pal.fireflyCore);
          fg.addColorStop(0.35, pal.fireflyGlow);
          fg.addColorStop(1, 'rgba(255, 232, 110, 0)');
          ctx.save();
          ctx.globalAlpha = glowA;
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(ff.x, ff.y, gr, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    function resize(st) {
      lastState = st;
      ripples = [];
      splashes = [];
      var s = st.layout.stage;
      var anchor = resolveCornerAnchor(st.layout, true, 120);
      if (frog) {
        frog.homeX = anchor.x;
        frog.homeY = s.bottom - 26;
        if (frog.state !== 'jump' && !frog.onComposer) {
          frog.x = frog.homeX;
          frog.y = frog.homeY;
        }
      }
      if (dragonfly) {
        var comp = st.layout.composer;
        dragonfly.tx = comp ? comp.left - 34 : s.left + 115;
        dragonfly.ty = comp ? comp.top - 12 : s.bottom - 88;
        if (dragonfly.phase === 'hover') {
          dragonfly.x = dragonfly.tx;
          dragonfly.y = dragonfly.ty;
        }
      }
    }

    return {
      init: init,
      resize: resize,
      update: update,
      renderBack: renderBack,
      renderFront: renderFront,
      triggerEvent: triggerEvent,
      getDebugState: function () {
        return {
          weatherPhase: weatherPhase,
          rainIntensity: rainIntensity,
          ripples: ripples.length,
          frogState: frog ? frog.state : null,
          hasDragonfly: !!dragonfly
        };
      }
    };
  }

  // =========================================================================
  //  🍂 秋 · 阵风、银杏红枫翻飞、输入框落叶停留吹散与南飞大雁
  // =========================================================================
  function createAutumnScene() {
    var leaves = [];
    var settled = [];
    var ribbons = [];
    var geese = null;
    var geeseTimer = 10;
    var gust = 0;
    var gustTarget = 0;
    var gustTimer = 6;

    function spawnLeaf(s, seeded) {
      var depth = rand(0.6, 1.18);
      var roll = Math.random();
      var kind = roll < 0.48 ? 'ginkgo' : roll < 0.84 ? 'maple' : 'birch';
      return {
        x: seeded ? rand(s.left - 30, s.right + 30) : (Math.random() < 0.65 ? rand(s.left - 80, s.right * 0.7) : rand(s.left - 40, s.left)),
        y: seeded ? rand(s.top - 20, s.bottom) : rand(s.top - 40, s.top + s.height * 0.25),
        vx: rand(22, 58) * depth,
        vy: rand(24, 52) * depth,
        rot: rand(0, Math.PI * 2),
        vr: rand(-2.0, 2.0),
        flipPh: rand(0, Math.PI * 2),
        flipSpd: rand(1.6, 3.2),
        swayPh: rand(0, Math.PI * 2),
        scale: rand(0.54, 0.92) * depth,
        alpha: rand(0.75, 0.96),
        kind: kind
      };
    }

    function spawnRibbon(s) {
      ribbons.push({
        x: s.left - 180,
        y: rand(s.top + s.height * 0.12, s.bottom - s.height * 0.18),
        len: rand(140, 260),
        amp: rand(12, 26),
        vx: rand(340, 520),
        ph: rand(0, 6.28),
        a: rand(0.4, 0.78)
      });
    }

    var lastAutumnState = null;

    function spawnGeeseFlock(s, immediate) {
      var dir = 1;
      var offsets = [
        [0, 0],
        [-28, -14], [-26, 16],
        [-56, -26], [-54, 30],
        [-86, -38]
      ];
      geese = {
        x: immediate ? (s.left + Math.min(230, s.width * 0.16)) : (s.left - 40),
        y: s.top + rand(s.height * 0.14, s.height * 0.22),
        dir: dir,
        speed: rand(44, 60),
        wingT: 0,
        birds: offsets
      };
    }

    function init(st) {
      lastAutumnState = st;
      var s = st.layout.stage;
      var count = clamp(Math.round((s.width * s.height) / 30000), 26, 48);
      if (st.reducedMotion) count = Math.round(count * 0.45);
      leaves = [];
      for (var i = 0; i < count; i++) leaves.push(spawnLeaf(s, true));

      settled = [];
      for (var k = 0; k < 5; k++) {
        settled.push({
          tNorm: rand(0.06, 0.94),
          rot: rand(-0.7, 0.7),
          scale: rand(0.56, 0.76),
          kind: k % 2 === 0 ? 'ginkgo' : 'maple',
          age: rand(0, 6)
        });
      }

      ribbons = [];
      gust = st.reducedMotion ? 0 : 0.15;
      gustTarget = 0;
      gustTimer = rand(6, 11);
      if (st.reducedMotion) {
        geese = null;
      } else {
        spawnGeeseFlock(s, true);
      }
      geeseTimer = rand(13, 20);
    }

    function triggerEvent(name) {
      if (name === 'gust') {
        if (lastAutumnState && lastAutumnState.reducedMotion) return;
        gust = 0.88;
        gustTarget = 1.0;
        gustTimer = 3.6;
        if (lastAutumnState && lastAutumnState.layout) {
          var s = lastAutumnState.layout.stage;
          for (var i = 0; i < 3; i++) {
            ribbons.push({
              x: rand(s.left + s.width * 0.18, s.left + s.width * 0.88),
              y: rand(s.top + s.height * 0.18, s.bottom - s.height * 0.22),
              len: rand(180, 300),
              amp: rand(14, 28),
              vx: rand(360, 520),
              ph: rand(0, 6.28),
              a: rand(0.55, 0.85)
            });
          }
        }
      }
    }

    function update(dt, st) {
      var s = st.layout.stage;
      var comp = st.layout.composer;
      var rm = st.reducedMotion;
      var mul = rm ? 0.22 : 1;

      // 阵风状态机
      if (rm) {
        gust = 0;
        gustTarget = 0;
      } else {
        gustTimer -= dt;
        if (gustTarget > 0.2) {
          gust = lerp(gust, gustTarget, dt * 2.4);
          if (Math.random() < dt * 2.2 && ribbons.length < 4) spawnRibbon(s);
          if (gustTimer <= 0) {
            gustTarget = 0;
            gustTimer = rand(9, 15);
          }
        } else {
          gust = lerp(gust, 0.08, dt * 1.1);
          if (gustTimer <= 0) {
            gustTarget = rand(0.75, 1.0);
            gustTimer = rand(2.6, 4.0);
          }
        }
      }

      // 强阵风把输入框上沿停留的落叶重新吹飞
      if (gust > 0.62 && settled.length > 0 && Math.random() < dt * 3.5) {
        var lifted = settled.shift();
        if (comp) {
          var lx = comp.left + comp.radius + lifted.tNorm * Math.max(20, comp.width - comp.radius * 2);
          leaves.push({
            x: lx,
            y: comp.top - 4,
            vx: rand(120, 210),
            vy: rand(-70, -25),
            rot: lifted.rot,
            vr: rand(2.0, 4.2),
            flipPh: rand(0, 6.28),
            flipSpd: 3.4,
            swayPh: rand(0, 6.28),
            scale: lifted.scale,
            alpha: 0.92,
            kind: lifted.kind
          });
          if (leaves.length > 56) leaves.shift();
        }
      }

      // 飘飞落叶物理
      var windX = (28 + gust * 185) * mul;
      for (var i = 0; i < leaves.length; i++) {
        var lf = leaves[i];
        lf.swayPh += dt * 1.6 * mul;
        lf.flipPh += dt * lf.flipSpd * (1 + gust * 0.9) * mul;
        lf.rot += (lf.vr + gust * 1.8) * dt * mul;
        applyMouseBreeze(lf, st.mouse, 1.0);

        lf.vx = lerp(lf.vx, windX + Math.sin(lf.swayPh) * 24, dt * 2.2);
        lf.vy = lerp(lf.vy, (32 + Math.cos(lf.swayPh) * 12) * (1 - gust * 0.25), dt * 1.8);

        var prevY = lf.y;
        lf.x += lf.vx * dt * mul;
        lf.y += lf.vy * dt * mul;

        // 轻风时在输入框顶部边缘停留（最多 8 片）
        if (comp && gust < 0.45 && settled.length < 8 && prevY <= comp.top && lf.y >= comp.top &&
            lf.x > comp.left + comp.radius && lf.x < comp.right - comp.radius && Math.random() < 0.28) {
          settled.push({
            tNorm: (lf.x - (comp.left + comp.radius)) / Math.max(20, comp.width - comp.radius * 2),
            rot: clamp(lf.rot % 1.4, -0.7, 0.7),
            scale: clamp(lf.scale, 0.5, 0.72),
            kind: lf.kind,
            age: 0
          });
          leaves[i] = spawnLeaf(s, false);
          continue;
        }

        if (lf.y > s.bottom + 36 || lf.x > s.right + 70 || lf.x < s.left - 110) {
          leaves[i] = spawnLeaf(s, false);
        }
      }

      // 风痕丝带
      for (var r = ribbons.length - 1; r >= 0; r--) {
        var rb = ribbons[r];
        rb.x += rb.vx * dt;
        rb.ph += dt * 4;
        if (rb.x - rb.len > s.right + 40) ribbons.splice(r, 1);
      }

      // 大雁「人」字南飞
      if (!rm) {
        if (geese) {
          geese.wingT += dt * 4.4;
          geese.x += geese.dir * geese.speed * dt;
          geese.y += Math.sin(st.time * 0.45) * 4 * dt;
          if (geese.x > s.right + 140) geese = null;
        } else {
          geeseTimer -= dt;
          if (geeseTimer <= 0) {
            spawnGeeseFlock(s, false);
            geeseTimer = rand(14, 22);
          }
        }
      }
    }

    function renderBack(ctx, st) {
      var pal = getPalette(st, 'autumn');
      var isDark = st.theme === 'dark';
      var s = st.layout.stage;
      var comp = st.layout.composer;
      drawAmbientWash(ctx, st, pal, isDark);

      // 风痕丝带
      ctx.save();
      ctx.strokeStyle = pal.windRibbon;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (var r = 0; r < ribbons.length; r++) {
        var rb = ribbons[r];
        ctx.globalAlpha = rb.a * clamp(gust + 0.2, 0.15, 1);
        ctx.beginPath();
        ctx.moveTo(rb.x - rb.len, rb.y);
        ctx.bezierCurveTo(
          rb.x - rb.len * 0.65, rb.y - rb.amp,
          rb.x - rb.len * 0.3, rb.y + rb.amp,
          rb.x, rb.y - rb.amp * 0.35
        );
        ctx.stroke();
      }
      ctx.restore();

      // 高空「人」字大雁群
      if (geese) {
        var gUp = st.bank.get('gooseUp');
        var gDown = st.bank.get('gooseDown');
        for (var b = 0; b < geese.birds.length; b++) {
          var off = geese.birds[b];
          var wingUp = Math.sin(geese.wingT + b * 0.65) >= 0;
          var sc = b === 0 ? 0.86 : (0.72 + (b % 2) * 0.08);
          drawSprite(
            ctx,
            wingUp ? gUp : gDown,
            geese.x + off[0],
            geese.y + off[1] + Math.sin(geese.wingT + b * 0.65) * 2.5,
            sc, sc, 0, isDark ? 0.86 : 0.82
          );
        }
      }

      // 顶部左/右上角探出的秋枫银杏枝装饰（与春枝冬霜形成四季呼应）
      ctx.save();
      var bSway = Math.sin(st.time * (1.2 + gust * 2.5)) * (0.03 + gust * 0.04);
      ctx.translate(s.left, s.top);
      ctx.rotate(bSway);
      ctx.strokeStyle = isDark ? 'rgba(154,116,96,0.72)' : 'rgba(124,84,66,0.72)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, 12);
      ctx.quadraticCurveTo(64, 34, 152, 66);
      ctx.moveTo(46, 26);
      ctx.quadraticCurveTo(86, 16, 128, 22);
      ctx.stroke();
      drawSprite(ctx, st.bank.get('maple'), 48, 28, 0.88, 0.88, -0.4, 0.92);
      drawSprite(ctx, st.bank.get('ginkgo'), 94, 24, 0.84, 0.84, 0.3, 0.92);
      drawSprite(ctx, st.bank.get('maple'), 132, 54, 0.92, 0.92, 0.5, 0.9);
      drawSprite(ctx, st.bank.get('ginkgo'), 156, 68, 0.78, 0.78, 0.75, 0.88);
      drawSprite(ctx, st.bank.get('birch'), 76, 48, 0.76, 0.76, -0.7, 0.88);
      ctx.restore();

      // 底角自然落叶堆积装饰
      var cornerLeaves = [
        [s.left + 44, s.bottom - 10, 'ginkgo', -0.4, 0.82],
        [s.left + 84, s.bottom - 8, 'maple', 0.35, 0.88],
        [s.left + 122, s.bottom - 9, 'birch', -0.25, 0.76]
      ];
      if (!st.layout.bottomRightOccupied) {
        cornerLeaves.push(
          [s.right - 52, s.bottom - 10, 'maple', 0.45, 0.86],
          [s.right - 94, s.bottom - 8, 'ginkgo', -0.3, 0.84],
          [s.right - 134, s.bottom - 9, 'birch', 0.2, 0.72]
        );
      }
      for (var c = 0; c < cornerLeaves.length; c++) {
        var cl = cornerLeaves[c];
        var rustle = Math.sin(st.time * (2 + gust * 7) + c) * (0.04 + gust * 0.14);
        drawSprite(ctx, st.bank.get(cl[2]), cl[0], cl[1], cl[4], cl[4] * 0.76, cl[3] + rustle, 0.9);
      }

      // 输入框上沿短暂停留的落叶
      if (comp) {
        for (var k = 0; k < settled.length; k++) {
          var sl = settled[k];
          var sx = comp.left + comp.radius + sl.tNorm * Math.max(20, comp.width - comp.radius * 2);
          var shiver = Math.sin(st.time * (3 + gust * 10) + k) * (0.03 + gust * 0.15);
          drawSprite(ctx, st.bank.get(sl.kind), sx, comp.top - 2, sl.scale, sl.scale * 0.74, sl.rot + shiver, 0.9);
        }
      }
    }

    function renderFront(ctx, st) {
      for (var i = 0; i < leaves.length; i++) {
        var lf = leaves[i];
        var sp = st.bank.get(lf.kind);
        var fx = 0.36 + 0.64 * Math.abs(Math.cos(lf.flipPh));
        var fy = 0.62 + 0.38 * Math.abs(Math.sin(lf.flipPh * 0.75));
        drawSprite(ctx, sp, lf.x, lf.y, lf.scale * fx, lf.scale * fy, lf.rot, lf.alpha);
      }
    }

    function resize(st) {
      lastAutumnState = st;
      var s = st.layout.stage;
      for (var i = 0; i < leaves.length; i++) {
        if (leaves[i].x > s.right + 60 || leaves[i].x < s.left - 80) leaves[i].x = rand(s.left, s.right);
        if (leaves[i].y > s.bottom + 36) leaves[i].y = rand(s.top, s.bottom);
      }
    }

    return {
      init: init,
      resize: resize,
      update: update,
      renderBack: renderBack,
      renderFront: renderFront,
      triggerEvent: triggerEvent,
      getDebugState: function () {
        return {
          gust: gust,
          settledLeaves: settled.length,
          geeseCount: geese ? geese.birds.length : 0
        };
      }
    };
  }

  // =========================================================================
  //  ❄️ 冬 · Antigravity 霜雪输入框、晶莹六角雪花与萌系雪人
  // =========================================================================
  function createWinterScene() {
    var crystals = [];
    var dust = [];
    var bokeh = [];
    var stars = [];
    var shakePuffs = [];
    var frostLevel = 0.55;
    var shakeTimer = 7;
    var shakeAmt = 0;
    var snowmanX = 0;

    function spawnCrystal(s, seeded) {
      var depth = rand(0.65, 1.15);
      return {
        x: rand(s.left - 20, s.right + 20),
        y: seeded ? rand(s.top - 10, s.bottom) : rand(s.top - 36, s.top - 8),
        vx: rand(-10, 12),
        vy: rand(22, 46) * depth,
        rot: rand(0, Math.PI * 2),
        vr: rand(-0.65, 0.65),
        swayPh: rand(0, 6.28),
        swayAmp: rand(10, 24),
        scale: rand(0.38, 0.72) * depth,
        alpha: rand(0.68, 0.94),
        kind: pick(['snowCrystal1', 'snowCrystal2', 'snowCrystal3'])
      };
    }

    function init(st) {
      var s = st.layout.stage;
      var area = Math.max(1, s.width * s.height);
      var nCrys = clamp(Math.round(area / 32000), 26, 46);
      var nDust = clamp(Math.round(area / 18000), 42, 82);
      if (st.reducedMotion) {
        nCrys = Math.round(nCrys * 0.5);
        nDust = Math.round(nDust * 0.45);
      }

      crystals = [];
      for (var i = 0; i < nCrys; i++) crystals.push(spawnCrystal(s, true));

      dust = [];
      for (var d = 0; d < nDust; d++) {
        dust.push({
          x: rand(s.left, s.right),
          y: rand(s.top, s.bottom),
          r: rand(1.2, 2.8),
          vy: rand(14, 32),
          vx: rand(-8, 10),
          ph: rand(0, 6.28),
          a: rand(0.45, 0.85)
        });
      }

      bokeh = [];
      for (var b = 0; b < 7; b++) {
        bokeh.push({
          x: rand(s.left, s.right),
          y: rand(s.top, s.bottom),
          r: rand(10, 22),
          vy: rand(10, 18),
          ph: rand(0, 6.28),
          a: rand(0.10, 0.18)
        });
      }

      stars = [];
      for (var k = 0; k < 10; k++) {
        var onLeft = k < 5;
        stars.push({
          x: onLeft ? rand(s.left + 20, s.left + Math.min(260, s.width * 0.25)) : rand(s.right - Math.min(260, s.width * 0.25), s.right - 20),
          y: rand(s.top + 24, s.top + Math.min(240, s.height * 0.34)),
          r: rand(3.5, 6.5),
          ph: rand(0, 6.28),
          sp: rand(0.8, 1.6)
        });
      }

      frostLevel = 0.55;
      shakeTimer = rand(6, 11);
      shakeAmt = 0;
      shakePuffs = [];
      snowmanX = resolveCornerAnchor(st.layout, true, 78).x;
    }

    function update(dt, st) {
      var s = st.layout.stage;
      var rm = st.reducedMotion;
      var mul = rm ? 0.24 : 1;

      frostLevel = Math.min(1, frostLevel + dt * 0.045);
      snowmanX = resolveCornerAnchor(st.layout, true, 78).x;

      for (var i = 0; i < crystals.length; i++) {
        var c = crystals[i];
        c.swayPh += dt * 1.1 * mul;
        c.rot += c.vr * dt * mul;
        applyMouseBreeze(c, st.mouse, 0.85);
        c.vx = lerp(c.vx, Math.sin(c.swayPh) * c.swayAmp, dt * 1.4);
        c.x += c.vx * dt * mul;
        c.y += c.vy * dt * mul;
        if (c.y > s.bottom + 24) crystals[i] = spawnCrystal(s, false);
      }

      for (var d = 0; d < dust.length; d++) {
        var p = dust[d];
        p.ph += dt * 0.9 * mul;
        p.x += (p.vx + Math.sin(p.ph) * 9) * dt * mul;
        p.y += p.vy * dt * mul;
        if (p.y > s.bottom + 6) { p.y = s.top - 6; p.x = rand(s.left, s.right); }
      }

      for (var b = 0; b < bokeh.length; b++) {
        var bk = bokeh[b];
        bk.ph += dt * 0.5 * mul;
        bk.x += Math.sin(bk.ph) * 6 * dt * mul;
        bk.y += bk.vy * dt * mul;
        if (bk.y > s.bottom + 28) { bk.y = s.top - 28; bk.x = rand(s.left, s.right); }
      }

      // 小雪人偶发抖雪微动效
      if (!rm) {
        shakeTimer -= dt;
        if (shakeTimer <= 0) {
          shakeAmt = 1.0;
          shakeTimer = rand(7, 13);
          for (var sp = 0; sp < 7; sp++) {
            shakePuffs.push({
              x: snowmanX + rand(-18, 18),
              y: s.bottom - rand(76, 98),
              vx: rand(-38, 38),
              vy: rand(-42, -14),
              r: rand(1.6, 3.0),
              life: rand(0.5, 0.9),
              maxLife: 0.9
            });
          }
        }
        shakeAmt = Math.max(0, shakeAmt - dt * 2.2);
      }

      for (var q = shakePuffs.length - 1; q >= 0; q--) {
        var pf = shakePuffs[q];
        pf.vy += 60 * dt;
        pf.x += pf.vx * dt;
        pf.y += pf.vy * dt;
        pf.life -= dt;
        if (pf.life <= 0) shakePuffs.splice(q, 1);
      }
    }

    function drawComposerSnowRim(ctx, st, pal) {
      var comp = st.layout.composer;
      if (!comp) return;
      var f = frostLevel;
      var left = comp.left + Math.min(comp.radius, 18) * 0.45;
      var right = comp.right - Math.min(comp.radius, 18) * 0.45;
      var w = Math.max(40, right - left);
      var y = comp.top;

      // 仿 Antigravity 冰霜边缘柔和泛光
      ctx.save();
      var glowG = ctx.createLinearGradient(0, y - 16, 0, y + 10);
      glowG.addColorStop(0, 'rgba(164, 208, 255, 0)');
      glowG.addColorStop(0.55, 'rgba(156, 202, 252, ' + (0.24 * f) + ')');
      glowG.addColorStop(1, 'rgba(156, 202, 252, 0)');
      ctx.fillStyle = glowG;
      ctx.fillRect(comp.left, y - 16, comp.width, 26);

      // 左右角霜花蕨纹
      var frostSp = st.bank.get('frostCorner');
      drawSprite(ctx, frostSp, comp.left - 2, y - 3, 0.72, 0.72, 0, 0.85 * f);
      drawSprite(ctx, frostSp, comp.right + 2, y - 3, -0.72, 0.72, 0, 0.85 * f);

      // 蓬松起伏的积雪边沿（紧贴输入框顶部而不遮挡内部文字）
      var ridgeH = 5.5 + 4.5 * f;
      ctx.beginPath();
      ctx.moveTo(left, y + 1);
      var segs = 7;
      for (var i = 0; i < segs; i++) {
        var x0 = left + (w * i) / segs;
        var x1 = left + (w * (i + 1)) / segs;
        var xm = (x0 + x1) * 0.5;
        var hump = ridgeH * (0.62 + 0.38 * Math.sin(i * 1.9 + 0.6));
        ctx.quadraticCurveTo(xm, y - hump, x1, y + 0.5);
      }
      ctx.lineTo(right, y + 3);
      ctx.quadraticCurveTo((left + right) * 0.5, y + 5, left, y + 3);
      ctx.closePath();

      var rg = ctx.createLinearGradient(0, y - ridgeH, 0, y + 4);
      rg.addColorStop(0, pal.ridgeTop);
      rg.addColorStop(0.75, pal.ridgeMid);
      rg.addColorStop(1, pal.ridgeShadow);
      ctx.fillStyle = rg;
      ctx.fill();
      ctx.strokeStyle = pal.frostStroke;
      ctx.lineWidth = 0.85;
      ctx.stroke();

      // 积雪表面的微闪冰晶星芒
      for (var k = 0; k < 4; k++) {
        var sx = left + w * (0.14 + k * 0.24);
        var al = 0.35 + 0.65 * Math.abs(Math.sin(st.time * 1.5 + k * 1.7));
        drawFourPointStar(ctx, sx, y - ridgeH * 0.55, 4.2, pal.snowHighlight, al * f);
      }
      ctx.restore();
    }

    function renderBack(ctx, st) {
      var pal = getPalette(st, 'winter');
      var isDark = st.theme === 'dark';
      var s = st.layout.stage;
      drawAmbientWash(ctx, st, pal, isDark);

      // 顶部四角冰晶霜花装饰
      var frostSp = st.bank.get('frostCorner');
      drawSprite(ctx, frostSp, s.left, s.top, 1.0, 1.0, 0, isDark ? 0.7 : 0.72);
      drawSprite(ctx, frostSp, s.right, s.top, -1.0, 1.0, 0, isDark ? 0.7 : 0.72);

      // 上角冬日呼吸星芒
      for (var k = 0; k < stars.length; k++) {
        var sr = stars[k];
        var al = 0.28 + 0.62 * Math.abs(Math.sin(st.time * sr.sp + sr.ph));
        drawFourPointStar(ctx, sr.x, sr.y, sr.r, pal.sparkle, al);
      }

      // 输入框霜雪边沿
      drawComposerSnowRim(ctx, st, pal);

      // 角落动漫小雪人 + 随冬风轻摆的针织红围巾
      var bodySp = st.bank.get('snowmanBody');
      var scarfSp = st.bank.get('snowmanScarf');
      var sway = Math.sin(st.time * 1.2) * 0.028 + Math.sin(st.time * 36) * 0.09 * shakeAmt;
      var sc = 0.92;
      var sy = s.bottom - 2;
      ctx.save();
      ctx.translate(snowmanX, sy);
      ctx.rotate(sway);
      drawSprite(ctx, bodySp, 0, 0, sc, sc, 0, 0.98);
      // 围巾尾接在雪人脖颈右侧，随风飘动
      var scarfWave = Math.sin(st.time * 2.6) * 0.14 + 0.05;
      drawSprite(ctx, scarfSp, 9 * sc, -48 * sc, sc, sc, scarfWave, 0.98);
      ctx.restore();
    }

    function renderFront(ctx, st) {
      var pal = getPalette(st, 'winter');

      // 远景柔焦雪光斑
      for (var b = 0; b < bokeh.length; b++) {
        var bk = bokeh[b];
        var g = ctx.createRadialGradient(bk.x, bk.y, 0, bk.x, bk.y, bk.r);
        g.addColorStop(0, pal.snowGlow);
        g.addColorStop(1, 'rgba(180, 218, 255, 0)');
        ctx.save();
        ctx.globalAlpha = bk.a * (0.8 + 0.2 * Math.sin(st.time + bk.ph));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bk.x, bk.y, bk.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 细雪尘
      ctx.save();
      for (var d = 0; d < dust.length; d++) {
        var p = dust[d];
        ctx.globalAlpha = p.a * (0.75 + 0.25 * Math.sin(st.time * 1.4 + p.ph));
        ctx.fillStyle = pal.snowDust;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 精致六角冰晶雪花
      for (var i = 0; i < crystals.length; i++) {
        var c = crystals[i];
        drawSprite(ctx, st.bank.get(c.kind), c.x, c.y, c.scale, c.scale, c.rot, c.alpha);
      }

      // 雪人抖落的雪粉
      ctx.save();
      for (var q = 0; q < shakePuffs.length; q++) {
        var pf = shakePuffs[q];
        ctx.globalAlpha = clamp(pf.life / pf.maxLife, 0, 1) * 0.9;
        ctx.fillStyle = pal.snowHighlight;
        ctx.beginPath();
        ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function resize(st) {
      var s = st.layout.stage;
      snowmanX = resolveCornerAnchor(st.layout, true, 78).x;
      for (var k = 0; k < stars.length; k++) {
        var onLeft = k < 5;
        stars[k].x = onLeft
          ? rand(s.left + 20, s.left + Math.min(260, s.width * 0.25))
          : rand(s.right - Math.min(260, s.width * 0.25), s.right - 20);
      }
    }

    return {
      init: init,
      resize: resize,
      update: update,
      renderBack: renderBack,
      renderFront: renderFront,
      getDebugState: function () {
        return {
          frostLevel: frostLevel,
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
