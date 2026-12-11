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

| 季节 | 淡雅二次元生态、昼夜与恶劣天气细节、点击与边缘轻拂彩蛋 |
|------|--------------|
| 🌸 春 | 骨骼樱枝随风摇曳、三叶草与格桑花、凤尾彩蝶（洒珠光鳞粉，入夜/细雨/强风时合翅躲在花梢）、高空飞燕；自然演变 **晴暖 ↔ 春风花吹雪 ↔ 春细雨**；**点击樱枝落樱、点彩蝶振翅飞起、点高空燕子翻身加速、鼠标快拂输入框顶边扬起停瓣** |
| 🌧️ 夏 | 荷叶粉荷、萌蛙（鼓腮轻鸣、深夜打盹、**雷暴雨举起小荷叶当雨伞、闪电劈下惊抖冒 `!`、点击呱一声跳走、连点跃上输入框冒 `♪` 陪伴**）、高频振翅蜻蜓（**点击敏捷闪避换位**）、入夜盛放萤火；自然演变 **晴夏 ↔ 午后阵雨 ↔ 雷暴雨（厚重暗云压境 + 多叉闪电 + 四段物理雷声）↔ 雨后彩虹**；**雷暴天点击顶部乌云手动引雷、雨天点水洼激起涟漪** |
| 🍂 秋 | 骨骼枫杏枝与蓬松羽状芒草、平滑连续振翅南飞大雁（黄昏染暖金轮廓光，大风中逆风起伏、**点击加速振翅**）；自然演变 **秋高气爽 ↔ 秋日大风（天色沉暗、停叶滑移卷飞）↔ 微凉秋雾**；**点击枫枝落叶、点芒草吹散绒毛、大风天点高空唤局部旋风、快拂输入框顶边扫起落叶** |
| ❄️ 冬 | 仿 Antigravity 霜雪与动态微融积雪输入框、绳索物理围巾小雪人（**夜晚歪头熟睡飘 `z Z`**、**暴风雪微缩压帽护围巾**、**点击吵醒冒 `?` / 暴雪抖雪露暖心笑脸 / 连续点击 3 次开心转圈蹦跳抛星屑**、寒冬呵气）；自然演变 **静雪 ↔ 暴风雪（天幕冷暗压境）↔ 晴冷星雪（夜现极光）**；**点击夜空弯月触发许愿流星、暴雪天点高空唤风涡、快拂输入框顶边扬起雪粉** |

附加特性：自然舒缓的长时间气象周期（晴朗/静雪约 1~1.5 分钟，恶劣天气约 40~65 秒，平滑渐变）；右侧空白区悬浮磨砂胶囊（支持**自由拖拽记忆位置**，含 自动 / 春 / 夏 / 秋 / 冬 / `🕐🌙` 实时与夜景预览 / `🔇🔊` 纯 Web Audio 合成雨风雷声与轻鸣 / 隐藏）；全四季**输入框打字、发送与快速轻拂边缘微交互**（绝无鼠标粒子拖尾）；`prefers-reduced-motion` 自动降载、切后台自动暂停。

## 目录结构说明
- **仓库根目录** = 发布/打包清单（`package.json` 的 `files` 指向 `dsh-season-fx/lib/...`、`main` 指向内层），仅供整包发布或 `dsh plugin add link:<仓库根>` 使用。
- **`dsh-season-fx/`** = 可直接安装的插件目录（`main: lib/index.js`，自带 `cordis.patch.yml`）——真正装进 `~/.dsh/profiles/web/node_modules/` 的是它，两处版本号保持一致。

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
