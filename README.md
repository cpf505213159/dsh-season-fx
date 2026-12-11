# dsh-season-fx · 唯美动漫风四季日夜气象特效

<p align="center">
  <img src="assets/icon.png" width="96" alt="dsh-season-fx icon" />
</p>

给 DSH（Web 端与 Electron 桌面端）叠加一层类似 **Google Antigravity (Frost & Snow Dust)** 的「淡雅二次元动漫水彩风」四季日夜气象特效。纯浏览器矢量 `Path2D` + Canvas 2D 分层引擎，**零外部依赖、零构建、离线可用、免疫严格 CSP**。

## 效果预览

| 🌸 春 · 樱枝与燕蝶 | 🌧️ 夏 · 阵雨与荷蛙 |
| :---: | :---: |
| ![Spring](output/preview-spring.png) | ![Summer](output/preview-summer.png) |
| **🍂 秋 · 阵风与红枫大雁** | **❄️ 冬 · 霜雪输入框与雪人** |
| ![Autumn](output/preview-autumn.png) | ![Winter](output/preview-winter.png) |

**核心设计**：**四季 × 日夜循环 × 自然气象状态机**。页面仅保留 **春 / 夏 / 秋 / 冬** 极简入口，所有天气（春风花吹雪、细雨、阵雨、雷暴雨与闪电、雨后彩虹、秋日大风、秋雾、暴风雪、冬夜极光）均在各自季节里自然随机演变；每约 3.5 分钟平滑流转一轮「黎明 → 白昼 → 黄昏 → 深夜（天色入夜 + 弦月 + 繁星 + 偶发流星）」，正中阅读区始终保持通透可读。

| 季节 | 淡雅二次元生态与自然天气 |
|------|--------------|
| 🌸 春 | 骨骼樱枝随风逐节摇曳、三叶草与格桑花草丛、凤尾彩蝶（入夜静栖花梢）、白昼飞燕、花粉光尘；自然演变 **晴暖 ↔ 春风花吹雪 ↔ 春细雨** |
| 🌧️ 夏 | 荷叶粉荷与挤压拉伸萌蛙、白昼蜻蜓、入夜盛放的拖尾萤火虫；自然演变 **晴夏 ↔ 午后阵雨 ↔ 雷暴雨（天幕压暗 + 云层远闪 + 多叉动漫闪电双闪）↔ 雨后淡雅彩虹** |
| 🍂 秋 | 骨骼枫杏枝与底角芒草、高空南飞大雁、输入框落叶停留与吹散；自然演变 **秋高气爽 ↔ 秋日大风（风带 + 卷叶旋涡 + 金色碎屑）↔ 微凉秋雾** |
| ❄️ 冬 | 仿 Antigravity 霜雪输入框、骨骼冬枝与珊瑚雪果、绳索物理飘带雪人、钻石尘星芒；自然演变 **静谧飘雪 ↔ 暴风雪（横风密雪 + 霜雾风痕）↔ 晴冷星雪（晴夜偶现极淡极光）** |

附加特性：右上角半隐磨砂悬浮胶囊（自动 / 春 / 夏 / 秋 / 冬 / `🔇🔊` 天气白噪音与四段物理雷声 / 隐藏，记忆到 `localStorage['dsh-season-fx:v3']`）；全四季**输入框打字与发送微交互**（春迸花粉、夏激涟漪、秋颤金屑、冬踩散动态积雪）；白昼晴空**太阳光晕与二次元镜头光斑**、**离屏缓存体积雾团**；`prefers-reduced-motion` 自动降载、切后台自动暂停。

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
