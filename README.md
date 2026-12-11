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

**核心设计**：**四季 × 真实时钟日夜循环 × 自然气象状态机 × 活物点击互动**。页面仅保留 **春 / 夏 / 秋 / 冬** 极简入口，天色默认跟随本地真实时间平滑流转（黎明 → 白昼太阳光斑 → 黄昏晚霞 → 深夜星月流星；胶囊内一键 `🕐/🌙` 可随时预览夜景），所有天气在各自季节里自然随机演变，正中阅读区始终保持通透可读。

| 季节 | 淡雅二次元生态、昼夜细节与点击彩蛋 |
|------|--------------|
| 🌸 春 | 骨骼樱枝随风摇曳、三叶草与格桑花、凤尾彩蝶（洒珠光鳞粉，入夜合翅栖花熟睡）、高空飞燕；自然演变 **晴暖 ↔ 春风花吹雪 ↔ 春细雨**；**点击樱枝落樱、点彩蝶振翅飞起** |
| 🌧️ 夏 | 荷叶粉荷、萌蛙（会鼓腮轻鸣、深夜打盹、**点击立刻呱一声跳走**）、高频振翅蜻蜓、入夜盛放渐细萤火；自然演变 **晴夏 ↔ 午后阵雨 ↔ 雷暴雨（多叉闪电 + 四段物理雷声）↔ 雨后彩虹** |
| 🍂 秋 | 骨骼枫杏枝与蓬松羽状芒草、平滑连续振翅南飞大雁（黄昏染暖金轮廓光）；自然演变 **秋高气爽 ↔ 秋日大风 ↔ 微凉秋雾**；**点击枫枝落叶、点芒草吹散白色绒毛** |
| ❄️ 冬 | 仿 Antigravity 霜雪与动态微融积雪输入框、绳索物理围巾小雪人（**夜晚歪头熟睡飘 `z Z`**、**点击吵醒冒 `?` / 白天点它笑眼 `^ ^` 冒 `♥` 撒雪粉**、寒冬白雾呵气）；自然演变 **飘雪 ↔ 暴风雪 ↔ 晴冷星雪（夜现极光）**；**点击夜空弯月触发许愿流星** |

附加特性：右侧空白区悬浮磨砂胶囊（支持**自由拖拽记忆位置**，含 自动 / 春 / 夏 / 秋 / 冬 / `🕐🌙` 实时与夜景预览 / `🔇🔊` 纯 Web Audio 合成雨风雷声与轻鸣 / 隐藏）；全四季**输入框打字与发送微交互**；`prefers-reduced-motion` 自动降载、切后台自动暂停。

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
