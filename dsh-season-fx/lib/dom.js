/* dsh-season-fx v3 · dom.js
 * DOM 布局锚点探测（支持开放 Shadow DOM、侧边栏识别与右下角挂件避让）、
 * 浅/深色自动检测与零 <style> 注入的悬浮控制胶囊。
 */
(function (global) {
  'use strict';

  var NS = global.__DSH_SEASON_FX__ = global.__DSH_SEASON_FX__ || {};
  var STORAGE_KEY = 'dsh-season-fx:v3';

  function loadPrefs() {
    try {
      if (!global.localStorage) return {};
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function savePrefs(prefs) {
    try {
      if (!global.localStorage) return;
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs || {}));
    } catch (e) {}
  }

  function parentOf(el) {
    if (!el) return null;
    if (el.parentElement) return el.parentElement;
    if (el.parentNode && el.parentNode.host) return el.parentNode.host;
    return null;
  }

  function parseRgba(str) {
    if (!str || typeof str !== 'string') return null;
    // 支持传统 rgba(r, g, b, a) 以及 CSS Color 4 空格写法 rgb(r g b / a)
    var m = str.match(/rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,\/]\s*(\d+(?:\.\d+)?%?))?\s*\)/i);
    if (!m) return null;
    var a = 1;
    if (m[4] !== undefined) {
      a = m[4].indexOf('%') !== -1 ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    }
    return { r: parseFloat(m[1]), g: parseFloat(m[2]), b: parseFloat(m[3]), a: isNaN(a) ? 1 : a };
  }

  function safeStyle(el) {
    try {
      return global.getComputedStyle ? global.getComputedStyle(el) : null;
    } catch (e) {
      return null;
    }
  }

  function isVisible(el) {
    if (!el) return false;
    var st = safeStyle(el);
    if (st) {
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
    }
    var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    return !!(r && r.width > 0 && r.height > 0);
  }

  var SKIP_LEAF_TAGS = {
    SPAN: 1, CODE: 1, PRE: 1, SVG: 1, PATH: 1, P: 1, LI: 1,
    STRONG: 1, EM: 1, A: 1, BR: 1, HR: 1, IMG: 1, B: 1, I: 1
  };

  function walkDeepReverse(root, visitor, maxNodes) {
    if (!root) return;
    var limit = maxNodes || 4000;
    var stack = [root];
    var seen = 0;
    while (stack.length && seen < limit) {
      var node = stack.pop();
      if (!node) continue;
      seen++;
      if (visitor(node) === true) return;
      // 逆序压栈（先压 0 再压末尾），让处于 DOM 尾部的输入框优先被访问
      var ch = node.children;
      if (ch && ch.length) {
        for (var i = 0; i < ch.length; i++) {
          var child = ch[i];
          if (!child) continue;
          var tag = child.tagName ? child.tagName.toUpperCase() : '';
          if (SKIP_LEAF_TAGS[tag] && !child.shadowRoot && !(child.hasAttribute && child.hasAttribute('contenteditable'))) continue;
          stack.push(child);
        }
      }
      if (node.shadowRoot && node.shadowRoot.children) {
        var srCh = node.shadowRoot.children;
        for (var j = 0; j < srCh.length; j++) stack.push(srCh[j]);
      }
    }
  }

  function isEditableElement(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName.toUpperCase();
    if (tag === 'TEXTAREA') return true;
    if (el.isContentEditable) return true;
    if (el.getAttribute) {
      var ce = el.getAttribute('contenteditable');
      if (ce === '' || ce === 'true' || ce === 'plaintext-only') return true;
    }
    return false;
  }

  function parseRadius(st) {
    if (!st || !st.borderRadius) return 0;
    var n = parseFloat(st.borderRadius);
    return isNaN(n) ? 0 : n;
  }

  function hasCardVisuals(st) {
    if (!st) return false;
    if (parseRadius(st) >= 8) return true;
    var bg = parseRgba(st.backgroundColor);
    if (bg && bg.a > 0.2) return true;
    var bw = parseFloat(st.borderTopWidth || '0');
    if (bw > 0) return true;
    return false;
  }

  function findComposerElement(W, H) {
    var doc = global.document;
    if (!doc || !doc.body) return null;
    var explicit = null;
    var bestInput = null;
    var bestScore = -1;

    function inspectNode(el) {
      if (!el || !el.tagName) return false;
      if (el.getAttribute && (el.getAttribute('data-dsf-ui') === '1' || el.className === 'dsf-canvas')) return false;

      var isExplicit = (el.hasAttribute && el.hasAttribute('data-dsh-composer')) ||
        (el.classList && el.classList.contains('composer'));
      if (isExplicit && isVisible(el)) {
        var er = el.getBoundingClientRect();
        if (er.width >= 240 && er.width <= W * 0.98 && er.height >= 36 && er.height <= 420) {
          explicit = el;
          return true;
        }
      }

      if (isEditableElement(el) && isVisible(el)) {
        var r = el.getBoundingClientRect();
        if (r.width >= 200 && r.width <= W * 0.96 && r.bottom > H * 0.52) {
          var score = r.bottom * 2 + r.width;
          if (score > bestScore) {
            bestScore = score;
            bestInput = el;
          }
        }
      }
      return false;
    }

    // 快速通道：直接通过 querySelectorAll 查找常规 DOM 中的输入框（不受长对话节点数影响）
    if (doc.querySelectorAll) {
      var fastList = doc.querySelectorAll('[data-dsh-composer], .composer, textarea, [contenteditable]');
      for (var fi = 0; fi < fastList.length; fi++) {
        if (inspectNode(fastList[fi])) break;
      }
    }

    // Shadow DOM 兜底：自底向上逆序穿透开放 shadowRoot（跳过纯文本/代码高亮叶节点）
    if (!explicit && !bestInput) {
      walkDeepReverse(doc.body, inspectNode, 4000);
    }

    if (explicit) return explicit;
    if (!bestInput) return null;

    // 向上寻找圆角卡片外框
    var cur = bestInput;
    var card = bestInput;
    for (var depth = 0; depth < 6 && cur; depth++) {
      var st = safeStyle(cur);
      var cr = cur.getBoundingClientRect ? cur.getBoundingClientRect() : null;
      if (cr && cr.width >= 240 && cr.width <= W * 0.96 && cr.height >= 44 && cr.height <= 360 && hasCardVisuals(st)) {
        card = cur;
      }
      cur = parentOf(cur);
    }
    return card;
  }

  function findStageContainer(composerEl, composerRect, W, H) {
    var fallback = {
      el: global.document ? global.document.body : null,
      rect: { left: 0, top: 0, right: W, bottom: H, width: W, height: H }
    };
    if (!composerEl || !composerRect) return fallback;

    var cur = parentOf(composerEl);
    var best = null;
    for (var depth = 0; depth < 12 && cur; depth++) {
      if (cur === global.document.body || cur === global.document.documentElement) break;
      var r = cur.getBoundingClientRect ? cur.getBoundingClientRect() : null;
      if (r && r.height >= H * 0.65 && r.width >= Math.max(composerRect.width, W * 0.38) && r.width < W * 0.95) {
        // 仅当主面板贴合屏幕单侧边缘（即存在真正的左/右侧边栏）时才收缩舞台，
        // 忽略左右留白对称的居中 max-width 容器，避免角落景物压到对话区。
        var touchesLeft = r.left <= 8;
        var touchesRight = (W - r.right) <= 8;
        if (touchesLeft !== touchesRight) {
          best = {
            el: cur,
            rect: {
              left: Math.max(0, r.left),
              top: Math.max(0, r.top),
              right: Math.min(W, r.right),
              bottom: Math.min(H, r.bottom),
              width: Math.min(W, r.right) - Math.max(0, r.left),
              height: Math.min(H, r.bottom) - Math.max(0, r.top)
            }
          };
          break;
        }
      }
      cur = parentOf(cur);
    }
    return best || fallback;
  }

  function detectBottomRightOccupied(stage) {
    var doc = global.document;
    if (!doc || !doc.body || !doc.body.children) return false;
    var zoneL = stage.right - 150;
    var zoneT = stage.bottom - 150;
    var ch = doc.body.children;
    for (var i = 0; i < ch.length; i++) {
      var el = ch[i];
      if (!el) continue;
      if (el.getAttribute && el.getAttribute('data-dsf-ui') === '1') continue;
      if (el.classList && el.classList.contains('dsf-canvas')) continue;
      var st = safeStyle(el);
      if (!st || st.position !== 'fixed') continue;
      if (!isVisible(el)) continue;
      var r = el.getBoundingClientRect();
      if (r.right > zoneL && r.left < stage.right && r.bottom > zoneT && r.top < stage.bottom) {
        // 排除全屏透明遮罩
        if (r.width < stage.width * 0.5 && r.height < stage.height * 0.5) return true;
      }
    }
    return false;
  }

  function createLayoutAnchor(onChange) {
    var running = false;
    var mo = null;
    var ro = null;
    var timer = null;
    var lastSig = '';
    var lastInfo = null;

    function measure() {
      var W = global.innerWidth || 1280;
      var H = global.innerHeight || 800;
      var compEl = findComposerElement(W, H);
      var composer = null;
      if (compEl) {
        var r = compEl.getBoundingClientRect();
        var st = safeStyle(compEl);
        composer = {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
          radius: Math.min(parseRadius(st) || 14, r.height * 0.5, 24)
        };
      }
      var stg = findStageContainer(compEl, composer, W, H);
      var occupied = detectBottomRightOccupied(stg.rect);
      var info = {
        width: W,
        height: H,
        stage: stg.rect,
        stageEl: stg.el,
        composer: composer,
        bottomRightOccupied: occupied
      };
      lastInfo = info;
      lastSig = sigOf(info);
      return info;
    }

    function sigOf(info) {
      return JSON.stringify([
        info.width, info.height,
        Math.round(info.stage.left), Math.round(info.stage.width),
        info.composer ? [Math.round(info.composer.left), Math.round(info.composer.top), Math.round(info.composer.width)] : null,
        info.bottomRightOccupied
      ]);
    }

    function isOwnUiMutation(records) {
      if (!records || !records.length) return false;
      for (var i = 0; i < records.length; i++) {
        var cur = records[i] && records[i].target;
        var insideUi = false;
        while (cur && cur !== global.document.body) {
          if (cur.getAttribute && (cur.getAttribute('data-dsf-ui') === '1' || cur.className === 'dsf-canvas')) {
            insideUi = true;
            break;
          }
          cur = cur.parentNode;
        }
        if (!insideUi) return false;
      }
      return true;
    }

    function schedule(records) {
      if (!running || timer) return;
      if (Array.isArray(records) && isOwnUiMutation(records)) return;
      timer = global.setTimeout(function () {
        timer = null;
        if (!running) return;
        var prevSig = lastSig;
        var info = measure();
        if (lastSig !== prevSig) {
          if (typeof onChange === 'function') onChange(info);
        }
      }, 220);
    }

    return {
      measure: measure,
      getLast: function () { return lastInfo || measure(); },
      start: function () {
        if (running) return;
        running = true;
        measure();
        if (global.addEventListener) {
          global.addEventListener('resize', schedule, { passive: true });
          global.addEventListener('scroll', schedule, { passive: true, capture: true });
        }
        if (global.MutationObserver && global.document && global.document.body) {
          mo = new global.MutationObserver(schedule);
          try { mo.observe(global.document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] }); } catch (e) {}
        }
        if (global.ResizeObserver && global.document && global.document.body) {
          ro = new global.ResizeObserver(schedule);
          try { ro.observe(global.document.body); } catch (e) {}
        }
      },
      stop: function () {
        running = false;
        if (timer) { global.clearTimeout(timer); timer = null; }
        if (global.removeEventListener) {
          global.removeEventListener('resize', schedule);
          global.removeEventListener('scroll', schedule, true);
        }
        if (mo) { mo.disconnect(); mo = null; }
        if (ro) { ro.disconnect(); ro = null; }
      }
    };
  }

  function detectTheme(stageEl) {
    var doc = global.document;
    var chain = [];
    var cur = stageEl || null;
    while (cur && chain.length < 12) {
      chain.push(cur);
      cur = parentOf(cur);
    }
    if (doc && doc.body && chain.indexOf(doc.body) === -1) chain.push(doc.body);
    if (doc && doc.documentElement && chain.indexOf(doc.documentElement) === -1) chain.push(doc.documentElement);

    // 优先检查显式主题标记与首个非透明背景色亮度
    for (var i = 0; i < chain.length; i++) {
      var el = chain[i];
      if (!el) continue;
      var dt = el.getAttribute ? (el.getAttribute('data-theme') || el.getAttribute('data-color-scheme')) : null;
      if (dt === 'dark') return 'dark';
      if (dt === 'light') return 'light';
      if (el.classList) {
        if (el.classList.contains('dark') || el.classList.contains('theme-dark')) return 'dark';
        if (el.classList.contains('light') || el.classList.contains('theme-light')) return 'light';
      }
      var st = safeStyle(el);
      var rgba = st ? parseRgba(st.backgroundColor) : null;
      if (rgba && rgba.a > 0.15) {
        var lum = (0.2126 * rgba.r + 0.7152 * rgba.g + 0.0722 * rgba.b) / 255;
        return lum < 0.45 ? 'dark' : 'light';
      }
    }

    try {
      if (global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    } catch (e) {}
    return 'light';
  }

  function createThemeDetector(getStageEl, onChange) {
    var current = detectTheme(typeof getStageEl === 'function' ? getStageEl() : null);
    var mo = null;
    var mql = null;
    var running = false;

    function check() {
      if (!running) return;
      var next = detectTheme(typeof getStageEl === 'function' ? getStageEl() : null);
      if (next !== current) {
        current = next;
        if (typeof onChange === 'function') onChange(current);
      }
    }

    return {
      getTheme: function () {
        current = detectTheme(typeof getStageEl === 'function' ? getStageEl() : null);
        return current;
      },
      start: function () {
        if (running) return;
        running = true;
        if (global.MutationObserver && global.document) {
          mo = new global.MutationObserver(check);
          try {
            mo.observe(global.document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-color-scheme'] });
            if (global.document.body) {
              mo.observe(global.document.body, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-color-scheme'] });
            }
          } catch (e) {}
        }
        try {
          if (global.matchMedia) {
            mql = global.matchMedia('(prefers-color-scheme: dark)');
            if (mql.addEventListener) mql.addEventListener('change', check);
          }
        } catch (e) {}
      },
      stop: function () {
        running = false;
        if (mo) { mo.disconnect(); mo = null; }
        if (mql && mql.removeEventListener) {
          try { mql.removeEventListener('change', check); } catch (e) {}
        }
        mql = null;
      }
    };
  }

  var PILL_ITEMS = [
    { key: 'auto', label: '自动', icon: '✦' },
    { key: 'spring', label: '春', icon: '🌸' },
    { key: 'summer', label: '夏', icon: '🌧' },
    { key: 'autumn', label: '秋', icon: '🍂' },
    { key: 'winter', label: '冬', icon: '❄' }
  ];

  function createControlPill(opts) {
    opts = opts || {};
    var doc = global.document;
    var state = {
      season: opts.season || 'auto',
      enabled: opts.enabled !== false,
      audio: !!opts.audio,
      nightPreview: !!opts.nightPreview,
      intensity: opts.intensity === 'subtle' ? 'subtle' : 'normal',
      theme: opts.theme === 'dark' ? 'dark' : 'light',
      expanded: false
    };

    var root = doc.createElement('div');
    root.setAttribute('data-dsf-ui', '1');
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', '四季氛围特效控制');

    var pos = opts.position === 'bottom-right' ? 'bottom-right' : 'top-right';
    var rs = root.style;
    rs.position = 'fixed';
    var viewH = global.innerHeight || 800;
    var viewW = global.innerWidth || 1280;
    var defaultTop = Math.min(168, Math.max(64, Math.round(viewH * 0.22)));
    var savedPos = (opts.persist !== false) ? (loadPrefs().pillPos || null) : null;
    if (savedPos && typeof savedPos.top === 'number' && typeof savedPos.right === 'number') {
      rs.top = Math.min(Math.max(8, savedPos.top), Math.max(8, viewH - 44)) + 'px';
      rs.right = Math.min(Math.max(8, savedPos.right), Math.max(8, viewW - 44)) + 'px';
    } else if (pos === 'bottom-right') {
      rs.bottom = '16px';
      rs.right = '16px';
    } else {
      // 避开 DSH 顶栏按钮与右上角树枝，稳居右侧空白天幕区
      rs.top = defaultTop + 'px';
      rs.right = '16px';
    }
    rs.zIndex = '9999';
    rs.display = 'flex';
    rs.alignItems = 'center';
    rs.gap = '3px';
    rs.padding = '4px 6px';
    rs.borderRadius = '999px';
    rs.fontFamily = '-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
    rs.fontSize = '12px';
    rs.lineHeight = '1';
    rs.userSelect = 'none';
    rs.opacity = '0.52';
    rs.transition = 'opacity 0.25s ease, transform 0.25s ease, background 0.25s ease';
    rs.backdropFilter = 'blur(12px)';
    rs.webkitBackdropFilter = 'blur(12px)';
    rs.maxWidth = 'calc(100vw - 24px)';
    rs.flexWrap = 'wrap';
    rs.pointerEvents = 'auto';

    // 折叠态图标触发钮（支持按住拖拽换位）
    var badge = doc.createElement('button');
    badge.setAttribute('type', 'button');
    badge.setAttribute('data-action', 'expand');
    badge.setAttribute('title', '四季氛围特效（可拖拽移动位置）');
    var bs = badge.style;
    bs.border = '0';
    bs.background = 'transparent';
    bs.cursor = 'grab';
    bs.padding = '4px 6px';
    bs.borderRadius = '999px';
    bs.fontSize = '13px';
    bs.lineHeight = '1';
    root.appendChild(badge);

    var panel = doc.createElement('div');
    panel.style.display = 'none';
    panel.style.alignItems = 'center';
    panel.style.gap = '3px';
    root.appendChild(panel);

    var seasonBtns = [];
    for (var i = 0; i < PILL_ITEMS.length; i++) {
      (function (item) {
        var btn = doc.createElement('button');
        btn.setAttribute('type', 'button');
        btn.setAttribute('data-season', item.key);
        btn.textContent = item.key === 'auto' ? item.label : (item.icon + ' ' + item.label);
        var s = btn.style;
        s.border = '0';
        s.cursor = 'pointer';
        s.padding = '5px 8px';
        s.borderRadius = '999px';
        s.fontSize = '12px';
        s.lineHeight = '1';
        s.transition = 'background 0.2s ease, color 0.2s ease';
        btn.addEventListener('click', function (ev) {
          if (ev && ev.stopPropagation) ev.stopPropagation();
          state.season = item.key;
          if (!state.enabled) {
            state.enabled = true;
            if (typeof opts.onToggle === 'function') opts.onToggle(true);
          }
          if (typeof opts.onSeason === 'function') opts.onSeason(item.key);
          applyStyles();
        });
        panel.appendChild(btn);
        seasonBtns.push({ key: item.key, el: btn });
      })(PILL_ITEMS[i]);
    }

    var timeBtn = doc.createElement('button');
    timeBtn.setAttribute('type', 'button');
    timeBtn.setAttribute('data-action', 'time');
    var tms = timeBtn.style;
    tms.border = '0';
    tms.cursor = 'pointer';
    tms.padding = '5px 7px';
    tms.borderRadius = '999px';
    tms.fontSize = '12px';
    tms.lineHeight = '1';
    tms.transition = 'background 0.2s ease, color 0.2s ease';
    timeBtn.addEventListener('click', function (ev) {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      state.nightPreview = !state.nightPreview;
      if (typeof opts.onTimeToggle === 'function') opts.onTimeToggle(state.nightPreview);
      applyStyles();
    });
    panel.appendChild(timeBtn);

    var audioBtn = doc.createElement('button');
    audioBtn.setAttribute('type', 'button');
    audioBtn.setAttribute('data-action', 'audio');
    var as = audioBtn.style;
    as.border = '0';
    as.cursor = 'pointer';
    as.padding = '5px 7px';
    as.borderRadius = '999px';
    as.fontSize = '12px';
    as.lineHeight = '1';
    as.transition = 'background 0.2s ease, color 0.2s ease';
    audioBtn.addEventListener('click', function (ev) {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      state.audio = !state.audio;
      if (typeof opts.onAudio === 'function') opts.onAudio(state.audio);
      applyStyles();
    });
    panel.appendChild(audioBtn);

    var intensityBtn = doc.createElement('button');
    intensityBtn.setAttribute('type', 'button');
    intensityBtn.setAttribute('data-action', 'intensity');
    var ins = intensityBtn.style;
    ins.border = '0';
    ins.cursor = 'pointer';
    ins.padding = '5px 7px';
    ins.borderRadius = '999px';
    ins.fontSize = '12px';
    ins.lineHeight = '1';
    ins.transition = 'background 0.2s ease, color 0.2s ease';
    intensityBtn.addEventListener('click', function (ev) {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      state.intensity = state.intensity === 'subtle' ? 'normal' : 'subtle';
      if (typeof opts.onIntensity === 'function') opts.onIntensity(state.intensity);
      applyStyles();
    });
    panel.appendChild(intensityBtn);

    var toggleBtn = doc.createElement('button');
    toggleBtn.setAttribute('type', 'button');
    toggleBtn.setAttribute('data-action', 'toggle');
    var ts = toggleBtn.style;
    ts.border = '0';
    ts.cursor = 'pointer';
    ts.padding = '5px 8px';
    ts.borderRadius = '999px';
    ts.fontSize = '12px';
    ts.lineHeight = '1';
    toggleBtn.addEventListener('click', function (ev) {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      state.enabled = !state.enabled;
      if (typeof opts.onToggle === 'function') opts.onToggle(state.enabled);
      applyStyles();
    });
    panel.appendChild(toggleBtn);

    function currentIcon() {
      if (!state.enabled) return '○';
      for (var k = 0; k < PILL_ITEMS.length; k++) {
        if (PILL_ITEMS[k].key === state.season) return PILL_ITEMS[k].icon;
      }
      return '✦';
    }

    function applyStyles() {
      var dark = state.theme === 'dark';
      rs.background = dark ? 'rgba(24, 28, 38, 0.72)' : 'rgba(255, 255, 255, 0.78)';
      rs.border = dark ? '1px solid rgba(255, 255, 255, 0.14)' : '1px solid rgba(30, 45, 75, 0.10)';
      rs.boxShadow = dark ? '0 8px 24px rgba(0, 0, 0, 0.36)' : '0 6px 20px rgba(30, 50, 90, 0.10)';
      rs.opacity = state.expanded ? '0.98' : '0.44';

      badge.textContent = currentIcon();
      badge.style.color = dark ? '#e4ecf7' : '#3a4250';
      badge.style.display = state.expanded ? 'none' : 'inline-flex';
      panel.style.display = state.expanded ? 'flex' : 'none';

      for (var j = 0; j < seasonBtns.length; j++) {
        var b = seasonBtns[j];
        var active = state.enabled && b.key === state.season;
        b.el.style.background = active
          ? (dark ? 'rgba(130, 178, 255, 0.28)' : '#2b3340')
          : 'transparent';
        b.el.style.color = active
          ? '#ffffff'
          : (dark ? '#cbd5e6' : '#535b67');
      }

      timeBtn.textContent = state.nightPreview ? '🌙' : '🕐';
      timeBtn.setAttribute('title', state.nightPreview ? '当前预览夜景（雪人熟睡/萤火虫/流星），点击恢复真实时间' : '当前跟随真实时间，点击预览夜景');
      timeBtn.style.background = state.nightPreview
        ? (dark ? 'rgba(130, 178, 255, 0.24)' : 'rgba(43, 51, 64, 0.12)')
        : 'transparent';
      timeBtn.style.color = state.nightPreview
        ? (dark ? '#e8f2ff' : '#2b3340')
        : (dark ? '#9fb0c8' : '#737c89');

      audioBtn.textContent = state.audio ? '🔊' : '🔇';
      audioBtn.setAttribute('title', state.audio ? '关闭天气白噪音与雷声' : '开启轻柔天气白噪音与雷声');
      audioBtn.style.background = state.audio
        ? (dark ? 'rgba(130, 178, 255, 0.24)' : 'rgba(43, 51, 64, 0.12)')
        : 'transparent';
      audioBtn.style.color = state.audio
        ? (dark ? '#e8f2ff' : '#2b3340')
        : (dark ? '#9fb0c8' : '#737c89');

      var isSubtle = state.intensity === 'subtle';
      intensityBtn.textContent = isSubtle ? '清淡' : '标准';
      intensityBtn.setAttribute('title', isSubtle ? '当前清淡模式（专注阅读更柔和），点击切回标准氛围' : '当前标准氛围，点击切换为清淡模式');
      intensityBtn.style.background = isSubtle
        ? (dark ? 'rgba(130, 178, 255, 0.24)' : 'rgba(43, 51, 64, 0.12)')
        : 'transparent';
      intensityBtn.style.color = isSubtle
        ? (dark ? '#e8f2ff' : '#2b3340')
        : (dark ? '#9fb0c8' : '#737c89');

      toggleBtn.textContent = state.enabled ? '隐藏' : '开启';
      toggleBtn.style.background = state.enabled ? 'transparent' : (dark ? 'rgba(255,255,255,0.12)' : 'rgba(43,51,64,0.08)');
      toggleBtn.style.color = dark ? '#9fb0c8' : '#737c89';
    }

    var dragging = false;
    var dragMoved = false;
    var dragStartX = 0, dragStartY = 0, dragOrigTop = 0, dragOrigRight = 0;

    function onEnter() { if (!dragging) { state.expanded = true; applyStyles(); } }
    function onLeave() { if (!dragging) { state.expanded = false; applyStyles(); } }
    function onBadgeClick(ev) {
      if (dragMoved) { dragMoved = false; return; }
      if (ev && ev.stopPropagation) ev.stopPropagation();
      state.expanded = !state.expanded;
      applyStyles();
    }
    function onMouseDown(ev) {
      if (!ev || ev.button !== 0) return;
      // 点击内部季节/音效/隐藏按钮时不抢占普通点击，仅拖拽超过 5px 才进入拖动
      dragging = true;
      dragMoved = false;
      dragStartX = ev.clientX;
      dragStartY = ev.clientY;
      var rect = root.getBoundingClientRect ? root.getBoundingClientRect() : null;
      var W = global.innerWidth || 1280;
      dragOrigTop = rect ? rect.top : (parseFloat(rs.top) || defaultTop);
      dragOrigRight = rect ? Math.max(8, W - rect.right) : (parseFloat(rs.right) || 16);
    }
    function onMouseMove(ev) {
      if (!dragging || !ev) return;
      var dx = ev.clientX - dragStartX;
      var dy = ev.clientY - dragStartY;
      if (!dragMoved && Math.hypot(dx, dy) < 5) return;
      dragMoved = true;
      var W = global.innerWidth || 1280;
      var H = global.innerHeight || 800;
      var nextTop = Math.round(Math.min(Math.max(8, dragOrigTop + dy), Math.max(8, H - 44)));
      var nextRight = Math.round(Math.min(Math.max(8, dragOrigRight - dx), Math.max(8, W - 44)));
      rs.bottom = '';
      rs.top = nextTop + 'px';
      rs.right = nextRight + 'px';
    }
    function onMouseUp() {
      if (!dragging) return;
      dragging = false;
      if (dragMoved && opts.persist !== false) {
        var cur = loadPrefs();
        cur.pillPos = { top: parseFloat(rs.top) || defaultTop, right: parseFloat(rs.right) || 16 };
        savePrefs(cur);
      }
      if (dragMoved) {
        global.setTimeout(function () { dragMoved = false; }, 0);
      }
    }
    function onDocClick(ev) {
      if (!state.expanded) return;
      var t = ev && ev.target;
      while (t) { if (t === root) return; t = t.parentNode; }
      state.expanded = false;
      applyStyles();
    }
    function onDocKey(ev) {
      if (state.expanded && ev && ev.key === 'Escape') {
        state.expanded = false;
        applyStyles();
      }
    }

    root.addEventListener('mouseenter', onEnter);
    root.addEventListener('mouseleave', onLeave);
    root.addEventListener('mousedown', onMouseDown);
    badge.addEventListener('click', onBadgeClick);
    if (doc.addEventListener) {
      doc.addEventListener('click', onDocClick);
      doc.addEventListener('keydown', onDocKey);
    }
    if (global.addEventListener) {
      global.addEventListener('mousemove', onMouseMove, { passive: true });
      global.addEventListener('mouseup', onMouseUp, { passive: true });
    }

    applyStyles();
    if (doc.body) doc.body.appendChild(root);

    return {
      el: root,
      update: function (next) {
        if (!next) return;
        if (next.season !== undefined) state.season = next.season;
        if (next.enabled !== undefined) state.enabled = !!next.enabled;
        if (next.audio !== undefined) state.audio = !!next.audio;
        if (next.nightPreview !== undefined) state.nightPreview = !!next.nightPreview;
        if (next.intensity !== undefined) state.intensity = next.intensity === 'subtle' ? 'subtle' : 'normal';
        if (next.theme !== undefined) state.theme = next.theme === 'dark' ? 'dark' : 'light';
        applyStyles();
      },
      destroy: function () {
        root.removeEventListener('mouseenter', onEnter);
        root.removeEventListener('mouseleave', onLeave);
        root.removeEventListener('mousedown', onMouseDown);
        badge.removeEventListener('click', onBadgeClick);
        if (doc.removeEventListener) {
          doc.removeEventListener('click', onDocClick);
          doc.removeEventListener('keydown', onDocKey);
        }
        if (global.removeEventListener) {
          global.removeEventListener('mousemove', onMouseMove);
          global.removeEventListener('mouseup', onMouseUp);
        }
        if (root.parentNode) root.parentNode.removeChild(root);
      }
    };
  }

  NS.dom = {
    STORAGE_KEY: STORAGE_KEY,
    loadPrefs: loadPrefs,
    savePrefs: savePrefs,
    detectTheme: detectTheme,
    createLayoutAnchor: createLayoutAnchor,
    createThemeDetector: createThemeDetector,
    createControlPill: createControlPill
  };
})(typeof window !== 'undefined' ? window : globalThis);
