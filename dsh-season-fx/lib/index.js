/**
 * dsh-season-fx · 宿主半区（Node）
 * ---------------------------------------------------------------------------
 * 纯宿主插件交付浏览器 UI 的范式（与已安装的 dsh-whale-widget 同源）：
 *   1) 通过 `webserver/index-inject` 结构化行，向桌面端(Electron)注入一段
 *      自建 <script src="/dsh-season/season-fx.js"> 的引导代码（吞错误，绝不拖垮 boot）；
 *   2) 通过 webServer.register 注册 /dsh-season/season-fx.js 路由，按请求实时读盘返回引擎；
 *   3) 通过 webServer.tapIndex 在 Web 端 index.html 的 </body> 前注入同一条 <script>。
 * 引擎文件 lib/season-fx.js 自身是纯 IIFE（定义 window.SeasonFX），路由在返回时
 * 追加一行自动挂载，因此注入后无需页面侧再写代码。
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ENGINE_PARTS = ['art.js', 'dom.js', 'scenes.js', 'season-fx.js']

const ROUTE = '/dsh-season/season-fx.js'

// 自动挂载尾注：只在 dsh 注入场景追加，保证引擎文件本身对独立预览保持纯净
const AUTOMOUNT =
  "\n;try{if(typeof window!=='undefined'&&window.SeasonFX){window.SeasonFX.mount({season:'auto'});}}catch(e){}\n"

function loadEngine() {
  try {
    const chunks = ENGINE_PARTS.map((file) => readFileSync(join(__dirname, file), 'utf8'))
    return chunks.join('\n;\n') + AUTOMOUNT
  } catch (err) {
    try { console.warn('[dsh-season-fx] 读取引擎失败：' + String((err && err.message) || err)) } catch (e) {}
    return '/* dsh-season-fx: engine not found */'
  }
}

// 桌面端引导：自建 script、吞 onerror，路由不在时静默失败（对齐 whale-widget issue #154 的经验）
const DESKTOP_BOOT_TEXT =
  '(function(){try{var d=document.body||document.head||document.documentElement;if(!d)return;' +
  'if(window.SeasonFX){try{window.SeasonFX.mount({season:"auto"})}catch(e){}return;}' +
  'var s=document.createElement("script");s.src="' + ROUTE + '";' +
  's.onerror=function(){};s.onload=function(){try{window.SeasonFX&&window.SeasonFX.mount({season:"auto"})}catch(e){}};' +
  'd.appendChild(s)}catch(e){}})()'

export default {
  name: 'dsh-season-fx',

  apply(root) {
    const rowDisposers = []
    root.effect(() => () => { for (const d of rowDisposers) { try { d() } catch (e) {} } })

    // ① 桌面端结构化注入行（宿主启动时一次性收集 → 必须尽早注册）
    rowDisposers.push(root.on('webserver/index-inject', (table) => {
      try {
        if (!Array.isArray(table)) return
        for (const row of table) {
          if (!row) continue
          if (row.kind === 'script-src' && row.src === ROUTE) return
          if (row.kind === 'script' && typeof row.text === 'string' && row.text.indexOf(ROUTE) >= 0) return
        }
        table.push({ kind: 'script', placement: 'body', text: DESKTOP_BOOT_TEXT })
      } catch (err) {}
    }))

    // ② 宿主服务就绪后再注册路由与 index 注入
    root.inject(['webServer'], (ctx) => {
      const disposers = []
      root.effect(() => () => { for (const d of disposers) { try { d() } catch (e) {} } })

      disposers.push(ctx.webServer.register({
        kind: 'exact',
        path: ROUTE,
        handler: (req, res) => {
          res.writeHead(200, {
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': 'no-store'
          })
          res.end(loadEngine())
        }
      }))

      disposers.push(ctx.webServer.tapIndex((html) => {
        if (typeof html !== 'string') return html
        if (html.indexOf(ROUTE) !== -1) return html // 已注入，幂等
        const tag = '<script defer src="' + ROUTE + '"></script>'
        if (html.indexOf('</body>') !== -1) return html.replace('</body>', tag + '</body>')
        return html + tag
      }))
    })
  }
}
