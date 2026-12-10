# dsh-season-fx · 四季氛围特效

给 dsh Web GUI 加一层「唯美动漫风」四季氛围特效。纯 Canvas 粒子引擎，零依赖、零构建。

| 季节 | 动态元素 |
|------|----------|
| 🌸 春 | 樱花瓣飘落、翠绿新叶、蝴蝶飞舞、燕子掠空 |
| ☀️ 夏 | 偶发阵雨（云+雨丝+地面涟漪）、青蛙路过、萤火虫、蜻蜓、阳光光晕 |
| 🍂 秋 | 金黄/橙红落叶被风翻滚吹落、阵风、大雁「人」字雁阵飞过 |
| ❄️ 冬 | 六角雪花飘落、雪人、极光、流星与星月 |

附加：按时辰自动切换晨昏色调、`prefers-reduced-motion` 自动降载、切后台自动暂停、右下角悬浮胶囊可随时切换季节 / 自动 / 隐藏（记忆到 localStorage）。

## 文件
- `dsh-season-fx/lib/season-fx.js` —— 引擎（IIFE，`window.SeasonFX`）
- `dsh-season-fx/lib/index.js` —— dsh 宿主插件（tapIndex 注入脚本 + 提供 `/dsh-season/season-fx.js`，桌面端走 index-inject）
- `dsh-season-fx/package.json` / `dsh-season-fx/cordis.patch.yml` —— 插件包与挂载层
- `index.html` —— 独立交互预览页（`?season=spring|summer|autumn|winter`）

## 安装（任选其一）
1) 本机手动安装（已为本机执行）：
   ```powershell
   Copy-Item .\dsh-season-fx "C:\Users\50521\.dsh\profiles\web\node_modules\dsh-season-fx" -Recurse -Force
   # 在 profiles/web/cordis.patch.yml 末尾追加：
   # - id: dsh-season-fx
   #   name: dsh-season-fx
   ```
2) 官方 CLI（若已装 pnpm）：
   ```powershell
   dsh plugin --profile web add link:C:\Users\50521\Desktop\dsh_season\dsh-season-fx
   ```
   并把 `dsh-season-fx` 加入 profiles/web/package.json 的 `dsh.profile.bundles`。

## 生效
安装后重启 dsh web（关闭并重新 `dsh web`）即可挂载。改 `season-fx.js` 只需硬刷新页面（`Ctrl+F5`），无需重启。

## 卸载 / 回滚
删除 `profiles/web/node_modules/dsh-season-fx`，并删掉 `cordis.patch.yml` 末尾三行；或删 package.json bundles 中的条目。

## 配置
- 强制某季：预览页 `?season=winter`；应用内点右下胶囊切换。
- 关闭某季：把 `season-fx.js` 里 `SEASONS` 对应项移除即可。
