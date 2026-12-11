# dsh-season-fx · 唯美动漫风四季氛围特效 (v3)

<p align="center">
  <img src="assets/icon.png" width="96" alt="dsh-season-fx icon" />
</p>

给 DSH（Web 端与 Electron 桌面端）叠加一层类似 **Google Antigravity (Frost & Snow Dust)** 的「唯美日系动漫风」四季氛围特效。纯浏览器矢量 `Path2D` + Canvas 2D 分层引擎，**零外部依赖、零构建、离线可用、免疫严格 CSP**。

## 效果预览

| 🌸 春 · 樱枝与燕蝶 | 🌧️ 夏 · 阵雨与荷蛙 |
| :---: | :---: |
| ![Spring](output/preview-spring.png) | ![Summer](output/preview-summer.png) |
| **🍂 秋 · 阵风与红枫大雁** | **❄️ 冬 · 霜雪输入框与雪人** |
| ![Autumn](output/preview-autumn.png) | ![Winter](output/preview-winter.png) |

**v3 设计**：**边框 + 输入框聚光构图**，自动识别聊天区与输入框边界（支持开放 Shadow DOM、侧边栏与右下角挂件避让），自动适配浅色 / 深色主题，中间正文阅读区始终通透不挡字。

| 季节 | 唯美动态元素 |
|------|--------------|
| 🌸 春 | 角落轻摇樱花嫩绿枝条与花丛、3D 翻转樱瓣与新叶、双翼渐变彩蝶绕花翩飞、剪影燕子高空掠过、蒲公英绒絮 |
| 🌧️ 夏 | 晴 ↔ 轻柔阵雨自然循环、雨滴命中输入框/底边溅起水花与涟漪、角落荷叶上眨眼并抛物线起跳的萌系青蛙、暖光萤火虫、晴日蜻蜓 |
| 🍂 秋 | 阵风节奏 + 动漫风痕丝带、带叶脉的银杏/红枫/秋叶 3D 翻卷、落叶在输入框上沿短暂停留后被下阵风吹散、高空「人」字南飞大雁 |
| ❄️ 冬 | 仿 Antigravity 输入框上沿蓬松积雪与冰晶霜花、3 款六角结晶雪花 + 景深雪粒、角落系红围巾的动漫小雪人（微晃/围巾飘动/抖雪）、冬日星芒 |

附加特性：右上角半隐磨砂悬浮胶囊（自动 / 春 / 夏 / 秋 / 冬 / 隐藏，记忆到 `localStorage['dsh-season-fx:v3']`）、鼠标轻扫微风互动、`prefers-reduced-motion` 自动降载、切后台自动暂停。

## 文件结构
- `dsh-season-fx/lib/art.js` —— 双主题动漫水彩配色与 `Path2D` 同步离屏 HiDPI 精灵缓存库
- `dsh-season-fx/lib/dom.js` —— `LayoutAnchor`（输入框/侧边栏/挂件避让）、`ThemeDetector` 与零 `<style>` 注入的 `ControlPill`
- `dsh-season-fx/lib/scenes.js` —— 四季生态状态机与分层渲染器
- `dsh-season-fx/lib/season-fx.js` —— 主引擎调度器与 `window.SeasonFX` 公共 API（v3.0）
- `dsh-season-fx/lib/index.js` —— DSH 宿主插件（按请求实时拼接 4 个引擎模块提供 `/dsh-season/season-fx.js`，Web 走 `tapIndex`，桌面端走 `webserver/index-inject`）
- `index.html` —— 双主题交互预览页（支持 `?season=spring|summer|autumn|winter|auto&theme=light|dark&event=rain|gust&bare=1`）
- `test/season-fx.test.mjs` —— 零依赖 `node --test` 自动化测试
- `output/preview-*.png` —— 四季实拍预览图

## 安装（任选其一）
1) 本机手动安装：
   ```powershell
   Copy-Item .\dsh-season-fx "C:\Users\50521\.dsh\profiles\web\node_modules\dsh-season-fx" -Recurse -Force
   # 在 profiles/web/cordis.patch.yml 末尾追加：
   # - id: dsh-season-fx
   #   name: dsh-season-fx
   ```
2) 官方 CLI（若已装 pnpm）：
   ```powershell
   dsh plugin --profile web add link:<此目录>/dsh-season-fx
   ```
   并把 `dsh-season-fx` 加入 `profiles/web/package.json` 的 `dsh.profile.bundles`。

## 生效与测试
- 安装后重启 `dsh web` 即挂载；修改 `lib/*.js` 只需硬刷新页面（`Ctrl+F5`），宿主按请求实时拼接。
- 运行单测：`node --test test/season-fx.test.mjs`
