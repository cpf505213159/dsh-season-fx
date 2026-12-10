# dsh-season-fx · 四季氛围特效

给 dsh Web GUI 加一层「唯美动漫风」四季氛围特效。纯 Canvas 粒子引擎，零依赖、零构建。
**v2 设计**：极淡 · 半透明 · 细腻，覆盖在聊天区之上而不挡字；底部自带一层柔和季节光晕（蓝雾）。

| 季节 | 动态元素 |
|------|----------|
| 🌸 春 | 淡粉细微粒飘落、翠绿光点、蝴蝶轻舞 |
| ☀️ 夏 | 细微斜雨、青蛙、萤火、薄荷青微光 |
| 🍂 秋 | 琥珀色微尘随风、大雁「人」字掠过 |
| ❄️ 冬 | 冰蓝雪点、四角星芒、角落小雪人、冷蓝雾晕 |

附加：按时辰自动切换晨昏色调、`prefers-reduced-motion` 自动降载、切后台自动暂停、右下角悬浮胶囊可随时切换季节 / 自动 / 隐藏（记忆到 localStorage）。

## 文件
- `dsh-season-fx/lib/season-fx.js` —— 引擎（IIFE，`window.SeasonFX`）
- `dsh-season-fx/lib/index.js` —— dsh 宿主插件（tapIndex 注入脚本 + 提供 `/dsh-season/season-fx.js`；桌面端走 index-inject）
- `dsh-season-fx/package.json` / `dsh-season-fx/cordis.patch.yml` —— 插件包与挂载层
- `index.html` —— 仿真实聊天界面的交互预览页（`?season=spring|summer|autumn|winter`，`&bare=1` 隐藏切换胶囊）
- `output/preview-*.png` —— 四时效果截图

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
   并把 `dsh-season-fx` 加入 profiles/web/package.json 的 `dsh.profile.bundles`。

## 生效
安装后重启 `dsh web` 即挂载。改 `season-fx.js` 只需硬刷新页面（`Ctrl+F5`），无需重启（宿主按请求实时读文件）。

## 卸载 / 回滚
删除 `profiles/web/node_modules/dsh-season-fx`，并删掉 `cordis.patch.yml` 末尾三行；或删 package.json bundles 中的条目。

## 配置
- 强制某季：预览页 `?season=winter`；应用内点右下胶囊切换。
- 想更明显/更淡：调 `season-fx.js` 里 `nSpec` 密度与 speck 的 `a` 透明度；`CFG[season].tint / glow` 控制季节雾色。
