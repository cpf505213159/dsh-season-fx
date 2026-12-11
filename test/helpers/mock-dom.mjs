// Deterministic zero-dependency DOM + Canvas 2D + Path2D stub for node:test
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

export function createMockContext(canvas) {
  const ops = []
  const ctx = {
    canvas,
    ops,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save() { ops.push(['save']) },
    restore() { ops.push(['restore']) },
    scale(x, y) { ops.push(['scale', x, y]) },
    translate(x, y) { ops.push(['translate', x, y]) },
    rotate(a) { ops.push(['rotate', a]) },
    setTransform(a, b, c, d, e, f) { ops.push(['setTransform', a, b, c, d, e, f]) },
    clearRect(x, y, w, h) { ops.push(['clearRect', x, y, w, h]) },
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h]) },
    strokeRect(x, y, w, h) { ops.push(['strokeRect', x, y, w, h]) },
    beginPath() { ops.push(['beginPath']) },
    closePath() { ops.push(['closePath']) },
    moveTo(x, y) { ops.push(['moveTo', x, y]) },
    lineTo(x, y) { ops.push(['lineTo', x, y]) },
    quadraticCurveTo(cpx, cpy, x, y) { ops.push(['quadraticCurveTo', cpx, cpy, x, y]) },
    bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y) { ops.push(['bezierCurveTo', cp1x, cp1y, cp2x, cp2y, x, y]) },
    arc(x, y, r, s, e) { ops.push(['arc', x, y, r, s, e]) },
    ellipse(x, y, rx, ry, rot, s, e) { ops.push(['ellipse', x, y, rx, ry, rot, s, e]) },
    rect(x, y, w, h) { ops.push(['rect', x, y, w, h]) },
    fill(path) { ops.push(['fill', path || null, ctx.fillStyle]) },
    stroke(path) { ops.push(['stroke', path || null, ctx.strokeStyle]) },
    clip(path) { ops.push(['clip', path || null]) },
    drawImage(img, ...args) { ops.push(['drawImage', img, ...args]) },
    createLinearGradient(x0, y0, x1, y1) {
      const stops = []
      return { type: 'linear', x0, y0, x1, y1, stops, addColorStop(o, c) { stops.push([o, c]) } }
    },
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      const stops = []
      return { type: 'radial', x0, y0, r0, x1, y1, r1, stops, addColorStop(o, c) { stops.push([o, c]) } }
    },
    fillText(text, x, y) { ops.push(['fillText', text, x, y]) }
  }
  return ctx
}

export class MockElement {
  constructor(tagName, ownerDocument) {
    this.tagName = String(tagName || 'DIV').toUpperCase()
    this.ownerDocument = ownerDocument
    this.children = []
    this.parentNode = null
    this.parentElement = null
    this.attributes = new Map()
    this.dataset = {}
    this.style = {}
    this.className = ''
    this.textContent = ''
    this.shadowRoot = null
    this._listeners = new Map()
    this._rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }
    this._computedStyle = {
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      position: 'static',
      backgroundColor: 'rgba(0, 0, 0, 0)',
      borderRadius: '0px',
      borderTopWidth: '0px',
      borderTopColor: 'rgba(0, 0, 0, 0)',
      boxShadow: 'none'
    }
    this.width = 0
    this.height = 0
    this._ctx = null
  }
  get classList() {
    const el = this
    return {
      contains(c) { return el.className.split(/\s+/).includes(c) },
      add(c) { if (!this.contains(c)) el.className = (el.className + ' ' + c).trim() },
      remove(c) { el.className = el.className.split(/\s+/).filter(x => x && x !== c).join(' ') }
    }
  }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child)
    child.parentNode = this
    child.parentElement = this.tagName === '#SHADOW' ? null : this
    this.children.push(child)
    return child
  }
  removeChild(child) {
    const idx = this.children.indexOf(child)
    if (idx >= 0) this.children.splice(idx, 1)
    child.parentNode = null
    child.parentElement = null
    return child
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this) }
  setAttribute(k, v) {
    this.attributes.set(k, String(v))
    if (k === 'class') this.className = String(v)
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase())
      this.dataset[camel] = String(v)
    }
  }
  getAttribute(k) {
    if (k === 'class') return this.className
    return this.attributes.has(k) ? this.attributes.get(k) : null
  }
  hasAttribute(k) { return this.attributes.has(k) }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set())
    this._listeners.get(type).add(fn)
  }
  removeEventListener(type, fn) {
    if (this._listeners.has(type)) this._listeners.get(type).delete(fn)
  }
  dispatchEvent(ev) {
    const evt = typeof ev === 'string' ? { type: ev } : ev
    evt.target = evt.target || this
    evt.currentTarget = this
    evt.stopPropagation = evt.stopPropagation || (() => {})
    evt.preventDefault = evt.preventDefault || (() => {})
    const set = this._listeners.get(evt.type)
    if (set) for (const fn of [...set]) fn(evt)
  }
  click() { this.dispatchEvent({ type: 'click' }) }
  getBoundingClientRect() { return { ...this._rect } }
  getContext(type) {
    if (this.tagName !== 'CANVAS' || type !== '2d') return null
    if (!this._ctx) this._ctx = createMockContext(this)
    return this._ctx
  }
  matches(sel) {
    return sel.split(',').some(part => matchSimpleSelector(this, part.trim()))
  }
  querySelectorAll(sel) {
    const out = []
    const walk = (node) => {
      for (const ch of node.children) {
        if (ch.matches(sel)) out.push(ch)
        walk(ch)
      }
    }
    walk(this)
    return out
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null }
  attachShadow() {
    const sr = new MockElement('#SHADOW', this.ownerDocument)
    sr.host = this
    this.shadowRoot = sr
    return sr
  }
}

function matchSimpleSelector(el, sel) {
  if (!sel) return false
  if (sel === '*') return true
  const mAttr = sel.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/)
  if (mAttr) {
    const val = el.getAttribute(mAttr[1])
    if (mAttr[2] === undefined) return val !== null
    return val === mAttr[2]
  }
  if (sel.startsWith('.')) return el.classList.contains(sel.slice(1))
  if (sel.startsWith('#')) return el.getAttribute('id') === sel.slice(1)
  return el.tagName === sel.toUpperCase()
}

export function createMockEnv(opts = {}) {
  const width = opts.width ?? 1440
  const height = opts.height ?? 900
  const dpr = opts.dpr ?? 2
  const reducedMotion = opts.reducedMotion ?? false
  const prefersDark = opts.prefersDark ?? false

  const createdTags = []
  const path2DCalls = []
  let imageConstructed = 0
  const windowListeners = new Map()
  const docListeners = new Map()
  const storage = new Map()
  const rafQueue = new Map()
  let nextRafId = 1
  let nowMs = 1000

  class MockPath2D {
    constructor(d) {
      this.d = d || ''
      path2DCalls.push(this.d)
    }
    addPath(p) { this.d += ' ' + (p && p.d ? p.d : '') }
  }

  class MockImage {
    constructor() { imageConstructed++ }
  }

  class MockObserver {
    constructor(cb) { this.cb = cb; this.active = false }
    observe() { this.active = true }
    disconnect() { this.active = false }
  }

  const document = {
    hidden: false,
    documentElement: null,
    head: null,
    body: null,
    createElement(tag) {
      const el = new MockElement(tag, document)
      createdTags.push(el.tagName)
      return el
    },
    querySelector(sel) { return document.documentElement.querySelector(sel) },
    querySelectorAll(sel) { return document.documentElement.querySelectorAll(sel) },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set())
      docListeners.get(type).add(fn)
    },
    removeEventListener(type, fn) {
      if (docListeners.has(type)) docListeners.get(type).delete(fn)
    },
    dispatchEvent(type) {
      const set = docListeners.get(type)
      if (set) for (const fn of [...set]) fn({ type })
    }
  }
  document.documentElement = new MockElement('HTML', document)
  document.head = new MockElement('HEAD', document)
  document.body = new MockElement('BODY', document)
  document.body._computedStyle.backgroundColor = opts.bodyBg || 'rgb(245, 246, 248)'
  document.documentElement.appendChild(document.head)
  document.documentElement.appendChild(document.body)

  const matchMediaListeners = new Map()

  const windowObj = {
    innerWidth: width,
    innerHeight: height,
    devicePixelRatio: dpr,
    document,
    Path2D: MockPath2D,
    Image: MockImage,
    MutationObserver: MockObserver,
    ResizeObserver: MockObserver,
    performance: { now: () => nowMs },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(k, String(v)) },
      removeItem: (k) => { storage.delete(k) }
    },
    getComputedStyle(el) {
      const merged = { ...(el && el._computedStyle ? el._computedStyle : {}) }
      if (el && el.style) {
        if (el.style.position) merged.position = el.style.position
        if (el.style.display) merged.display = el.style.display
        if (el.style.opacity !== undefined) merged.opacity = String(el.style.opacity)
        if (el.style.backgroundColor) merged.backgroundColor = el.style.backgroundColor
        if (el.style.borderRadius) merged.borderRadius = el.style.borderRadius
      }
      return merged
    },
    matchMedia(q) {
      const matches = q.includes('reduced-motion')
        ? reducedMotion
        : q.includes('dark')
          ? prefersDark
          : false
      const mql = {
        media: q,
        matches,
        addEventListener(type, fn) {
          if (!matchMediaListeners.has(q)) matchMediaListeners.set(q, new Set())
          matchMediaListeners.get(q).add(fn)
        },
        removeEventListener(type, fn) {
          if (matchMediaListeners.has(q)) matchMediaListeners.get(q).delete(fn)
        }
      }
      return mql
    },
    requestAnimationFrame(cb) {
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    },
    cancelAnimationFrame(id) {
      rafQueue.delete(id)
    },
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set())
      windowListeners.get(type).add(fn)
    },
    removeEventListener(type, fn) {
      if (windowListeners.has(type)) windowListeners.get(type).delete(fn)
    },
    dispatchEvent(type, payload = {}) {
      const set = windowListeners.get(type)
      if (set) for (const fn of [...set]) fn({ type, ...payload })
    },
    console
  }
  windowObj.window = windowObj
  windowObj.globalThis = windowObj
  windowObj.self = windowObj

  const context = vm.createContext(windowObj)

  return {
    window: windowObj,
    document,
    context,
    createdTags,
    path2DCalls,
    get imageConstructed() { return imageConstructed },
    windowListeners,
    docListeners,
    rafQueue,
    stepFrame(deltaMs = 16.67) {
      nowMs += deltaMs
      const entries = [...rafQueue.entries()]
      rafQueue.clear()
      for (const [, cb] of entries) cb(nowMs)
    },
    runFile(absPath) {
      const code = readFileSync(absPath, 'utf8')
      vm.runInContext(code, context, { filename: absPath })
    },
    runCode(code, filename = 'inline.js') {
      vm.runInContext(code, context, { filename })
    }
  }
}
