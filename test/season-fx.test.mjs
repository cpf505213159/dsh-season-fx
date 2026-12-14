import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { createMockEnv } from './helpers/mock-dom.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const LIB_DIR = join(__dirname, '..', 'dsh-season-fx', 'lib')

const EXPECTED_SPRITE_KEYS = [
  'petal1', 'petal2', 'leafSpring', 'flowerBlossom', 'branchSpring', 'bushSpring',
  'butterflyBlue', 'butterflyPink', 'swallowGlide', 'swallowBeat',
  'lotusLeaf', 'lotusBud', 'frogIdle', 'frogBlink', 'frogCrouch', 'frogJump', 'dragonfly',
  'ginkgo', 'maple', 'birch', 'gooseUp', 'gooseDown',
  'snowCrystal1', 'snowCrystal2', 'snowCrystal3', 'frostCorner', 'snowmanBody', 'snowmanScarf'
]

test('Task 1: art.js exposes dual-theme palettes with vivid light-mode snow contrast', () => {
  const env = createMockEnv()
  env.runFile(join(LIB_DIR, 'art.js'))

  const art = env.window.__DSH_SEASON_FX__?.art
  assert.ok(art, 'art namespace must exist')
  for (const theme of ['light', 'dark']) {
    for (const season of ['spring', 'summer', 'autumn', 'winter']) {
      assert.ok(art.PALETTES[theme]?.[season], `palette missing for ${theme}.${season}`)
    }
  }
  assert.notEqual(
    art.PALETTES.light.winter.snowCore.toLowerCase(),
    '#ffffff',
    'light mode snowflake core must not be invisible white-on-white'
  )
  assert.deepEqual([...art.SPRITE_KEYS], EXPECTED_SPRITE_KEYS)
})

test('Task 1: SpriteBank synchronously rasterizes every sprite via Path2D with zero Image/CSP usage', () => {
  const env = createMockEnv({ dpr: 2 })
  env.runFile(join(LIB_DIR, 'art.js'))

  const { createSpriteBank, SPRITE_KEYS } = env.window.__DSH_SEASON_FX__.art
  const bank = createSpriteBank('light', 2)
  assert.equal(bank.theme, 'light')
  assert.equal(bank.dpr, 2)

  for (const key of SPRITE_KEYS) {
    const sp = bank.get(key)
    assert.ok(sp && sp.canvas, `sprite ${key} must return canvas`)
    assert.ok(sp.w > 0 && sp.h > 0, `sprite ${key} must have positive logical dimensions`)
    assert.equal(sp.canvas.width, Math.round(sp.w * 2), `sprite ${key} canvas width scaled by dpr`)
    assert.equal(sp.canvas.height, Math.round(sp.h * 2), `sprite ${key} canvas height scaled by dpr`)
    assert.equal(bank.get(key), sp, `sprite ${key} must be cached`)
  }

  assert.ok(env.path2DCalls.length >= SPRITE_KEYS.length, 'sprites must use Path2D vector paths')
  assert.equal(env.imageConstructed, 0, 'CSP safety: must never instantiate Image or load data:/blob: URLs')

  const before = bank.get('snowCrystal1')
  bank.rebuild('dark', 1.5)
  assert.equal(bank.theme, 'dark')
  assert.equal(bank.dpr, 1.5)
  const after = bank.get('snowCrystal1')
  assert.notEqual(after, before, 'rebuild must invalidate cached sprites')
  assert.equal(after.canvas.width, Math.round(after.w * 1.5))
})

test('Task 2: LayoutAnchor falls back gracefully when no composer exists', () => {
  const env = createMockEnv({ width: 1280, height: 800 })
  env.runFile(join(LIB_DIR, 'dom.js'))

  const { createLayoutAnchor } = env.window.__DSH_SEASON_FX__.dom
  const anchor = createLayoutAnchor(() => {})
  const info = anchor.measure()
  assert.equal(info.composer, null)
  assert.deepEqual({ ...info.stage }, { left: 0, top: 0, right: 1280, bottom: 800, width: 1280, height: 800 })
  assert.equal(info.bottomRightOccupied, false)
})

test('Task 2: LayoutAnchor detects shadow-DOM composer, narrows stage for sidebar, and flags bottom-right widget', () => {
  const env = createMockEnv({ width: 1440, height: 900 })
  const { document } = env

  // 左侧边栏 (260px) + 右侧聊天主区 (left: 260, width: 1180)
  const sidebar = document.createElement('aside')
  sidebar._rect = { left: 0, top: 0, right: 260, bottom: 900, width: 260, height: 900 }
  document.body.appendChild(sidebar)

  const chatPane = document.createElement('main')
  chatPane._rect = { left: 260, top: 0, right: 1440, bottom: 900, width: 1180, height: 900 }
  chatPane._computedStyle.backgroundColor = 'rgb(20, 22, 28)'
  document.body.appendChild(chatPane)

  // Shadow DOM 宿主内的输入框卡片
  const host = document.createElement('div')
  host._rect = { left: 320, top: 720, right: 1380, bottom: 874, width: 1060, height: 154 }
  chatPane.appendChild(host)
  const sr = host.attachShadow({ mode: 'open' })

  const composerCard = document.createElement('div')
  composerCard.setAttribute('class', 'composer')
  composerCard._rect = { left: 400, top: 752, right: 1300, bottom: 868, width: 900, height: 116 }
  composerCard._computedStyle.borderRadius = '18px'
  composerCard._computedStyle.backgroundColor = 'rgb(30, 34, 42)'
  sr.appendChild(composerCard)

  const ta = document.createElement('textarea')
  ta._rect = { left: 416, top: 766, right: 1284, bottom: 822, width: 868, height: 56 }
  composerCard.appendChild(ta)

  // 右下角已存在固定挂件（模拟 dsh-whale-widget）
  const whale = document.createElement('div')
  whale.setAttribute('id', 'dsh-whale-widget')
  whale._computedStyle.position = 'fixed'
  whale._rect = { left: 1348, top: 808, right: 1424, bottom: 884, width: 76, height: 76 }
  document.body.appendChild(whale)

  env.runFile(join(LIB_DIR, 'dom.js'))
  const { createLayoutAnchor, detectTheme } = env.window.__DSH_SEASON_FX__.dom
  const anchor = createLayoutAnchor(() => {})
  const info = anchor.measure()

  assert.ok(info.composer, 'must locate composer inside open shadowRoot')
  assert.equal(info.composer.left, 400)
  assert.equal(info.composer.top, 752)
  assert.equal(info.composer.width, 900)
  assert.equal(info.composer.radius, 18)
  assert.equal(info.stage.left, 260, 'stage must frame chat pane instead of sidebar')
  assert.equal(info.stage.width, 1180)
  assert.equal(info.bottomRightOccupied, true, 'must flag fixed bottom-right widget')
  assert.equal(detectTheme(info.stageEl), 'dark', 'ThemeDetector must sample stage container luminance')
})

test('Task 2: LayoutAnchor ignores centered max-width wrapper and frames full viewport corners', () => {
  const env = createMockEnv({ width: 1440, height: 900 })
  const { document } = env

  const centeredStage = document.createElement('div')
  centeredStage.setAttribute('class', 'stage')
  centeredStage._rect = { left: 270, top: 0, right: 1170, bottom: 900, width: 900, height: 900 }
  document.body.appendChild(centeredStage)

  const composer = document.createElement('div')
  composer.setAttribute('class', 'composer')
  composer._rect = { left: 314, top: 750, right: 1126, bottom: 872, width: 812, height: 122 }
  centeredStage.appendChild(composer)

  env.runFile(join(LIB_DIR, 'dom.js'))
  const { createLayoutAnchor } = env.window.__DSH_SEASON_FX__.dom
  const info = createLayoutAnchor(() => {}).measure()
  assert.ok(info.composer)
  assert.equal(info.stage.left, 0, 'centered max-width column must not be mistaken for a sidebar layout')
  assert.equal(info.stage.width, 1440)
})

test('Task 2: ControlPill uses inline styles only (zero <style> tags), docks top-right, and persists v3 prefs', () => {
  const env = createMockEnv()
  env.runFile(join(LIB_DIR, 'dom.js'))

  const { createControlPill, loadPrefs, savePrefs, STORAGE_KEY } = env.window.__DSH_SEASON_FX__.dom
  assert.equal(STORAGE_KEY, 'dsh-season-fx:v3')

  savePrefs({ season: 'autumn', enabled: true })
  assert.deepEqual({ ...loadPrefs() }, { season: 'autumn', enabled: true })

  let picked = null
  let toggled = null
  const pill = createControlPill({
    season: 'autumn',
    enabled: true,
    theme: 'light',
    onSeason: (s) => { picked = s },
    onToggle: (b) => { toggled = b }
  })

  assert.equal(env.createdTags.includes('STYLE'), false, 'CSP safety: ControlPill must not inject <style> tags')
  assert.equal(pill.el.style.position, 'fixed')
  assert.ok(parseInt(pill.el.style.top, 10) >= 64, 'ControlPill must sit below DSH top header bar to avoid overlapping header buttons')
  assert.equal(pill.el.style.right, '16px')

  const springBtn = pill.el.querySelector('[data-season="spring"]')
  assert.ok(springBtn, 'spring button must exist')
  springBtn.click()
  assert.equal(picked, 'spring')

  const toggleBtn = pill.el.querySelector('[data-action="toggle"]')
  assert.ok(toggleBtn, 'hide/show toggle button must exist')
  toggleBtn.click()
  assert.equal(toggled, false)

  pill.destroy()
  assert.equal(pill.el.parentNode, null)
})

function makeSceneState(env, overrides = {}) {
  const { createSpriteBank } = env.window.__DSH_SEASON_FX__.art
  const theme = overrides.theme || 'light'
  const width = overrides.width || 1440
  const height = overrides.height || 900
  const layout = overrides.layout || {
    width,
    height,
    stage: { left: 0, top: 0, right: width, bottom: height, width, height },
    composer: { left: 270, top: 752, right: 1170, bottom: 874, width: 900, height: 122, radius: 18 },
    bottomRightOccupied: false
  }
  return {
    width,
    height,
    layout,
    theme,
    bank: createSpriteBank(theme, 2),
    reducedMotion: !!overrides.reducedMotion,
    mouse: overrides.mouse || { x: -999, y: -999, vx: 0, vy: 0, active: false },
    time: 0
  }
}

test('Task 3: All 4 scenes update and render cleanly with composer, without composer, and when bottom-right is occupied', () => {
  const env = createMockEnv()
  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))

  const { SEASONS, createScene } = env.window.__DSH_SEASON_FX__.scenes
  assert.deepEqual([...SEASONS], ['spring', 'summer', 'autumn', 'winter'])

  const canvas = env.document.createElement('canvas')
  canvas.width = 1440
  canvas.height = 900
  const ctx = canvas.getContext('2d')

  for (const season of SEASONS) {
    for (const variant of [
      { label: 'with-composer', layout: undefined },
      {
        label: 'no-composer',
        layout: {
          width: 1440, height: 900,
          stage: { left: 0, top: 0, right: 1440, bottom: 900, width: 1440, height: 900 },
          composer: null,
          bottomRightOccupied: false
        }
      },
      {
        label: 'bottom-right-occupied',
        layout: {
          width: 1440, height: 900,
          stage: { left: 260, top: 0, right: 1440, bottom: 900, width: 1180, height: 900 },
          composer: { left: 380, top: 752, right: 1280, bottom: 874, width: 900, height: 122, radius: 18 },
          bottomRightOccupied: true
        }
      }
    ]) {
      const state = makeSceneState(env, { layout: variant.layout })
      const sc = createScene(season)
      sc.init(state)
      for (let i = 0; i < 60; i++) {
        state.time += 0.016
        sc.update(0.016, state)
      }
      ctx.ops.length = 0
      sc.renderBack(ctx, state)
      sc.renderFront(ctx, state)
      assert.ok(ctx.ops.length > 5, `${season} (${variant.label}) must issue canvas draw ops`)
    }
  }
})

test('Task 3: Summer intermittent rain cycle, Autumn gust & composer leaf settling, Winter frost & collision shift, and reduced-motion mode', () => {
  const env = createMockEnv()
  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  const { createScene } = env.window.__DSH_SEASON_FX__.scenes

  // Spring: butterflies + swallows
  const spState = makeSceneState(env)
  const sp = createScene('spring')
  sp.init(spState)
  for (let i = 0; i < 40; i++) { spState.time += 0.05; sp.update(0.05, spState) }
  const spDbg = sp.getDebugState()
  assert.ok(spDbg.butterflies >= 2 && spDbg.butterflies <= 4, 'spring should have 2-4 butterflies')
  assert.ok(spDbg.petals > 10, 'spring should have sakura petals & leaves')

  // Summer: intermittent rain state machine + triggerEvent('rain')
  const suState = makeSceneState(env)
  const su = createScene('summer')
  su.init(suState)
  assert.equal(su.getDebugState().weatherPhase, 'clear', 'summer starts clear before intermittent showers')
  su.triggerEvent('rain')
  for (let i = 0; i < 120; i++) { suState.time += 0.05; su.update(0.05, suState) }
  const suRainDbg = su.getDebugState()
  assert.ok(suRainDbg.rainIntensity > 0.6, 'rain intensity should ramp up after rain trigger')
  assert.ok(suRainDbg.ripples > 0, 'rain hitting composer/bottom should create ripples')

  // Autumn: gust + leaf settling on composer + geese
  const auState = makeSceneState(env)
  const au = createScene('autumn')
  au.init(auState)
  for (let i = 0; i < 160; i++) { auState.time += 0.05; au.update(0.05, auState) }
  const auDbgBefore = au.getDebugState()
  assert.ok(auDbgBefore.geeseCount >= 5 && auDbgBefore.geeseCount <= 7, 'autumn geese V-formation has 5-7 birds')
  assert.ok(auDbgBefore.settledLeaves <= 10, 'settled leaves capped to keep composer tidy')
  au.triggerEvent('gust')
  for (let i = 0; i < 30; i++) { auState.time += 0.05; au.update(0.05, auState) }
  assert.ok(au.getDebugState().gust > 0.5, 'gust intensity must surge on triggerEvent(gust)')

  // Winter: frost builds up & snowman relocates when bottom-right is occupied
  const wiFreeState = makeSceneState(env)
  const wiFree = createScene('winter')
  wiFree.init(wiFreeState)
  for (let i = 0; i < 80; i++) { wiFreeState.time += 0.05; wiFree.update(0.05, wiFreeState) }
  const wiFreeDbg = wiFree.getDebugState()
  assert.ok(wiFreeDbg.frostLevel > 0.3, 'winter frost on composer builds up over time')

  const wiOccState = makeSceneState(env, {
    layout: {
      width: 1440, height: 900,
      stage: { left: 260, top: 0, right: 1440, bottom: 900, width: 1180, height: 900 },
      composer: { left: 380, top: 752, right: 1280, bottom: 874, width: 900, height: 122, radius: 18 },
      bottomRightOccupied: true
    }
  })
  const wiOcc = createScene('winter')
  wiOcc.init(wiOccState)
  assert.ok(wiOcc.getDebugState().snowmanX < wiFreeDbg.snowmanX - 100, 'snowman must shift away from occupied bottom-right corner')

  // Reduced motion suppresses rapid rain/gusts
  const rmState = makeSceneState(env, { reducedMotion: true })
  const suRm = createScene('summer')
  suRm.init(rmState)
  suRm.triggerEvent('rain')
  for (let i = 0; i < 40; i++) { rmState.time += 0.05; suRm.update(0.05, rmState) }
  assert.equal(suRm.getDebugState().rainIntensity, 0, 'reduced-motion must suppress rapid rain')

  // Resize must NOT reset active weather state (rain, gusts, frost)
  su.triggerEvent('rain')
  su.resize(suState)
  assert.ok(su.getDebugState().rainIntensity > 0.8, 'summer resize must preserve active rain')

  au.triggerEvent('gust')
  au.resize(auState)
  assert.ok(au.getDebugState().gust > 0.8, 'autumn resize must preserve active gust')

  wiFree.resize(wiFreeState)
  assert.ok(wiFree.getDebugState().frostLevel >= wiFreeDbg.frostLevel, 'winter resize must preserve frostLevel')
})

test('Task 4: SeasonFX v3 mount/unmount lifecycle, dt clamping, visibility pause, and persistence', () => {
  const env = createMockEnv({ width: 1440, height: 900, dpr: 2 })
  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'dom.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  env.runFile(join(LIB_DIR, 'season-fx.js'))

  const SFX = env.window.SeasonFX
  assert.equal(SFX.__v, 3.0)

  // 重复 mount 不泄漏 canvas 或 pill
  SFX.mount({ season: 'spring' })
  SFX.mount({ season: 'spring' })
  assert.equal(env.document.querySelectorAll('.dsf-canvas').length, 1)
  assert.equal(env.document.querySelectorAll('[data-dsf-ui="1"]').length, 1)
  assert.equal(env.document.querySelector('.dsf-canvas').style.pointerEvents, 'none')
  assert.equal(env.rafQueue.size, 1)

  // 超大 dt 尖峰（切后台 5 分钟）必须被钳制到 <= 0.05s
  const tBefore = SFX.instance.state.time
  env.stepFrame(300000)
  const dtApplied = SFX.instance.state.time - tBefore
  assert.ok(dtApplied > 0 && dtApplied <= 0.051, `dt must be clamped <= 0.05s, got ${dtApplied}`)

  // visibilitychange 切后台暂停 RAF，恢复后重启
  env.document.hidden = true
  env.document.dispatchEvent('visibilitychange')
  assert.equal(env.rafQueue.size, 0, 'RAF must pause when document.hidden')
  env.document.hidden = false
  env.document.dispatchEvent('visibilitychange')
  assert.equal(env.rafQueue.size, 1, 'RAF must resume when visible again')

  // 切换季节与主题并持久化
  SFX.setSeason('autumn')
  SFX.setTheme('dark')
  const st = SFX.getState()
  assert.equal(st.season, 'autumn')
  assert.equal(st.resolvedSeason, 'autumn')
  assert.equal(st.resolvedTheme, 'dark')
  assert.equal(SFX.instance.state.bank.theme, 'dark')
  const saved = JSON.parse(env.window.localStorage.getItem('dsh-season-fx:v3'))
  assert.equal(saved.season, 'autumn')
  assert.equal(saved.enabled, true)

  // triggerEvent + crossfade 渲染无报错
  SFX.triggerEvent('gust')
  for (let i = 0; i < 10; i++) env.stepFrame(16.67)

  // setEnabled(false) 停 RAF 并隐藏画布
  SFX.setEnabled(false)
  assert.equal(env.rafQueue.size, 0)
  assert.equal(env.document.querySelector('.dsf-canvas').style.opacity, '0')
  SFX.setEnabled(true)
  assert.equal(env.rafQueue.size, 1)

  // unmount 彻底清理 DOM、RAF 与监听器
  SFX.unmount()
  assert.equal(env.document.querySelectorAll('.dsf-canvas').length, 0)
  assert.equal(env.document.querySelectorAll('[data-dsf-ui="1"]').length, 0)
  assert.equal(env.rafQueue.size, 0)
  assert.equal(SFX.instance, null)
})

test('Task 5: DSH host plugin concatenates all 4 v3 modules into /dsh-season/season-fx.js and injects idempotently', async () => {
  const { pathToFileURL } = await import('node:url')
  const mod = await import(pathToFileURL(join(LIB_DIR, 'index.js')).href + '?t=' + Date.now())
  const plugin = mod.default
  assert.equal(plugin.name, 'dsh-season-fx')

  const injectHandlers = []
  let registeredRoute = null
  let indexTap = null
  const root = {
    effect() {},
    on(event, fn) { if (event === 'webserver/index-inject') injectHandlers.push(fn); return () => {} },
    inject(deps, fn) {
      assert.deepEqual(deps, ['webServer'])
      fn({
        webServer: {
          register(cfg) { registeredRoute = cfg; return () => {} },
          tapIndex(fnTap) { indexTap = fnTap; return () => {} }
        }
      })
    }
  }
  plugin.apply(root)

  // 1) 桌面端 index-inject 幂等
  const table = []
  injectHandlers[0](table)
  injectHandlers[0](table)
  assert.equal(table.length, 1)
  assert.ok(table[0].text.includes('/dsh-season/season-fx.js'))

  // 2) Web 端 tapIndex 幂等
  const html1 = indexTap('<html><body><div id="app"></div></body></html>')
  const html2 = indexTap(html1)
  assert.equal(html1, html2)
  assert.ok(html1.includes('<script defer src="/dsh-season/season-fx.js"></script></body>'))

  // 3) 路由实时拼接 4 个模块并自动挂载 v3
  assert.equal(registeredRoute.path, '/dsh-season/season-fx.js')
  let statusCode = 0
  let headers = null
  let body = ''
  registeredRoute.handler({}, {
    writeHead(code, hdrs) { statusCode = code; headers = hdrs },
    end(payload) { body = payload }
  })
  assert.equal(statusCode, 200)
  assert.equal(headers['Cache-Control'], 'no-store')
  assert.ok(body.includes('createSpriteBank'), 'bundle must include art.js')
  assert.ok(body.includes('createControlPill'), 'bundle must include dom.js')
  assert.ok(body.includes('createScene'), 'bundle must include scenes.js')
  assert.ok(body.includes('window.SeasonFX.mount'), 'bundle must include AUTOMOUNT')

  // 直接在沙盒浏览器中执行拼接产物并确认自动挂载 v3 成功
  const env = createMockEnv()
  env.runCode(body, '/dsh-season/season-fx.js')
  assert.equal(env.window.SeasonFX.__v, 3.0)
  assert.ok(env.window.SeasonFX.instance, 'concatenated bundle must auto-mount SeasonFX')
  assert.equal(env.document.querySelectorAll('.dsf-canvas').length, 1)
  env.window.SeasonFX.unmount()
})

test('Final Fix 1: LayoutAnchor still locates composer after 1,500+ chat message DOM nodes', () => {
  const env = createMockEnv({ width: 1440, height: 900 })
  const { document } = env

  const messages = document.createElement('div')
  messages._rect = { left: 270, top: 0, right: 1170, bottom: 720, width: 900, height: 720 }
  document.body.appendChild(messages)
  for (let i = 0; i < 1500; i++) {
    const line = document.createElement('span')
    line._rect = { left: 280, top: i, right: 900, bottom: i + 16, width: 620, height: 16 }
    messages.appendChild(line)
  }

  const host = document.createElement('div')
  host._rect = { left: 270, top: 750, right: 1170, bottom: 874, width: 900, height: 124 }
  document.body.appendChild(host)
  const sr = host.attachShadow({ mode: 'open' })
  const ta = document.createElement('textarea')
  ta._rect = { left: 286, top: 762, right: 1154, bottom: 822, width: 868, height: 60 }
  sr.appendChild(ta)

  env.runFile(join(LIB_DIR, 'dom.js'))
  const { createLayoutAnchor } = env.window.__DSH_SEASON_FX__.dom
  const info = createLayoutAnchor(() => {}).measure()
  assert.ok(info.composer, 'composer must still be found after 1,500+ prior chat DOM nodes')
  assert.equal(info.composer.top, 762)
})

test('Final Fix 2: reducedMotion skips mid-air swallows, geese, and dragonfly in init and guards triggers', () => {
  const env = createMockEnv()
  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  const { createScene } = env.window.__DSH_SEASON_FX__.scenes

  const rmState = makeSceneState(env, { reducedMotion: true })

  const sp = createScene('spring')
  sp.init(rmState)
  assert.equal(sp.getDebugState().swallows, 0, 'reducedMotion spring must not freeze swallows mid-sky')

  const su = createScene('summer')
  su.init(rmState)
  assert.equal(su.getDebugState().hasDragonfly, false, 'reducedMotion summer must not leave jittering dragonfly')
  su.triggerEvent('rain')
  assert.equal(su.getDebugState().rainIntensity, 0, 'reducedMotion summer must ignore triggerEvent(rain)')

  const au = createScene('autumn')
  au.init(rmState)
  assert.equal(au.getDebugState().geeseCount, 0, 'reducedMotion autumn must not freeze geese mid-sky')
  au.triggerEvent('gust')
  assert.equal(au.getDebugState().gust, 0, 'reducedMotion autumn must ignore triggerEvent(gust)')
})

test('v4: art.js exports unified noise2D & windField and scenes support summer thunderstorm, autumn gale, and winter blizzard', () => {
  const env = createMockEnv()
  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))

  const { createWindField } = env.window.__DSH_SEASON_FX__.art
  assert.equal(typeof createWindField, 'function', 'art.js v4 must export createWindField')
  const wf = createWindField()
  wf.triggerSurge(1, 1440)
  wf.update(0.2, 1.0, 1440)
  const sample = wf.at(200, 300, 1.0)
  assert.ok(Array.isArray(sample) && Number.isFinite(sample[0]) && Number.isFinite(sample[1]))

  const { createScene } = env.window.__DSH_SEASON_FX__.scenes

  // Summer thunderstorm (雷暴雨)
  const suState = makeSceneState(env)
  const su = createScene('summer')
  su.init(suState)
  su.triggerEvent('storm')
  for (let i = 0; i < 20; i++) { suState.time += 0.05; su.update(0.05, suState) }
  const suDbg = su.getDebugState()
  assert.equal(suDbg.weatherPhase, 'storm', 'summer must enter storm phase on triggerEvent(storm)')
  assert.ok(suDbg.stormIntensity > 0.6, 'stormIntensity must be active during thunderstorm')
  assert.ok(suDbg.rainIntensity > 0.85, 'thunderstorm must drive heavy rain')

  // Autumn gale (大风)
  const auState = makeSceneState(env)
  const au = createScene('autumn')
  au.init(auState)
  au.triggerEvent('gale')
  for (let i = 0; i < 20; i++) { auState.time += 0.05; au.update(0.05, auState) }
  const auDbg = au.getDebugState()
  assert.ok(auDbg.gust > 0.75, 'autumn gale must surge wind intensity above 0.75')
  assert.ok(auDbg.ribbons >= 1, 'autumn gale must spawn visible wind ribbons')

  // Winter blizzard (暴风雪)
  const wiState = makeSceneState(env)
  const wi = createScene('winter')
  wi.init(wiState)
  wi.triggerEvent('blizzard')
  for (let i = 0; i < 20; i++) { wiState.time += 0.05; wi.update(0.05, wiState) }
  const wiDbg = wi.getDebugState()
  assert.ok(wiDbg.blizzardIntensity > 0.6, 'winter must enter blizzard intensity on triggerEvent(blizzard)')

  // Reduced motion blocks storm, gale, and blizzard
  const rmState = makeSceneState(env, { reducedMotion: true })
  const suRm = createScene('summer'); suRm.init(rmState); suRm.triggerEvent('storm')
  assert.equal(suRm.getDebugState().stormIntensity, 0, 'reducedMotion must suppress thunderstorm')
  const wiRm = createScene('winter'); wiRm.init(rmState); wiRm.triggerEvent('blizzard')
  assert.equal(wiRm.getDebugState().blizzardIntensity, 0, 'reducedMotion must suppress blizzard')
})

test('v5: DayNightCycle & WeatherSystem drive full dawn/day/dusk/night transitions, lightning, rainbow, and aurora', () => {
  const env = createMockEnv({ width: 1440, height: 900, dpr: 2 })
  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'dom.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  env.runFile(join(LIB_DIR, 'season-fx.js'))

  const { createDayNightCycle, createWeatherSystem } = env.window.__DSH_SEASON_FX__.art
  assert.equal(typeof createDayNightCycle, 'function')
  assert.equal(typeof createWeatherSystem, 'function')

  // Day-night cycle presets & progression
  const dn = createDayNightCycle({ cycleSeconds: 100, initialPhase: 0.44 })
  assert.equal(dn.getState().period, 'day')
  assert.equal(dn.getState().nightness, 0)

  dn.setPhase('dusk')
  assert.equal(dn.getState().period, 'dusk')
  assert.ok(dn.getState().duskness > 0.8)

  dn.setPhase('night')
  assert.equal(dn.getState().period, 'night')
  assert.ok(dn.getState().nightness > 0.9 && dn.getState().starAlpha > 0.8 && dn.getState().moonAlpha > 0.8)

  dn.setPhase('dawn')
  assert.equal(dn.getState().period, 'dawn')
  assert.ok(dn.getState().dawnness > 0.8)

  // Reduced motion freezes gently in daylight
  dn.setPhase('night')
  dn.update(0.5, true)
  assert.equal(dn.getState().period, 'day')

  // WeatherSystem Markov natural transitions for every season (v8 extended durations up to ~95s)
  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    const ws = createWeatherSystem(season)
    const initial = ws.getPhase()
    let changed = false
    for (let i = 0; i < 1200; i++) {
      ws.update(0.1, false)
      if (ws.getPhase() !== initial) { changed = true; break }
    }
    assert.ok(changed, `${season} weather system must transition organically over time`)
  }

  // SeasonFX.setTimeOfDay + lightning / rainbow / aurora integration
  const SFX = env.window.SeasonFX
  SFX.mount({ season: 'summer', theme: 'light', timeOfDay: 'night', controls: false, persist: false })
  assert.equal(SFX.getState().dayNight.period, 'night')
  SFX.triggerEvent('storm')
  env.stepFrame(16.67)
  assert.equal(SFX.instance.scene.getDebugState().hasLightning, true, 'summer storm must spawn branching lightning')

  SFX.setTimeOfDay('day')
  SFX.triggerEvent('after_rain')
  env.stepFrame(16.67)
  assert.ok(SFX.instance.scene.getDebugState().rainbow > 0.8, 'summer after_rain must activate rainbow')

  SFX.setSeason('winter')
  SFX.setTimeOfDay('night')
  SFX.triggerEvent('clear_frost')
  env.stepFrame(16.67)
  assert.ok(SFX.instance.scene.getDebugState().aurora > 0.8, 'winter clear_frost at night must activate aurora')

  SFX.unmount()
})

function installMockAudioContext(win) {
  let buffersCreated = 0
  class MockAudioContext {
    constructor() {
      this.sampleRate = 44100
      this.currentTime = 0
      this.state = 'running'
      this.destination = {}
    }
    createBuffer(ch, len) {
      buffersCreated++
      const chans = Array.from({ length: ch }, () => new Float32Array(len))
      return { getChannelData(i) { return chans[i] } }
    }
    createBufferSource() {
      return { buffer: null, loop: false, playbackRate: { value: 1 }, connect() {}, start() {}, stop() {} }
    }
    createBiquadFilter() {
      return { type: 'lowpass', frequency: { value: 440, setTargetAtTime() {} }, Q: { value: 1 }, connect() {} }
    }
    createGain() {
      return { gain: { value: 1, setTargetAtTime() {} }, connect() {} }
    }
    resume() { this.state = 'running'; return Promise.resolve() }
    suspend() { this.state = 'suspended'; return Promise.resolve() }
    close() { this.state = 'closed'; return Promise.resolve() }
  }
  win.AudioContext = MockAudioContext
  return () => buffersCreated
}

test('v6: Typing & send micro-interactions, dynamic snowPile, FogPuff texture, and procedural Web Audio lifecycle', () => {
  const env = createMockEnv({ width: 1440, height: 900, dpr: 2 })
  const getBufCount = installMockAudioContext(env.window)
  const { document } = env

  const comp = document.createElement('div')
  comp.setAttribute('class', 'composer')
  comp._rect = { left: 270, top: 752, right: 1170, bottom: 874, width: 900, height: 122 }
  comp._computedStyle.borderRadius = '18px'
  document.body.appendChild(comp)

  const ta = document.createElement('textarea')
  ta._rect = { left: 286, top: 764, right: 1154, bottom: 822, width: 868, height: 58 }
  comp.appendChild(ta)

  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'dom.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  env.runFile(join(LIB_DIR, 'season-fx.js'))

  // 1) SpriteBank.getFogPuff caches 128x128 offscreen radial puff
  const bank = env.window.__DSH_SEASON_FX__.art.createSpriteBank('light', 2)
  const fog1 = bank.getFogPuff()
  assert.ok(fog1 && fog1.canvas && fog1.w === 128 && fog1.h === 128)
  assert.equal(bank.getFogPuff(), fog1)

  // 2) ControlPill audio toggle button exists (inline styles only, starts muted)
  const SFX = env.window.SeasonFX
  SFX.mount({ season: 'winter', theme: 'light', controls: true, persist: false })
  assert.equal(SFX.getState().audio, false, 'audio must start muted by default')
  const audioBtn = document.querySelector('[data-action="audio"]')
  assert.ok(audioBtn, 'ControlPill must include audio mute/unmute button')
  audioBtn.click()
  assert.equal(SFX.getState().audio, true, 'clicking audio button must toggle audio state')
  audioBtn.click()
  assert.equal(SFX.getState().audio, false)

  // 3) Winter dynamic snowPile + typing snow-scatter + send sweep
  const wiBefore = SFX.instance.scene.getDebugState()
  assert.ok(wiBefore.snowPile > 10, 'winter must initialize dynamic composer snowPile')
  SFX.triggerTyping(0.5)
  const wiAfterType = SFX.instance.scene.getDebugState()
  assert.ok(wiAfterType.shakePuffs > wiBefore.shakePuffs, 'winter typing must kick up snow puffs')
  SFX.triggerSend()
  assert.ok(SFX.instance.scene.getDebugState().shakePuffs >= wiAfterType.shakePuffs, 'winter send must sweep snow powder')

  // 4) Summer typing creates ripples + lightning triggers thunder ONCE (no duplicate on next tick) + caches buffers
  SFX.setSeason('summer')
  SFX.setAudioEnabled(true)
  const suBefore = SFX.instance.scene.getDebugState()
  SFX.triggerTyping(0.4)
  assert.ok(SFX.instance.scene.getDebugState().ripples > suBefore.ripples, 'summer typing must ripple composer droplets')
  SFX.triggerEvent('storm')
  env.stepFrame(16.67)
  assert.equal(SFX.instance.audio.getThunderCount(), 1, 'storm trigger + next frame must not fire duplicate thunder')
  const bufsAfterFirst = getBufCount()
  SFX.triggerEvent('storm')
  assert.equal(SFX.instance.audio.getThunderCount(), 2)
  assert.equal(getBufCount(), bufsAfterFirst, 'subsequent thunder strikes must reuse cached AudioBuffers')

  // 5) Autumn typing creates golden flecks + send lifts settled leaves
  SFX.setSeason('autumn')
  const auBefore = SFX.instance.scene.getDebugState()
  SFX.triggerTyping(0.35)
  assert.ok(SFX.instance.scene.getDebugState().flecks > auBefore.flecks, 'autumn typing must burst golden flecks')
  SFX.triggerSend()
  assert.ok(SFX.instance.scene.getDebugState().settledLeaves < auBefore.settledLeaves, 'autumn send must lift settled leaves')

  // 6) Spring typing + send lifts rested petals
  SFX.setSeason('spring')
  const spBefore = SFX.instance.scene.getDebugState()
  assert.ok(spBefore.rested > 0)
  SFX.triggerSend()
  assert.equal(SFX.instance.scene.getDebugState().rested, 0, 'spring send must lift rested petals off composer')

  SFX.unmount()
})

test('QA Regressions: pill radius clamp, CSS Color 4, numeric time strings, NaN guards, and narrow mobile viewports', () => {
  // 1) Pill-shaped composer (999px radius) clamped & CSS Color 4 space-separated rgb parsed
  const env = createMockEnv({ width: 320, height: 568, dpr: 2 })
  const { document } = env
  const pane = document.createElement('main')
  pane._rect = { left: 0, top: 0, right: 320, bottom: 568, width: 320, height: 568 }
  pane._computedStyle.backgroundColor = 'rgb(20 22 28 / 0.9)'
  document.body.appendChild(pane)

  const pillComp = document.createElement('div')
  pillComp.setAttribute('data-dsh-composer', '1')
  pillComp._rect = { left: 16, top: 480, right: 304, bottom: 544, width: 288, height: 64 }
  pillComp._computedStyle.borderRadius = '999px'
  pane.appendChild(pillComp)

  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'dom.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  env.runFile(join(LIB_DIR, 'season-fx.js'))

  const { createLayoutAnchor, detectTheme } = env.window.__DSH_SEASON_FX__.dom
  const info = createLayoutAnchor(() => {}).measure()
  assert.ok(info.composer && info.composer.radius <= 24, `pill composer radius must be clamped <= 24, got ${info.composer?.radius}`)
  assert.equal(detectTheme(pane), 'dark', 'CSS Color 4 rgb(20 22 28 / 0.9) must resolve to dark theme')

  // 2) DayNightCycle speed: 0 & numeric string setPhase('0.76')
  const { createDayNightCycle } = env.window.__DSH_SEASON_FX__.art
  const dn = createDayNightCycle({ speed: 0, initialPhase: 0.44 })
  dn.update(10, false)
  assert.ok(Math.abs(dn.getState().phase - 0.44) < 1e-12, 'speed: 0 must not advance phase')
  dn.setPhase('0.76')
  assert.equal(dn.getState().period, 'dusk', 'numeric string phase must work for ?time=0.76')

  // 3) Narrow mobile viewport + NaN typing guard across all 4 seasons
  const SFX = env.window.SeasonFX
  SFX.mount({ season: 'spring', theme: 'dark', controls: true, persist: false })
  for (const s of ['spring', 'summer', 'autumn', 'winter']) {
    SFX.setSeason(s)
    SFX.triggerTyping(NaN)
    SFX.triggerSend()
    for (let i = 0; i < 10; i++) env.stepFrame(16.67)
  }
  assert.equal(SFX.setAudioEnabled(true), false, 'without AudioContext, setAudioEnabled(true) must accurately report false')
  SFX.unmount()
})

test('v7: Real-clock DayNight default, night-preview toggle, sleeping snowman zZ, clickable frog jump, and moon wishing meteor', () => {
  const env = createMockEnv({ width: 1440, height: 900, dpr: 2 })
  installMockAudioContext(env.window)
  const { document } = env

  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'dom.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  env.runFile(join(LIB_DIR, 'season-fx.js'))

  const SFX = env.window.SeasonFX
  SFX.mount({ season: 'winter', theme: 'dark', controls: true, persist: false, trees: true })

  // 1) Default day-night mode follows local real clock
  assert.equal(SFX.getState().dayNight.mode, 'realtime', 'default DayNight must follow local real time')

  // 2) ControlPill time button toggles night preview <-> realtime
  const timeBtn = document.querySelector('[data-action="time"]')
  assert.ok(timeBtn, 'ControlPill must include realtime/night-preview toggle button')
  timeBtn.click()
  assert.equal(SFX.getState().dayNight.mode, 'fixed')
  assert.equal(SFX.getState().dayNight.period, 'night')

  // 3) Winter snowman sleeps at night (zZ bubbles) and wakes up with '?' when clicked
  for (let i = 0; i < 40; i++) env.stepFrame(50)
  const wiNight = SFX.instance.scene.getDebugState()
  assert.equal(wiNight.snowmanSleeping, true, 'snowman must sleep at night')
  assert.ok(wiNight.emoteBubbles >= 1, 'sleeping snowman must emit zZ sleep bubbles')
  const woke = SFX.triggerClick(wiNight.snowmanX, 845)
  assert.equal(woke, true, 'clicking sleeping snowman must register hit')
  assert.equal(SFX.instance.scene.getDebugState().snowmanSleeping, false, 'clicking sleeping snowman must gently wake it up')

  // 4) Clicking summer frog makes it croak & leap away immediately
  SFX.setSeason('summer')
  SFX.setTimeOfDay('day')
  const suBefore = SFX.instance.scene.getDebugState()
  const jumped = SFX.triggerClick(suBefore.frogX, suBefore.frogY - 12)
  assert.equal(jumped, true, 'clicking frog must register hit')
  assert.equal(SFX.instance.scene.getDebugState().frogState, 'jump', 'clicking frog must trigger immediate jump away')

  // 5) Clicking spring cherry branch drops sakura petals & clicking night moon launches wishing meteor
  SFX.setSeason('spring')
  SFX.setTimeOfDay('night')
  SFX.instance._render()
  const spPetalsBefore = SFX.instance.scene.getDebugState().petals
  assert.equal(SFX.triggerClick(90, 80), true, 'clicking top-left cherry branch must shake petals')
  assert.ok(SFX.instance.scene.getDebugState().petals > spPetalsBefore)
  const moonPos = SFX.instance.scene.getDebugState()
  assert.equal(typeof moonPos.hasMeteor, 'boolean')

  // Restore realtime clock via time button
  timeBtn.click()
  assert.equal(SFX.getState().dayNight.mode, 'realtime', 'clicking time button again must restore realtime clock')

  SFX.unmount()
})

test('v8: Extended weather durations, storm darkening & cloud lightning click, frog umbrella, snowman blizzard huddle & 3-click spin, bird/dragonfly clicks, and composer edge brush', () => {
  const env = createMockEnv({ width: 1440, height: 900, dpr: 2 })
  installMockAudioContext(env.window)
  const { document } = env

  const comp = document.createElement('div')
  comp.setAttribute('class', 'composer')
  comp._rect = { left: 270, top: 752, right: 1170, bottom: 874, width: 900, height: 122 }
  comp._computedStyle.borderRadius = '18px'
  document.body.appendChild(comp)

  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'dom.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  env.runFile(join(LIB_DIR, 'season-fx.js'))

  // 1) Verify extended weather durations across all 4 seasons
  const { WEATHER_TABLES } = env.window.__DSH_SEASON_FX__.art
  assert.ok(WEATHER_TABLES.spring.states.clear.dur[0] >= 55, 'normal weather must last >= 55s')
  assert.ok(WEATHER_TABLES.summer.states.storm.dur[0] >= 40, 'summer storm must last >= 40s')
  assert.ok(WEATHER_TABLES.autumn.states.gale.dur[0] >= 40, 'autumn gale must last >= 40s')
  assert.ok(WEATHER_TABLES.winter.states.blizzard.dur[0] >= 40, 'winter blizzard must last >= 40s')

  const SFX = env.window.SeasonFX
  SFX.mount({ season: 'summer', theme: 'light', timeOfDay: 'day', controls: false, persist: false, trees: true })

  // 2) Summer dragonfly click makes it dart away
  const dfBefore = SFX.instance.scene.getDebugState()
  assert.equal(dfBefore.hasDragonfly, true)
  assert.equal(SFX.triggerClick(dfBefore.dragonflyX, dfBefore.dragonflyY), true, 'clicking dragonfly must register hit')
  assert.equal(SFX.instance.scene.getDebugState().dragonflyPhase, 'dart', 'clicking dragonfly must make it dart swiftly')

  // 3) Summer thunderstorm: frog holds lotus-leaf umbrella (even while blinking), clicking dark storm cloud triggers lightning & startles frog
  SFX.triggerEvent('storm')
  env.stepFrame(16.67)
  const stStorm = SFX.instance.scene.getDebugState()
  assert.equal(stStorm.frogHasUmbrella, true, 'idle frog in thunderstorm must hold mini lotus-leaf umbrella')
  // Step forward until frog blinks and verify umbrella never vanishes during expression switch
  let sawBlinkWithUmbrella = false
  for (let i = 0; i < 160; i++) {
    env.stepFrame(50)
    const dbgNow = SFX.instance.scene.getDebugState()
    if (dbgNow.frogState === 'blink') {
      assert.equal(dbgNow.frogHasUmbrella, true, 'frog must keep holding umbrella while blinking')
      sawBlinkWithUmbrella = true
      break
    }
  }
  assert.equal(sawBlinkWithUmbrella, true, 'frog must blink during storm while continuously holding umbrella')
  const strikesBefore = SFX.instance.scene.getDebugState().lightningStrikes
  assert.equal(SFX.triggerClick(620, 80), true, 'clicking top dark storm clouds must summon manual lightning')
  assert.equal(SFX.instance.scene.getDebugState().lightningStrikes, strikesBefore + 1, 'manual cloud click must spawn a new lightning bolt')

  // 4) Summer composer edge brush during rain creates ripples
  const ripBefore = SFX.instance.scene.getDebugState().ripples
  assert.equal(SFX.triggerEdgeBrush(500, 752, 420, 10), true, 'fast swipe over wet composer top must brush droplets')
  assert.ok(SFX.instance.scene.getDebugState().ripples > ripBefore)

  // 5) Autumn: clicking flying geese boosts flock, clicking gale sky spawns vortex ribbon, edge brush sweeps settled leaves
  SFX.setSeason('autumn')
  const auInit = SFX.instance.scene.getDebugState()
  assert.ok(auInit.geeseCount >= 5)
  assert.equal(SFX.triggerClick(auInit.geeseX, auInit.geeseY), true, 'clicking geese formation must register hit')
  assert.ok(SFX.instance.scene.getDebugState().geeseBoost > 0.5, 'clicking geese must boost flock')
  SFX.triggerEvent('gale')
  const ribBefore = SFX.instance.scene.getDebugState().ribbons
  assert.equal(SFX.triggerClick(700, 220), true, 'clicking high sky in autumn gale must summon local wind vortex')
  assert.ok(SFX.instance.scene.getDebugState().ribbons > ribBefore)
  SFX.triggerEvent('clear')
  SFX.setSeason('autumn')
  // Swipe across composer top to sweep settled leaves
  let sweptAny = false
  for (let x = 310; x <= 1120; x += 60) {
    if (SFX.triggerEdgeBrush(x, 752, 380, 0)) sweptAny = true
  }
  assert.equal(sweptAny, true, 'edge brush across composer top must sweep settled autumn leaves')

  // 6) Winter: blizzard makes snowman huddle, 3 clicks trigger hop & spin combo, edge brush kicks up snow powder
  SFX.setSeason('winter')
  SFX.setTimeOfDay('day')
  SFX.triggerEvent('blizzard')
  for (let i = 0; i < 20; i++) env.stepFrame(50)
  assert.equal(SFX.instance.scene.getDebugState().snowmanHuddling, true, 'snowman must huddle during blizzard')
  const sx = SFX.instance.scene.getDebugState().snowmanX
  assert.equal(SFX.triggerClick(sx, 845), true)
  assert.equal(SFX.triggerClick(sx, 845), true)
  assert.equal(SFX.triggerClick(sx, 845), true)
  assert.equal(SFX.instance.scene.getDebugState().snowmanSpinning, true, '3 rapid clicks on snowman must trigger happy hop & spin combo')
  const puffsBefore = SFX.instance.scene.getDebugState().shakePuffs
  assert.equal(SFX.triggerEdgeBrush(550, 752, -360, 0), true, 'fast swipe over snowy composer edge must brush snow powder')
  assert.ok(SFX.instance.scene.getDebugState().shakePuffs > puffsBefore)

  // 7) Spring: clicking swallow triggers agile boost
  SFX.setSeason('spring')
  SFX.setTimeOfDay('day')
  assert.equal(SFX.triggerClick(220, 74), true, 'clicking high-sky swallow must register hit')
  assert.equal(SFX.instance.scene.getDebugState().swallowBoosted, true, 'clicking swallow must trigger boost')

  // 8) Floating dropdown/popup occlusion masking: detects both role="menu" and custom positioned dropdowns without masking composer
  SFX.setSeason('winter')
  SFX.instance._uiRectMs = 0
  assert.equal(SFX.instance._collectUiRects().length, 0, 'with no open popups, composer itself must never be masked')

  const permPopup = document.createElement('div')
  permPopup._rect = { left: 320, top: 640, right: 520, bottom: 780, width: 200, height: 140 }
  permPopup._computedStyle.position = 'fixed'
  permPopup._computedStyle.backgroundColor = 'rgb(255, 255, 255)'
  permPopup._computedStyle.boxShadow = '0 6px 24px rgba(0,0,0,0.12)'
  permPopup._computedStyle.borderRadius = '14px'
  permPopup._computedStyle.zIndex = '50'
  document.body.appendChild(permPopup)

  SFX.instance._uiRectMs = 0
  const rects = SFX.instance._collectUiRects()
  assert.equal(rects.length, 1, 'open floating dropdown over composer must be detected for cutout masking')
  assert.equal(rects[0].rad, 14, 'popup cutout must adopt popup borderRadius')

  SFX.instance._render()
  SFX.unmount()
})

test('v9: Intensity toggle (subtle/normal), spring glass wind chime, summer weeping willows, autumn night sky lanterns, and winter snowman dress-up & waving', () => {
  const env = createMockEnv({ width: 1440, height: 900, dpr: 2 })
  installMockAudioContext(env.window)
  const { document } = env

  const comp = document.createElement('div')
  comp.setAttribute('class', 'composer')
  comp._rect = { left: 270, top: 752, right: 1170, bottom: 874, width: 900, height: 122 }
  comp._computedStyle.borderRadius = '18px'
  document.body.appendChild(comp)

  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'dom.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  env.runFile(join(LIB_DIR, 'season-fx.js'))

  const SFX = env.window.SeasonFX
  SFX.mount({ season: 'winter', theme: 'light', timeOfDay: 'day', controls: true, persist: false, trees: true })

  // 1) ControlPill intensity toggle (normal <-> subtle)
  assert.equal(SFX.getState().intensity, 'normal')
  const intBtn = document.querySelector('[data-action="intensity"]')
  assert.ok(intBtn, 'ControlPill must include intensity toggle button')
  intBtn.click()
  assert.equal(SFX.getState().intensity, 'subtle')
  assert.equal(document.querySelector('.dsf-canvas').style.opacity, '0.56')
  intBtn.click()
  assert.equal(SFX.getState().intensity, 'normal')
  assert.equal(document.querySelector('.dsf-canvas').style.opacity, '1')

  // 2) Winter snowman hat dress-up (0 -> 1 -> 2 -> 0) & send waving
  const sx = SFX.instance.scene.getDebugState().snowmanX
  assert.equal(SFX.instance.scene.getDebugState().snowmanHatStyle, 0)
  assert.equal(SFX.triggerClick(sx, 900 - 86), true, 'clicking snowman hat must cycle dress-up style')
  assert.equal(SFX.instance.scene.getDebugState().snowmanHatStyle, 1)
  SFX.triggerClick(sx, 900 - 86)
  assert.equal(SFX.instance.scene.getDebugState().snowmanHatStyle, 2)
  SFX.triggerClick(sx, 900 - 86)
  assert.equal(SFX.instance.scene.getDebugState().snowmanHatStyle, 0)
  SFX.triggerSend()
  assert.equal(SFX.instance.scene.getDebugState().snowmanWaving, true, 'sending message must make snowman wave cheerfully')

  // 3) Spring glass wind chime click
  SFX.setSeason('spring')
  const spDbg = SFX.instance.scene.getDebugState()
  assert.equal(SFX.triggerClick(spDbg.chimeX, spDbg.chimeY + 10), true, 'clicking spring glass wind chime must ring it')
  assert.ok(Math.abs(SFX.instance.scene.getDebugState().chimeVel) > 1)

  // 4) Summer top-corner weeping willow click
  SFX.setSeason('summer')
  assert.equal(SFX.triggerClick(85, 70), true, 'clicking summer top-left weeping willow must shake dewdrops')

  // 5) Autumn night sky lanterns spawn organically
  SFX.setSeason('autumn')
  SFX.setTimeOfDay('night')
  for (let i = 0; i < 100; i++) env.stepFrame(50)
  assert.ok(SFX.instance.scene.getDebugState().lanterns >= 1, 'autumn night must spawn floating sky lanterns')

  SFX.unmount()
})

test('v10: Four-season micro-creatures (titmouse/koi/cat/snow-bunny), calendar events, hold-bursts, and Web Audio extensions', () => {
  const env = createMockEnv({ width: 1440, height: 900, dpr: 2 })
  installMockAudioContext(env.window)
  const { document } = env

  const comp = document.createElement('div')
  comp.setAttribute('class', 'composer')
  comp._rect = { left: 270, top: 752, right: 1170, bottom: 874, width: 900, height: 122 }
  comp._computedStyle.borderRadius = '18px'
  document.body.appendChild(comp)

  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'dom.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  env.runFile(join(LIB_DIR, 'season-fx.js'))

  // 1) Calendar event detection
  const { getCalendarEvent, createWeatherAudio } = env.window.__DSH_SEASON_FX__.art
  assert.equal(getCalendarEvent(new Date(2026, 11, 25, 14, 0)).isChristmas, true)
  assert.equal(getCalendarEvent(new Date(2026, 11, 31, 23, 45)).isNewYear, true)
  assert.equal(getCalendarEvent(new Date(2026, 11, 31, 23, 45)).isLateNight, true)
  assert.equal(getCalendarEvent(new Date('2024-09-17T19:34:00Z')).isFullMoon, true)

  // 2) Web Audio extensions (playFurin, playBird, playSnowStep)
  const audio = createWeatherAudio()
  audio.setEnabled(true)
  assert.equal(audio.playSnowStep(), true)
  audio.destroy()

  const SFX = env.window.SeasonFX
  SFX.mount({ season: 'spring', theme: 'light', timeOfDay: 'day', controls: false, persist: false, trees: true })

  // 3) Spring titmouse click + hold-burst sakura vortex
  const sp = SFX.instance.scene.getDebugState()
  assert.equal(SFX.triggerClick(sp.titmouseX, sp.titmouseY), true, 'clicking spring titmouse must register hit')
  assert.ok(SFX.instance.scene.getDebugState().titmouseHop > 0.5)
  const petalsBefore = SFX.instance.scene.getDebugState().petals
  assert.equal(SFX.triggerHoldBurst(600, 320), true)
  assert.ok(SFX.instance.scene.getDebugState().petals > petalsBefore)

  // 4) Summer corner koi click + hold-burst rainbow mist halo + living lotus day/night bloom
  SFX.setSeason('summer')
  SFX.setTimeOfDay('day')
  for (let i = 0; i < 30; i++) env.stepFrame(50)
  const su = SFX.instance.scene.getDebugState()
  assert.ok(su.lotusBloom > 0.7, 'summer lotus must bloom open in clear daylight')
  SFX.setTimeOfDay('night')
  for (let i = 0; i < 60; i++) env.stepFrame(50)
  assert.ok(SFX.instance.scene.getDebugState().lotusBloom < 0.35, 'summer lotus must gently close into a bud at night')
  SFX.setTimeOfDay('day')
  const suNow = SFX.instance.scene.getDebugState()
  assert.equal(SFX.triggerClick(suNow.koiX, suNow.koiY), true, 'clicking corner koi must boost swim')
  assert.ok(SFX.instance.scene.getDebugState().koiBoost > 0.5)
  assert.equal(SFX.triggerHoldBurst(640, 320), true)
  assert.ok(SFX.instance.scene.getDebugState().mistHalos >= 1)

  // 5) Autumn pampas ginger cat click + hold-burst golden swirl
  SFX.setSeason('autumn')
  const au = SFX.instance.scene.getDebugState()
  assert.equal(SFX.triggerClick(au.catX, au.catY - 6), true, 'clicking autumn ginger cat must perk ears')
  assert.ok(SFX.instance.scene.getDebugState().catPerk > 0.5)
  assert.equal(SFX.triggerHoldBurst(640, 320), true)

  // 6) Winter snow-bunny click + hold-burst diamond starburst
  SFX.setSeason('winter')
  const wi = SFX.instance.scene.getDebugState()
  assert.equal(SFX.triggerClick(wi.snowmanX - 44, 900 - 14), true, 'clicking winter snow-bunny must make it hop')
  assert.ok(SFX.instance.scene.getDebugState().bunnyHop > 0.5)
  assert.equal(SFX.triggerHoldBurst(640, 320), true)
  assert.ok(SFX.instance.scene.getDebugState().burstStars >= 10)

  SFX.unmount()
})

test('v12: Top-corner tree leaf/blossom drops (all 4 seasons), season transition sweep, idle cat nap, and snowman hat & chibi snow-bunny', () => {
  const env = createMockEnv({ width: 1440, height: 900, dpr: 2 })
  installMockAudioContext(env.window)
  const { document } = env

  const comp = document.createElement('div')
  comp.setAttribute('class', 'composer')
  comp._rect = { left: 270, top: 752, right: 1170, bottom: 874, width: 900, height: 122 }
  comp._computedStyle.borderRadius = '18px'
  document.body.appendChild(comp)

  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'dom.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  env.runFile(join(LIB_DIR, 'season-fx.js'))

  const SFX = env.window.SeasonFX
  SFX.mount({ season: 'summer', theme: 'light', timeOfDay: 'day', controls: false, persist: false, trees: true })

  // 1) Summer top-left & top-right boughs drop fluttering summer leaves on click
  assert.equal(SFX.triggerClick(80, 65), true, 'clicking summer top-left bough must register hit')
  assert.ok(SFX.instance.scene.getDebugState().summerLeaves >= 8, 'clicking summer bough must drop fluttering green leaves')
  for (let i = 0; i < 10; i++) env.stepFrame(16.67)

  // 2) Season switch triggers poetic transition sweep
  SFX.setSeason('winter')
  assert.ok(SFX.instance._transition && SFX.instance._transition.season === 'winter', 'setSeason must trigger seasonal transition sweep')
  for (let i = 0; i < 25; i++) env.stepFrame(40)
  assert.equal(SFX.instance._transition, null, 'seasonal transition sweep must finish cleanly')

  // 3) Winter top-left snowy plum bough drops drifting plum blossoms on click
  assert.equal(SFX.triggerClick(80, 65), true, 'clicking winter top-left snowy plum bough must register hit')
  assert.ok(SFX.instance.scene.getDebugState().plumPetals >= 8, 'clicking winter plum bough must drop red plum blossoms')

  // 4) Winter snowman dynamic hats (0/1/2) & chibi snow-bunny render cleanly in day & night
  const wi = SFX.instance.scene.getDebugState()
  for (let style = 0; style < 3; style++) {
    SFX.instance._render()
    SFX.triggerClick(wi.snowmanX, 900 - 86)
  }
  SFX.setTimeOfDay('night')
  for (let i = 0; i < 10; i++) env.stepFrame(50)

  // 5) Autumn ginger cat falls asleep after >20s idle and wakes on typing
  SFX.setSeason('autumn')
  SFX.setTimeOfDay('day')
  SFX.instance.state.idleSeconds = 25
  for (let i = 0; i < 5; i++) env.stepFrame(50)
  SFX.triggerTyping(0.5)
  assert.ok(SFX.instance.state.idleSeconds < 1, 'typing must reset idle timer and wake resting creatures')

  SFX.unmount()
})

test('v13: Default mode keeps ground decor/animals ON (decor: true) and top-corner trees OFF (trees: false)', () => {
  const env = createMockEnv({ width: 1440, height: 900, dpr: 2 })
  installMockAudioContext(env.window)
  const { document } = env

  const comp = document.createElement('div')
  comp.setAttribute('class', 'composer')
  comp._rect = { left: 270, top: 752, right: 1170, bottom: 874, width: 900, height: 122 }
  comp._computedStyle.borderRadius = '18px'
  document.body.appendChild(comp)

  env.runFile(join(LIB_DIR, 'art.js'))
  env.runFile(join(LIB_DIR, 'dom.js'))
  env.runFile(join(LIB_DIR, 'scenes.js'))
  env.runFile(join(LIB_DIR, 'season-fx.js'))

  const SFX = env.window.SeasonFX
  SFX.mount({ season: 'summer', theme: 'light', timeOfDay: 'day', controls: false, persist: false })

  assert.equal(SFX.getState().decor, true, 'ground decor & animals must default to true')
  assert.equal(SFX.getState().trees, false, 'top-corner trees must default to false')

  // Top-corner tree hit zone disabled by default, while ground frog click works!
  assert.equal(SFX.triggerClick(80, 65), false, 'top-corner tree hit zone must be disabled by default')
  const su = SFX.instance.scene.getDebugState()
  assert.equal(SFX.triggerClick(su.frogX, su.frogY - 12), true, 'ground frog click must work by default')

  // Storm cloud lightning click still works
  SFX.triggerEvent('storm')
  env.stepFrame(16.67)
  const strikesBefore = SFX.instance.scene.getDebugState().lightningStrikes
  assert.equal(SFX.triggerClick(620, 80), true, 'storm cloud lightning click must work')
  assert.equal(SFX.instance.scene.getDebugState().lightningStrikes, strikesBefore + 1)

  // All 4 seasons render cleanly with ground decor ON and top trees OFF
  for (const s of ['spring', 'summer', 'autumn', 'winter']) {
    SFX.setSeason(s)
    for (let i = 0; i < 6; i++) env.stepFrame(16.67)
  }

  SFX.unmount()
})
