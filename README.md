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

| 季节 | 淡雅二次元动态元素 |
|------|--------------|
| 🌸 春 | 骨骼樱枝随风逐节摇曳、花瓣从枝头真实飘落、三叶草与小花草丛、凤尾彩蝶寻花落脚、剪影飞燕、丁达尔光束与花粉光尘 |
| 🌧️ 夏 | 晴夏 ↔ 细雨 ↔ **偶发雷暴雨**（柔光云闪 + 侧边天空二次元闪电）、输入框涟漪与水珠、荷叶上挤压拉伸的萌系青蛙、拖尾萤火虫与晴日蜻蜓 |
| 🍂 秋 | 骨骼枫杏枝与底角芒草随风伏倒、**偶发秋日大风**（风痕丝带 + 卷叶浪潮 + 金色叶屑尘埃）、输入框落叶停留与吹散、高空南飞大雁 |
| ❄️ 冬 | 仿 Antigravity 霜雪输入框、骨骼冬枝与珊瑚雪果、绳索物理飘动红围巾雪人、**偶发暴风雪**（斜飞雪尘 + 寒雾风痕 + 雪人抖雪）、钻石尘星芒 |

附加特性：右上角半隐磨砂悬浮胶囊（自动 / 春 / 夏 / 秋 / 冬 / 隐藏，记忆到 `localStorage['dsh-season-fx:v3']`）、`prefers-reduced-motion` 自动降载、切后台自动暂停。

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
   # - insert:
   #     - id: dsh-season-fx
   #       name: dsh-season-fx
   ```
2) 官方 CLI（若已装 pnpm）：
   ```powershell
   dsh plugin --profile web add link:<此目录>/dsh-season-fx
   ```
   并把 `dsh-season-fx` 加入 `profiles/web/package.json` 的 `dsh.profile.bundles`。

## 生效与测试
- 安装后重启 `dsh web` 即挂载；修改 `lib/*.js` 只需硬刷新页面（`Ctrl+F5`），宿主按请求实时拼接。
- 运行单测：`node --test test/season-fx.test.mjs`
