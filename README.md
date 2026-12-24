# 迹忆 · 个人活动足迹记录

[![CI](https://github.com/orangetea1113/jiyi/actions/workflows/ci.yml/badge.svg)](https://github.com/orangetea1113/jiyi/actions/workflows/ci.yml)

在线体验：https://orangetea1113.github.io/jiyi/ （可添加到手机主屏幕，离线可用）

记录看过的展览、演出、密室、剧本杀、景点等线下活动，按月份时间线 / 日历或全部记录回顾，按关键词搜索，在中国地图上点亮足迹，首页「那年今日」重温往年今天，并生成年度回顾。

技术栈：React 19 + TypeScript + Vite 7 + antd-mobile（移动端组件库）+ Zustand（状态管理）+ IndexedDB / idb（本地持久化）+ d3-geo / d3-zoom + SVG（足迹地图）+ vite-plugin-pwa（可安装、离线可用）。

## 快速开始

```bash
npm install
npm run dev      # 本地开发
npm run build    # 类型检查 + 生产构建，输出到 dist/
npm run preview  # 预览生产构建
npm run lint     # oxlint
npm test         # Vitest 单元 / 集成测试（npm run test:watch 进入监听模式）
npm run e2e      # Playwright 端到端测试（npm run e2e:ui 打开可视化界面）
npm run icons    # 修改 public/favicon.svg 后重新生成 PWA 图标
npm run build:pages  # 按 GitHub Pages 子路径 /jiyi/ 构建（CI 部署用）
```

### 高德地点搜索（可选）

配置后新建记录时可搜索地点，自动回填坐标与省市，用于足迹地图；未配置时地点为普通文本输入。
Key 在 [高德开放平台](https://console.amap.com) 申请，服务平台选「Web服务」。有两种接入方式：

- **通过代理（推荐线上使用）**：部署 `proxy/` 里的代理（Cloudflare Worker 或 Node.js，步骤见
  [proxy/README.md](proxy/README.md)），Key 只保存在代理上，前端只知道代理地址：

  ```
  VITE_AMAP_PROXY=https://你的代理地址
  ```

  代理只转发地点搜索一个接口，校验请求来源，按 IP 限流，并把相同的搜索缓存一天以节省额度。
- **直连（本地开发方便）**：在项目根目录创建 `.env.local`：

  ```
  VITE_AMAP_KEY=你的Key
  ```

  `VITE_` 前缀的变量会被打包进前端代码，Key 对访问者可见，任何人都能拿去消耗调用额度
  （「Web服务」Key 只能设 IP 白名单，无法限制浏览器来源）。不要在公开站点上这样配置。

两者都配置时使用代理，Key 不会被打包。

## 目录结构

```
src/
├── App.tsx                 路由表
├── layouts/AppLayout.tsx   底部 Tab 布局（含页面级错误边界）
├── pages/                  页面：首页、足迹地图、我的、列表、详情、表单、搜索、年度回顾、隐私政策
├── components/             通用组件（PageNavBar、ActivityCard、CalendarGrid、UpdatePrompt 新版本提示、UndoBar 撤销提示条 ...）
├── store/                  Zustand store、IndexedDB 持久化层（db.ts）、照片库读取与上传（photos.ts）、旧版 localStorage 数据迁移（legacy.ts）
├── services/amap.ts        高德 POI 搜索
├── hooks/                  useBack 安全返回（无应用内历史时回退到兜底页）、usePhotoUrls 照片引用 → 可显示的 URL
├── utils/                  日期、图片压缩、轻提示与确认弹窗、备份导入导出、地点坐标、搜索匹配与搜索历史、年度回顾统计、分享图绘制、类型专属字段
├── constants/              活动类型配置
├── data/mockData.ts        演示数据（首次打开时写入）
├── test/                   测试初始化（fake-indexeddb、内存 localStorage）与测试数据工厂
└── types/                  类型定义
public/geo/china.topo.json  中国省级行政区 TopoJSON（足迹地图用，由 npm run geo 生成）
geo-src/china.json          地图源数据（阿里 DataV GeoJSON，不直接发布）
proxy/                      高德 Key 代理（Cloudflare Worker / Node.js），见 proxy/README.md
public/favicon.svg          应用图标源文件；pwa-*.png、maskable-icon、apple-touch-icon、favicon.ico 由 npm run icons 生成
pwa-assets.config.ts        PWA 图标生成配置
e2e/                        Playwright 端到端测试（helpers.ts 为公共操作）；配置见 playwright.config.ts
```

## 数据说明

- 所有数据保存在浏览器 IndexedDB（库名 `ji-yi`，每条记录一行），无后端。增删改只写涉及的记录，容量取决于磁盘空间。
- 旧版本存在 localStorage（key：`ji-yi-store`）的数据会在首次启动时自动迁移到 IndexedDB，成功后清除。
- 照片上传时压缩为长边 1280px 的 JPEG，以 Blob 单独存在 `photos` 存储中，记录只保存照片 id；
  列表与照片墙用短边 240px 的缩略图（旧数据首次显示时生成）。写满时会提示。
  编辑时移除的照片随之删除；删除记录后底部提示条 5 秒内可撤销，过期后再删除其照片；上传后未保存的照片在下次启动时清理（保留 24 小时宽限期）。
- 导出备份时照片内联为 dataURL，文件自成一体（有想去清单或自定义类型时外层包一层对象，见下文）；导入时再转存到照片库。
- 多个标签页通过 BroadcastChannel 同步修改。
- 花费（选填）以「元」存在记录的 `cost` 字段（最多两位小数；0 表示免费，`null` 表示没填），旧记录读取时补为 `null`，无需升级数据库。
  「我的」页显示今年 / 累计花费与按类型的花费分布，年度回顾有花费卡片；分享海报不含花费。
- 同行人（`companions`）与自定义标签（`tags`）都是字符串数组（每项最长 20 字、每条最多 10 项，同一条内不区分大小写去重，标签不存「#」），
  旧记录读取时补为空数组。表单输入逗号 / 顿号（标签还包括空格）或回车即成一项，并按使用频率推荐常用项；
  详情页点击可查看相关记录（`/activities?companion=` / `?tag=`），也参与搜索；年度回顾显示最常同行与常用标签。
- 类型专属字段（`details`，规则在 `utils/details.ts`）：演出（种类、卡司、座位）、密室（结果、用时、恐怖程度）、
  剧本杀（本子类型、角色、是否凶手、结果、时长、DM）、展览（艺术家 / 主题），全部选填；景点、「其他」与自定义类型没有。
  记录只保存与其类型对应的一组，全空时为 `{}`；旧记录读取时补齐为 `{}`，备份导入时逐项校验。
  卡司、艺术家与同行人同样规则（`utils/labels`），可点击查看相关记录（`/activities?cast=` / `?artist=`），参与搜索、分享图与导出表格。
- 想去清单（「我的 → 🔖 想去清单」，`/wishes`）：整个清单存在 IndexedDB `meta` 的 `wishlist` 中（无需升级数据库），点「去过了」以该项为模板新建记录
  （`/activities/new?wish=<id>`），保存后自动从清单移除。清单不为空时导出备份为 `{ activities, wishes }`，否则仍为记录数组；
  导入时备份里有清单才改动现有清单，只含清单的备份不会改动记录。
  每项可填截止日期（`deadline`，本地日期字符串「2027-01-05」，换时区不变）：清单按快截止 → 无截止日期 → 已结束排序，
  7 天内截止的标红，「我的」页显示快截止的个数。规则在 `utils/wish.ts`。
- 自定义活动类型（「我的 → 🗂️ 活动类型」，`/types`；选择类型时也可直接「新建类型」）：最多 20 个，名称最长 6 字且不与其它类型重名，
  id 形如 `c-<uuid>`，列表存在 IndexedDB `meta` 的 `customTypes` 中，启动时注册到 `constants/activityTypes`。
  删除类型时，用到它的记录与想去清单先改归「其他」；不存在的类型一律显示、统计为「其他」。
  有自定义类型时备份带上 `types`；导入时类型总是合并（覆盖模式也不删除现有类型，以免现有记录指向不存在的类型）。
- 详情页「再记一次」以该记录为模板新建（`/activities/new?from=<id>`）：沿用类型、名称、地点与标签，时间取当前，评分、花费、同行人、感受、照片留空。
- 新建记录时表单内容会自动保存为草稿（IndexedDB `meta` 中的 `draft:new`），应用被系统回收后再次新建时可恢复；保存成功或放弃后清除。
- 外观（「我的 → 外观」：跟随系统 / 浅色 / 深色）保存在 localStorage（key：`ji-yi-theme`），不随备份导出；index.html 的内联脚本在首屏前应用，避免闪白。年度回顾海报始终为浅色。
- 搜索在本地完成；最近 8 条搜索关键词保存在 localStorage（key：`ji-yi-search-history`），不随备份导出。
- 从主屏幕打开（已安装）时会申请持久化存储（`navigator.storage.persist()`），降低浏览器清理数据的可能；仍建议定期导出备份。
- 「我的 → 数据导出 / 数据导入」可导出全部记录为 JSON，或从备份合并 / 覆盖恢复。
- 「我的 → 导出表格」导出 CSV（全部或某一年，不含示例记录），供 Excel / WPS 查看统计：UTF-8 带 BOM、CRLF 换行，
  以 `= + - @` 开头的文本前加 `'` 防止被当成公式。CSV 不能用来恢复数据，也不更新备份时间。
- 备份提醒：导出后在 localStorage（key：`ji-yi-backup`）记下时间。从未备份且已有 3 条自己的记录、
  或上次备份后有改动且满 30 天 / 改动满 20 条时，「我的」页顶部提示并在 Tab 上显示小红点；「稍后」推迟 7 天。
  规则见 `utils/backupReminder.ts`。
- 首次打开会写入一组示例记录（id 以 `mock-` 开头），Tab 页顶部提示条可一键清除；导出时不含示例记录，导入时也会忽略。
- 升级数据结构时提高 `store/db.ts` 中的 `DB_VERSION`，在 `upgrade` 中按旧版本逐级迁移，**不要直接用 Mock 覆盖用户数据**。

## 开发注意

- 推送到 main 或提交 PR 时，GitHub Actions（`.github/workflows/ci.yml`）会依次运行 lint、测试、类型检查与构建、端到端测试；
  提交前可在本地跑同样的命令：`npm run lint && npm test && npm run build && npm run e2e`。
- 端到端测试：`npm run e2e` 会先构建并在 4183 端口启动 `vite preview`（已有服务则直接复用），以 Pixel 7 手机尺寸、
  中文、上海时区运行，并屏蔽 Service Worker 与高德 Key。本地默认使用系统安装的 Chrome，没有 Chrome 时先运行
  `npx playwright install chromium`，再设环境变量 `E2E_BUNDLED=1` 运行；CI 中使用 Playwright 自带的 Chromium。失败时的截图和 trace 在 `test-results/`，
  可用 `npx playwright show-trace <trace.zip>` 查看。
- 无障碍：`e2e/a11y.spec.ts` 用 axe-core 在浅色、深色模式下检查各页面（WCAG 2.1 AA + 最佳实践），新增页面时把路径加进去。
  写界面时注意：
  - 可点击的卡片、格子用 `utils/a11y.ts` 的 `pressable()`（补 role、Tab 聚焦、回车 / 空格触发）；内部已有按钮的卡片不能整体做成按钮，改为放一个真正的 `<button>` 作为入口。
  - 可点击的列表行用 `components/ListAction`，不要给 antd 的 `List.Item` 传 `onClick`：后者渲染成没有 href 的 `<a>`，
    键盘聚焦不到。`ListAction` 在行里放真正的按钮并铺满整行；行内另有按钮（如清除）时不能用它，改为单独放按钮。
  - 输入框要有 `aria-label`（antd 的 `List.Item prefix` 不是 `<label>`）；多行输入用 `LabeledTextArea`。
  - 类型色作文字时用 `className="type-ink"` + `typeInkStyle()`，不要直接用类型主色；主色作文字用 `--jiyi-primary-text`。
  - 每个页面有一个 `<h1>`（`PageNavBar` 的标题即是），其下按 h2、h3 顺序。
- 部署：main 上检查全部通过后，CI 用 `npm run build:pages` 构建并发布到 GitHub Pages（仓库 Settings → Pages →
  Source 需选「GitHub Actions」）。也可在 Actions 页面手动运行 CI 重新部署。
  - 站点在子路径 `/jiyi/` 下：静态资源路径用 `import.meta.env.BASE_URL` 拼接，路由已设置 `basename`，
    不要在代码里写死以 `/` 开头的资源地址。仓库改名时同步修改 `build:pages` 中的 `--base`。
  - GitHub Pages 不支持单页应用的路径回退，`build:pages` 会把 `index.html` 复制为 `404.html`，
    让 `/jiyi/map` 这类深链接首次打开也能进入应用；之后由 Service Worker 接管。
  - 高德地点搜索：线上构建读取仓库变量 `VITE_AMAP_PROXY`（Settings → Secrets and variables → Actions →
    Variables，填代理地址）；未配置时退回读取 Secret `VITE_AMAP_KEY`（Key 会暴露在前端，不推荐），都没有时地点为普通文本输入。
    - 用代理时更换 Key 只需更新代理上的配置，前端不用重新部署。
    - 从 Secret 切换到代理：设置好变量后在 Actions 页面手动运行 CI 重新部署，确认地点搜索正常后
      删除 Secret `VITE_AMAP_KEY`，并在高德控制台**重置旧 Key**（旧 Key 已经公开过，留在已发布的旧版本代码里），
      新 Key 只配置在代理上。已安装 PWA 的用户要在应用内点击更新后才会改用代理，期间仍用旧 Key，重置后其地点搜索会失败直到更新。

- 测试与被测文件放在一起（`*.test.ts`），覆盖日期工具、备份解析与合并、坐标归一化、高德结果解析、
  旧数据迁移，以及 store 的完整读写流程（基于 fake-indexeddb）。改动 store / 存储结构时请同步补测试。

- 页面顶部导航统一使用 `components/PageNavBar`；轻提示用 `utils/toast`，二次确认用 `utils/dialog`，
  业务代码尽量不直接调用组件库的命令式 API，换库或调整样式时只改这几处。
- antd-mobile 的命令式弹层（Toast / Dialog / ImageViewer.show 等）在 React 19 下依赖 `main.tsx` 中的
  `unstableSetRender` 兼容设置（官方方案，见 https://mobile.ant.design/guide/v5-for-19 ），不要删除。
- 组件库主题色通过 `index.css` 中的 `--adm-color-primary` 等 CSS 变量设置。
- 足迹地图页懒加载，地图由 `components/FootprintMap` 用 d3-geo 投影 + SVG 绘制，d3-zoom 处理拖动 / 缩放；
  聚合与配色逻辑在 `utils/footprint.ts`。
- 搜索（`/search?q=&type=`）的匹配规则在 `utils/search.ts`：标题、地点、地址、城市、省份、备注、类型名，
  多个关键词需同时命中，不区分大小写与全角半角。拼音搜索用 pinyin-match（进入搜索页后按需加载，约 20KB gzip）：
  标题、地点、类型名支持全拼 / 首字母 / 混合与多音字，命中需覆盖至少 2 个字；备注不参与拼音匹配（缩写误命中太多）。高亮与备注片段通过逐字归一化的下标映射对回原文，
  不要直接用归一化后字符串的下标切原文（「…」「㎡」等字符归一化后长度会变）。
- 年度回顾（`/review?year=`，懒加载）的统计在 `utils/yearReview.ts`，页面只负责展示。从回顾跳到记录列表时带上
  `year` 参数（`/activities?type=&year=`），保证列表条数与回顾中的数字一致。
- 分享图（年度回顾 `utils/reviewPoster.ts`、单条记录的票根 `utils/recordPoster.ts`）用 Canvas 2D 按固定版式
  重新绘制（1080px 宽 JPEG），不截取页面 DOM；共用的折行、截断、照片裁剪在 `utils/canvas.ts`。
  `posterContent` / `recordPosterContent` 决定画什么（有单测），`renderPoster` / `renderRecordPoster` 负责绘制。
  单条记录的分享图不含花费，感受与同行人可在预览里关掉。支持文件分享的浏览器调起系统分享面板，
  否则下载或长按预览图保存（微信内置浏览器不能下载，预览图用 dataURL 以便长按保存）。
- 地图数据修改后运行 `npm run geo` 重新生成 `public/geo/china.topo.json`。**不要加 `-simplify`**：
  按比例简化会删掉南海诸岛、沿海岛屿和九段线线段，`chinaMap.test.ts` 会校验多边形数量与源数据一致。

- PWA：构建时 vite-plugin-pwa 生成 `manifest.webmanifest` 与 Service Worker（`sw.js`），预缓存全部构建产物
  （含地图页与地图数据），首次访问后整站离线可用；离线时只有高德地点搜索不可用。
  - 新版本采用「提示后更新」：发现新版本时 `components/UpdatePrompt` 在顶部浮出提示，用户点「更新」才刷新，
    避免打断正在填写的表单；应用打开期间每小时及每次回到前台时检查一次更新。
  - 部署要求（GitHub Pages 已满足）：HTTPS（localhost 除外）；未知路径回退到 `index.html`；`sw.js` 与 `index.html` 不要设置长缓存
    （`Cache-Control: no-cache`），否则用户收不到新版本。`assets/` 下带哈希的文件可以长期缓存。
  - Service Worker 只在生产构建中启用，开发时（`npm run dev`）不注册；调试请用 `npm run build && npm run preview`。
- 版本号：构建时由 `vite.config.ts` 注入最近一次提交的日期与短 hash（如 `2026.12.19 · bff39d5`，有未提交改动时带 `-dirty`），
  显示在「我的」页底部（点击复制）与隐私政策页，「意见反馈」新建的 Issue 正文会预先带上版本号。
