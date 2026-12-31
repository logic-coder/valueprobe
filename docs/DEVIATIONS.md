# 行为记录（DEVIATIONS）

## 个股首屏的保守假设对照

默认显示当前参考报价下的三种安全边际，共用零线和尺度。先将起始盈利降低 20%，再把股权折现率提高 1 个百分点；普通公司同时将起始增速降低 3 个百分点，金融模型保留发布的账面价值和增速。报价变化时只更新边际和价格隐含要求。用户修改估值假设后，上方继续显示个人试算，下方清楚标识发布口径的对照，以便直接比较；无发布估值、无正报价及手动建模时不展示该对照。对照不写入计算器、自选、比较或归档。小屏取消结果栏吸顶，使下方参数始终可达。

方法页提供[十年历史检验数据](../public/research)。研究使用独立复算命令，个股页只读取显示所需的发布值。

`calGr2fv` 的对照数字锁在 `tests/unit/kernel-parity.test.js`。下面记录显示层和输入边界上
故意做的取舍，方便复核。

## D1 · `-Infinity` / `NaN` 显示为 `n/a`

早期版本在折现率为 0、股价为 0 之类的边界下直接把 `-Infinity`、`NaN` 打印在页面上
（例如“安全边际 -Infinity%”“内在价值 NaN”）。

- 位置：`src/lib/format.js` 的 `money` / `percent`，被 `DcfCalculator.vue` 等使用。
  早期还用于已删除的 `FinancialData.vue` 数值单元格。
- 行为：非有限数渲染为 `n/a`；安全边际图标/颜色在 `n/a` 时取中性（灰）。
- 安全边际仅对有限正报价和有限正估值计算。清空报价、输入 0 或没有有效估值时显示 `n/a`。

## D2 · 折现率输入限制在 0–50

早期版本折现率输入框接受任意值，0 会得到 `-Infinity`，80 会得到负的内在价值。

- 位置：`DcfCalculator.vue` 的 `clampDiscount`（`@change` 触发）。
- 行为：输入 → 收敛到 [0, 50] 的整数百分比后再进内核；内核算到的仍是普通数字。
- 未改：快速成长/永续增长率、年数都不夹取（年数只保证 ≥ 0，早期版本同样如此）。

## D3 · 图表默认窗口 3 年

早期版本打开就是 30 年窗口，280px 高的图里大部分是空的，新上市股票更是一片空白。

- 位置：`FinancialChart.vue` 的 `date` 初值。
- 行为：默认 3 年前，日期选择器里仍可选到全部年限。

## D4 · 移除用户自定义模版

早期版本允许用户保存多套 DCF 参数模版，并按估值口径（EPS / 自由现金流）隔离。
这与工具目标冲突——内置的一组默认参数即最佳起点，用户不需要维护自己的模版库。
模版 CRUD、导入导出、`fv-dcf-templates` 持久化及其切换按钮已全部移除；
参数仍可直接编辑，「⋮」菜单中的「恢复默认值」可随时回到内置起点。

## D5 · 手动模式与数据状态提示

早期版本登录/付费功能不在复刻范围内；离线或接口失败时早期版本只有一句空表。

- 位置：`DataStateBanner.vue` + `store/dataState.js`。
- 行为：`live`（无横幅）/ `stale`（黄色“离线快照 + 重试 + 切手动”）/
  `manual`（灰色“手动模式 + 回到线上”）。手动模式下所有输入可直接编辑并落
  `localStorage`，不再发请求。

## D6 · 展示货币换算

早期版本只按股票原币显示，跨市场看估值需要自己换算。

- 位置：`store/display.js`、`lib/fx.js`、`composables/useMoney.js`、页头货币选择。
- 行为：可选 原币 / CNY / USD / HKD。**只折算只读结果**（内在价值、成长价值、永续价值、页头价格），
  换算带 `≈` 前缀，缺汇率显示 `≈ n/a`；可编辑输入保持原币并在卡内注明。
- 不改：内核仍按原币计算，安全边际等百分比不受影响。

## D7 · 兜底来源显式提示

早期版本只有一个数据后端，没有“换源”概念。

- 位置：`data/registry.js` 的诊断 + `DataStateBanner` 的兜底态。
- 行为：非首选来源应答时顶部出现蓝色条，写明兜底来源与各源被跳过的原因，并提供“重试主源”；
  所有来源都失败时改为红色条“所有数据源都失败”，不让页面停在骨架屏上。
- 不改：数值口径与公式；只是让换源可见。

## D8 · 分币种十年期国债作无风险利率

早期版本曾用美国十年期国债 +6% 作折现率，后来改成美国存量国债平均票息，并套用到所有币种。取不到利率时静默用 8%，或对人民币、港币仍用美债，页面上容易看错资本成本。

- 位置：`src/lib/riskFree.js`、`src/api/rates.js` 的 `getRiskFreeRates`、
  `store/dcf.js`、`DcfCalculator.vue` 的折现率行下方提示，以及自选/对比页按币种取率。
- 行为（D8 当时口径）：默认折现率是现金流币种的当地十年期国债向上取整再加 6 个百分点。美元对齐十年期国债，不用存量票息。港币使用美元十年期作为代理（`usd_proxy`）。利率写入市场级 `public/data/rates.json`，不摊进每只股票快照。实时（开发代理或自备网关）> 已提交快照 > 随包内置值；某一币种仍取不到时，该币种回退 8% 并标明，不拿美债顶替人民币。显示币种不改变折现率。自定义折现率和分享链接仍优先。
- 内核（D8 当时口径）：`buildDefaults` 仍是 `ceil(rate)+6`，只是传入的 `rate` 改为该币种已选好的十年期收益率；`null` 或非正数回退 8%。不加分国股权风险溢价。现行口径见 D58：只有缺失才回退 10%。

## D10 · 同行对照

早期版本只有单选中的一家公司，没有同行横截面。

- 位置：`lib/peers.js`（每支股票 4 家同行）、`PeerComparePanel.vue`。
- 行为：并发取同行报价，算中位 P/E、P/BV 与中位 P/E 隐含价，和 DCF 内在价值比一个差；单家取不到只留空格。
  面板靠近视口才取数（IntersectionObserver，200px 预读），首页不会为它先花八次请求。
- 不改：内核、当前股票的取数与状态条；点同行名只是换路由。

## D11 · 估值可导出

早期版本没有导出，参数与结果只能看屏幕。

- 位置：早期实现曾在 `lib/report.js`（该路径是历史位置，文件已不在本仓库）与 `DcfCalculator.vue` 的导出按钮。现行个股单屏不再提供这份 Markdown 导出；本条保留为历史记录。
- 行为：当时把屏幕上的假设、内核三项输出、安全边际、反 DCF、敏感度矩阵、同行与来源拼成 Markdown 下载；
  文件名带代码与时间戳。
- 不改：内核；报告只是当前显示值的快照。

## D12 · 自选股

早期版本靠账户，本地没有跨标的的收藏。

- 位置：`lib/watchlist.js`、`store/watchlist.js`、页头星标与 `/watchlist` 页。
- 行为：本机 localStorage 保存标的最新在前（上限 40），列表页并发取价、可单条移除、空态引导回计算器；
  支持 JSON 导入导出（合并去重）。
- 不改：内核；自选只是导航入口。

## D13 · 独立首页

早期版本没有落地页，直接进具体股票的 DCF 页。

- 位置：`pages/HomePage.vue`、路由 `/`、页头品牌链。
- 行为：首页给出一句话定位、示例标的、自选与方法入口，列出最近打开过的标的（本机，可清空），
  并在下方内嵌默认示例计算器；股票页头部信息在首页隐藏。
- 不改：路由参数与计算逻辑，示例只是往 `/stock/:symbol/dcf` 跳转。

## D14 · 标签页变成真路由

早期版本的标签条只有 DCF 页有内容，其余标签点击无反馈。

- 位置：`pages/StockDcfPage.vue` 的标签分支、`App.vue` 的标签导航、路由 `/stock/:symbol/:tab`。
- 行为：摘要（现价/每股基数/52 周区间/可预测性）、图表（指标下拉 + 指标图 + 表格，选择按标的记忆）、
  财务数据（表格 + CSV 导出）、股东研究（P/E、P/BV、52 周位置速览）各自成页，只有大师交易还是占位说明；
  标签是路由，图表页的指标与区间会写进查询串，链接可还原同一张图；切标签保留查询串。
- 不改：`/dcf` 仍是默认；DCF 工作区与原组件不变。

## D15 · 港股代码补零

上游按五位数字收盘价接口识别港股（`00700`），照抄输入 `HKSE:0700` 会 404。

- 位置：`config/markets.js` 的 `parseSymbol`（输入边界）。
- 行为：港股纯数字代码自动左补零到五位，`HKSE:0700` 与 `HKSE:00700` 等价；其他交易所不动。
- 不改：内核与行情字段；地址栏保留用户输入的写法。

## D16 · 自选股一览带默认估值

早期版本没有自选股，本页的自选此前只有报价和 P/E，仍要逐个点开才知道贵不贵。

- 位置：`pages/WatchlistPage.vue`、`lib/watchlistView.js`。
- 行为：每行读取与股票页同一条发布估值记录，
  一次只多一个利率请求；缺报价或算不出时显示 `n/a`。只读展示，不回写任何表单。
  列表同时支持 JSON 与 CSV 首列导入、导出，CSV 行里的港股代码同样补零。
- 不改：内核、股票页的种子与用户手动改过的参数（一览永远按默认假设，避免把某支股票的手调值当成全局设置）。

## D18 · 并排比较

早期版本一次只看一支股票，挑一支就得来回切换。

- 位置：`pages/ComparePage.vue`、`lib/compare.js`、路由 `/compare?s=`。
- 行为：最多五支，读取同一批发布值，按安全边际从高到低排，最佳值加粗；可从自选页一键带过来，
  也可在页内加/删，或用股票页头部的对比按钮攒队列（本机，最多五支，页头图标带回队列）。
  横截面只读，改参数仍回单支页。
- 不改：内核；比较不写任何表单，也不改自选。

## D26 · 首次访问跟随浏览器语言

早期版本只有中文，英文浏览器进来也是中文。

- 位置：`main.js` 的语言默认值（`navigator.language`）。
- 行为：没有保存过选择时，中文浏览器进中文、其他进英文；保存过就按保存值，页头切换仍可覆盖。
- 不改：文案键、路由与渲染；只是首帧的语言默认值。
- 兜底：存的是未知值时当没存过（浏览器语言/系统主题），避免缺键或失效主题。

## D28 · 单一工作流与数据契约

早期版本有两个 workflow（`ci.yml` + `pages.yml`），每次 push 各自跑一遍安装、lint、单测和构建，Actions 分钟翻倍。现合并为 `pages.yml`：push 只跑轻量门禁并部署，Playwright / 对比度 / base-path / rehearsal 只在 PR 跑。

基本面字段早期可在线编辑，与「季度快照是唯一事实源」冲突。现每股收益、每股自由现金流、有形账面价值改为只读（手动模式除外，那是数据源全失败时的兜底）；现价与估值假设仍可编辑。数据契约写入 README / DESIGN / CONTRIBUTING，禁止后续再加基本面 inline 编辑器。


`localStorage` 可能被手改或被旧版本写进未知值。

- 位置：`index.html` 首帧主题、`main.js` 首次语言、`App.vue` 启动主题。
- 行为：`fv-locale` 只认 `zh-hans` / `en-us`，`fv-theme` 只认 `light` / `dark`，其余值等于没存过。
- 不改：正常的保存与切换路径。

## D25 · 离线外壳

静态页面本身不带离线能力，飞机上或断网点开就是浏览器错误页。

- 位置：`public/sw.js`、`main.js` 的生产注册（`import.meta.env.PROD`，dev 不注册）。
- 行为：安装预缓存 `index.html`，导航网络优先、失败回退缓存外壳；同源静态资源缓存优先并回填；
  manifest 提供 192/512 PNG 图标（`scripts/icons.mjs` 从 favicon 渲染）。
  缓存按季度快照照常工作，实时行情仍需联网；每次成功导航会刷新外壳。
- 不改：构建产物哈希与数据请求逻辑。

## D44 · 斜杠聚焦搜索

编号曾与下文的 D24 重复，现改用唯一编号。

早期版本没有键盘入口。

- 位置：`App.vue` 的 `keydown` 监听与输入框 `ref`。
- 行为：焦点不在输入控件/可编辑区时，按 `/` 跳到代码查询框并阻止默认输入；在字段里仍是普通字符。
- 不改：搜索逻辑；只是焦点移动。

## D23 · 每页各自的标题

早期版本所有路由共用一个标题，后退历史和收藏看不出是哪支、哪一栏。

- 位置：`App.vue` 的 `pageTitle` 监听、页面文案。
- 行为：股票页标题写成“公司 · 标签 · valueprobe”，静态页写成“页面 · valueprobe”；语言切换会跟着重算。
- 不改：路由与渲染；标题只是 `document.title`。

## D22 · 猜错时的出口

代码猜错或抄错会落到 404 页；早期版本只有一个返回按钮。

- 位置：`pages/StockNotFoundPage.vue`。
- 行为：保留格式说明与支持交易所，另给三条示例标的链接（工商银行 / Apple / Coke），点进去即真实估值。
- 不改：路由与错误判定本身。

## D21 · 裸代码自动判断交易所

早期版本的搜索框只认自由文本，抄一个六位代码进去会落空。

- 位置：`lib/symbolInput.js`、页头查询的 `goSymbol` 与比较页的加号输入（输入边界）。
- 行为：六位数字按首位归上交所（6）或深交所（0/3），1–5 位数字按港股补零，纯字母按纳斯达克；
  带冒号的写法原样保留。只影响跳转前的猜测，`parseSymbol` 仍做最终校验。
- 不改：路由格式、内核；猜错仍是普通的 404 页。

## D20 · 图表代码按需加载

早期版本把图表库打进首屏 chunk，每股页面一打开就先下 158 kB，哪怕读者只看估值结果。

- 位置：`components/LazyFinancialChart.vue`，两处图表用法都换成它。
- 行为：图表组件（连同 echarts）在面板进入视口 300px 内才挂载，实测未滚动时零 echarts 请求；占位 220px 避免布局跳动。
- 不改：图表组件本身与内核；只是挂载时机。

## D19 · 表单与开关的可访问名

早期版本的步进按钮、原始输入框、口径单选框和“加入内在价值”勾选框都只有视觉标签，读屏器念不出来。

- 位置：`components/DcfCalculator.vue` 的 `aria-label`、口径一行的 `role="radiogroup"`、安全边际的 `--accent-strong`。
- 行为：每个步进按钮读作“增加/减少”，每个输入框读作对应字段名，勾选框读作字段名；口径单选框成组并各有名字；
  安全边际百分比、主色文字、日期按钮、表格红绿数字都改走主题 token（`--accent-strong` / `--danger` /`--text-muted`），
  Quasar 的蓝、灰、纯红绿在暗色下达不到 AA。
- 不改：布局、字号与内核；`tests/e2e/axe.spec.js` 用 axe 守住 serious/critical 违规为零。

## D24 · 两种算法

一般公司按每股收益或股东口径的自由现金流折现，明确年限之后有一次有上限的永续。企业自由现金流没有净债务，不折现。港股 `invest` 口径（经营现金流加为负的投资现金流）不是股东自由现金流，默认仍按每股收益，点开时给出更强警告。没有可用历史增速时留空。银行、保险、券商默认按剩余收益：净资产收益率逐年降到折现率，超额回报不会一直持续。页面上可以切换，拿不准就保持建议。判定只看快照里已有的证据：A 股的经营现金流口径、名称里的银行/保险/人寿/证券（港股文件只剩名称可用），以及美股申报里有账面却没有营业利润、且缺自由现金流或收入（JPM、MS、GS）。判定和公式在 `src/lib/financialInstitution.js`、`src/lib/valuationModel.js`、`src/lib/dcf.js`。

## D29 · 12 倍现行利润对照

倍数表里的目标倍数仍由读者改。旁边另有一条固定的 12 倍现行每股收益，表示利润不再增长时大约值多少。

- 位置：`lib/multiples.js` 的 `LONG_RUN_PE`、`MultipleCheckPanel.vue`。
- 行为：只在非银行模型且每股收益为正时显示，并写明不是内在价值。银行走剩余收益时不显示，避免和账面模型抢结论。不进自选和比较。
- 不改：内核、默认折现率和可编辑的目标倍数。

## 明确不在范围内

登录、注册、付费墙、其他标签页（摘要/图表/财务数据/大师交易/股东研究/内部交易）。

公开部署**已支持**：`VITE_BASE` 子路径构建、hash 路由、`.nojekyll` 与 Pages 工作流；
发布前复核项见 README 部署节。

## D30 · 公开口径 v1 冻结

发布数字此前由页面表单的默认值推导，刷新数据后页面与提交物可能各算各的。现在 `src/lib/policy.js` 的 `POLICY_V1` 是唯一口径：参数、模型、窗口、夹取、拒绝与警告全部由它决定，`POLICY_V1_HASH` 用 sha256 锁住，改动必须同时升版本与 hash，否则 `npm run verify:data` 失败。

- 位置：`src/lib/policy.js`、`src/lib/reasons.js`、`scripts/lib/policy-artifact.mjs`。
- 行为：页面与发布值共用 `policyValue()`；拒绝码 / 警告码只增不改；内核 `calGr2fv` 的冻结不变，页面模型仍是 `presentValue` / `residualIncomeValue`。
- 不改：公式本体与 `kernel-parity` 对照数字。

## D31 · 缺失利率、负增长、过期数据保留并标注

早期版本遇到缺失利率、负增长或过期快照会静默换值或直接不给结果。现在一律照常出值，并带 warning：

- `RATE_FALLBACK`：取不到当地十年期利率，折现率回退 8%（不静默改用美债，港币代理除外）。
- `NEGATIVE_HISTORY_GROWTH`：历史增速为负，照常外推并披露。
- `STALE_DATA` / `STALE_PRICE`：快照或价格过期，只标注，不拒绝；发布校验另行拒绝过期发布值文件。
- `DISCOUNT_CLAMPED` / `PRICE_MISSING` / `CAPPED_GROWTH` / `GROWTH_ABOVE_RETENTION` 同理只披露。
- 位置：`src/lib/policy.js`、`src/i18n/legal-messages.js`、`POLICY.md`。
- 不改：拒绝码仍只用于输入确实不够的情况（`NO_SNAPSHOT` / `NO_EPS` / `NON_POSITIVE_EPS` / `NO_GROWTH` / `NO_BOOK` / `NOT_FINITE`）。

## D32 · 折现率按报价币种取

折现率跟随报价/现金流币种（`discount.currency = quote`），不跟显示货币。港币用美元十年期作代理（`usd_proxy`）；人民币不会拿美债顶替；取不到时用 8% 兜底并标注。

- 位置：`src/lib/riskFree.js` 的 `rateForCurrency` / `cashflowCurrency`、`src/lib/policy.js`。
- 行为：同一份 A/H 对照报告会因两个市场的报价币种、EPS 口径与增速口径出现差异，这是披露对象，不平均、不仲裁。
- 不改：显示货币只影响读数换算，不改折现率与发布值。

## D33 · 内在价值与情景/基准假设区分

产品只把公开口径算出的数称为「内在价值 / Intrinsic value」。页面上的「基准 / 牛市 / 熊市」情景预设是交互状态，不是第二个发布值：它们不改写发布值文件，也不进入发布口径。

- 位置：`src/lib/scenarios.js`（情景预设）、`src/pages/MethodPage.vue`（版本与发布事实）、`src/i18n/legal-messages.js`。
- 行为：股票页沿用原有结果条与表单，不再额外渲染重复的发布值面板；政策版本、asOf 与覆盖率在方法页展示；情景只切假设。
- 文案：用户可见的英文统一为 “Intrinsic value”，中文统一「内在价值」；不再用“fair value”作产品自称。

## D34 · 覆盖清单替换与历史 150 只全量

150 只是历史发布规模。当前公开覆盖以 `scripts/watchlist.json` 为准（现为 500 只），`public/data`、`catalog.json`、发布值文件的 `entries` 必须一致。两处替换：

- `HKSE:00823`（领展房产基金）东方财富无可用数据 → `HKSE:00002`（中电控股）。
- `NYSE:XOM` 的 ticker 在 2026 年指向新的控股实体、SEC facts 不可用 → `HKSE:00066`（港铁公司）。

- 位置：`scripts/watchlist.json`、`public/data/`、`scripts/policy-values.mjs`。
- 行为：替换只换标的，不改口径；universe 检查不通过时 `verify:data` 直接失败。
- 不改：发布时拒绝出值的 27 只（当前数量以发布值文件为准）仍留在覆盖清单里并如实标注原因，不为了凑数换掉。

## D35 · 发布值文件 + manifest + verify:data

可复现的发布值：`npm run intrinsic` 生成 `public/data/intrinsic/v2.json` 与 `public/data/manifest.json`；`npm run verify:data` 用同一构建函数重算并比对字节、policy hash、universe、manifest sha256、过期时间与抽样记录。

- 位置：`scripts/policy-values.mjs`、`scripts/lib/policy-artifact.mjs`、`scripts/verify-data.mjs`、`tests/unit/data-contract.test.js`。
- 行为：发布值文件是唯一的对外发布值，自选、对比与方法页只读它；提交面数据必须同时提交发布值文件与 manifest，否则校验失败。
- 不改：`npm run verify` 链（lint → test → test:real → verify:data → smoke:pages）。

## D36 · 方法页与免责

公开站增加 `#/method` 方法页，集中说明模型、口径参数、拒绝/警告代码、数据刷新与复现、局限与免责；页脚与关于页都有入口。用户可见文案：免费、无账户、无个性化；估算、非投资建议。

- 位置：`src/pages/MethodPage.vue`、`src/router.js`、`src/App.vue`、`src/pages/AboutPage.vue`、`src/i18n/legal-messages.js`、`POLICY.md`。
- 行为：参数表与代码表由 `src/lib/policy.js`、`src/lib/reasons.js` 的导出生成，政策升版自动跟随；发布事实从 `public/data/manifest.json` / 发布值文件读取，不复制易漂移数字。
- 不改：页面不提供账户、保存、个性化推荐；方法说明不进入计算。

## D37 · 移除分享与打印

分享和打印入口已整体移除：股票页的分享按钮与剪贴板、估值参数形式的链接、比较页的“复制比较链接”、页头的打印按钮与 `print.css`、图表组件的 `beforeprint` 补挂，以及对应文案、单测与 e2e。

- 位置：`DcfCalculator.vue`、`DcfHeader.vue`、`ComparePage.vue`、`App.vue`、`StockDcfPage.vue`/`DcfTab.vue`、`lib/permalink.js`、`styles/print.css`、`main.js`、`LazyFinancialChart.vue`、`i18n/*.json`。
- 理由：公开值的版本闭环（分享链接带 policy/asOf、打印带版本与免责）不在本轮范围；保留无版本标注的分享/打印入口，会让读者拿到不可追溯的“内在价值”，比没有入口更危险。
- 行为：URL 查询串仍用于比较队列与图表指标选择，但不再回填估值假设；旧链接打开时按默认假设显示，不报错。
- 历史：D9、D17 随功能一并删除，编号不复用；实现见 git 记录。
- 不改：内核、默认口径与数据产物。

## D38 · 个股页头条即公开口径值，编辑只在本页生效

早期个股页把一套空白计算器交给读者，头条显示计算器结果；发布值只在自选、对比、方法页出现。同一只股票因此可能出现两个不同的内在价值头条。

- 行为：覆盖范围内且有发布值的股票，头条直接显示发布值文件里的 `value`、`marginOfSafety`、独立的财报期间与报价日期，以及发布日和政策版本，并在标题处标为「ValueProbe 公允价」。计算器从同一条 entry 的 `inputs` 播种，所以未编辑时头条等于发布值。
- 编辑：改股价或任一假设只改本页的响应式状态，头条随即标为「试算」并说明不影响公开口径；「恢复默认值」回到发布输入。编辑不写回 `src/lib/policy.js`、`public/data/intrinsic/v2.json`、`manifest.json`，也不进入跨页共享状态。
- 非覆盖 / 政策拒绝出值的股票：明确显示「暂无公开估值」及原因（或「不在公开覆盖清单内」），下方仍可试算，但不冒充官方结论。
- 位置：`DcfCalculator.vue`（播种、编辑标记、恢复）、`dcf/DcfResultBar.vue`（标题与口径行）、`styles/dcf.css`、`i18n/legal-messages.js`、`tests/e2e/dcf.spec.js`。
- 理由：目标是让读者打开一只覆盖内的股票就看到「在既定政策下它值多少、相对现价的安全边际、算到哪一天、依据哪一版政策」；同时保留改参数做对比的能力。两者不能是两套并列的数字，否则读者无法判断哪个是发布结论。
- 文案取舍：产品标题使用「ValueProbe 公允价 / ValueProbe fair value」，但免责声明「估算，非投资建议」紧随其后；除了这一个标题键，法务文案仍禁用「官方 / official / 公允价 / fair value」自称。
- 不改：`POLICY_V1`、发布值生成、hash 与数据校验；编辑不产生任何发布物。

## D39 · 自由现金流口径说明不再承诺不存在的展开

`invest` 口径的提示原文写「可以点开查看」，但横幅没有点击目标，快照也只存了结果数，没有经营现金流、投资现金流与资本开支的构成项。37 只 `invest` 口径股票的个股页都挂着这句无法兑现的话。

- 行为：三处（中英文案与 `docs/CALCULATION.md`）删除「可以点开查看 / You can inspect it」，改为「构成未在本站拆开列示，核对请看财报原文」。公式改述为 OCF − 投资现金流出，避免两次符号换算。
- 行为：该提示只在读者选择「基于每股自由现金流」时出现；选每股收益时不再显示与当前计算无关的全宽橙色警告。保留时用中性信息条（ℹ），警告样式留给真正影响当前结果的事。
- 理由：不承诺页面做不到的操作；数据层若要支持「查看构成」需同时改快照 schema、重跑全量快照与发布值，东财口径下也未必能拆出收购与金融投资，成本与收益不匹配。
- 位置：`DcfCalculator.vue` 口径区、`i18n/zh-Hans.json` 与 `en-US.json` 的 `fcf_basis_invest`、`docs/CALCULATION.md`；回归测试在 `tests/unit/copy-policy.test.js`。
- 不改：快照、发布值、政策与计算口径；`invest` 口径仍照常给出对照用的自由现金流数。

## D40 · 个股页信息去重

同一个值或同一句提示在同屏出现两次，会让人分不清哪个是原件、哪个是结果：

- 股价曾在页眉（可编辑）与计算器（可编辑）各出现一次，两处经 `workingPrice` 双向同步。现在页眉是唯一编辑入口，计算器内改为只读回显并注明「现价在页眉修改」。`result.stockPrice` 仍由 `workingPrice` 写入，估值与「试算」状态标记不变。
- 快照价只在页眉旁注「快照 ¥8.85」出现一次；数据横幅简化为「季度快照 · 数据截至 {asOf}」，不再重复「股价不是实时报价」。
- 同页两个「数据截至」分别是快照日与发布日，容易误读为同一日期冲突。结果条改用「发布日 / published」，只取 artifact 的 `generatedAt`；快照日仍叫「数据截至」。
- 计算器内「每股收益、自由现金流和账面价值取自季度快照，在这里只读」与数据横幅语义重复，删除该条及两个 locale 的文案键。
- 内在价值的可见数字与 `sr-only` 播报、结果条与方法页的免责声明不在同屏重复，**保留**。

- 位置：`DcfCalculator.vue`、`App.vue` 旁注未变、`i18n/zh-Hans.json`、`i18n/en-US.json`、`i18n/legal-messages.js`、`styles/dcf.css`、E2E 与 `tests/unit/copy-policy.test.js`。
- 理由：在「官方价默认 + 本地试算」模型下，编辑入口必须唯一，否则读者不知道改的是哪一份状态；日期标签必须区分数据源日期与发布日，否则无法判断数据的新鲜度。
- 不改：发布值、政策、计算口径、页眉改价链路与 `isEdited` 状态机。

## D41 · 第二阶段、续营与反推共用一个有效终值增速

折现率不高于终值增速时，按原始输入做永续资本化没有有限正值。v1 在 `r = g` 时撤掉续营，造成估值期限跳变。v2 统一现金路径采用的有效增速。按同一组起始增长和现金，v1、v2 的跨界数值见 [RELEASE_V2.md](RELEASE_V2.md#终值区间与冻结对照)。

- 行为：`unroundedPresentValue` 先算 `gc = min(terminalGrowth, r − 2)`，第一阶段的增速衰减目标、第二阶段逐年的增速、续营资本化三处都用 `gc`。续营始终计入，不再因 `r ≤ g` 消失；`r = g = 10` 时 `gc = 8`，三个相邻终值增速得到同一个数（55.8）。`terminalValue` 仍等于第二阶段有限价值加续营价值，另返回 `finiteTerminalValue` 与 `continuationValue`，页面把两者分开显示。
- 披露：`effectiveTerminalGrowth` 返回实际采用的 `gc`，现行政策以 `TERMINAL_CAPPED` 披露发生封顶。调整折现率可能同时改变有效增速。
- 反推：页面用 `impliedGrowth` 反推同一条衰减路径。`calculateReverse` 和 `calGr2fv` 保留旧有限年金对照，金样本为 0.71%。有限等比级数在比率等于 1 时取极限，两侧连续。
- 利率取值域：零和负收益率不再一律回退 8%。负值照常取 `ceil(yield) + 6` 后夹到 [0, 50]；负值足够深时 `gc` 可为负，三个阶段仍同号。
- 位置：`src/lib/dcf.js` 的 `unroundedPresentValue` / `presentValue` / `calculateReverse`、`src/lib/policy.js` 的 `policyDiscountRate` 与发布分支、`src/lib/riskFree.js` 的 `pick`、`DcfCalculator.vue` 的阶段面板与 `stageNote`。
- 审计：本地 `eval/audit-hi.mjs`（不在本仓库）。冻结数据 40 只残差样本的正常折现率都高于 4%，续营项逐条保留；残差矩阵以 1% 为中心时 20 格有 5 格折现率为 0 或负，明确为空。
- 测试：`tests/unit/terminal.test.js`、`tests/unit/dcf.test.js`、`tests/unit/policy.test.js`、`tests/unit/kernel-parity.test.js`。

## D42 · 残差区间用同一模型扰动折现率

残差区间的上限此前取 `enduringBookValue`，那是条件续营情景而不是区间端点。冻结的 40 只已发布残差样本里，旧上限有 13 只与基准值完全相等，区间塌成一点。

- 行为：低值、基准、高值都由 `residualIncomeValue` 计算，只在折现率上作 ±2 个百分点扰动，收敛目标随折现率同步移动；基准仍是发布头条。端点没有超过基准时不补宽、返回 `null`，结果条只渲染真实存在的半边并显示「区间缺项」。
- 缺口：`r − 2 ≤ 0` 时高值无法计算，保留缺项；折现率调节下限为 0，当前发布样本尚未触发。
- 位置：`src/lib/dcf.js` 的 `valueBand` / `residualIncomeBand` / `orderBand`、`src/lib/policy.js` 的区间发布、`dcf/DcfResultBar.vue`。
- 审计：本地 `eval/h-band.json`（不在本仓库），40 只逐条旧区间与新区间，O / WELL / PSX 为旧口径误分流样本。
- 测试：`tests/unit/band.test.js`。

## D43 · 反推仍用旧内核，只在测试里作历史对照

`calculateReverse` 解的是固定增速的 `calGr2fv`，页面正向值走 `presentValue` 的线性衰减路径，两者对同一组参数本来就会不同（601398 金样本：旧反推 0.71%，衰减模型反推约 −7.34%）。页面正向与 `impliedGrowth` 成对，反推面板也只读 `impliedGrowth`。

- 行为：`calculateReverse` 的旧有限年金金样本锁在 `kernel-parity`。页面只读取 `impliedGrowth`。`calGr2fv` 两段的等比系数各自处理，等于 1 时取有限级数极限。
- 位置：`src/lib/dcf.js` 的两个内核、`tests/unit/kernel-parity.test.js`、`tests/unit/dcf.test.js`。
- 不改：页面正向调用、金样本数值、`impliedGrowth` 契约。

## D45 · EPS 与利率边界按有限数判断，零值不再当缺失

旧选择器用真值判断（`stock.ttm_eps_nri ? … : …`），显式 0 会落到下一口径或变成缺失；发布脚本只接受大于 0 的利率，快照里的零和负收益率到不了政策。两处都可能把真实观测改写成另一个数。

- 行为：`preferredEps()` 依次取 `ttm_eps_nri`、`ttm_eps`，只跳过 `null`、`undefined`、空串和非有限数；0 与 `'0'` 保留。发布与页面共用这一函数。利率只跳过缺失，有限数（含 0 和负值）都进入 `ceil(yield) + 6` 再夹到 0–50；只有缺失才回退 8%。`readRates()` 不再丢掉 `≤ 0` 的行。
- 残差模型在折现率 0 时没有贴现，全部超额收益保留、账面按 ROE 复利；区间上沿因 `r − 2 ≤ 0` 留空。这是夹取后的边界值，不是可长期维持的 0% 股权成本。
- 位置：`src/lib/dcf.js` 的 `preferredEps`/`buildDefaults`/`residualIncomeValue`、`src/lib/policy.js`、`src/lib/riskFree.js`、`scripts/lib/policy-artifact.mjs` 的 `readRates`。
- 审计：本地 `eval/i-boundary.json`（不在本仓库；残差矩阵零利率一侧为空）。
- 测试：`tests/unit/policy.test.js`（0/`'0'`/空串/非法值、`NON_POSITIVE_EPS`、速率 60 与 −100 两端、0 → 6%、−2.5% → 4%）、`tests/unit/riskFree.test.js`、`tests/unit/data-contract.test.js`、`tests/unit/sensitivity.test.js`。
- 不改：拒绝非正 EPS 的 `NON_POSITIVE_EPS` 语义；上限 50 与 `DISCOUNT_CLAMPED`。

## D46 · A/H 对照从倍数差改为逐项差异桥

旧 `crossListing` 只给 EPS 折算差、增长差和估值倍数差，读者无法知道估值差来自哪一项；页面也没有展示。

- 行为：H 的 EPS、账面值和估值先按 `fxToA` 折成 A 股币种，再分别给出 EPS、增长、账面值和折现率差及原因码。`valueDiffPct` 改为 `valueHInA / valueA − 1`（负值＝H 更低），方向与其它差值一致。`aligned` 只要求 EPS 差 ≤5%、增长差 ≤2 个百分点、期间相同，折现率差只作为 `RATE_CURRENCY` 原因披露。方法页表格逐组展示，未估值记 `not-valued`。
- 已知常量（撰写当时）：H 股一律走美元十年期代理，A 股走人民币，因此当时每组折现率差都是 −4 个百分点；`aligned` 不代表估值相同。D58 为要求回报加上 10% 下限后，在报价币种规则下该差约为 −2 个百分点，不再把它当作永久常量钉死。D62 把折现规则改为跟随报告币种：同一企业在报告币种与报表相同时应得到同一折现，折算后估值相等不是跨树契约。现行工件的已对齐组显示约 −1 个百分点（人民币受 10% 下限约束、港币经美元十年期代理后为 11%），是因为已提交港股快照没有经核验的 `reporting_currency`，读时回退报价港币并代理美元；这是数据缺口，不是为某对 A/H 保留的例外，也禁止用配对名单给部分 H 股捏造人民币报告币种。2026-11-27 已清理 51 个来源为 `eastmoney-report` 的不可靠申报币种；绝对估值差超过 25% 另触发限期复核，当前 BYD 的临时复核不等于永久按 symbol 白名单。
- 位置：`scripts/lib/policy-artifact.mjs` 的 `crossListingOf`、`src/pages/MethodPage.vue`、`src/i18n/legal-messages.js`。
- 审计：本地 `eval/k-cross.json`（不在本仓库）。
- 测试：`tests/unit/data-contract.test.js`、`tests/unit/policy.test.js`。
- 不改：`listingGroups` 的 9 组标的与汇率来源；不平均、不回写任何一方发布值；不为单只股票定制折现。


## D47 · 刷新结果接入发布闸门与批次摘要

旧刷新最后只按“artifact 构建问题”拦截；报价或财报整批失败、定向代码缺数据、覆盖骤降都可能被当作成功发布，且没有状态区分新期间、无更新和失败保留。

- 行为：刷新记录模式、范围（all/targeted/candidates）、逐标的报价与财报结果和逐币种利率结果。结果分新期间、已核验无更新、失败保留旧值（failed-kept）、失败且无旧值（failed-missing）、明确跳过。整批必需链路全失败、定向代码失败、估值数跌破上一批 90%、拒绝数增加超过 max(5, 声明数 2%)、任一市场失去全部估值、没有任何可用利率时状态为 blocked，命令非零退出且不安装暂存。局部失败保留旧记录与真实期间/日期，状态 partial，继续发布。
- 发布文件新增 `public/data/publish.json`：`schema`、`status`（ok/partial/verified-unchanged/rebuilt/blocked）、`blocked[]`、`partial[]`、`mode`、`scope`、`rates`、`generatedAt`、`upstreamCheckedAt`、`latestPeriod`、`batch`、`previousBatch`。`batch` 是本次 artifact 与 manifest 精确写入字节的 sha256；安装/回滚包含该文件。
- CI：`verify:data` 要求 publish 存在、状态非 blocked、`batch` 等于重算文件、`generatedAt` 等于 artifact 日期、`upstreamCheckedAt` 不早于生成日、`latestPeriod` 等于 artifact 最大报告期。手工 `npm run intrinsic` 也写同批 `rebuilt` 状态，避免摘要在手工重算后失效。
- 失败语义：必需链路全挂时暂存文件仍写出，已发布 artifact/manifest/publish 保持原字节，前次成功批次的日期不前移；报告路径和原因输出到 stderr。
- 位置：`scripts/lib/publish-gate.mjs`、`scripts/snapshot.mjs`、`scripts/policy-values.mjs`、`scripts/verify-data.mjs`、`scripts/lib/snapshot-install.mjs`、`scripts/pages-smoke.mjs`、`scripts/lib/policy-delivery.mjs`。
- 测试：`tests/unit/publish-gate.test.js`（首跑、全失败、定向失败、部分保留、无更新、覆盖/拒绝/市场退化、利率、摘要与就绪）、`tests/unit/snapshot-refresh.test.js`（publish 随安装回滚）。
- 不改：阈值来源是上一发布批次的覆盖；不是 120 天统一拒绝线。指标年龄仍只警告。

## D49 · 验收修正：发布事务、行业证据、共同终值域与冻结回放

发布验收退回 `6225f78` 后，以下问题按根因修正；v2 字节与发布证据随之更新。

- 发布事务：安装日志现在同时记录新快照和本批首次出现的发布资产（含 `intrinsic/v2.json`、`publish.json`）。回滚恢复旧发布并删除本批新增的每个文件；首次升级失败用无 v2/publish 的直播目录回归（`tests/unit/snapshot-refresh.test.js`）。
- 发布状态：报价是否更新改由 `useQuote` 比较，旧日期报价不再算 `updated`。本机 `npm run intrinsic` 继承上一批的真实核验时间，没有则写 null；`verify:data` 对本地重建允许未知或更早的核验时间，对在线刷新仍要求不早于生成时间。
- 行业证据：13 家仅因缺列被归为金融的美国公司补入监管来源。O、WELL、PSX 改为仅试算，以 `INDUSTRY_MODEL_PENDING` 保留适用限制。复核条件见 [RELEASE_V2.md](RELEASE_V2.md)。
- 共同终值域：第一阶段淡出目标、第二阶段与续营价值都用 `min(gT, r−2pp)`。同参算例在三个跨界点的 v2 值均为 55.80，续营 38.57，页面分列有限第二段及续营，反推走同一函数。
- 有限年金：`calGr2fv` 在 g>r 时不再把终值窗口置零，有限几何级数在 g=1 两侧连续；隔离算例不再从 15.22 跳到 8.44。
- 冻结回放：`scripts/research/kernel-v1.mjs` 保留 v1 策略、哈希和分类器。`npm run research:check` 核对企业行、汇总和政策哈希；`factsSha256` 会随后续 SEC 申报变化，不参与比对。CI 按冻结名单下载两批财报后运行同一检查，并保留冻结内核向量和现金路径工件校验。精确字节可解压本地档案对照。较大的原始缓存保留在本地。
- 快照年龄：读取已保存快照时不再按今天检查报价年龄，日期由策略披露（`STALE_PRICE`）；快照作为历史事实继续可读。
- 浏览器上传闸门：使用部署产物运行同版本、搜索、仅试算及 axe 检查。配置错误会使指定的门禁失败。静态冒烟与浏览器共用生产 `dist`。
- 发布证据：报价按实际暂存结果归类。全失败或仅沿用本地记录时保留原核验时间。CI 校验 Git 历史批次链，新克隆可运行 `npm run audit:policy:diff` 复算。
- 提交范围：内部研究、档案与本地 `eval/`（不在本仓库）留在本地；工程修复与待批准的 v2 政策发布分成两个提交，发布提交包含版本、工件、manifest 与发布记录。
- 位置：`scripts/lib/publish-gate.mjs`、`scripts/lib/snapshot-install.mjs`、`src/lib/{dcf,policy,financialInstitution,reasons}.js`、`src/config/industry.js`、`src/data/registry.js`、`scripts/research/*`、`tests/unit/*`、`docs/RELEASE_V2.md`。

v2 改变模型路由、残差区间和终值边界，不能沿用 v1 标识覆盖旧字节。发布边界要求先在同一冻结快照上做全量前后差异，再给新版本号并归档旧版。

- 基线：`public/data/intrinsic/v1.json` 保持提交 `f4fb58a` 的释放字节，`generatedAt` 2026-11-20，sha256 `51312f479d4da2ada8e5f6caa4da3ee628d63df4071d91ddd7d5aa39bd61776b`；安装清单保留该文件，应用不再读取。
- 当前：`public/data/intrinsic/v2.json`，500 条中 407 条有公开值。三个改道标的保留输入和行业证据，页面仅提供试算。生成日与哈希见 [v2 发布记录](RELEASE_V2.md)。
- 差异：存档 v1 与现行 v2 可用 `npm run audit:policy:diff` 全量核对，保留估值的头条一致。
- 决定记录：`docs/RELEASE_V2.md`（理由、样例、验证、回滚）。研究接续条件保留在本地研究稿，不把 v2 结果回写成历史 v1 结论。
- 位置：`src/lib/policy.js`（版本、revision、派生路径）、`scripts/lib/policy-artifact.mjs`、`scripts/pages-smoke.mjs`、`public/data/intrinsic/*`、`docs/RELEASE_V2.md`。
- 测试：v1→v2 差异脚本为本地 `eval/v2-diff.mjs`（不在本仓库）；全量单测 451、lint、20 项 `verify:data` 通过；生产构建与 Playwright 受本机子进程限制本轮未重跑，仍以 CI 为准。
- 回滚：把 `ARTIFACT_PATH` 指回 v1 并恢复 `pages-smoke` 的版本断言，或 revert 发布提交；v1 哈希用于核对，不覆盖归档。

### D49 现金口径只做公开发布值的对照

2026-11-22。TTM 收益在一次性项目和周期低点时会失真，但研究中的现金候选还不足以替换发布基数，于是把现金结果作为并列核对，不改 `value`、区间、反推或安全边际。

- 基数：最近三个财年每股经营现金流减资本开支（`free_cash_flow_per_share`）全部为正时取中位数；少于三年或任一年非正数为空。必须按财年位置取，不能取最近三条非空值，否则拆股前的旧单位会混入（如 COP）。
- 计算：只对一般公司，沿用同一组窗口、折现率、终值和 `presentValue`，结果四舍五入到分。金融机构因基数本身是收益，不做现金核对。
- 披露：entry 新增 `cash: { value, base, gapPct } | null`，页面显示核对值和差距；绝对差距 ≥50% 加 `CASH_DIVERGENCE`。
- 规模：273/407 条有可用现金基数，绝对差距中位数 3.84%，10% 分位 −43.83%，90% 分位 +68.46%，55 条触发警告；GPC 由 EPS 0.26 的 1.13 对照出中位现金 4.8966 的 21.26。
- 位置：`src/lib/dcf.js`（`sustainableCashBase`）、`src/lib/stockRecord.js`、`src/lib/policy.js`、`src/lib/reasons.js`、`scripts/lib/policy-artifact.mjs`、`DcfResultBar.vue`、`DcfCalculator.vue`、i18n 与样式。
- 测试：`tests/unit/dcf.test.js`（中位数、少于三年/空值/非正数为空）、`tests/unit/policy.test.js`（差距警告、空基数不加警告、发布值不变）；`verify:data` 全过。
- 限制：现金同样是单点 TTM + 历史增速外推，没有现金桥；REIT 的维护性资本开支和炼化的周期正常化仍未处理。

> **D50–D52 与 `origin/v3/research` 的后续实验未并入默认。** 那一组（价格反解 ERP、长债原值折现、终值增速 0%）只存在于研究分支，不得按原样合并。官方 v3 是下面的 D56：可重复盈利基数与发布门禁，折现率和终值仍沿用 v2。D53–D55 已并入 main。

## 研究实验记录（非官方 v3）

下列 D50–D52 记录的是 2026-11-22 在研究工作区做过的实验，当时的工作版本号也被叫作「v3」，但不是 main 上的官方 v3。实验代码与本地审计位于 `origin/v3/research` 以及不随仓库发布的 `eval/`、`research-archive/`；`wip/v3-owner-earnings` 分支也不在本仓库。官方 v3 从 [D56](#d56-官方-v3可重复盈利基数与发布门禁main) 起算，折现哲学与 v2 相同，不采用研究分支的长债原值或默认终值 0%。

### D50 正常化收益基数、折减增速与按市场校准的折现率

2026-11-22。TTM EPS 在一次性项目和周期低点会失真，十年历史增速又会系统性外推过头。v3 把基数改为五年正常化值，把增速减半，并用全市场隐含折现率校准国别溢价。

- 基数：最近五年年度 `eps_without_nri`；最新一年与五年中位数相差超过 40% 时取中位数。非金融企业再乘 `min(1, max(0.5, 五年正现金中位数 / 五年中位数))`。最新值缺失或为负时保留 `preferredEps` 回退。发布基数与最新 EPS 相差 ≥25% 加 `NORMALIZED_EPS`，`inputs.epsLatest` 保留原值。
- 增速：5 年 50%、10 年 30%、1 年 20% 混合，经 `adoptGrowth` 上限 15% 后统一乘 0.5（`GROWTH_DAMPENING`）。三个窗口不全时回退 10 年；全缺仍 `NO_GROWTH`。
- 折现率：当地十年期收益率向上取整 + 国家 ERP（CNY 4.83 / HKD 1.89 / USD 0.44）+ 金融机构溢价（CNY 7.52 / HKD 14.66 / USD −6.16）。溢价来自全市场按发布基数反解的隐含折现率中位数，并扣除取整造成的 1 个百分点；不是外部参数。缺失利率回退 8%（金融 15.52%）并标 `RATE_FALLBACK`。
- 全样本结果：413 条有值，217 条高于现价，中位安全边际 +1.80%，10% 分位 −129.4%，90% 分位 +48.4%。Moutai 2708.36→1696.07，ICBC 11.86→9.22，GPC 1.13→71.41，JPM 140.64→220.97。美国金融股仍普遍低估（JPM 折现率 0.28%，220.97 对 329.96），是残差模型与高 P/B 的结构差异，未再强行调参。
- 状态变化：6 条此前因最新年度亏损被拒的记录由五年正常化基数恢复估值（HKSE:00960、NASDAQ:FISV/TRMB、NYSE:CARR/GPN、SZSE:002304）。
- 位置：`src/lib/{dcf,policy,stockRecord,riskFree,assumptions}.js`、`src/lib/reasons.js`、i18n、`scripts/snapshot.mjs`、`scripts/pages-smoke.mjs`、`public/data/intrinsic/v3.json`、`docs/RELEASE_V3.md`。
- 测试：`tests/unit/dcf.test.js`（正常化基数边界）、`tests/unit/policy.test.js`（基差警告、折现率表、发布值）、`tests/unit/riskFree.test.js`、`tests/unit/financialInstitution.test.js`；全量 451、lint、`verify:data` 全过。
- 限制：现金折减用历史现金/收益比，未做现金桥；国家 ERP 由同一批价格反解，属于样本内校准；美元金融负溢价使利率可低至 0.28%，尚未做样本外滚动验证。

### D51 折现率识别边界、预测检验与证据分层（v3 工作版本内改进，未升版本）

2026-11-22。v3 的国别与金融 ERP 由同一批标的当前价格反解，再用它生成被价格评价的发布值：价格同时作为输入和裁判。2015 冻结时点的样本外检验中，train 28 / 留出 17，owner 与 residual 隐含折现率中位数分别为 8.96% 与 8.99%，留出 MAE 2.52pp，不支持六组拆分与负的美元金融溢价。

- 行为：删除 `COUNTRY_ERP` / `FINANCIAL_ERP`，折现率恢复为当地十年期收益率向上取整加单一外生 6 个百分点。币种和模型不再改变要求回报。缺失利率回退 8% 并标 `RATE_FALLBACK`。v3 的正常化收益基数与折半增速保留，属独立假设。
- 不改：v2 的模型路由、终值有效域、残差区间与单侧规则；500 条覆盖与发布拒绝集合。
- 新增：`scripts/research/forecast-validation.mjs` 只用 2006 起点可见字段预测十年现金，结果写入 `public/research/forecast-validation.json` 并接入 `npm run research:check`。门禁只校验重算字节一致，不强制候选击败零增长基准。
- 新增：个股结果栏显示证据强度标签与终值占比、现金核对、正常化状态；只披露，不修改发布值或试算。
- 理由：目标量、观测量与决策参数必须来源分离。预测检验的对象是未来现金预测误差，不是发布值与价格的距离。
- 位置：`src/lib/{riskFree,policy,dcf}.js`、`src/components/DcfCalculator.vue`、`src/styles/dcf.css`、i18n、`scripts/research/forecast-validation.mjs`、`public/research/forecast-validation.json`、`public/data/intrinsic/v3.json`（已重定义）、`docs/RELEASE_V3.md`。
- 公开差异：413 条有值、87 条拒绝不变；茅台 1696.07→1296.56，工行 9.22→11.64，JPM 220.97→136.89，GPC 71.41→31.25。有报价的中位安全边际由 +1.80% 变为 −130.36%，反映模型保守性的真实暴露，不是校准退步。
- 限制：预测检验仅 4 家完整配对，不能当全市场验证；终值占比普遍超过 60%，证据标签只披露不修正。

### D52 所有者收益作为发布基数（v3 工作版本内再次改进，未升版本）

2026-11-22。依据巴菲特 1986 年股东信的所有者收益定义，把发布基数从 EPS 正常化改为可观测近似：最近三年每股自由现金流（`经营现金流 − 全部资本开支`）中位数。全部资本开支被当作维护支出，是"保守全扣"读法。三年 FCF 非正时回退原 EPS 正常化，保持覆盖。

- 测算：413 条覆盖不变；中位安全边际 −130%→−104%，极端（<−200%）129→106。样本外 2006 十年累计现金误差 26.0%→10.5%，2015 留出 42.5%→42.2%。另一参数组合在横截面更优但样本外不一致，未采纳增速与终值改动。
- 二阶修正：`CASH_DIVERGENCE` 原对照发布值与现金值，基数互换后退化为自比；改为对照所有者收益基数与报告收益，100 条触发，中英文案同步。
- 位置：`src/lib/dcf.js`、`src/lib/policy.js`、`src/i18n/*`、`public/data/intrinsic/v3.json`（再次重定义）、`docs/RELEASE_V3.md`。
- 理由：巴菲特把所有者收益定义为报告收益加非现金费用减维持资本开支，并明确 (c) 必须估计。用可核验的三年 FCF 中位数代替"EPS 乘历史现金比"，减少对异常年份的机械放大。
- 限制：快照无 D&A 与维护资本开支单列，全扣 capex 对扩张期企业偏保守；改善是基数可复核性，不是估值精度。基准仍未发布。
- 研究档案：本地 `research-archive/2026-11-22/owner-earnings/RESULTS.md`（不在本仓库）。

### D53 毛估估展示：默认最佳估计 + 三档假设，不做能力圈拒绝

2026-11-22。产品定位澄清：能力圈属于选股，由使用者对自己选的标的负责；工具的职责是出估值并把假设摊开。因此不因"看不懂"拒绝出值或隐藏标的。

- 行为：头条仍是单一最佳内在价值估计（默认口径，未变）。`margin-stress` 从"还剩多少安全边际"改为"毛估估：换组假设，价值会变成多少"，每档在安全边际之外显示对应每股价值。三档为最佳估计、生意只值八成、生意八成且回报要求更高（金融为账面不变）。计算函数与三档参数不变；参考报价与推断文案不变。
- 不改：发布值、覆盖集合、拒绝集合、试算与政策口径。三档只展示，不参与安全边际头条。
- 理由：段永平"未来现金流折现是思维方式不是公式"，其价值在于展示不同假设下的结果而不是给唯一数字；"能力圈"是投资者的选股纪律，不是估值工具的准入规则。
- 标签措辞：证据标签的中性化（口径一致 / 口径有分歧 / 基数差异较大）依附于 D51 的分层展示，本次未并入，随 v3 分支。
- 位置：`src/components/dcf/MarginStress.vue`、`src/components/DcfCalculator.vue`、`src/i18n/{zh-Hans,en-US}.json`。
- 验证：当时 lint、58 文件单测、verify:data、build、smoke 全过；三档随折价与回报要求逐档下降。具体数值取决于默认口径版本：不在本仓库的 `wip/v3-owner-earnings` 工作树上按研究口径测得茅台 1183→947→694、工行 11.64→10.84→10.42；冻结 v2 下工行从 11.86 起算。官方 v3 数字以 [D56](#d56-官方-v3可重复盈利基数与发布门禁main) 和 [RELEASE_V3.md](RELEASE_V3.md) 为准。

### D54 前端视觉层级与 GitHub Pages 约束下的收敛

2026-11-22。按设计审查执行三批视觉改动，全部为 CSS/文案，不改发布值、政策、计算内核。

- 字体：`--display` 从中文衬线栈改为拉丁 webfont + 中文系统 sans 栈（`theme.css:32-34`）。中文 webfont 体积对 Pages 首屏不可接受，且外部字体违反 local-first；同一标题在 macOS/Windows 不再一个 serif 一个 sans。拉丁 webfont 仅用于数字、Ticker 与报价。
- 圆角：保留状态类 pill（状态标签、代码、分段控件、收藏键、滚动条），把搜索框、页头链接、图标按钮、首页 chip、工具按钮、日期按钮收敛到 `--radius-sm`（16 处降至 6 处）。
- 毛估估：三档估值金额从 `text-muted` 改为 `var(--text)` 并加字重，与安全边际同权重（`MarginStress.vue`）。
- 结果锚点：`.dcf__strip` 加 5% 强调色顶部渐变与左侧 3px 强调竖线，双主题走 token。静态计算最坏对比度：浅色 faint 4.57、深色 faint 5.05，超过 AA 4.5。
- 动效：CSS-only 阶梯入场 150ms（0/60/120ms），只改 opacity 与 transform，不用 visibility，避免 Playwright `toBeVisible()` 竞态；`prefers-reduced-motion` 下完全关闭。
- 验证：lint、58 文件 452 项、verify:data、research:check、build、smoke 全过。对比度审计与上传前 e2e 本机因缺 Chromium 未执行，由 CI（`npx playwright install` 后）负责。

### D55 零增长对照并入倍数表，成为参考行

2026-11-22。"利润停在现在、按 12 倍：HK$ 151.30"原来是一句独立说明，读者得自己在两种格式之间搬 `HK$ 151.30` 和 `HK$ 126.08` 做比较，而它恰恰是三行里最该横着比的一行。现在做成表格的脚注行。

- 位置：`src/components/MultipleCheckPanel.vue` 的 `<tfoot>`、`src/styles/dcf.css` 的 `.mcheck__foot` / `.mcheck__fixed` / `.mcheck__tag`、i18n 的 `multiple_pe_no_growth` / `multiple_reference` / `multiple_ref_note`（删掉 `long_run_pe`）。
- 行为：倍数位渲染固定文本 `12×` 而不是输入框——它是参照点，不是第四个旋钮；行首加"参考"标记，上边线换 `--border-strong` 并铺 `--surface-2`，与三行可编辑项区分。当前列照常显示同一倍数：它与 P/E 行同值，是同一个观测，不构成第二重证据。显示时机不变（非金融且每股收益为正），银行走剩余收益时不出现。
- 披露：这个 12 是固定常数，隐含要求回报 8.33%；页面折现率是 `ceil(10y)+6` 且随市场与情景移动，两个数不联动。新增 `NO_GROWTH_RATE` 并把 8.3% 写进注脚，避免读者把 12 倍读成上方折现率的另一种写法。
- 不改：`LONG_RUN_PE`、`impliedPrice`、可编辑的目标倍数、发布值与内核。
- 测试：`tests/unit/multiples.test.js` 增加 `NO_GROWTH_RATE` 断言；`tests/e2e/dcf.spec.js` 的数字断言仍打 `long-run-pe`（现在是 `tfoot`），否定语义改打 `long-run-note`。
- 遗留：v3 把 `earnings_base` 换成所有者收益（三年 FCF 中位数）后，表内 P/E 行的基数是现金流而非报告 EPS，与 P/FCF 行同源。截图里两行同为 29.57× 即由此而来。标签与基数是否要分开，待定。


### D56 官方 v3：可重复盈利基数与发布门禁（main）

2026-11-23。v2 的发布门槛只问「最新一年每股收益和存储的十年增速能不能算出一个正数」，警告没有否决权，于是佳品零件用崩溃年份 0.26 美元算出 1.13 美元仍以 `ok` 发布。官方 v3 先改基数、再设门禁，并统一增速窗口、停止把一次盈利尖峰误判为拆股。折现率与终值增速不改：仍是当地十年期向上取整加 6 个百分点，缺失回退 8%，终值增速 4%。

这与 `origin/v3/research` 上同一天被重定义多次、把折现率改成长债原值、终值增速为 0 的未发布实验不是同一口径。那条分支的 `v3.json`（例如茅台 5833 元）不得并入或覆盖本发布。

- 基数：`normalizedEpsBase` 取最近五年年度 `eps_without_nri`；最新一年与五年中位数都为正且偏离超过 40% 时用中位数，否则用最新一年；任一侧非正则回退 TTM。一般公司再与三年齐全且全为正的 FCF 中位数取中点（所有者收益夹逼）。金融机构只用正常化每股收益。基数与最近报告 EPS 相差 ≥25% 加 `NORMALIZED_EPS`，`inputs.epsLatest` 保留原值。`POLICY_V1.basis` 为 `repeatable-earnings`。
- 门禁：先选定新基数再做现金核对。仍相差 ≥50% 以新拒绝码 `CASH_UNRECONCILED` 拒绝；25–49% 保留 `CASH_DIVERGENCE` 警告并发布。这样腾讯不会因为旧的 TTM 偏离而被误伤（发布值 410.7，仍有 25–49% 警告），佳品零件改为 24.68，艾伯维因中点后仍偏离 62% 被拒绝而不是发布过小的数字。
- 增速：A/H 与美股共用 `windowGrowth`（低谷年向前移，十年至少 7 年、五年至少 4 年）。官方增速在 `toStock()` 时从年度序列重算，不依赖过期的存储 g10。汇丰因此得到约 13.16% 的八年增速并发布 86.63 港元。`cleanGrowth` 不再把「单年尖峰后回到峰前水平、每股营收仍上升」当成拆股；罗珀因此恢复 9.2% 并发布 226.84 美元。真拆股用例（GOOGL、AAPL、NVDA）保持不变。
- 报价：刷新路径不再写入或更新没有真实交易日的价格；已提交的 150 只无 `quote_as_of` 快照不编造日期，本批仍标 `QUOTE_DATE_UNKNOWN`，留到以后带日期的刷新。
- Visa：公司 facts（CIK 0001403161）没有未带维度的 `EarningsPerShareDiluted`。10-K 实例里该概念存在，但都挂在股份类别轴上，companyfacts 不收录。解析器不从净利润/股本编造每股收益；NYSE:V 仍拒绝。因为三年现金存在，官方基数回退为现金 11.4947 美元，拒绝原因是 `NO_GROWTH`（年度每股收益序列为空，无法计算增速）。
- 覆盖：500 条中 403 条有值、97 条拒绝（v2 为 407/93）。新有值 11 条（含汇丰、罗珀及若干因正常化恢复的亏损年），新拒绝 15 条，全部为 `CASH_UNRECONCILED`。拆股后干净后缀不足 7 年但不少于 4 年时，官方增速使用该后缀的复合增长率。政策哈希 `020fbf8f…`，工件生成日 2026-11-23。细节与代表值见 [RELEASE_V3.md](RELEASE_V3.md)。
- 位置：`src/lib/{policy,dcf,assumptions,stockRecord,reasons}.js`、`src/data/providers/{eastmoney-statements,edgar-xbrl}.js`、`scripts/{snapshot,verify-data,pages-smoke,policy-values}.mjs`、`src/i18n/legal-messages.js`、`public/data/intrinsic/v3.json`、`docs/RELEASE_V3.md`。
- 测试：基数中点与拒绝门禁、`NORMALIZED_EPS`、汇丰式低谷前移、罗珀式尖峰、Visa 不编造 EPS、政策哈希、`quote` 不保存无日期价格；e2e 断言改为工行 11.66 与口径 v3。
- 不改：`calGr2fv`、折现规则、终值增速、5% 增速楼板、12 倍零增长参考行（仍是隐含 8.33% 的对照，不与官方折现率挂钩）。
- 回滚：把 `POLICY_VERSION` 指回 v2 并恢复对应哈希与 `pages-smoke` 路径，或 revert 本发布提交；不要用研究分支的 v3 字节覆盖。

### D57 官方增速双窗取 min、负历史终值 0、承保保险补行（main，未升版本号）

2026-11-23。在官方 v3 上修订增速与保险分类，折现规则不改。政策哈希由 `020fbf8f…` 改为 `1b75d8b8…`。`officialGrowth()` 由 `policyValue()` 与 `buildDefaults()` 共用，试算默认值等于发布值。旧码 `NEGATIVE_HISTORY_GROWTH` 保留 v2 含义，新发布改用 `NEGATIVE_HISTORY_ZEROED`。D61 撤销了本条的双窗取 min、五年 10% 硬上限，以及把负历史终值机械置 0 的规则；保险分类与「官方增速由 `officialGrowth()` 共用」仍然有效。本条的终值 0 是官方路径上的机械规则，与研究分支把默认终值改成 0%、并用长债原值作折现的未发布实验不是同一件事。

- 行为：有十年窗时先按 15% 封顶并抬零，五年只作确认上限（同样先按 15% 封顶抬零再取 min），例如十年 15、五年 14 取 14 而不是 10。只有五年窗时上限 10%，标 `SHORT_HISTORY`。无窗但有报告盈利且基数为正：起点 0%，终值仍 4%，标 `SHORT_HISTORY` 与 `NO_WINDOW_ZERO_START`。十年或五年为负（含十年为负、五年为正）时起点和终值都传入 0%，五年正增速只写入对照。重算失败不再回退快照缓存。维萨因缺未加维度的摊薄每股收益，仍以 `NO_GROWTH` 拒绝，不把现金回退基数当成 0% 起点的许可。
- 保险：只给承保公司补行业证据行（PGR、TRV、MET、AFL、HIG、AIG、ALL、CINF、ACGL），每行引用最新 10-K / SIC。不把达信、怡安、韦莱塔卫等经纪并进剩余收益。洛斯 10-K 写明是控股公司（CNA、Boardwalk、Loews Hotels），尽管 SIC 为 6331，仍留在盈利折现模型。寿险 MET、AFL 及表内已有的 PRU 加 `LIFE_BOOK_QUALITY`。Allstate 改走剩余收益后，不再因 `CASH_UNRECONCILED` 拒绝。
- 不改：`calGr2fv`、折现规则、中点基数定义、终值淡出公式、12 倍零增长对照行、现金 50% 否决、v1/v2 工件。对用户文案仍是「ValueProbe 公允价」加免责，不放松禁用词。
- 位置：`src/lib/{assumptions,policy,dcf,reasons,stockRecord,financialInstitution}.js`、`src/config/industry.js`、`src/components/DcfCalculator.vue`、`src/i18n/*`、`public/data/intrinsic/v3.json`、`docs/RELEASE_V3.md`。
- 测试：双窗五年按 15% 而不是 10% 封顶、负十年×正五年取 0 且终值为 0、`buildDefaults` 与发布值一致、经纪与洛斯不改路由、寿险警示；`npm run verify`。
- 覆盖与方向：相对上一版本地 v3，有值 403→461，拒绝 97→39。李宁官方增速 15%→10.92%。佳品零件不再外推 −22.37%，改为 0%/0%，发布值 24.68→47.36（上升）。小米、特斯拉、京东由拒绝改为发布；维萨、美团仍拒绝；汇丰、罗珀仍有值。前进保险改走剩余收益，357.60→70.90，须单列。新出现的现金否决来自此前因 `NO_GROWTH` 未走到现金门禁的名字；Allstate 从现金否决名单中移除。负历史已有发布值的方向并非一律上升：取消「从负增速淡出到 4%」使部分名字下降，取消崩溃式外推使另一部分上升，差异表按方向列出。
- 回滚：恢复上一版政策哈希、`officialGrowth` 规则与 v3 工件；不要用研究分支的长债原值或默认终值 0% 覆盖。

## D58 · 要求回报不低于 10%

2026-11-23。当地十年期向上取整再加 6 个百分点，在人民币利率约 1.6% 时给出 8%，与美元/港币 12% 形成 4 个百分点的结构性裂缝。官方政策改为 `max(10%, ceil(当地十年期) + 6)`，缺失回退同步改为 10%。利率上行时仍跟随（当时美元、港币为 12%）；裂缝当时收到大约 2 个百分点。零或负收益率仍视为观测，不再改回退，但官方折现率不会低于 10%，因此也不会再发布 0% 折现。A/H 对照桥、方法页和 `data-contract` 测试当时同步改为按当时利率验收约 −2 个百分点，不再钉死 −4；现行利率下该差约 −1 个百分点。12 倍零增长对照行仍按固定 8.33% 隐含回报，不与官方折现挂钩。

## D59 · 发布基数构成与区间语义的白话披露

2026-11-23。撰写当时官方基数仍是中点：五年正常化每股收益，一般公司再与齐全的三年正自由现金流中位数取中点，金融机构只用正常化。工件与个股页补列最近报告每股收益、正常化、现金中位数和采用的发布基数，并标明淡出语义（当时负历史起点与终值均为 0%；缺窗则起点 0% 淡出到 4%）。当时的估值区间只扰动折现率 ±2 个百分点。D60 废除中点、D61 撤销机械终值 0、D63 把区间改成折现与增速情景包络；披露字段保留。

## D60 · 废除中点，官方基数改为正常化收益（main，未升版本号）

2026-11-23。居中估计修订的基数部分。维护性资本开支按折旧摊销计（M≈D），所有者收益因此等于五年正常化每股收益；一般公司不再与三年正自由现金流取中点，现金只做 25–49% 警告 / ≥50% `CASH_UNRECONCILED` 对照。金融机构本来就只用正常化收益，规则不变。快照缺少折旧摊销时，所有者模型加 `OWNER_BASE_GAP`（只披露，不拒绝）。`baseKind` 为 `normalized`；不再把现金当作官方基数，维萨因此是 `NO_EPS` 加 `NO_GROWTH`，不编造每股收益。现金 50% 否决保留，覆盖从上一版未发布 v3（`71c1fd6`，有值 461 / 拒绝 39）降到 391 / 109，其中 `CASH_UNRECONCILED` 24→82，含腾讯、李宁、英伟达。这是门禁被同一规则打到，不是验收失误。已提交年报的折旧摊销与股份支付每股字段覆盖仍为 0，本批未做带日期的全量上游刷新。

## D61 · 撤销双窗取 min 与机械终值 0，改为居中单窗口（main，未升版本号）

2026-11-23。撤销 D57 的官方增速规则：不再取 min(十年, 五年)，五年单独窗口不再另设 10% 硬上限（仍标 `SHORT_HISTORY`，并以更宽的增速包络表达不确定性），负历史不再把终值机械置 0。点估计采用单一干净长窗口（优先十年），承保上限仍为 15%。长窗口为负，或十年与五年相差 ≥8 个百分点 / 符号相反时标 `REGIME_UNCERTAIN`，区间须覆盖五年情景；点估计仍用长窗口（负长窗口则起点 0%），终值淡出到默认 4%。体制不确定且最近一期每股收益不为正时以新拒绝码 `UNSTABLE_BASE_REGIME` 拒绝；佳品零件最近一期为正，仍发布并标 `REGIME_UNCERTAIN`。旧码 `NEGATIVE_HISTORY_ZEROED` 保留定义、新发布不再发出。这与研究分支把默认终值改成 0%、并用长债原值作折现不是同一口径，不得并入。

## D62 · 折现跟随报告币种，不为企业定制参数（main，未升版本号）

2026-11-23。要求回报仍是全市场同一条公式 `max(10%, ceil(十年期)+6)`，缺失回退 10% 并标 `RATE_FALLBACK`，港币代理美元，人民币不用美债。利率键从报价/现金流币种改为企业报告币种：显式 ISO `reporting_currency` 优先，A 股市场默认人民币，美国上市默认美元，否则回退报价币种。东方财富港股 `report_currency` 标志不可靠（现网一律写成 HKD），feed 的 `fundamentals_currency` 是标准化后的人民币而不是报告币种，二者都不采用。不为单只股票或某一企业定制 WACC、beta 或折现参数，也不用 A/H 配对名单给部分 H 股捏造人民币报告币种。A/H 折现相同，只应发生在输入（报告币种、报表）相同的时候；折算后估值相等不是契约。现行工件已对齐组显示约 −1 个百分点的 `RATE_CURRENCY`（人民币受 10% 下限约束、港币经美元十年期代理后为 11%），是因为已提交港股快照没有经核验的报告币种、回退报价港币；这是须在带日期的数据源补齐后才能消失的缺口。

## D63 · 估值区间改为折现与增速情景包络（main，未升版本号）

2026-11-23。区间不再只扰动折现率 ±2 个百分点。`valueBand()` / `residualIncomeBand()` 叠加增速情景包络（当时低端包含 0% 与较低的五年窗；五年短历史的高端可到 15%；无窗口不凭空发明 15%；体制不确定时低端再纳入终值 0 的情景）。头条 `mid` 是官方居中点估计，不是不对称包络的算术中点。产品文案仍是「ValueProbe 公允价」加免责，不改称内在价值。政策版本仍为未发布的 v3，当时政策哈希 `db7c6fe0f2e55c6e123b388f475f259c9b80987a60b2e4a1e73bbf424ff056c4`，不升 v4。该包络随后由 D64 收窄。细节与代表值见 [RELEASE_V3.md](RELEASE_V3.md)。

## D64 · 区间低值只用已披露更差窗口，体制标记改为符号相反（main，未升版本号）

2026-11-23。修正 D61/D63 实现里三处二阶影响。低值不再对稳健正增长一律纳入 0% 增速，只用已披露的更差窗口（通常是较低的五年窗）再叠加折现 +2 个百分点；仅当官方起点已是 0%、历史为负，或窗口符号相反导致体制不确定时，低值才以 0% 增速为更差窗口，并仅在体制不确定时并进终值 0。五年窗为正且作为官方窗时，高端仍可向 15% 加宽；仅五年窗且历史为负、起点已归零时，高端只移折现 −2 个百分点，不把增速发明为 15%。十年窗负历史（佳品零件）保持原逻辑。窗口冲突以符号相反为主：同向差距（含 ≥8 个百分点）只把另一窗纳入包络，不标 `REGIME_UNCERTAIN`，不并进终值 0，不升级为 `UNSTABLE_BASE_REGIME`。负窗口仍标体制不确定。`REGIME_GAP_PP` 仅保留为加宽参考。`describeBaseKind` 优先识别正常化收益，不再因盈利恰好接近现金就误标 `midpoint`。现金 50% 否决、M≈D、单一长窗、取消 10% 短帽、报告币种通用折现公式均未改。政策哈希 `dd3549a33d394570d02cac748826242a50ac8ed934af833655f0c82fce7c7a9d`，工件文件 SHA-256 `c24981a1bdb8cee67e72a6bfbe27caf593fdc5154618611163656cd230871f60`。覆盖变为有值 392 / 拒绝 108，`CASH_UNRECONCILED` 仍为 82，`UNSTABLE_BASE_REGIME` 6→5，`REGIME_UNCERTAIN` 196→111。Fiserv（`NASDAQ:FISV`）因此首次有值。不升 v4。细节见 [RELEASE_V3.md](RELEASE_V3.md)。

### D65 v4 实验发布层：留存与对称现金、可比性分级与点估限制（main，已按所有者例外上线）

2026-12-05。v3 把发布值压在一个基数上，TTM EPS 尖峰、单条盈利路径和“任何有值数字都能当点值”的缺口仍在。v4 不改 v3 的折现公式，只在其上叠一层留存扣减、现金对称混合、双模型区间和证据分级；2026-12-12 按独立审计补上留存成本、下行现金和零增速不自动恢复，并加入增量回报、趋势、久期与币种终值。`POLICY_VALUE` 的实现和哈希都冻结为内层基线，v4 拒绝集合与 v3 完全相同，避免口径升级顺手复活旧拒绝。独立复核结论是完整替换 NO-GO、准备度 2.1/5；2026-12-07 按所有者批准的单提交例外上线，后续晋级仍需补齐验证。

- 留存：仅非金融有值；留存率优先取报告派息，没有时用 `clamp(1 − 增速/ROE, 0.1, 1)`，缺 ROE 时用 `clamp(现金/盈利, 0.1, 1)`，都没有按 1。留存盈利 = 盈利侧基数 × 留存率。0.1 下限是外源融资简写（`shortcut:` 增速高于 ROE 时仍假设 10% 留存，接入增发数据后再细化）。
- 现金：最近三财年每股 FCF 连续为正、最新 EPS 日期等于第三现金日期才取中位数；相对留存盈利上下 10% 以外都用 2/3 差额对称混合，以内或没有现金时保留留存盈利。现金低于留存盈利 25% 时降为 scenario。
- 分级：值/价 <0.1 为 `non-comparable`；缺现金、路由不足、双模型差 >50%、现金低于留存盈利 25%、极小价基任一项为 `scenario`；否则 `comparable`。现金低于留存盈利 10% 以上时基数标签为 `earnings-cash-divergence`。只有 `comparable` 可标点估并参与对比最佳，`scenario` / `non-comparable` 显示“情景值/不可点估”。
- 区间：四组折现/增速情景在留存基数与现金基数路径上的有效极值，再与 v3 区间取并，`mid` 等于公开值并落在区间内。诊断值和双模型差距都改按现金路径，现金低于盈利时差距能看到下行。差距 >50% 标 `MODEL_DISAGREEMENT`，现金差绝对值 ≥25% 标 `CASH_DIVERGENCE`；新增 `CASH_UNAVAILABLE`、`ROUTE_UNVERIFIED`、`TINY_PRICED_BASE`、`PAYOUT_DERIVED`、`REINVESTMENT_QUALITY` 披露。
- 终值：起点增速已是 0% 且体制不确定时，终值改为 0%，不自动恢复；其余按报告币种取人民币 3%、美元/港币及其他 4%。缺少 `reporting_currency` 时用 `fundamentals_currency` 的 ISO 代码，港股快照因此恢复人民币，A/H 折现差归零。
- 趋势与久期：最近五个正当财年的每股盈利取对数线性拟合，至少四期，且斜率与五年窗口同向、绝对值 ≥1% 时，官方基数向拟合末值移动一半并标 `BASE_TREND_ADJUSTED`；数据不足或方向不一致不动（`shortcut:` 单条 OLS 斜率，接入多年份盈利质量证据后再细化）。金融机构连续 `ROE > 要求回报` 的财年（最多十年）延长剩余收益淡出，最多加五年并标 `EXCESS_ROE_EXTENDED`；低于回报的银行仍按十年。两者都不降低可比性。
- 增量回报：非金融记录用最近最多五个财年的新增每股盈利 / 新增每股账面值衡量新资本回报（至少四期，新增账面 ≥ 首期 5%，新增盈利 > 0，结果 2–100，否则空）；低于要求回报时留存率改用 `clamp(1 − 增速/增量回报, 0.1, 1)` 并标 `REINVESTMENT_QUALITY`（`shortcut:` 只有短期账面对照，BYD 的 2025 年单位断点会让增量回报失真，接多年份投入资本后再细化）。留存照样不改变可比性，高于要求的回报仍用水平 ROE。
- 折现：v4 发表值不用 `ceil`，按 `clamp(收益率 + 6, 10, 30)` 保留四位小数，消除 4.99% / 5.01% 跳档；v3 内层仍向上取整。缺失利率回退 10 个百分点。
- 覆盖：907 有值 / 212 拒绝，拒绝码与 v3 大致一致（CASH_UNRECONCILED 46→45、BASE_QUALITY_INSUFFICIENT 13→14）。有值中 comparable 610、scenario 248、non-comparable 49；297 条不可点估（该行写于 2026-12-13 修复前，数字为修复后）。PAYOUT_DERIVED 537、BASE_TREND_ADJUSTED 598、EXCESS_ROE_EXTENDED 56、REINVESTMENT_QUALITY 52，现金可核对 648 条。政策哈希 `d2ea9e6046eaae291c1823db9d0890dfa2a1367c09ea3e6d79116346d2f795ed`；工件行写于 2026-12-13 修复前，SHA-256 `7e9fa3a9…` 与各计数已有变动，v4 工件同批重建，v3 工件重建为 `1244cdba…`。A/H 9 组折现差归零；BYD 因两侧现金证据不对称扩至 −75.11%，限期复核上限改为 80%、窗口到 2027-03-13。
- 位置：`src/lib/{policy,valuationV4,reasons}.js`、`src/components/DcfCalculator.vue`、`src/components/dcf/DcfResultBar.vue`、`src/store/policy.js`、`src/pages/ComparePage.vue`、`src/views/watchlistView.js`、`src/i18n/*`、`scripts/lib/policy-artifact.mjs`、`scripts/verify-data.mjs`、`public/data/intrinsic/v4.json`、`docs/{POLICY,CALCULATION,RELEASE_V4,APPROVAL_V4}.md`。
- 测试：单测 84 文件 / 855 条通过，覆盖留存、增量回报与对称混合、映射、拒绝原样透传、可比性排除、哈希与代表值；`npm run verify` 全链路通过（lint、单测、真实公司、`verify:data`、Pages 静态 smoke 30 项）；生产构建本地跑通，上传门禁 Playwright 7/7 通过；`research:check` 仍回放 v1 冻结内核。此前 `spawn EPERM` 是本机瞬时故障，已复测。
- 协议：验证报告 `status=blocked`，安全边际 10 项检查只过 2 项；候选仅 2 条信号、2 条可判定，低于修订后的 7 条，未解决比例 1/3、拒答率 27.78%、覆盖率 −25pp、配对 17 也超限。`minimumResolvedSignals` 从 20 降到 7 是按基线 v3 的 7 条解下调的，现金代价仍未补足。阻断项为独立批准、主检验未过和样本不足，十年检验按样本量标 underpowered。诊断预注册的 `protocolAmendment` 仍在 `freezeIntegrity` 原始副本比对范围内，本轮把该字段移回 `protocolHash` 之前以保持既有 JSON 比对通过，规则未变。决策日市场输入证据重取后封存面板哈希变化（`76b033a9…`），协议、预算、预注册和原始副本的哈希引用一起重钉，成员与规则未动。
- 独立发布样本：锁定名单在读取结果前封存后，用 2015-12-31 前申报的首报年度事实评十年现金结果。211 条锁定成员中 176 家有可用事实、141 家有入场价、40 家通过十年连续与股数/现金同申报要求。同一评分器上 v3 出值 121、直接比价 100、信号 35、可判定 12；候选出值相同，但直接比价仅 30（scenario 为主）、信号 8、可判定 2，配对 11 低于阈值 20。11 项检查只过经济优势（+8.33pp）和出值覆盖（0pp），比较覆盖 −39.77pp、拒答率 31.25%、未解决比例 75%、样本量、超限回归未过，`passed=false`、`powered=false`。方向与协议诊断面板一致：候选值更保守、可比覆盖下降是主因。样本评分不改变验证报告的 `blocked` 状态；结果连同评分、面板 SHA-256 和降级主因直方图记在验证报告的 `releaseSample` 字段（现金不可核对 61 条、路由未核 33 条、价基极小 8 条）。工件 `scripts/research/v4-release-outcome-panel-2015.json`、`public/research/v4-release-sample-outcome-score.json`，用 `npx vite-node --script scripts/research/v4-release-outcome-panel.mjs --check` 复算。十年事实按快照 gzip 分片提交（单文件超 V8 字符串上限），拆股由封面股数跳变推断（`shortcut:` 只在 3:2/2:1 等附近且两侧稳定时接受，不取确切拆股日）。
2026-12-13 研究修复（同一分支，已随普通部署上线）。修的是输入而不是阈值：研究面板缺 `dei` 普通股时回退同日普通股/8-K 股数或由盈利与 EPS 派生，资本开支补同义标签与绝对值口径，1–2 月结束的 52/53 周财年按上一财年归属，盈利/现金期末差与现金正负混合按中位数处理，候选评分改走生产 `publishedValue()` 并让面板最多提供五年年度输入（只有诊断基数才用五年中位数之和），发行方现金新鲜度接受经营利润代理。`policyDiscount` 与信号公式未动，政策哈希仍 `aa7cde54…`，v4 工件重建为 `9024a0cd…`；v3 政策哈希未动，工件因共享事实提取修复同批重建为 `1244cdba…`。
- 门禁口径三处调整并写进协议：子群最小样本 5→2（每行业 12 家，5 条信号在价值压力样本凑不满）、比较覆盖容差由固定 5 个百分点改为“基线条数减 5”、bootstrap 有效重采样达 90% 即返回区间（此前少数缺失重采样让配对项整体判空）。协议、预注册、预算和面板哈希全部重钉：protocol `62ad8f18…`、finalHoldout `b3d26acd…`、diagnostic `ee0dd63b…`、原始预注册副本 `86b9924b…`、预注册 `355f2ace…`。
- 十年结果：36 家面板中候选 35 出值、28 可比、9 信号、7 可判定、24 配对；10 项检查全过（未解决 22.22%、经济优势 +6.35pp、覆盖差 0、区间回归 −1.41%）。复核修正后 `independentApproval=false`，报告 `status=blocked`、阻断项 `V4_RESEARCH_ENGINEERING_GATE_FAILED`。`minimumResolvedSignals` 的 7 未下调。正常重放 10 项全过；`--current-inputs` 重放仅配对下界 −0.0952 失败。Pages 的 `--require-ready` 预期失败（独立复核未完成）；所有者可通过精确 SHA 例外通道部署指定提交。
- 独立发布样本（第二个批次）仍失败：211 锁定成员中 194 家有事实、154 家有价格、50 家合格；候选可比 64 对 v3 105（少 41，容差 6）、信号 18 对 38、可判定 8 对 16、拒答 34.02%、未解决 55.56%，仅 Financials 达到最小样本但回归超限（−0.333）、Manufacturing 未达最小样本且回归超限（−0.8），`passed=false`。完整替换仍 NO-GO。工件面板 `8fd7e21…`、评分 `1e1a87a…`。
- 验证报告 `636c865d…`；单测通过，`npm run verify`、`research:check`、`verify:data --check-lineage` 通过；`--require-ready` 预期失败（独立复核未完成）。`independentApproval=false`：所有者工程见证 ≠ 独立复核。GO 前必须由未参与 v4 实现的非实现者完成独立复核。
- 回滚：`POLICY_VERSION` 指回 `v3`、恢复 v3 哈希与校验，重新生成 v3 工件与批次；不改动 v3 字节和冻结内核。

- 2026-12-20 生产比价资格修复（已提交 `d5b2f58`，当时尚未推送/部署）：新增 `src/lib/comparisonEligibility.js` 共享判定，生产信号改为 V4.4 可比双边际（两臂均可比、同价同报价日同币种、两臂≥10%，不回退 v3）；旧 138 条 V4.3 清单、V3 回退 220 条、前瞻台账/状态与发布 manifest 在 `scripts/research/baseline-2026-12-20/` 冻结并可逐字节复演。旧筛选 138 中 86 条被移除（unit_unverified 59、点估计未允许/情景 24、historical 3 计入对应主因），新增 0，当时生产信号 52 条；907 条默认估值、政策哈希 `d4373998216b…` 与 v4 工件 `31a0d629…` 当时未变（其后另有刷新）。详见 [V4_COMPARISON_ELIGIBILITY_ROUND1_2026-12-20.md](V4_COMPARISON_ELIGIBILITY_ROUND1_2026-12-20.md)。

- 2026-12-20 SPY 2013Q1 历史证券身份独立审计（当时为工作区候选，之后已提交）：149 条交收匹配报价中 144 条为普通股、5 条为错误证券（CCZ 债券、BNY 市政基金、PFH CABCO、SLMBP 优先股、BKR Michael Baker）；已完成 500 行去向（144 已核验 + 5 错误 + 106 无报价 + 245 发行人未定）与 10 个同模式组扫描。2013-06-03 原始交收 ZIP 缺失且重下 403；随后用哈希核验的未复权 WIKI 归档恢复 2013-05-31 同日收盘价（CMCSA 40.165、BK 30.06、PRU 68.97、SLM 23.74、BHI 45.48）并做暂定修正重放：主检验 46 可判定/30 信号、差 +8.5507pp、单侧下界 +0.5997pp 不变，九项门禁全过、决定仍 shadow；supported 机会 5→4（BNY→BK continuation-dependent）、遗漏率 0.60→0.50、v3 估计 124→125、v4.3 信号 32→31、拒答 16.78%→16.11%、未解决 6.25%→3.23%。WIKI 为同日替代源（144 条已核验行中 133 条与交收价差 ≤$0.005、9 条差 $0.01–0.17、2 条缺），settlement 原件对照仍待补；原协议、评分、决定与 GO 证据未改写。详见 [V4_IDENTITY_ERRATA_2013Q1_2026-12-20.md](V4_IDENTITY_ERRATA_2013Q1_2026-12-20.md)。

### D66 · 2026-12-21 快照刷新、安全降级与文案防过满

2026-12-21，按用户当次授权刷新全部 1119 个快照并复核前端文案/文档。快照 generatedAt、当前 v3 比较臂、V4.4 信号与 manifest 同批更新；`publish.status=partial` 明示 22 只保留上一版基本面，未称全部公司更新成功。覆盖 valued 907→901、拒绝 212→218，生产信号 52→26；规则与阈值未变。特别是已估值中 `unit_unverified` 415→773：多数美股参考报价改由不含 marketCap 的回退源取得，无法确认拆股/每股基数时设 `share_basis_unverified`，政策发 `SHARE_BASIS_UNVERIFIED` 并撤下可比边际（值仍展示）。这是应披露的安全降级，不应用放宽单位门来追回信号数量。EDGAR 回退报表从渲染标题的 XBRL 单位读 EPS/现金流币种，避免把能证明 USD 的申报误判为单位缺失。详见 [V4_REFRESH_RELEASE_REVIEW_2026-12-21.md](V4_REFRESH_RELEASE_REVIEW_2026-12-21.md)。

文案修正：现金比较条件是连续三年有非空 FCF 观察且其中位数为正，不是三年都为正；英文混合基数不再叫 EPS；终值默认按报告币种（CNY 3%、USD/HKD 4%），体制不确定且起始 0% 时 v4 为 0%；信号证据补五条 2013Q1 身份错配的暂定修正下界 +0.5997pp，并保留预注册 +0.0060 的历史结论与待办；图表定义按来源 `cashflow_basis` 区分，不再一概称扣非或自由现金流。首屏新增证券身份/报价日期/原币、价格隐含要求、更严假设及对默认的试算差值，恢复入口保留；小屏信号改可展开证券卡。自动 UI 验收按新数据重拍并记录在 [V4_UI_ACCEPTANCE_2026-12-20.md](V4_UI_ACCEPTANCE_2026-12-20.md)，仍不等于已完成未读代码者三分钟试用。

完整覆盖、代表值和已知缺口见 [RELEASE_V4.md](RELEASE_V4.md)。这不是投资建议。


### D67 · 2026-12-21 V4.4 股本科比证据修复

同日后续：Tencent kline 的 `qt[45]` 总市值（1e8 USD）经同日价格/股数守卫后可用于美股；再用 SEC `dei:EntityCommonStockSharesOutstanding` 最新封面股数与年度加权平均互相校验。`publish` batch `6778f4bb…`（partial，blocked=[]）替代 `4fcb68a0…`：valued 901→887、refused 218→232、V4.4 signals 26→85，valued `unit_unverified` 773→9，`SHARE_BASIS_UNVERIFIED` 983→57，UNIT_UNRECONCILED refused 10→44，partial 22→62。规则阈值 10% 未改；41 条仍 fail-closed 为 share-basis review（原第一轮 82 条中解除41条，无新增）。85 条中 59 条新增、0 条移除；2 条（GIS/WMS）是相对旧138名单新增。报价日 101 条刷新到 2026-12-21，故不能把 84→85 全归因于证据修复。详见 [V4_V44_BASIS_EVIDENCE_ROUND2_2026-12-21.md](V4_V44_BASIS_EVIDENCE_ROUND2_2026-12-21.md)。

### D68 · 2026-12-22 信号页披露 V4.4 预注册确认未通过

V4.4 的预注册 SPY 2011-09-30 一次性检验未获确认，随后暂停。此前暂停页仍把 85 条保留项称作“上一批合格参考”，证据段也仍停留在更早的 2013 年边际通过说明。现在中英文页面都写明：主指标单侧 95% 下界为 −8.47pp，漏选支持样本的回归为 +37.5pp（超过 5pp 上限），因此按规则保留 v3 并暂停；85 条是旧 V4.4 结果，不是已验证的当前信号。旧 V4.3 清单和 220 条 v3 回退快照仍只作冻结历史研究。规则、工件、阈值、暂停状态均未改变。

- 位置：`src/i18n/en-US.json`、`src/i18n/zh-Hans.json`、`README.md`；完整证据见 [V4_V44_SPY2011_ONE_SHOT_RESULT_2026-12-22.md](V4_V44_SPY2011_ONE_SHOT_RESULT_2026-12-22.md)。
- 测试：`tests/unit/copy-policy.test.js` 将页面引用的三个数字对回 `v4-option3-spy-2011q3-score.json`；`tests/e2e/signals.spec.js` 验证暂停页和参考表的真实文案。

### D69 · 2026-12-22 EDGAR 股数量纲修复并定向刷新 WMG/NTNX

EDGAR 有些公司的年度加权平均股数全部按百万或千股申报；旧归一化器只在序列内部已有全量级值时才能推断比例，找不到参照就把 1055 或 233247 当成真实股数，导致每股 FCF、收入、账面值放大 10^3–10^6 倍。现在把同一 companyfacts 中其他全量级股数（发行股、流通股、DEI 封面股数）作为量纲锚点，必须落在某个全量级值 ±50% 内才换算。

- 影响：`NASDAQ:NTNX` 从拒绝变为有值（32.94），比较状态仍 `unit_unverified`；`NASDAQ:WMG` 仍拒绝但由 `UNIT_UNRECONCILED` 变为 `NO_EPS,NO_GROWTH`，其 FCF/股 716557.5304→0.7166、每股账面 −4035547.2404→−4.0355。v4 覆盖 887→888 有值、232→231 拒绝；`UNIT_UNRECONCILED` 44→43，`SHARE_BASIS_UNVERIFIED` 57→58，`SPLIT_UNVERIFIED` 62→61。两快照的 `as_of` 更新为 2026-12-22，其余快照未动。
- 发布：`publish.status=verified-unchanged`、`mode=fundamentals`、`scope=targeted`，`generatedAt=2026-12-22`，`batch=d9eddd49…`，`previousBatch=33d2ab64…`，`publish.partial=[]`（上一批的 62 条属于上次 all 刷新；本条只记本次定向动作）。v4 工件 `accc9f60…`，manifest `2a7908f2…`。
- 信号：规则阈值未改，当前仍 paused / 0 当前 / 85 保留；保留行逐行不变，但 `generatedAt` 和来源哈希导致 `lastQualified.sha256` 变为 `f2ea35a5…ff8f`、`signals.json` sha 变为 `4aab8e96…6b81`。
- 研究链：共享归一化器变化也会改变 SPY 2011 重放的 LUV/HOG 值。原预注册 entry/score 保持不动，另存 `*-unit-correction.json`；候选集 26、primary 与决策 `retain-v3` 均不变，仅 v3 estimates 192→193（YUM 恢复估值）、refusal 17.60%→17.17%。完整说明和证据见 [V4_V44_SPY2011_ONE_SHOT_RESULT_2026-12-22.md](V4_V44_SPY2011_ONE_SHOT_RESULT_2026-12-22.md)。
- 位置：`src/data/providers/edgar-xbrl.js`、两个刷新快照、`public/data/{intrinsic/v4.json,intrinsic/v3-current.json,manifest.json,publish.json,signals.json}`、`scripts/research/v4-v44-unit-refresh-2026-12-22.json`。
- 测试：全量单测覆盖新增的年报股数全量为百万/千股与 DEI cover 回退两种夹具；`tests/unit/v44-spy2011-one-shot.test.js` 锁定 corrected 重放不改变预注册候选和结论；`tests/unit/signal-policy.test.js` 更新为刷新后的 888 条有值及新排除计数。

### D70 · 2026-12-22 余下 26 个股数量纲候选的 22 只全模式复核

首轮 WMG/NTNX 修复后仍有 26 个快照带极端每股数量级。对其做全量行情+基本面刷新时，纯基本面模式会因为没有 `marketCap` 而把 NVR 等变成 `SHARE_BASIS_UNVERIFIED`（并可能错误掉出 85 参考表），因此最终使用同时取到报价与市值的 full mode。22 个成功刷新并通过 share-basis 核验，4 个（FOXA、TEM、PKX、WF）share-basis 失败保持原样。

- 结果：`publish.status=ok`、`mode=all`、`scope=targeted`、batch `8b3f1d7b…`、previousBatch `d9eddd49…`；v4 有值/拒绝仍 888/231，22 个 entry 的 status/value 与 warning 计数均未变，`value` 不变未改任何投资结论；信号仍 paused / 0 当前 / 85 保留。`NYSE:NVR` 的报价从 4857.2/2026-12-18 更新为 4834.72/2026-12-21，v4 value 8181.48 不变，margin 40.63%→40.91%；故 `signals.json` 和 lastQualified sha 更新。
- 仍待办：启发式扫描尚有 9 个 flagged：AMRX、FOXA、TEM、CHWY、IX、LOAR、NVR、PKX、WF。NVR 的 500+/3000+ 每股值是合法的（高价低股本），其余 8 个需继续逐个判断，不能直接当作已修复。
- 位置：22 个刷新快照、`public/data/{catalog.json,intrinsic/v4.json,intrinsic/v3-current.json,manifest.json,publish.json,signals.json}`、`scripts/research/v4-v44-unit-refresh-sweep-2026-12-22.json`；9 个剩余 flagged 的逐项状态与最近三年字段见 [V4_V44_UNIT_RESIDUAL_TRIAGE_2026-12-22.md](V4_V44_UNIT_RESIDUAL_TRIAGE_2026-12-22.md)。
- 测试：全量单测与 data gate 通过；`tests/unit/v44-spy2011-one-shot.test.js` 现固定到 sweep 记录的最终 sha。
### D71 · 2026-12-22 拒绝语义修正：37 个 NO_EPS 改为 NON_POSITIVE_BASE

`NO_EPS` 旧分支实际同时承载了“没有年度 EPS”和“有年度 EPS 但近因加权后的正常化基数为零/负数”两件事。2026-12-22 的 231 个 refused 中，48 个 `NO_EPS` 里只有 11 个真正没有任何年度 EPS；37 个有 EPS 且有正年，但加权基数为负。新增 `NON_POSITIVE_BASE`，其文案说明“有年度 EPS，但正常化盈利基数不为正”；`NO_EPS` 文案收窄为“没有可用的年度每股收益数据”，`NON_POSITIVE_EPS` 文案明确还需要没有干净正年。估值阈值、模型、价格、区间和 warning 均未改。

- 结果：仍 888 valued / 231 refused；37 条仅有拒绝原因变化（`NO_EPS` → `NON_POSITIVE_BASE`），value/band/margin 无变化；原因计数变为 `NO_EPS 11`、`NON_POSITIVE_EPS 68`、`NON_POSITIVE_BASE 37`、`NO_GROWTH 125`、`CASH_UNRECONCILED 45`、`UNIT_UNRECONCILED 43`、`UNSTABLE_BASE_REGIME 13`、`BASE_QUALITY_INSUFFICIENT 11`、`INDUSTRY_MODEL_PENDING 3`。审计证据见 [V4_REFUSAL_FIRST_PRINCIPLES_2026-12-22.md](V4_REFUSAL_FIRST_PRINCIPLES_2026-12-22.md)，可复算账本 `scripts/research/v4-refused-root-cause-2026-12-22.json`。
- 第一性原理审计（只读影子）：231 可排成互斥的 140 无可形成正盈利基数 / 45 现金与盈利估值冲突 / 43 单位未核验 / 3 行业方法待验证；125 个 NO_GROWTH 全部与另一个拒绝并存，单独 0 个。清掉 43 个单位标志的探针最多 15 个会出值，其中 5 个 `pointEstimateAllowed`；另外 7 个缺换算仍会拒绝。盈利/现金冲突 45 个中 40 个现金高于盈利，43 个有同期间 SBC；做 FCF−SBC 的影子探针（只诊断，非发布）16 个变有值（7 个可点估）、27 个仍拒绝、2 个无同期间 SBC 数据；全量 687 个原估值需重算、390 个变动超过 10%，并让 3 个已出值反转拒绝（ISRG、TSLA、DY），故未直接采用。
- 发布：`npm run intrinsic` 后 `publish.status=rebuilt`、`mode=intrinsic`、`scope=all`，batch `d75a8092…`、previousBatch `8b3f1d7b…`，`generatedAt=2026-12-22`，rates 未请求；v3 frozen `v3.json` 未改，当前 v3 comparator 与 v4 同批重建；信号仍 paused / 0 当前 / 85 保留，保留行未变。
- 位置：`src/lib/reasons.js`、`src/lib/valuationBase.js`、`src/i18n/legal-messages.js`、`docs/POLICY.md`、`docs/CALCULATION.md`、`tests/unit/refusal-semantics.test.js`、`tests/unit/unreconciled-units.test.js`、`tests/unit/v4-refused-root-cause.test.js`、公开工件与账本。
- 验证：显式拒绝语义单测通过；根因账本 `--check` 通过；其余全量门禁见 `progress.md` 本轮记录。

### D72 · 2026-12-22 年度 EPS 有证据恢复：888→898 valued

承接 D71 后的 P1：不调估值阈值，只恢复 SEC 已申报的年度 EPS。`src/data/providers/edgar-xbrl.js` 增加持续经营 EBIT/EPS 标签（U.S. `IncomeLossFromContinuingOperationsPer…Share`、IFRS `…FromContinuingOperations`）的受控后备，仅在标准 EPS 系列缺失或更旧且没有更新 10-Q trailing 时采用。`scripts/lib/sec-filing-fallback.mjs` 修复普通发行人 common-stock 标题后 EPS 行被误判为 unknown member、接受 Statements of Operations 与裸 Basic/Diluted 行；新增 `mergeFilingEps` 将已申报 EPS 按财年合并，保留原有净利/营业利润/质量/现金数据。`scripts/snapshot.mjs` 只在 companyfacts 无任何年度 EPS 时调用 10-K 报表后备。

- 结果：888→**898 valued**，231→**221 refused**；NO_EPS 11→3，NON_POSITIVE_EPS 68→67，NO_GROWTH 125→116，CASH_UNRECONCILED 45→44，UNIT_UNRECONCILED 43 不变。原 11 个 NO_EPS 恢复 8 个（ABNB、HSY、KKR、MGY、PJT、RYAN、TS、UHAL）；其中 6 个变 valued，RYAN/PJT 进入 CASH_UNRECONCILED；剩 WMG、BEPC、MPLX。10 个新 valued：ABNB、HAL、HSY、HXL、KKR、MGY、OSK、STAG、TS、UHAL；`pointEstimateAllowed` 638→644（新增 HAL、HSY、HXL、OSK、STAG；FCX scenario→comparable）。8 个原 valued 值变化：CHDN 69.7→66、EXC 23.18→32.01、MNST 22.53→14.79、REG 4.27→3.99、VRSN 136.53→179.4、FCX 8.83→12.15、KIM 4.27→6.33、WPC 11.52→21.55。
- 跳过：ORKA（latest filing is older than the saved filing）、EDU（share basis needs verification）；WMG 可读出 Class A EPS，但 share-basis 0.49 倍核验失败，未安装。25 个快照/条目被更新（20 个持续经营 EPS 后备、5 个 10-K 报表后备；其他 1094 个未重估）；PJT 单独最后补入。信号仍 paused、0 当前 / 85 保留（行内容不变，summary valued/v3Positive 898/224，哈希更新）。
- 发布：`publish.status=ok`、`mode=all`、`scope=targeted`、batch `6a307cda…`、previousBatch `d75a8092…`；v4 sha `dac0d421…`；当前 v3 comparator 同批重建。根因账本同步至 898/221；流水见 [V4_EPS_RECOVERY_ROUND1_2026-12-22.md](V4_EPS_RECOVERY_ROUND1_2026-12-22.md) 和 `scripts/research/v4-v44-eps-recovery-2026-12-22.json`。
- 未安装的规则：SBC-adjusted owner-cash 影子方案未切换；任何阈值/信号规则未改。下一步是剩余 3 个 EPS（WMG share basis、BEPC 20-F、MPLX MLP）及 43 个 unit 未核验。

### D73 · 2026-12-22 UNIT_UNRECONCILED 43 条只读核验

对当前 43 条 unit refused 用现有缓存重跑 staging（rates=keep，不改 live）：40 条仍为 share-basis verification failure（annual weighted average 26、latest DEI cover 14；ratio <0.8 为10、>1.25为30）；7 条为每股/报价币种不同（TCOM、AMX、BCH、IX、PKX、SBS、WF），其中 TCOM/AMX/IX 的股数基准已通过、仅缺显式汇率，BCH/PKX/SBS/WF 同时有股数问题。清 unit 标志的反事实上限仍是 15 条会 valued（其中5条 point），21条仍因其它原因拒绝，7条因unit仍拒绝；没有清任何标志、没有安装任何 staged 数据、没有改阈值。审计见 [V4_UNIT_REFUSAL_AUDIT_2026-12-22.md](V4_UNIT_REFUSAL_AUDIT_2026-12-22.md) 与 `scripts/research/v4-unit-refusal-audit-2026-12-22.json`。

### D74 · 2026-12-22 专业完成度：日期、口径、图表货币与移动/英文细节

复审对照 Morningstar/CFA/Damodaran 的估值呈现标准（数字、区间与敏感性必须同源；不确定性不能假装没有；日期/币种/来源要一致）。本轮未改阈值。
- Signals 暂停文案里的硬编码 2026-12-21 改为 `{date}`，由 `lastQualified.generatedAt` 填充；外部可见日期和页头工件日一致。
- LOAR 的 2023 `eps_without_nri=-22620.18` 是 IPO 前 common-unit 的净亏损/单位，不是普通股 EPS：将 2023 的 EPS 与 history 点移出普通股序列，normalized base 0.24→0.495、值 3.03→6.26，仍 non-comparable，新增 BASE_HISTORY_SHORT；不是量纲缩放。
- 显示货币切到 USD 后，ProfitBridge/年度EPS-Cash 的标签、数值、轴刻度、表格和 aria-label 全部经 `useMoney` 折算并带 ≈，同时显示一次折算说明。`chart_col_value` 中文从“原币每股”改“每股价值”。
- 手机 Signals 新增 select+方向按钮（field 与桌面相同，sr-only label），320px 无溢出。
- 英文示例名和 404/搜索示例走 i18n；`:`, 逗号、括号改为 locale-aware；品牌首页 aria-label 本地化；手机 currency-select 宽度64→86px。
- 删除未引用的 ECharts 图表链（FinancialChart/LazyFinancialChart/DateSelector/lib/ranges及其测试）并移除 echarts 依赖。
- 证据：[PRODUCT_QUALITY_REVIEW_2026-12-22.md](PRODUCT_QUALITY_REVIEW_2026-12-22.md)、`docs/evidence/v4-quality-2026-12-22/`。测试：新增 e2e 覆盖动态日期/手机排序/USD图表/英文示例与标点/LOAR。

### D75 · 2026-12-22 发布主张门：把实证状态、独立复核和公开声明分开

旧发布门把 `independentApproval=false` 放进 `V4_RESEARCH_ENGINEERING_GATE_FAILED`，使报告在真实独立复核完成前永远 `blocked`，又要求它 `eligible-for-independent-review` 才通过 `--require-ready`；结果正常分支永远失败，只能反复改 `VALUEPROBE_V4_EXCEPTION_SHA` 绕过。它还只检查十年面板和状态字符串，未看 `releaseSample.passed=false`，所以既以偏概全又把手段当目标。现改为：

- 实证报告不再消费独立复核位。`status=eligible-for-independent-review`、`promotion.blockers=[]` 表示实证门禁通过、可以送独立复核；当前十年通过，独立发布样本仍失败，`independentApproval=false` 单列。完整替换的 `go-gate` 仍要求独立复核和发布样本都通过。
- `scripts/lib/release-claim.mjs` 从这些状态推导最强可用主张：实证门禁通过 + 十年通过 + 独立发布样本通过 + 独立复核完成，才是 `validated`；否则是 `research-preview`。页面只声明 `src/lib/publicationClaim.js` 的 `V4_PUBLICATION_CLAIM`，方法页按它显示“研究预览”或“已验证”文案。
- Pages 的 `--check-claim`（旧 `--require-ready` 仍为别名）核对报告契约、政策哈希、复核记录（若声明已完成）和公开主张；当前 `research-preview` 有证据支持，直接通过，不要例外。`VALUEPROBE_V4_EXCEPTION_SHA` 分支已删除；工程不可复现仍由单测、冻结回放、数据血缘、构建和上传前浏览器门硬阻断。
- 位置：`.github/workflows/pages.yml`、`scripts/research/v4-research-validation-lib.mjs`、`scripts/research/v4-published-candidate-replay.mjs`、`scripts/lib/release-claim.mjs`、`src/lib/publicationClaim.js`、`src/pages/MethodPage.vue`、两份 i18n、[RELEASE_CLAIM_GATE.md](RELEASE_CLAIM_GATE.md)。验证：`tests/unit/release-claim.test.js` 与 `tests/unit/v4-research-validation.test.js`。

### D76 · 2026-12-23 v4 恒等式修复：派息随增长淡出、现金只作交叉核对

第一性原理复核发现：旧 v4 只把 `payout = 1 − g / ROE` 算在起点一次，增长淡出到 3–4% 后仍沿用起始派息率（AMZN 到永续仍只派 17.9%，隐含 ROE 从 18.26% 降到 4.9%）；缺口再和三年 FCF 中位数按固定 2/3 混合，港股 invest 口径还被当成资本开支后的现金。已改为 `fundingConsistentOwnerValue()`：逐年 `g_t` 淡出，`E_t=E_{t−1}(1+g_t)`、`payout_t=clamp(1−g_t/fundingRoe,0,1)`，增长、再投资与分配同用一条恒等式；所有者盈利路径是唯一新闻值来源，现金路径只作交叉核对（>50% 对称差→`MODEL_DISAGREEMENT`，低于 25%→scenario）。`cashflow_basis='invest'` 新增 `V4_CASH_BASIS_BROAD` / `CASH_BASIS_BROAD` 并按 scenario，不进入头条。起始增速归零不再把终值归零；终值按报告币种。`ownerModelWeight`、2/3 混合和 `normalized-cash` / `earnings-cash-agreement` / `earnings-cash-divergence` 的 v4 头条标签退役，非金融机构用 `owner-earnings` / `earnings-proxy`。页面试算的 `inputs.eps` 存水平等效基数，与淡出路径的发布值到分一致；新增 `payoutTerminalRatio`。

结果：小米 3.51→16.81、阿里 25.76→66.18、AMZN 56.14→95.46；三者均因现金交叉核对不足变 scenario。全量 898 valued / 221 refused 不变；comparable 644→470、scenario 205→376、non-comparable 49→52，pointEstimateAllowed 644→470。免责声明：更自洽不等于更接近真实；没有新增独立校准证据。重新计分的十年检验为 `status=blocked`（配对 19<20、可判定信号 5<7、经济优势 −2.22pp、遗漏机会回归 33.33pp、比较覆盖 −13），独立发布样本仍 `passed=false`（未解决 41.67%、经济优势 −2.68pp、拒答 34.02%、比较覆盖 −65），当前主张仍为 `research-preview` 且 `--check-claim` 通过。信号保持 paused；lastQualified 85→54，另登记 2026-12-23 的前瞻账本/协议。

- 位置：`src/lib/valuationV4.js`、`src/lib/dcf.js`、`src/lib/policy.js`、`src/lib/reasons.js`、`src/lib/policy-constants.js`、`src/i18n/legal-messages.js`、`src/pages/MethodPage.vue`、数据/研究工件、`tests/unit/{valuation-v4,policy,real-companies,copy-policy,signal-policy,production-signal-consistency,signal-batch,release-claim,v4-refused-root-cause,v44-spy2011-one-shot,v44-forward-shadow}.test.js`；说明：[V4_MODEL_REPAIR_2026-12-23.md](V4_MODEL_REPAIR_2026-12-23.md)。

### D77 · 2026-12-23 独立评审修复：单位、回报率/折现率、时点、共享定价和证据资格

独立评审用合成反例指出 D76 仍有五个会翻转判断的缺陷：单位仅换股票侧，4% 与 4.01% 的利率会换 fundingRoe，派息用当年增长，试算和反推仍用等效基数/旧 DCF，现金代理与现金核对共用同一观测且 scenario 仍有数字边际。本轮先复现，再按批次修：

- `standardizeStock` 一次产出 stock、换算后的 annual 与 units；`inputs.unitBasis` 留下汇率/币种/ADR 拆分元数据，缺换算依据仍拒绝。MSFT 0.5/2/10 倍等价每股单位、汇率与估值不变。
- `fundingRoe` 从连续年份的增量回报证据取 `marginalRoe`，缺证据回退 level 并标 `V4_FUNDING_ROE_LEVEL_ONLY`（scenario）；`fundingRoeScenarios` 列三个回报率情景。r 只折现，不再切换经营路径；TOL 旧 4.9599→4.9699 的 162.12→27.63 跳变及 comparable 翻转消失。
- `fundingConsistentOwnerEarnings` 改年末投资、次年生效：`I_t=(E_{t+1}-E_t)/R`、`D_t=E_t-I_t`（payout 可使用下一年的增长，允许负分配=外部股权；增长>R 标 `V4_GROWTH_EXCEEDS_FUNDING_ROE`）。R=r、g1=9%、E0=10 的终值1/4/8% 都得109，旧函数为102.11/104.52/108.06；零终值可算。
- 发布、试算、敏感性用同一个逐期内核；`inputs.eps` 是实际E0，不再是 `equivalentLevelBase`；新增 `fundingConsistentOwnerBand`、`impliedOwnerGrowth`，反推只在[0,R]扫描并报告 outside/multiple/flat/unconverged。
- 主 `band` 只含本模型四档；cash 与 v3 在 `extendedBand`；`CASH SHORTFALL` <75% 标 `V4_CASH_SHORTFALL`。`quoteComparisonAvailability` 把资格与边际拆开，只有最终可比较才有数值 margin，其余null，差额 `scenarioMarginOfSafety`；现金转换代理标同观测 scenario。
- `v4RateEvidence` 一次返回 yield/premium/floor/cap/fallback 与币种；CNY 报告不再带 USD proxy 4.98，缺 CNY 变 RATE_FALLBACK=10 而非拿USD得10.98；0/负收益仍为观测并标 `DISCOUNT_FLOOR_APPLIED`。
- 趋势/超额ROE/增量回报检查跨缺年、亏损年和重复财年；v4增长上限用自身基数重算（现金的FCF变动不再经v3现金混合影响主值）；v4不再继承v3 `CASH_UNRECONCILED`，44条中25 scenario、16 non-comparable、3 refused。

结果（同批快照）：898/221 → **921 valued / 198 refused**；comparable 470→**165**、scenario 376→**703**、non-comparable 52→**53**、pointEstimateAllowed 470→**165**；受限「scenario」数值 margin 411→0，新 `scenarioMarginOfSafety` 759 条。小米16.81→19.31、阿里66.18→64.80、AMZN95.46→91.86、MSFT311.53→305.68、腾讯299.58→309.53、AAPL148.09→148.40。暂停 reference list 54→35；新增 v3 前瞻账本/协议（224 基线、35候选、189 V3-only），旧 v2 保留。

验证：最终留出十年主检验 `blocked`（配对0/20、可判定正信号0/7、比较覆盖−33）；独立发布样本 `passed=false,powered=false`（194家中v4有值134、非拒绝率30.93%、可比较0、配对0、比较覆盖−105）。公开主张仍 `research-preview`，`--check-claim` 通过。

- 位置：`src/lib/{stockRecord,valuationV4,dcf,policy,comparisonEligibility,reasons,sensitivity,marginStress}.js`、`src/components/DcfCalculator.vue`、`scripts/lib/policy-artifact.mjs`、`docs/CALCULATION.md`、`docs/{POLICY,RELEASE_V4,APPROVAL_V4,INDEPENDENT_REVIEW_PACKAGE}.md`、`scripts/research/v4-option3-v44-forward-shadow-{ledger,protocol}-2026-12-23-v3.json`；说明：[V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md](V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md)。

### D78 · 2026-12-23 独立评审补口：终值回报情景、外部融资现值、residual 反推与字段级新鲜度

补齐 D77 复核发现的未闭环项：

- 新增 `terminalReturnMode` 与 `inputs.terminalReturnScenarios`（maintain / converge-to-cost）；合成例 R20/r10 得 152.78 / 128.55，终值仍以报告币种增速计。
- 新增 `externalEquityFundingPv`、`selfFundedScenario`；`externalFunding` 只在真实负分配时置真（17 条）；22 条因 max(g,终值)>R 的风险警示保留 `V4_GROWTH_EXCEEDS_FUNDING_ROE`，不虚构 PV。
- `impliedResidualGrowth` 改为 [0,ROE] 边界扫描（160 点）+ 残差检查；旧固定现金 `impliedGrowth` 仍与 `presentValue` 自洽。
- `inputs.freshness` 标 `staleFields`（earnings/quote/rates）与相应日期；仍留下 159 条 STALE_DATA、13 条可比较但标注 earnings 过期。
- 方法页文案纠正：主区间不再称并入 v3；派息用下一年的增长；终值不因 regime 归零；旧 D76 阿里终值 4%→3%；补 ADR/拆股等价验收。

验证见 [V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md](V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md) 的第二轮补口；截至补口完成仅本地运行，尚未 push/deploy。

### D79 · 2026-12-23 证据补全基线：非点估 blocker、可补性台账与预注册说明

按已同意方案开始实施：新增只读 `v4-evidence-gap-ledger`（package scripts `research:v4:evidence-gaps` / `:check`）与 `tests/unit/v4-evidence-gap-ledger.test.js`。基线是 valued 921、point 165、non-point 756，其中单 blocker 314（FUNDING_ROE_LEVEL_ONLY 128、CASH_UNAVAILABLE 46、PROXY_PATH 44、ROUTE_UNVERIFIED 37、MODEL_DISAGREEMENT 37、CASH_SHORTFALL 12、CASH_BASIS_BROAD 4、GROWTH_EXCEEDS_FUNDING_ROE 4、TINY_PRICED_BASE 2）；若全部单 blocker 修复后的理论上限479。详情与下一步见 [V4_EVIDENCE_COMPLETION_PLAN_2026-12-23.md](V4_EVIDENCE_COMPLETION_PLAN_2026-12-23.md)。未改任何阈值；旧新样本预注册的 policy hash 仍是 d437…，与当前 bfd… 不同，待候选冻结后再登记，不把旧样本结果拿来调权重。

### D80 · 2026-12-23 证据补全实验一（多窗口增量 ROE）未采纳

尝试以最近10年的每个连续4–6年窗口重算增量ROE、至少2个窗口通过时取均值（新 fundingRoeSource=multi-window-incremental）补 level-only 缺口。旧数据上 valued 921→925、point 165→214（+49），但 final holdout / release sample 的 paired0、resolved0、coverage −33/−105 完全未改善，且 pinned signals 35→39。由于未预注册盲测且未过任何 blocker，实验整体回退至 signed baseline（policyHash bfd058cf…，point165，valued921，retained35）；记录见 [V4_EVIDENCE_COMPLETION_EXPERIMENT_2026-12-23.md](V4_EVIDENCE_COMPLETION_EXPERIMENT_2026-12-23.md)。未改阈值。

### D81 · 2026-12-23 证据源探测：21 个 null 账面字段中 20 个有 SEC 来源

314 条 level-only 中 21 条有 book=null（21个公司，20个为 SEC 来源）、39 条 eps=null、87 条有负账面。BZ 的 2021 `EarningsPerShareDiluted=-2.33`（20-F）可在 SEC companyfacts 取到，但快照 eps 为 null；同公司 StockholdersEquity 2021–2025 连续。作为下一轮回填候选，尚未写回快照；负账面继续不强行补正。

### D82 · 2026-12-23 SEC 缺失年 facts 探测

49 家 SEC 来源候选均 200；在 77 个缺失年字段中 64 个在 SEC companyfacts 有对应年度的 StockholdersEquity 或 EPS 概念，13 个没有。保存了 `scripts/research/v4-sec-null-fact-probe-2026-12-23.json`。仅代表可核对来源，尚未写入任何 snapshot/annual 字段，也未改 policy hash或资格。

### D83 · 2026-12-23 单票快照重拉对 BZ 失败

`npm run snapshot -- NASDAQ:BZ --stage=tmp-snapshot-bz` exit1，报告 `EDGAR: no fundamentals for BZ`；同一时刻直接取 `eps_source` companyfacts 为 200 且有 Equity/EPS 事实。现用快照更新器不能直接补这组字段，需专用回填器；stage 已清理，未改 public 快照/政策哈希。

### D84 · 2026-12-23 BZ 补齐 verified reporting units；snapshot 重拉成功但年度 null 未填

`verified-earnings.mjs` 的 NASDAQ:BZ 原只有 ordinarySharesPerAdr=2，无 units；reportingCurrencyFromFacts 返回 currency null/conflict true，单票 snapshot 报 EDGAR no fundamentals。补 units USD reporting/per-share 后 staged snapshot exit0、coverage 仍921；annual 2020/2021 eps 与2020 book 仍 null。已回退 stage；未改公开快照或 policyHash。

### D85 · 2026-12-23 49 家 reporting units 覆盖检查无新增年度字段

用各候选已有 reporting_currency/per_share_currency 调 `fundamentalsFromFacts`（49 家、0 错误）对比 annual：gainedSyms=0。说明除 BZ 的读取修复外，null 年字段不能靠 units 解决，需 cliffYears/负账面/期间核对；未改快照或政策。

### D86 · 2026-12-23 缺失期 SEC 候选值（精确月份后仅35/77）

按缺失 date 的月份过滤后，77 个 null 年字段只有35个有同月 SEC 候选值，共284个事实（带单位/accn），42个没有。改正 D82 按年份得到的64/77口径；尚未写回任何快照。见 `scripts/research/v4-sec-missing-candidate-values-2026-12-23.json` 及证据补全计划第七轮。

### D87 · 2026-12-23 EPS cliff 分类：5/48 为 cliff，43 为选择器未取到

新增 `epsCliffEvidence` 只读诊断（edgar-xbrl.js）及合成 30x spike 回归。39 家 null-EPS 候选的48个缺失年度，只有5个在 cliffYears；43个不是 cliff 移除。不能把候选 SEC EPS 直接覆盖 `eps_without_nri`。无 policy/snapshot改动。

### D88 · 2026-12-23 EPS 选择器缺口中有7个同币种备选

48个缺失EPS年度中只有7个存在同币种的另一EPS概念事实（CHRD、EXE、TTMI、DT、FE、FLR、MRK）；不是 cliff，是 annualSelection 只取最佳单序列后漏掉。其余41没有同币种候选。7个中DT等有同filed多值待裁定；尚未合并/回填。

### D89 · 2026-12-23 更正同币种 EPS 候选归因（D88）

7个同币种候选与 cliffYears 复核：TTMI2019、DT2025、FE2022、MRK2023 本来就是 cliff；CHRD2020、EXE2021、FLR2021 非 cliff 但期间41/324/91天，被 completeOnly 的350–378天排除；DT 的10-Q/Q3非FY。没有可用的完整年度同币种候选。模拟填 EXE 8.12 后仍 level-roe-fallback、scenario、point=false，不采纳。

### D90 · 2026-12-23 CASH_UNAVAILABLE 单一 blocker 分类

46条 CASH_UNAVAILABLE single blocker：22条 FCF/OCF/capex 输入缺失（全部有 SEC来源），24条有三年FCF但中位数≤0(真实证据；不补)。下一阶段先处理22条缺输入，24条继续scenario。

### D91 · 2026-12-23 CASH_UNAVAILABLE 22条按已有units重取仍无FCF增益

22条缺OCF/capex输入的CASH_UNAVAILABLE单blocker，用已有reporting/perShare units 调 fundamentalsFromFacts 后0家补出 free_cash_flow_per_share，需继续查 fact concepts/期间/股数。未改快照或阈值。

### D92 · 2026-12-23 CASH_UNAVAILABLE 22家均有OCF事实，11家有capex

22家缺FCF输入的公司全部有SEC companyfacts与FY OCF事实，11家也有FY capex事实（并非全缺）。需按annualConcept/sameFilingCapitalSpending规则判定同期间capex后算FCF；尚未回填。

### D93 · 2026-12-23 FANG capex 缺在未纳入的油气 concept

FANG 的 OCF FY fact 齐全，但 capex null；SEC只有 PaymentsToAcquireOilAndGasProperty / PaymentsToExploreAndDevelopOilAndGasProperties / PaymentsToAcquireOilAndGasEquipment，现有 CAPEX_CONCEPTS 不包含。缺的数据需评估同filing适配，不是无来源；未写snapshot。

### D94 · 2026-12-23 CASH_UNAVAILABLE 精确期候选与概念缺口；更正 median 规则

CASH_UNAVAILABLE 24条为三年FCF中位≤0（并非要求三年全正；`normalizedCash` 只要求median>0）。22条缺输入中，全部有同月 OCF FY fact；11家有同月 capex 候选但只在油气/应计类5个未纳入 CAPEX_CONCEPTS 的概念里（CapitalExpendituresIncurredButNotYetPaid 不能当现金 capex）。保存候选 `v4-sec-cash-candidate-values-2026-12-23.json`；FANG若直接相加仍 median≤0，需按同filing口径。未改规则/未回填。

### D95 · 2026-12-23 首次 FCF 证据回填：RRC/SM，oil-gas fallback修复

修复 sameFilingCapitalSpending 在 other=null 时也使用单独 OIL_AND_GAS_CAPEX 的分支；RRC/SM staged snapshot FCF 恢复并回填 public（RRC 1.6931/1.5411/2.4598；SM 12.2778/-2.7784/17.1913），未带入staged报价刷新。v4 valued921 point165; CASH_UNAVAILABLE 119→117; RRC→CASH_SHORTFALL scenario, SM→MODEL_DISAGREEMENT scenario；无point新增。v4 sha d72cf1c9…, v3-current f4c2f624…; RRC v3 baseline true→false -> forward ledger baseline224→223/clusters216→215/v3-only189→188; 候选35不变。

### D96 · 2026-12-23 22家美国金融公司补SEC SIC行业证据，point 165→187

新增 INDUSTRY_EVIDENCE 22家（source latest 10-K, SIC categories; financial true；SIC6798/KGC/HK金融暂未纳）。v4 point165→187 (+22), scenario703→681, route_warnings42→20, single blocker314→292. 新signals JXN/LNC: lastQualified 35→37 (state paused, rows0), candidates35→37, baseline223/clusters215/v3only186 unchanged from previous. validation overlay hashes update; status remains blocked. 未改阈值。

### D97 · 2026-12-24 REIT/矿业 SIC 证据：point190，valued919，signals39

新增5条 SIC-backed分类（AGNC/NLY mortgage-reit financial:true；BRX/FR equity reit financial:false，因trialOnly导致INDUSTRY_MODEL_PENDING拒绝；KGC SIC1040 mining false）。结果 point187→190、scenario681→676、valued921→919、refused198→200、ROUTE_UNVERIFIED15→10、single blocker292→287。新signals NLY/KGC：retained37→39，candidate39、v3only184。v4 hash54e3…, v3 bea6…, validation ead25…，policyHashbfd不变。未改阈值；trial-only REIT拒绝为已有规则。

### D98 · 2026-12-24 第二份独立评审后的实施方案

在 d499203 上确认新评审的4个P1和1个P2：敏感性调用漏传 ownerEarnings/fundingRoe；17条拒估继承 v3 margin；44条港股 reporting/unitBasis 币种冲突；单位标准化依赖 WeakMap 数组引用；反推未复验外部融资。按 P0→P1→P2 收敛到统一估值上下文、拒绝字段白名单、显式标准化、币种四层、融资约束复验，验收与停止条件见 [V4_PRODUCT_INTEGRATION_REPAIR_PLAN_2026-12-24.md](V4_PRODUCT_INTEGRATION_REPAIR_PLAN_2026-12-24.md)。本轮只是方案，不改模型或阈值。

同日修订方案：补 `ValuationContext` / `PreparedStock` / overrides / 资格分层的契约与 I1–I8 不变量；按 `valuationPath` 给出六种路线分派（有值 919 中 owner 594、residual 80、cash-conversion 154、assumed-payout 91；839 条 `inputs.model=owner` 含 245 条代理，必须用 `reinvestedBase`）；补 W4→W3 依赖、G0–G5 门禁、policyHash 变化与研究证据不再适用的治理规则。仍未实施。

### D99 · 2026-12-24 产品一致性与数据契约修复实施（本地候选；已被 D100 修订）

> 该候选在独立复核中被否决：详见 D100。此处保留原记录，不授权按它发布。

按修订版方案完成 W1–W5：`ValuationContext`/唯一 runner 接入官方 writer、DcfCalculator、敏感性和压力；refused 改白名单（17→0）；显式 `{stock, annual, units}` 标准化并移除 WeakMap；45 条 HK 报表币种证据写入 snapshot（原 44 条 valued 冲突→0，另含美团）；反推解回代正向 `externalFunding`，新增 funding-required 文案。候选 `policyHash=a745544d…`、`v4.json=a1856e6f…`：valued 919→918、refused 200→201、point 190、正式 margin 187；11 条 value 变化，HKSE:00001 因正确 HKD 口径变成 V4_NO_POSITIVE_VALUE，HKSE:00016 变 non-comparable。数据修正也使重建的 v3-current 有 33 条 value 变化（896 条 valued 不变）；与方案「v3 输出不变」的预设不同，已记入结果报告。signals 仍 paused / rows 0 / retained 39 同名单；研究验证未刷新，旧验证只绑定旧哈希。`npm run verify` 通过，未推送、未部署。完整结果见 [V4_PRODUCT_INTEGRATION_REPAIR_RESULT_2026-12-24.md](V4_PRODUCT_INTEGRATION_REPAIR_RESULT_2026-12-24.md)。

### D100 · 2026-12-24 独立复核发现问题的修复（最终本地候选）

撤销 D99 的完成判断并按第一性原理重做：

- W4 删除 `_standardizedAnnual`/`_unitContext` 隐藏属性与 `standardizedAnnual`/`unitContextOf`，`publishedValue` 和 `evaluateV4` 只接受 `standardizeStock()` 返回的显式 bundle（kind/schemaVersion/stock/annual/units）；旧 stock-only/stock+annual 调用抛错。全部研究脚本迁移。
- W1 `evaluateV4` 不再先算旧 `earningsAt/mid/bandOf`：context 构造后 `runValuation` 算主值和 band，现金也走 runner；资格、tiny、gap、cash shortfall 都读同一 priced.value。
- W3 折现与终值用标准化后实际被折现的每股金额币种 `valuationCurrency`，不等于报告币种：43 条港股实际 CNY→HKD（fx=1.1688，来自 snapshot provider）；40 条 valued 报告币种与估值币种不同，rate 同步为 valuation。`currencyBasis` 含 conversion stage、原始币种/汇率、来源、证据等级、locator/excerpt（有原文者）。报告币种只披露。修正了全部用户文案。
- G2 恢复 d499203 的 `v3-current.json` 字节（SHA bea6d5d8…），将候选写入的报表证据从 v3 可见字段移到 `statement_currency`；verify 固定 v3 SHA。signals 仍 paused、rows 0、最后 39 同基线名单；v3 对照恢复为 223 个 v3-positive。
- W5 新增浏览器 e2e：HKSE:01113 改价 4.91 后原生状态为 `reverse_funding_required`、显示需要外部股权融资且不是百分比。
- 最终候选 policyHash `201cefad…`，v4 SHA `904e91a5…`，manifest `0280db13…`，signals `1c01bb14…`，publish batch `a46bd142…`；valued 918/refused 201/point 190/margin 187，counts 与复核候选相同；与复核候选相比 35 条 value 变化（同币种口径修正），status/comparability/point/margin 不变。相对基线 46 条 value 变化、1 条 status 变化。
- 验证：见 [V4_INDEPENDENT_REVIEW_REPAIR_RESULT_2026-12-24.md](V4_INDEPENDENT_REVIEW_REPAIR_RESULT_2026-12-24.md)。未推送、未部署；旧研究验证仍 blocked，仅绑定旧 hash。

### D101 · 2026-12-25 第一性原理复核：owner 增长的两段都按 fundingRoe 自筹

独立复核后又从恒等式 `g = ROE × retention`、`payout = 1 − g/fundingRoe` 重算：`V4_POLICY` 的 owner 路径原先把 `gT > fundingRoe` 当作可“外部股权融资”的永续，会让 `payoutTerminal<0`、终值为负、`terminalShare<0`。修复前 918 条有值中 13 条 terminalShare<0、3 条 >1、21 条 externalFunding=true；这正是中芯国际 H（0.25，终值 −514%）、新鸿基、长实、华虹等所谓异常估值的来源，而不是汇率标签。

- `src/lib/valuationV4.js`：对 `canFadePayout` 的 owner 路径，估值前把起始增长和终值增速都封顶为 `fundingRoe`；保留 `growthRequested` / `terminalGrowthRequested` 与两个 capped 布尔，原假设继续触发 `V4_GROWTH_EXCEEDS_FUNDING_ROE`（仍只作 scenario）。不用折现率作阈值、不改 rates/门限/终值默认表。
- `src/lib/dcf.js`：`g=fundingRoe` 时 payout 的浮点 −2e−16 归零，不再误置 externalFunding；`payoutTerminal` 使用已归一化的 terminalPayout。原始 owner 内核仍保留对更高外生增长假设的外部股权反例，供反推的 funding-required 判断；公开 writer 已无 externalFunding=true 的 valued。
- 结果：valued 918→937、refused 201→182、comparable190→190、scenario674→680、non-comparable54→67、point190→190、正式 margin187→187（可点估/正式 margin 是同一 symbol 集合，margin 数值不变）；terminalShare 越界 16→0、externalFunding 21→0；26 条既有 value 变化、19 条 refused→valued（18 条终值封顶、1 条起始增速封顶），**没有新增 comparable**。中芯国际 H 0.25→2.18、新鸿基5.96→21.37、长实5.64→11.76、华虹1.24→2.77、李宁4.04→6.71。
- v4-only `V4_LISTING_GROUPS` 加 SMIC A/H 诊断（不改 v3 的 9 组和字节）：valueA3.26、valueH2.18、valueHInA1.8652、gap−42.79%（修复前−93.44%）、reasons [EPS_BASIS, VALUE_GAP]、两侧均 nonpoint。剩余差来自 EPS 口径 13.13%（A 扣非基本 EPS、H diluted），账面差 −0.09%、增长都为0；不强行改数。cross-listing gap gate 只阻塞有点估的行，非点估差异继续公开诊断。
- `scripts/policy-values.mjs` 增 `--generated-at=`；以 2026-12-24 重放恢复 v3-current 字节 `bea6d5d8…`。最终 policyHash `a3c62d6e…`，v4 SHA `78806ddd…`，manifest `5b4a9021…`，signals `dcb88e3b…`，publish batch `6af3db7c…`；signals paused/rows0/retained39。旧研究验证仍 blocked、未刷新。
- 正 margin 端：190 条 comparable 中 70 条 residual-income，其中25条 fundingRoe<r 的数值依赖 `residualIncomeValue` 的 ROE 向 r 上涨假设（如民生银行 fundingRoe4.9992%、r10，值10.74 对比 EPS/r≈6.56）。这是标准剩余收益的恢复假设、不是符号错；本轮未按阈值改它，已在新报告单独披露，若要改需另开模型政策并全量重放。
- 完整报告 [V4_FUNDING_CONSISTENCY_REPAIR_RESULT_2026-12-25.md](V4_FUNDING_CONSISTENCY_REPAIR_RESULT_2026-12-25.md)；上一份报告已标历史。未推送、未部署。

### D102 · 2026-12-25 价值驱动诊断、市场隐含预期与独立评审修订

在不改 headline 的前提下，对 `owner-funding-consistent` 有值（612条）加 `inputs.valueDrivers`：零增长反事实 `noGrowthValue = E0/r`、`growthValue`、`growthSharePct`、`impliedGrowthAtPrice`（两边 outside，新增 `side`：above-high / below-low）、`impliedDiscountRateAtPrice`（同路径 IRR 等价物，非 cost of equity）。命名经评审后把 `impliedReturnAtPrice` 改为 `impliedDiscountRateAtPrice`，强调 10.98% 是 policy hurdle 而非风险定价；删掉 earnings-power floor 误称（zero-growth counterfactual），并说清 v4 尚未实现 Buffett 的 owner cash bridge。

- 真实现象：AAPL 148.40 中零增长价值74.32、增长差额74.08（49.9%）；现价隐含起始增速31.88%（模型9.87%）或同路径折现率7.143%。全量 439 条 implied discount solved、173 条 not-bracketed-in-model-domain；338 条 outside 里297 above-high、41 below-low。
- 自审抓到：初版把折现率搜索下界放在 terminal+0.01，但 runValuation 里 `gT=min(gTInput, r−2)` 会改路径。改为只在 `r≥terminal+2` 的保持域搜索、边界包含等号、上界自动翻倍至 runValuation 仍能返回正值（price=0.001 会在分币舍入处停，是披露的P2边界）、输出4位小数；全量439条 rounded pct 回代最大相对误差 0.000024（<0.1%）。初版 null noGrowth 会被 round 成 0 的 sentinel bug 已修。
- 评审要求并已展示：top10 增加 maintain vs converge-to-cost 双情景（8/9 owner 的 converge 低19.1–24.0%，TSLA反之）、fundingRoeSource、fundingRoeScenarios区间；top10 显示 328/612 的 fundingRoe 是 level fallback 的事实。未改 headline，也未把 converge 设为默认。
- 最终 policyHash `1c8686c44ef8…`，v4 SHA `2ea227e5…`，manifest `ecd83be2…`，signals `57b66cd3…`，publish batch `d35c5958…`；value/status/comparability/margin 0条变化（937/182/190/190/187）；v3 bea6d5d8…。tests/unit/value-drivers.test.js 7 tests；完整结果 [V4_VALUE_DRIVER_DIAGNOSTICS_2026-12-25.md](V4_VALUE_DRIVER_DIAGNOSTICS_2026-12-25.md)。
- 仍开放：ownercash bridge (D&A / maintenance capex / WC / SBC)、真实ROIC/NOPAT模型、公司特定cost of equity——评审列为下一步。

### D103 · 2026-12-25 Owner cash bridge（OCF 口径）

按评审未完成项新增 `inputs.ownerCashBridge`：最近三年 `ownerCash=operating_cash_flow_per_share − depreciation_amortization_per_share（维护资本开支代理）− share_based_comp_per_share` 的均值。SBC 在 OCF 中已加回，这里再次扣掉；不重复加 D&A、不重复扣营运资本（OCF 已含）。三年完整字段才 `status=complete`（461/612），否则 `incomplete` + `missingFields`，不补零（151）。Top10 owner 中 AAPL ownerCash 6.66 vs V4 earnings base E0 8.16(−18.4%)，NVDA2.37 vs4.32(−45.0%)，AMZN3.34 vs5.91(−43.5%)，META23.30 vs23.09(+0.9%)；AVGO为proxy无bridge。461 complete 中278条ownerCash<earnings base、182条>、1条相等，15条ownerCash<0。不是完整Buffett owner earnings（D&A只是维护capex代理；无逐项营运资本、R&D、租赁、养老金、非经常项；三年未走完整周期），不进 headline。新增 tests/unit/owner-cash-bridge.test.js 4 tests。最终 policyHash `dece54a8…`，v4 SHA `b60cffab…`，manifest `cf2dd1b8…`，signals `9c594b26…`，publish batch `b79ea1a1…`；v3 bea6d5d8…。报告 [V4_OWNER_CASH_BRIDGE_2026-12-25.md](V4_OWNER_CASH_BRIDGE_2026-12-25.md)。

### D104 · 2026-12-25 CAPM beta cost-of-equity diagnostic

上轮 open gap 的下一层切片：不改 v4 headline/discountRate，只在 valued inputs 增加 `costOfEquityDiagnostic`。样本是 2021-12 至 2026-11 的 60 个月度简单收益（2021-11 至 2026-11 收盘；腾讯 qfq 月线），按上市地用 S&P 500 / 恒生 / 沪深 300 指数；OLS slope 为 raw beta，同时保留 SE 与 R²。`betaBlumeAdjusted=0.67*raw+0.33`，`costOfEquityPct=rateEvidence.yieldPct+betaBlumeAdjusted*6`，并复制 observed-beta cost、policy discountRate 与 pp 差。没有改任何现有 value、band、comparability、margin 字段（937/182/190/190/187；逐字段对比去诊断字段后与上一工件完全相同）。

937 条 valued：898 complete (n=60)、16 partial (36–59)、22 insufficient (<36)、1 non-positive-beta（NYSE:EDU，raw −7.8293、SE3.6319、R²0.0742，不给 cost）。经评审改为 conventional 插值分位（偶数取中两值均值）后，914 条正 cost 中 median CAPM cost 10.5308% vs V4 discountRate 10.98%；377 高于、537 低于，median 差 −0.4356pp；绝对差>1pp 586条、>2pp 312条。分币种 median：USD 10.6375%、HKD 11.4073%、CNY 6.9036% (914 条中有15条 raw beta≤0 但 Blume beta>0)（CNY 49 条中 48 低于，主要因 V4 10% floor 与 rf=1.5054）。Top10：AAPL11.2634 vs10.98、NVDA15.3883 vs10.98、AMZN15.4792 vs10.98、WMT7.9686 vs10.98；GOOGL0.4917 raw beta 的 R²仅2.01%、WMT1.12%，点值不稳。914 条中 611 条 95% OLS beta 区间包含 1（仅描述）。

自审：有效月度收益 <36 不估计，缺失月不补0，不把跨月收益当月收益；重复月报错。用价格指数而 stock 为前复权 total-return 有基准口径差，另用 SPY/2800.HK/510300.SS adjusted-close ETF 实测：914 条 |Δbeta| 中位0.0036、P95 0.0245、最大0.1763；没有>0.2。自审中曾发现 Yahoo HK/CN 月线在 UTC 标月会错一月，已改交换地本地月标签后重算。仍然没有行业/国家/规模/杠杆调整，没有 ROIC/NOPAT、WACC 或债务成本——不得把它称作完整 company-specific cost of equity。新增 tests/unit/cost-of-equity-diagnostic.test.js 6 tests（含缺月不跨月、重复月、插值中位与611/303区间计数）。报告 [V4_COST_OF_EQUITY_DIAGNOSTIC_2026-12-25.md](V4_COST_OF_EQUITY_DIAGNOSTIC_2026-12-25.md)。

独立评审（全新子代理）复算 1119 条 OLS/SE/R²、914 条 ETF 对照、覆盖/top10/headline：**P0=0、P1=0**。其 P2 已处理：现行文档 hash 同步；P5/中位/P95 改线性插值（n=914 偶数的中位取中间两值均值，中位 cost 10.5308%、diff −0.4356pp）；月对齐抽成 `alignedMonthlyReturnPairs()` 并用测试锁“缺月不跨月/重复月报错”；新增 summary.json 重算与 `--check`；明确 914 条是 Blume adjusted beta>0（15条 raw≤0）。最终 policyHash `dece54a8…`，v4 SHA `b60cffab…`，manifest `cf2dd1b8…`，signals `9c594b26…`，publish batch `b79ea1a1…`，v3 bea6d5d8…。

### D105 · 2026-12-25 Reported-capex reinvestment envelope

在 owner cash bridge 的 D&A 维护代理之外，新增 `inputs.ownerCashCapexEnvelope`：只对 `ownerCashBridge.status=complete` 的 461 条（612 owner 中），逐期 `residualCash = OCF per share − capex_per_share − SBC per share` 的三年均值；D&A 不在 residual 中扣（只作 capex/D&A 比率分母）。capex 缺失/负/空白/非有限→incomplete 不补0；bridge incomplete→null。结果：420 complete、41 incomplete（capex缺失）、151 null；420中294 residual<E0、126>、45为负；capex/D&A中位1.2044、268条>1、75条>2；同一420上桥 owner cash 为256 below/164 above，转成73 above→below、35 below→above。Top10：AAPL6.6582→6.7781（capex/D&A0.85），GOOGL7.3328→3.8876（3.65x），MSFT14.7891→7.9308（3.15x），AMZN3.3380→0.2358（1.60x），META23.3022→11.9016（2.96x），TSLA2.2663→0.7150，WMT2.7366→1.4140，MU25.3901→16.8006；AVGO null。总capex包含成长投入，不能叫 maintenance capex，不是完整 Buffett owner earnings，也不是新估值基数。新增 tests/unit/owner-cash-capex-envelope.test.js 4 tests。报告 [V4_OWNER_CASH_CAPEX_ENVELOPE_2026-12-25.md](V4_OWNER_CASH_CAPEX_ENVELOPE_2026-12-25.md)。
独立评审（`capex-critic`）复算：首轮 P0=0、P1=3，均修复并复审关闭（最终 P0=0、P1=0）：(1) 新 hash 后 4 个旧 pin 红——重生成 ledger/audit 并更新 pin；(2) 420 条全为美国上市（NASDAQ157/NYSE263；0非美；69 非美 owner 全部 null）选择偏差未披露——报告已新增覆盖/排除组中位 E0 与 price，summary.coverage 与测试锁定；420/937=44.82%、420/612=68.63%、420/461=91.11%；(3) 误称 capex 不含无形资产——`PaymentsToAcquireProductiveAssets` 官方定义包含 software/other intangibles，已删去断言并加 SEC 参考；41 条缺失实际全为 null（34三期+4两期+3一期=113 null期），blank/负/非有限仅合成反例。口径明确：总 capex 含成长投入，不是 maintenance capex、不是 owner earnings。测试扩至 US-only、73/35 转移、AAPL反例、NVDA、headline counts。最终 policyHash `dece54a8…`，v4 SHA `b60cffab…`，manifest `cf2dd1b8…`，signals `9c594b26…`，publish batch `b79ea1a1…`，v3 bea6d5d8…。最终 verify 128 files/1165 tests，test:real17，e2e 133 passed/3 skipped（首轮2例并行 timeout flake，随后整跑通过）。

### D106 · 2026-12-25 Cost-of-equity triangulation

新增 `inputs.costOfEquityTriangulation`：owner DCF context 里并排 policy discountRate、CAPM cost（Blume）、同路径 impliedDiscountRateAtPrice；`impliedBetaAtPrice=(implied−riskFreePct)/equityRiskPremiumPct`（6pp，仅代数换算，不是市场beta/预期回报）。只在 owner 且 implied solved 且 CAPM cost>0 时 complete：432/612=70.59%（439 solved 的432=98.41%），其余180 null。432中291 implied<CAPM、141>、0=；中位 implied8.6207%、CAPM10.4273%、差约−1.50pp；中位 implied beta0.6369 vs Blume0.9252；abs diff>1/2/5pp=349/258/84。Top10：AAPL implied7.143/CAPM11.2634/impliedBeta.3605 vsBlume1.0472；NVDA8.7467/15.3883/.6278 vs1.7347；AMZN−8.7214pp；MSFT−2.3063pp；WMT−1.6794pp；MU−7.7588pp；TSLA和AVGO null。报告强调不是独立证据，不是价格预测，不是市场beta；仍不改 headline。新增 tests/unit/cost-of-equity-triangulation.test.js 4 tests。报告 [V4_COST_OF_EQUITY_TRIANGULATION_2026-12-25.md](V4_COST_OF_EQUITY_TRIANGULATION_2026-12-25.md)。

独立评审 `triangulation-critic-3` 首轮 P0=0、P1=4项，均修复后复审 P0=0、P1=0 可签收：删“彼此独立”（同一 rf/6pp ERP 的同参数族；403/432 β=1 时为 policy10.98，29 CNY only floor）；补覆盖 432/937=46.10%、432/1119=38.61%、325非owner、110 comparable/322scenario、6 CAPM partial；180 missing=173 implied未解（160complete+6partial+6insufficient+1nonpositive）+7 solved但CAPM insufficient，全部price>value，175/180 price>2×，median price/value6.7249 vs1.5162；加币种分层 USD381 272/109 −1.6794、HKD22 11/11 −0.4381、CNY29 8/21 +2.8577（方向反转）；删377/537误引，改本期price>value334/<98机械镜像；加costOfEquityTriangulation cost>0硬门槛与0/负单测（改了hash）；top10→固定观察组（非排名）并加GOOGL SE/R²、WMT SE/R²。最终 policyHash `dece54a8…`，v4 SHA `b60cffab…`，manifest `cf2dd1b8…`，signals `9c594b26…`，publish batch `b79ea1a1…`，v3 bea6d5d8…；verify 129 files/1169 tests，test:real17，e2e 133 passed/3 skipped。

### D107 · 2026-12-25 为当前候选新登记结果未见的前瞻预注册样本；预读比较覆盖门失败

旧 validation 绑定旧 `policyHash`，不能重绑旧 holdout。本轮为当前候选 `dece54a8…` 新建面向未来的预注册（`registrationId=v4-current-candidate-prospective-2026-12-25`，`decisionAt=2026-12-25`），不改旧 validation、旧样本或任何阈值。样本取当前快照中 NASDAQ/NYSE 且 `eps_source` 有 SEC companyfacts CIK 的 1010 条（1009 个 CIK 发行人簇；排除非美股 101 和美股无 CIK 8），包含拒估，不按 margin、估值币种、结果筛选。已观察：v4 `status=ok` 835 / v3 `ok` 796；v4 正 margin 点估信号 36、v3 可评估正信号 156（raw value>price 164 中 8 条 margin null）、并集 157；候选比较数 164、基准 772。

这是 outcome-unseen 的前瞻样本，不是新历史 holdout：outcome 必在登记后。按现行 V4 research 十年安全边际门禁、2000 次 bootstrap、seed 7795529 原样预注册。只算登记时已见输入，预读门即失败：最大拒答率 0.1733（≤0.25 过）、输出覆盖率差 +0.0386（≥−0.05 过）、`comparisonCoverageNonInferiority` 为 −608（门限 −39；164 对基准 772）。故 protocol 是 `pre-registered-pre-read-gate-failed` / `promoted=false` / `publicClaim=research-preview`，`stoppingRule` 要求不做 outcome scoring、不改 cohort/门禁/分母来救活；公开 claim 不升级，旧 validation 仍 `blocked`，不能推送。

新增 `scripts/research/v4-current-candidate-prospective.mjs`、ledger/protocol `scripts/research/v4-current-candidate-prospective-{ledger,protocol}-2026-12-25.json`、SEC SIC 证据 `scripts/research/v4-evidence/v4-current-candidate-prospective-sector-map-2026-12-25.json`、`tests/unit/v4-current-candidate-prospective.test.js`（3 tests）及 [报告](V4_CURRENT_CANDIDATE_PROSPECTIVE_PREREGISTRATION_2026-12-25.md)。命令：`npm run research:v4:prospective` / `npm run research:v4:prospective:check`；check 重建并逐字节核验，不联网、不读结果。

同轮追加（D108）：v3-anchored coverage fallback 仅作算术 screen——comparisonCount 772=基准、候选信号150 vs 基准156、用 v4 164行/用 v3 608行，新增SYF并丢7个v3正信号；它只是未实现、未注册的候选身份改变，不是 symmetricBlend 覆盖修复或验证证据，不得写成已验证。另复测多窗口增量 ROE：297 条 FUNDING_ROE_LEVEL_ONLY 中 132 条有≥2个有效4–6年窗口，即使假定只清该 flag 也只 +56 到 220，仍差 513；不采纳。 另：把范围限定到 v4 `inputs.model===residual` 的71行（residual-income 金融子模型）时，候选/基准 comparable均56（允许损失5，需51），拒答率0.2113，输出覆盖差0，候选信号9 vs 基准8，全部可观察预读门通过；这是看过全样本预读失败后找到的 post-hoc scope，不能替换原协议，须另立子模型预注册，仍非已验证。

### D108 · 2026-12-25 比较覆盖缺口的 blocker 上限审计

只读审计当前 `policyHash=dece54a8…`：v3 基准 comparisonCount 772，允许损失39，候选需733，当前164（缺口569）。671条 valued 非 comparisonCount；668条有v4比较阻断 warning，258条单 blocker、410条多 blocker、3条无v4 blocker但 v3 unit_unverified 致 margin null。全部单 blocker 清零最多414；即使590条非TINY、无v3 secondary的 blocker 全清，也只有754，只允许剩21条。因此逐项补单个数据缺口不足以过门，需候选级设计。进一步枚举9个非TINY blocker 类别，唯一最小清除集合为6类（CASH_PROXY_UNINDEPENDENT+CASH_SHORTFALL+CASH_UNAVAILABLE+FUNDING_ROE_LEVEL_ONLY+MODEL_DISAGREEMENT+PROXY_PATH），全清后算术上可达738。新增 `scripts/research/v4-coverage-gap-audit.mjs`、`docs/evidence/v4-coverage-gap-2026-12-25/summary.json` 及2 tests；不改模型、工件、门槛或旧验证。详见 [V4_COVERAGE_GAP_2026-12-25.md](V4_COVERAGE_GAP_2026-12-25.md)。

### D109 · 2026-12-25 residual-income 金融子模型 post-hoc 探索性前瞻预注册（非确认）

全样本 1010 行预注册已因比较覆盖预读失败而冻结；在无 outcome 的前提下，发现 `inputs.model==='residual'` 的 71 行 residual-income 金融子模型范围（含 15 拒估）全部可观察预读门通过：候选/基准 comparable 均 56（允许损失5、需51，差0），拒答率 0.2113≤0.25，输出覆盖差0；候选信号9 vs 基准8。为此另建 `registrationId=v4-residual-income-prospective-2026-12-25` 与独立 ledger/protocol，`status=pre-registered-exploratory-awaiting-outcomes`，`confirmatory=false`，`inferenceClass=exploratory-post-hoc`，`outcomesResolved=0`。该 scope 是看过全样本预读失败后才选的 post-hoc、同 cohort 的模型路线子集；原失败记录保留且不改写。`promoted=false`、`publicClaim=research-preview`，即使未来所有门通过也只支持该窄子模型，不构成全候选 validated。新增 `scripts/research/v4-residual-income-prospective.mjs`、两份冻结 JSON、3 tests 和 [报告](V4_RESIDUAL_INCOME_PROSPECTIVE_PREREGISTRATION_2026-12-25.md)。另记录 outcome-resolution headroom：9个候选信号至少7个须 resolved（最多2个 unresolved），Financials 8+Unclassified 1，stage3需Financials至少5个 resolved 才有 powered sector；这是 tight margin 警告，不是 outcome 门通过。

独立评审（fresh-context read-only `prereg-reviewer`）返回 CONCERNS：无 P0/数值 P1，成员/计数/hash/预读算术均通过；P1是 post-hoc 通过切片的 one-sided 95% 门是 selection-conditional，不能作确认性 alpha。未读 outcome 前修订 protocol（新 hash e3f611cd…，ledger d6a1cc… 未变）：加 confirmatory=false、inferenceClass=exploratory-post-hoc、inferenceWarning/selectionConditional 与明确不能 claim 升级；修掉复制的 audit.script 与 issuer 文案；成员构造改为读冻结父 ledger 并逐行 deepEqual；amendedAt 11:42:12Z，amendment 记录 gates/membership unchanged。状态改为 pre-registered-exploratory-awaiting-outcomes。不能由本计划推出 validated，需新未触碰样本或 selection-aware 确认设计及独立复核。复审 PASS：同一 reviewer 对 6bd3b3e 只读确认 ledger/protocol hash、gate/membership 不变，无残留旧文案，无剩余 P0/P1。随后补记反向可行性证据（旧2015 release sample，非本轮outcome）：Financials 47家中9 resolved、38 unresolved (19.15%)，两个原因均为 INPUT_MISSING/DATA_LINEAGE_MISSING；若按该历史比例作独立二项参照，9信号至少7 resolved 的概率约0.000236（非预测）。本协议仅容2 unresolved，若金融现金流/lineage不补，极可能先败于 unresolved gate；不改预注册/门槛。

### D110 · 2026-12-26 用户选路线2后：v4-only HK 金融路线证据改革

用户明确授权新的模型/数据来源改革。对10家 HK residual-income 金融发行人（00005/00939/01288/01299/01398/02318/02601/02628/03328/03988）新增 `src/config/v4FinancialRouteEvidence.js`（2025 年报/业绩来源）；只有 v4 的 routeEvidence 使用该表，将 basis 从 name 升为 industry，并写入 `inputs.v4FinancialRouteEvidence`。未改 v3 分类或 v3 历史对照（SHA 仍 bea6d5d8…）。新 policyHash `04c9ce77…`，v4 `c41e9c72…`，manifest `3bafacdd…`，signals `b50ed1fc…`，publish batch `892f23ab…`。全1119：comparable 190→200、pointEstimateAllowed190→200、非空margin187→197、正margin52→60、ROUTE_UNVERIFIED16→6；global residual-income（95行）comp70→80、signals22→30。signals 仍 paused/rows0，lastQualified参考列表39→47（加8 HK银行，去0），未恢复筛选。旧1010预注册与旧71行 residual submodel 绑定旧 dece…，现 marked superseded，不重绑、未score、仍不能作新政策证据；research validation仍blocked、publicClaim仍research-preview。新增3个route-evidence测试及 [报告](V4_HK_FINANCIAL_ROUTE_EVIDENCE_2026-12-26.md)，更新受影响测试计数。新增 global residual-income 预注册为后续步骤。

### D111 · 2026-12-26 新 policyHash 下的全球 residual-income 探索性预注册

在 HK route-evidence reform（policyHash 04c9ce77…）后，把全部 `inputs.model==='residual'` 的95行（80 valued/15 refused；71 US +10 HK+14 A股；87发行人簇）作为新的 post-hoc exploratory scope：candidate/ baseline comparable 均80（允许损失5、需75，差0），拒答率0.1579，输出覆盖差0，候选信号30 vs 基准28（22簇）。新 registration `v4-residual-income-global-prospective-2026-12-26`；ledger hash 08cf4af6…，protocol b52f9fb0…，sector map 710ff4c4…；status `pre-registered-exploratory-awaiting-outcomes`，`confirmatory=false`、`inferenceClass=exploratory-post-hoc`，`outcomesResolved=0`。30信号需≥23 resolved，最多7 unresolved；sector map为Financials单组model-domain，不是国际SEC SIC，stage3不能称跨行业验证。旧1010/旧71预注册 superseded、不得重绑。公开claim仍research-preview。新增 `scripts/research/v4-residual-income-global-prospective.mjs`、三份冻结JSON、3 tests 和 [报告](V4_RESIDUAL_INCOME_GLOBAL_PROSPECTIVE_PREREGISTRATION_2026-12-26.md)。

### D112 · 2026-12-26 全球 residual-income 预注册独立评审后的折扣率与 modelDomain 修订

独立 prereg-reviewer-global 返回 CONCERNS（无 P0/数值门禁失败）。未读 outcome 前修订：ledger 95行加 `outcomeDiscountRatePct`（冻结 v3-current.inputs.discountRate；分布 CNY10:14、USD/HKD11:78、null3）并另存 `candidatePolicyDiscountRatePct`（v4自有率：10:14、11:12、10.98:66、null3），明确前者是唯一 outcome 贴现率、后者不用于 outcome；`outcome.discountRateDefinition` 改为 per-row frozen v3 rate，不再用 literal DGS10 文案。移除继承的 independence.releaseSampleDecisionAt/decisionDateDifferentFromRelease 和未用 gates.minimumSubgroupSize/maximumSubgroupRegression（实质阈值不变）；将 sector 的 Financials 改 modelDomain=residual-income-financial-model-domain（含 SIC2836 的 refused NASDAQ:IMVT，非行业分类）；注明覆盖门槛以行为单位；新增 outcome.constructFitLimitation。新 ledger 149fe78c…、protocol a568ab23…、sector de8239e6…，amendedAt 02:20:00Z，outcomeReadAt null；confirmatory=false。旧 hash 08cf4…/b52…/710… 为修订前。 复审 PASS（a9205b7）：reviewer 确认所有修正、hash、零错配、实质阈值与 membership 未变，无剩余 P0/P1。

### D113 · 2026-12-26 Global residual-income 现金流/data-lineage缺口审计

只读新 global residual-income 95行snapshot：OCF 71、capex_per_share37、FCF35、dividends0、book95。30个候选信号中仅9个有OCF（全为 US：NASDAQ2、NYSE7），**capex 0、FCF 0、dividends0、book30**；HKSE10行/8信号、SHSE13行/12信号、SZSE1行/1信号的OCF均0。协议的十年 CFO−capex outcome 因此不能从当前snapshot构造；不可把缺值当0、用EPS替代或删门禁。新增 `scripts/research/v4-residual-income-cash-gap.mjs`、evidence JSON、2 tests及 [报告](V4_RESIDUAL_INCOME_CASH_GAP_2026-12-26.md)。下一步必须接入可追溯 as-filed financial cash-flow 数据源并在未读 outcome 前重审计。不改预注册/阈值/claim。

后续数据源探测（未写盘）：本机 akshare 1.17.31 的 A股 `stock_cash_flow_sheet_by_report_em('SH600036')` 有 FY 的 NETCASH_OPERATE 451.457bn 与 CONSTRUCT_LONG_ASSET 28.141bn；HK `stock_financial_hk_report_em('00939','现金流量表','年度')` 有 FY2025 经营业务现金净额 2,101.242bn 与 购建固定资产 -23.564bn。证明原始来源存在，但尚未做24家10年覆盖、每股换算/lineage 或写 snapshot；不能算已补齐。

### D114 · 2026-12-26 akshare 年度现金流 source fetch：非US 24家中20家十年OCF+capex完整

用本机 akshare 1.17.31 对全部24家非US residual-income发行人拉取年度现金流并落盘 259KB evidence（0 errors）：A股 `stock_cash_flow_sheet_by_report_em` → REPORT_TYPE年报、NETCASH_OPERATE、CONSTRUCT_LONG_ASSET；HK `stock_financial_hk_report_em` → 经营业务现金净额、购建固定资产。2016–2025 深度覆盖：24家非US 20/24完整；21个非US候选信号19/21完整（SHSE12/12、SZSE1/1、HKSE6/8），即全30候选19 complete（US9仍无capex snapshot）。不完整候选：HKSE:02318缺2016–2020；HKSE:02628缺2017,2018,2020,2023,2024,2025。新增 fetch .py、coverage .mjs、evidence/coverage JSON、2 tests。**仍未**做 per-share/币种/as-filed/公司行动lineage，不改snapshot或protocol，不读outcome；不要宣称已补齐（19<23 minimumResolvedSignals）。

### D115 · 2026-12-26 取到13家 A/H 候选发行人的最新股本，per-share 尚未做

用 akshare `stock_balance_sheet_by_report_em` 对13个 A 股候选拉取最新公告（NOTICE_DATE<=2026-12-25）的 balance-sheet 股本：13/13为 REPORT_DATE 2026-09-30、股本正、0 missing。用 ledger issuerKey 将8个 HK 候选与其 A 股同一发行人配对；覆盖21/21非US候选信号（13 direct +8 HK peer）。股本证据 SHA-256 f5f162c3…。6家有独立 PREFERRED_SHARES 未加入；TREASURY_SHARES null/absent 无扣减；HK H-share filing 的股本口径仍待交叉核验。未做 OCF/capex / shares、币种、snapshot 写入。新增 fetch .py、coverage .mjs与summary JSON、2 tests。

### D116 · 2026-12-26 per-share derived candidate：19/30信号有十年OCF/capex/FCF，未写snapshot

用冻结 latest-pit 股本和 `unitBasis.perShareToQuoteFx` 将 akshare 的年度总额转成报价币每股：`ocf/share = OCF/shareCapital×fx`, `capex/share=abs(capex)/shareCapital×fx`, `FCF/share=差`。19/30候选（13A+6HK）得190个2016–2025年度行，全部finite；6 HK fx=1.1688。例 600036 FY25 OCF17.9008/capex1.1158/FCF16.785 CNY，00939 OCF9.3881/capex0.1053/FCF9.2828 HKD，601939 CNY对应值一致（×1.1688）。仍11/30无derived cash series（2HK+9US），离23 resolved最低还差4。新增 script、evidence JSON（SHA191ad721…）、2 tests。状态derived-candidate-not-written-to-snapshot：未改ledger/protocol/snapshot/门禁，未做as-filed原表复核、公司行动、HK股本交叉核验或库存股扣减，未读outcome。

### D117 · 2026-12-26 cash-derivation-reviewer CONCERNS 后修订 per-share 派生（尚未复审 PASS）

独立 cash-derivation-reviewer 对4a6c510：数值、scope、FX方向、capitalsign、excluded列表通过，CONCERNS两点。① FCF 原先由已 round4 的 OCF−capex 得，40/190行与从原始分子一次舍入差0.0001；已改为 `round4(rawOcf−rawCapex)`。例600036 FY25 FCF 16.785→16.7849，SHA 191ad721→2586a1ec。② A/H同发行人capitalshare匹配但capex定义不全一致：6完整配对中01398/601398 ratio1.064–2.153、03328/601328 ratio0.887–0.978每一年的，写入 capexComparabilityWarnings；只有4对line-item相同，不能拿00939 parity外推。另把gate从protocol动态读并hash ledger/protocol进evidence。未写snapshot，未读outcome。

同轮 SEC companyfacts 补查（未纳入计数）：9家US候选仅 NYSE:WAL 有 `PaymentsForProceedsFromProductiveAssets`（45年度，FY2025 USD114.3m，10-K），其余8家无匹配年度cash capex；ALLY的 CapitalExpendituresIncurredButNotYetPaid 最新0不是现金支出、不可用。WAL待shares/fx/lineage换算，尚未计入19。

**cash-derivation-reviewer 复审 PASS（a15f5c5）**：190行从原始金额复算0错配；40行确认只来自显示值相减的0.0001差；6对HK/A里2个warnings（01398/601398 1.064–2.153、03328/601328 .887–.978）及10年raw值齐，4对确实相等；gate常量与protocol一致、全部hash相符。无剩余发现。

进一步 WAL SEC facts：45条10-K事实重复；取每个FY最早filed后可得2016–2025十年，FY2025 capex USD114.3m；最新pre-decision DEI shares=107,550,076（2026-10-26/filed10-30）。试算FY2025 capex/share1.0628、OCF/share−24.4648、FCF−25.5276；但 concept description 是 purchases,**sales and disposals** net，未确认是gross capex，**未计入20**；需查原始10-K明细或独立复核新口径。

### D118 · 2026-12-26 WAL provisional 第20个年度现金流序列（不计入19）

从 SEC companyfacts first-filed annual 10-K取2016–2025：`NetCashProvidedByUsedInOperatingActivities` + `PaymentsForProceedsFromProductiveAssets`；每个FY取最早filed值（2018=11.313m而非重述1.9m），最新pre-decision DEI entryShares=107,550,076。新 `docs/evidence/v4-residual-income-wal-cash-provisional-2026-12-26.json` SHA4a6b53c3…，status `provisional-not-counted-not-installed`、countedInProtocolGradeCoverage=false：FY2025 OCF/share −24.9084、capex/share1.0628、FCF−25.9712（用总OCF/固定股本，不用snapshot的加权OCF/share）。该tag描述可能net of disposals，不等同A/H gross capex，未查原始10-K明细前不计入20；若计也只到20/30（离23还差3）。新增 evidence extraction JSON、provisional builder/test，未写snapshot/protocol、未读outcome。

### D119 · 2026-12-26 WAL FY2025 10-K 原文核对：capex 行确为 net purchase

下载 FY2025 10-K（accession 0001628280-26-010336，wal-20251231.htm），p84 consolidated statements of cash flows investing activities 显示 `Purchase of premises, equipment, and other assets, net (114.3) (83.8) (114.3)`（2025/2024/2023，USD m），与 `PaymentsForProceedsFromProductiveAssets` 相符。全文搜索未见单独出售 premises 对价可供 gross-up。故 WAL provisional仍不计入19（仍19/30）；filingCheck 已加入 WAL facts evidence（SHA dcf0d9b4…）并将 provisional SHA 改为 e9ffdb42…。2 tests pass；不改snapshot/protocol，未读outcome。

### D120 · 2026-12-26 round19：全部HK候选改用同一发行人A股报表，现金派生覆盖19→21

复核原始HK vs A的capex：8对中6对10年可比（4 exact，2 divergent 01398/03328），另2对H缺年（02318缺2016-20只剩5年equal；02628缺6年只剩4年equal）。因此统一选择同一发行人A股合并现金流量表为**全部21个非US候选**的OCF/capex来源（13 A direct +8 HK通过crossListing issuerKey找A peer）；HK-reported购建固定资产仅保留作hkRawComparisons验证，不再混入派生series；share capital本来也来自同发行人A股balance sheet，FX仍用HK perShareToQuoteFx1.1688。重建 `cash-per-share` 证据 SHA3a3650f4：21 symbol、210 annual rows、8 HK fx !=1；excluded9 US；minimumMoreResolvedNeeded=2；49/210行显示舍入差0.0001。hkRawComparisons8、differing2、missingHYears2。WAL provisional summary改为动态：protocol counted21、若计provisional22、还差1。未写snapshot/protocol，未读outcome；等独立复核。

**复审补记（352b3d0 后）**：cash-derivation-reviewer 对A股统一源开头：CONCERNS仅一处当前文档hash过期——WAL provisional在352b3d0应为0f143ae0…（旧e9ffdb42是c244131时）；已更新 docs两处hash、测试标题的19→21。Numeric/source integrity全部通过。注：WAL JSON的 countedInProtocolGrade 字段数值21仅表示main derived-candidate series计数，不代表validated/protocol-grade状态。

### D121 · 2026-12-26 round20 其余US替代capex源无果；仍21/30并进入数据/时间阻塞

对剩余9US：yfinance1.2.0对AGNC/ALLY/SYF sample的Ticker.cashflow为0×0空表；akshare `stock_financial_us_report_em(...,'现金流量表','年报')` 全9家有年度表，但capex-like `购建无形资产及其他资产`/`购买固定资产`只有2011–2019的值（2020–2025无值），无一家能补完整2016–25。只有WAL有SEC `PaymentsForProceedsFromProductiveAssets`但确为net口径、provisional未计入。counted覆盖仍21/30，离23还差2；outcome窗口为2026-12-25之后10个财年，当前无法观察到outcome。本goal的可见数据源/时间条件在最近多轮（17–20）持续未变，已尽可用的公开源且未放宽门禁；等待新数据源或未来outcome。

### D122 · 用户要求继续自找数据源后：ALLY operating-lease capex provisional 使 potential 21→23

用户明确“数据源你自己找…慢慢来”→goal resume成功(active/armed)。从 SEC companyfacts 取 ALLY first-filed OCF2016–25与 PaymentsToAcquireLeaseReceivables2017–25，FY2016 capex从原始10-K 0000040729-17-000067的一项 `Purchases of operating lease assets 3,274` 恢复；DEI shares=300,017,687 end2026-10-29 filed11-02；USD不变。新 ally provisional JSON SHA227282c2（2016 15.2224/10.9127/4.3097；2025 12.4293/14.2492/−1.8199），status provisional-not-counted。加上已存在WAL provisional，umbrella显示若两个定义扩展均获接受→23/30达到 required23，但当前counted仍21；两者均须独立评审且须先做 outcome 前 protocol capex mapping amendment。未改snapshot/protocol/outcome。

### D123 · capex-extension-reviewer CONCERNS 后：修 ALLY引用、接受ALLY、拒WAL；derived 22/30

独立 capex-extension-reviewer (03927bf) 对 WAL/ALLY provisional 给 CONCERNS。P1-1：ALLY FY2017/18 capex citations误用2020-02-25 companyfacts（FY2019 10-K comparative）而非 first-filed；已改为 FY2017 10-K 0000040729-18-000035 filed2018-02-21、FY2018 10-K 0000040729-19-000010 filed2019-02-20，数值不变（4052/3709），evidence SHA e03848de…；加 regression test。P1-2：WAL PaymentsForProceedsFromProductiveAssets 是 net-of-proceeds，非 gross CFO−capex，拒绝计入primary：WAL status sensitivity-only-rejected-from-primary-capex-count, sha76bc374e…。ALLY gross operating-lease fleet capex 经review可作one-issuer definition extension；在protocol amendment2 (2026-12-26T05:32:41Z, outcomeReadAt null) 写入 outcome.capexMapping（ALLY mapping, 2016/17/18原10K citations, fixed shares300,017,687, USD fx1, formula, explicit non-generic & posthoc, WAL rejected, thresholds/membership/discount unchanged, 2016–25 source-depth not outcome）。协议 sha feee0c6d…。main per-share evidence更新22 series、220rows、excluded8 (incl只WAL)、minMore1、base21+accepted extension1; main sha6e0aa35f…；ALLY provisional status accepted sha52ed78ae…；umbrella summary sha d9341e16… says 22 current, WAL rejected, 23 required not met。未改 gates/snapshot，未读outcome，仍confirmatory=false。

### D124 · capex-extension-reviewer 复审 PASS（c5475be）；PASS 后仅修 cosmetic

复审 PASS：protocol sha feee0c6d… 的深diff确认只有 outcome.capexMapping/amendedAt/amendment2 changed；main evidence22seg/220rows，旧21 records byte-identical，excluded8含WAL，minimumMore1，outcomeResolved0/gatePassedfalse；ALLY citation fix确认；WAL rejected；hashes/--check/19 tests/141 files1199 tests全过。只需 cosmetic：ALLY builder header 'Not counted.' 和 'series22' 拼写。已修 header/prose并重生成 ALLY provisional → SHA b3cf82e77…（原52ed78ae…）、umbrella → SHA 0d13c75f…（原d9341e16…）；numeric values不变。报告hash更新。此为纯文本修正；仍需next data/outcome。

### D125 · Round21 剩余7个非WAL US候选 capex 再查：无可引用金额，不零填

复核通过后，对 remain7 (AGNC/ARCC/JXN/LNC/NLY/RNR/SYF) FY2025 10-K 原文再做关键词+投资活动行扫描：无可量化 capex；出现的 office equipment、capitalized software 摊销叙述、capital investments in subsidiaries/portfolio 都不是 capex。ARCC Item2 'we do not own any real estate or other physical properties materially important' 但这句话不是 capex=0 披露，按评审标准 absence≠zero。stockanalysis 对这些候选也没有 capex字段（ALLY唯一）。counted仍22/30，minimumMoreResolvedNeeded1；未改任何序列/阈值，未读outcome。

### D126 · Round22 SYF intangible additions不是capex：独立评审建议reject，仍22

SYF companyfacts FinitelivedIntangibleAssetsAcquired1有2016–25十年 values 185..765m；但10-K Note7 p134说是additions to intangible assets混capitalized software与103m acquisition intangibles，非cash-flow现金额、无software split。capex-extension-reviewer：would fail cfo−capex，不建provisional/不计23。仅以issuer-disclosed actual cash paid for capitalized software and purchased intangibles 2016–25才可reconsider，并需 amendment。已记录，仍22/30，未改序列。

### D127 · Round23 用户要求自找发行人披露的actual cash capex后：NLY direct-MSR cash purchases → amendment3 → PASS，derived23/30

网上/SEC核对发现 NLY `PaymentstoAcquireMortgageServicingRightsMSR` 2016–25每年first-filed gross cash投资支出（2025 882.834m等），系其报告分部MSR长期经营资产。独立reviewer先CONCERNS：需(1)使用原2016/17 first-filed OCF6,855.863m/6,932.239m而非后ASU2016-15 restated1,580.863/1,632.239，并披露不可比；(2)处理另列FY2025 interests in MSR32.240m（定义direct-MSR-only并说明排除及另算FY25 capex/share1.1614/FCF−.2820）；(3)范围完整性：noncash Transfers28.072m、Hatteras2016/MTGE2018 business combinations MSR、sales均排除；FY2019/20 reported zero；(4) fresh amendment3 2026-12-28T01:34:17Z、outcomeReadAt null；(5)23 derived series≠23 resolved outcomes。均已落实→reviewer PASS on substance, no P0/P1。Protocol sha9776e3b7…；main per-share sha536257a9… 23series/230rows/excluded7/minMore0/extensions2(ALLY,NLY), outcomeResolved0/gatePassedfalse。NLY provisional49f23783…、evidence32c43069…；ALLY provisional25672c8d…；umbrella e3962380…；WAL d15e007b…。仍confirmatory=false，2016–25 source-depth only；未写snapshot/未读outcome。

### D128 · Round24 用户问自主/人工边界：剩余7候选再查无新增capex；新增 outcome-blind formal-read 守卫与时间表

复核用户问题（哪些可由agent自主、哪些需人工）：对剩余7个未计入US候选（AGNC/ARCC/JXN/LNC/RNR/SYF/WAL）的 FY2025 10-K 投资活动段、companyfacts 相关 tags 再查：AGNC/ARCC无物理capex；LNC/RNR/JXN investing cash flows未见capex行；WAL是net-of-proceeds已拒；SYF只有loans/leases与非现金intangible additions已拒；JXN亦无2016–2025十年数据。无新增合规gross cash capex，counted仍23/30，不改protocol/ledger/snapshot。新增 `scripts/research/v4-residual-income-global-formal-read-status.mjs`、`docs/evidence/v4-residual-income-global-formal-read-status-2026-12-28.json` 与3 tests：只读协议/台账/时钟，不联网、不读outcome；正式读取日期门2036-12-25；30候选信号行（22 issuer clusters）均12-31财年，priceDate 2026-12-18/21之后首十个财年为FY2026–FY2035（FY2026 stub按继承的base rule prorate），FY2035年报2036年提交，与2036-12-25一致；interim 2027/2029/2031仅descriptive，不允许pass/fail或改formal read；当前asOf2026-12-28：outcomeRead null、outcomesResolved0、gatePassed=false、publicClaim=research-preview、距协议日期3650天。30信号最多7 unresolved→至少23 resolved；在现行证据下23条derived series零余量是条件性警示：假设其余7无新增合规derived-capex evidence、且23条最终全部resolved。该status helper提供assertGlobalFormalReadOpen/--require-open供未来reader使用，但当前尚无outcome scorer接入，所以不宣称已强制。结论：上述全部可自主；外部时间阻塞（2036-12-25前不可正式读取，FY2035年报2036年可获得）；人工只需公共claim/发布决策、或授权改变研究约束/购买数据；未读outcome、未改门禁/预注册。 独立 prereg-reviewer-global 复审：先指出 FY2027–FY2036 的首年错误（应为FY2026–FY2035、FY2026 stub按base rule prorate），修正后 FINAL RE-CHECK PASS，无剩余P0/P1。
### D129 · 2026-12-28 Pages --check-claim：research-preview 在无匹配报告时如实通过，validated 仍须同政策完整证据

复现：当前 v4 policyHash `04c9ce77…`，`public/research/v4-research-validation.json` 仍绑定历史 `bfd058cf…`；旧 `--check-claim` 在 policy hash 断言处退出 1（`Release validation must match the selected policy hash`）。修复 `scripts/research/v4-published-candidate-replay.mjs`：`research-preview` 允许缺失/旧政策/不匹配报告，输出 current/report policy hash、`matchesCurrentPolicy`、`contractValid`/`contractIssues`、`bindingIssues`、`releaseAllowed=true`；只有 policy 匹配、artifact 契约有效、候选绑定有效、独立复核证据有效且四层证据全过时才展示 `supportedClaimForCurrentPolicy=validated`，否则 null。`validated` 仍要求可读报告、artifact 契约、`evaluationCandidate` 与十年候选均为 published candidate、`policyVersion`、policyHash、独立复核证据有效、`publicationClaimIssue=null`；未知 claim 仍失败。历史验证报告和哈希未改、未重绑。真实入口回归 `tests/unit/release-claim-entry.test.js`（直接 spawn 真实 `--check-claim` 子进程 + 缺失/旧政策/损坏 shape/伪造全过/候选不匹配/完整通过分支），`npm run verify` 已包含 `research:v4:published-candidate:check-claim`，README/POLICY 的 verify 链与 copy-policy test 同步。最终 direct 命令退出 0：`publishedClaim=research-preview`、currentPolicy `04c9ce77…`、reportPolicy `bfd058cf…`、`matchesCurrentPolicy=false`、`contractValid=true`、`bindingIssues=[]`、`supportedClaimForCurrentPolicy=null`、`releaseAllowed=true`；`npm run verify` 退出 0：**145 test files / 1219 tests**，test:real **17/17**，含 check-claim、bank validation check 与静态 smoke。独立 `v4-bank-claim-reviewer` 在 4 个 P1 修复后 PASS；随后又修复其非阻塞 P2（preview 不从绑定无效的报告宣称 validated support）并补测试。

### D130 · 2026-12-28 v4 银行 residual-income 1–3 年独立验证：无可运行干净历史样本，冻结前瞻协议 + 数据审计

新增 `scripts/research/v4-bank-residual-income-validation.mjs`、ledger/protocol JSON、`docs/evidence/v4-bank-residual-income-validation-data-audit-2026-12-28.json`、报告 `docs/V4_BANK_RESIDUAL_INCOME_INDEPENDENT_VALIDATION_2026-12-28.md`、8 个 tests。冻结样本：当前 v4 residual 银行 47 个 listing 折为 42 个 issuer clusters（31 US + 10 A + HSBC；5 个 A/H 双重上市的 H 行仅作 listing-level 敏感性），46/47 listing、41/42 issuer 有模型，NASDAQ:FCNCA refused 且保留；路径从 v4 inputs 复刻 `residualIncomeValue` 的 fade/retention 循环，覆盖 FY2027–FY2029，决策 2026-12-28，读取日 2028-05-01/2029-05-01/2030-05-01。目标是累计普通股净利润/期初 TCE、TCE 增长、普通股净分配（股利+回购−发行）/期初 TCE；简单基准为 constant-driver no-fade persistence；最低 30 个 paired 发行人；最差一成为排序后前 ceil(10%) 发行人；基准最差一成单列；bootstrap 2000 次、seed 7795529。评分器强制 `asOf` 读取日（2028-05-01 前抛错、未来 horizon 锁定）、baseline/year 的 first-filed source（firstFiled/accession/form/filed、申报日晚于财年结束且不晚于该读取日）、显式 claim（continuous 或 verified 1:1 successor-resolved + evidence）；拒绝空白/布尔/数组/对象金额，不插补；主结果 `byHorizon` 42 issuers，`listingSensitivity.byHorizon` 47 listings。审计结论：仓库没有可运行的干净成熟历史样本（2016 final/diagnostic 无银行，2018 DIA 已消费且仅 v3，2015 development/release 已使用；research JSON 扫描仅见 2018 DIA post-2016 panel），故未运行历史/结果验证；最早 1 年读取 2028-05-01，3 年主结果 2030-05-01；当前 `outcomeRead=false/0`。既有十年协议 SHA `9776e3b7…`、30 信号、正式读取条件、public claim `research-preview`、23 条历史现金流 series 均未改，后者维护状态。独立 reviewer PASS（4 个 P1 修复后：损坏报告不阻断 preview 且不显示未支持证据、空白/布尔拒绝、47-listing 敏感性与基准最差一成、读取日/来源/公司行动 guard）；最终 verify 计数同上。
### D131 · 2026-12-28 银行验证 FY2025 入场前源字段审计（修正后）：标准源五字段齐全仅 4/42，38/42 需年报附注/权益变动表提取

新增 `docs/V4_BANK_RESIDUAL_INCOME_FY2025_SOURCE_FIELD_AUDIT_2026-12-28.md`、`docs/evidence/v4-bank-residual-income-outcome-source-audit-2025.json`（SHA `d2865281…`）与 4 tests。范围：42 个 canonical 发行人（31 US、10 A 股、1 汇丰）在 FY2025（2025-12-31，入场前）的源字段覆盖，使用 SEC companyfacts（美国 31 家，first-filed FY2025 10-K facts）与 akshare/Eastmoney 年度三表（A 股、汇丰）；不含任何 FY2027–FY2029 outcome，`outcomeRead=false`；不修改冻结的银行验证协议/ledger、十年协议、30 信号、公开主张或 23 条历史序列。字段状态：direct/derived/requires-note；requires-note 不等于数据不存在或零。结果：普通股净利润 30/1/11；TCE 0/28/14；普通股现金股利 18/1/23；普通股回购 29/0/13；普通股发行 10/5/27（direct/derived/requires-note）；五个字段全由标准源直接/派生的仅 **4/42**（BNY、COF、MTB、USB），**38/42** 至少一个字段需 first-filed 年报/附注/权益变动表。美国短板多为优先股/无形资产标签缺失、股利拆分与普通股发行；`ProceedsFromStockOptionsExercised` 等员工计划发行现金已补入（MTB/NTRS/FITB/HOMB/SCHW derived），PNFP 的 `ProceedsFromIssuanceOfCommonStock=-21,101,000` 为负不计 direct，PB 优先股在外 0 → total dividends 221,437,000 可归普通股（derived）。A 股 TCE 7/10 derived，其余（600016/601328/601398）因 GOODWILL/INTANGIBLE 缺项，普通股净利润/股利/回购/发行全部 10 家需附注（`ASSIGN_DIVIDEND_PORFIT` 为合计口径）；汇丰 2025 年标准源有 `股东应占溢利=148,321,737,600`（ordinary/common, direct；恒等式含永久资本证券 8,315,070,400 和少数股东 5,946,364,800 = 除税后溢利 162,583,172,800），回购/发行 direct；TCE/股利需 20-F/年报。结论：协议本身仍按 first-filed 年报执行，但 outcome 采集必须做附注提取工作，且不能用“标签不存在”作零值；当前仍无 outcome 数值，1 年最早读取日 2028-05-01、3 年 2030-05-01 不变。
### D132 · 2026-12-28 银行验证 outcome 采集前置：FY2025 源审计可复现化 + 读取日/证据预检

关闭读取日前可完成的工程依赖：（1）新增 `scripts/research/v4-bank-residual-income-source-audit.mjs`、US/AH 获取脚本、紧凑源快照 `scripts/research/v4-evidence/v4-bank-residual-income-source-snapshot-2025.json.gz`（内容 SHA `83d6fdfa…`；64 个原始来源文件摘要 SHA `90a3e7b2…`：31 US companyfacts + 30 A 股三表 + 3 汇丰三表）。`--check` 从已提交快照逐字节重建审计，`--check --verify-raw` 退出 0，原始 64 文件哈希与快照重建均一致；去除新增 `sourceSnapshot` 元数据后审计内容与 `559b1e6` 相同。审计证据当前 SHA `86b9bced…`（D131 记录的 `d2865281…` 是加入可复现元数据前的哈希），字段计数/结论未变，snapshot 只含 FY2025 预读数据，无 FY2026–FY2029 outcome 行。（2）新增 `scripts/research/v4-bank-residual-income-outcome-capture.mjs` 与 `scripts/research/v4-bank-residual-income-outcome-capture-plan-2026-12-28.json`：42 个 canonical issuer、41 个 modelCovered、FCNCA 保留在分母、FY2025 标准源参考缺口 38/42、最低 30 paired、当前 paired 0、outcomeRowsCaptured 0、outcomeRead=false。计划不含 outcome 金额。（3）outcome packet 预检在 2028-05-01 前不读取文件并拒绝；额外拦截 FY2028/FY2029 行早于各自读取日出现，要求每个提供的 baseline/year 行字段完整、来源 firstFiled/accession/form/filed 及 firstFiledEvidence、amount 仅数字/数值字符串、claim 连续或 verified 1:1 successor、逐字段 evidence（value 与金额一致、locator；derived 还需 formula/components）、issuer 成员与重复校验；仍调用原冻结 scorer 输出 coverage，不改变冻结协议、ledger、评分器、十年协议、30 信号或 public claim。测试使用明确标记的 2030 合成 fixture，不写真实 outcome。

新增/更新测试：source audit tests 6（新增快照/64 文件/仅 FY2025 守卫），outcome capture tests 5（读取日、future-row peek、证据/公式/金额类型/issuer 重复/unknown、30 个合成 issuer 与冻结 scorer 的最低门槛集成）；`npm run verify` 已纳入 source-audit 与 capture-plan 两项 check，README/POLICY/copy-policy 链同步。最终 `npm run verify` 退出 0：**147 test files / 1230 tests**，test:real **17/17**，lint 与静态 smoke 通过。独立复核 PASS（无 P0/P1；可选 P2 的 A/H fetcher 失败退出码已修）；仍未读取 FY2027–FY2029 outcome，最早读取日 2028-05-01、3 年 2030-05-01，最低 30 家尚未达成。
### D133 · 2026-12-28 撤回银行 residual-income driver 1–3 年前瞻验证（outcome 未读）：H1 恒等、fade 权重过小、模型/结果年份错开

在 `outcomeRead=false`、`outcomesRead=0` 时撤回冻结的银行 driver 前瞻注册作为证据用途；原协议/ledger 文件未改，仅新增旁路撤回记录。新增 `scripts/research/v4-bank-driver-validation-design-audit.mjs`、设计审计证据 `docs/evidence/v4-bank-driver-validation-design-audit-2026-12-28.json`（SHA `d8f2ae76…`）和 `scripts/research/v4-bank-residual-income-validation-withdrawal-2026-12-28.json`（SHA `efeb4c49…`）。设计审计给出三项可由冻结输入直接证明的阻断性缺陷，并另列一项战略性判断：（1）H1 恒等：`w_1=0`，46/46 个 model-covered listing、41/41 主发行人的 1 年模型路径与 constant-driver 基准完全相同；（2）fade 权重：41 个主发行人 `residualFadeYears` 最小 10、中位 13、最大 15，H2 最大权重 0.111111、H3 最大 0.222222，1–3 年窗口对 10–15 年 fade 的敏感性很低；（3）年份错位：所有 41 个主发行人 baseAsOf 为 2025-12-31，模型路径第 1 年从输入 tangibleBook（2025 账面）直接起算且被协议标为 FY2027，结果分母却是 first-filed FY2026 TCE；41 行第 1 年 beginningBook 均等于输入 tangibleBook，模型跳过 FY2026；（4，战略性判断，不是数学证明）等待依赖：最早读取 2028-05-01、三年主结果 2030-05-01，最低 30 paired，而协议 `publicClaimEffect=none`，不检验价格回报或十年安全边际。结论：不应继续为该注册读取/采集 outcome；需重新预注册时先修复年份对齐、fade 窗口/功效与独立样本问题。

另新增 `scripts/research/v4-bank-driver-historical-development-diagnostic.mjs`、紧凑历史源快照 `scripts/research/v4-evidence/v4-bank-driver-historical-development-source-snapshot.json.gz`（文件 SHA `b95c65e5…`、内容 SHA `3a416851…`）与诊断证据 `docs/evidence/v4-bank-driver-historical-development-diagnostic-2026-12-28.json`（SHA `84b27a4e…`）。这是**仅用于开发**的已消费历史 cohort 诊断：3 个 2014/2015 v4 entry-feature 文件，38 个 bank-cohort 行、24 个唯一发行人（SIC 6020–6022；排除 2 个非 12 月财年 WAFD 行）；使用 SEC first-filed 10-K 的相关事实，财年 2013–2024，全部早于注册窗口；38 行中只有 17 行有正 base-year TCE（21 行缺基线；base NI 31 行），所有指标只从该子集起算。证据标记 `evidenceUse=development-only`、`confirmatory=false`、`sampleIsConsumed=true`、`publicClaimEffect=none`、`notForFrozenRegistration=true`、`frozenProspectiveOutcomeRead=false`。H1 38/38 行模型=基准；H3 完整案例 earnings n=15、capital n=12、distributions n=5，模型/基准 MAE 几乎相同；H10 capital n=9，模型 MAE 41.06 vs 基准 27.55。它不支持银行 fade 优于 persistence，也不是独立验证，不得用于公开主张。

新增 `tests/unit/v4-bank-driver-redesign.test.js`（4 tests）；`npm run verify` 增入 design-audit 与 historical-development 两项 check，README/POLICY/copy-policy 链同步。原冻结协议 SHA `9c42b5c9…`、ledger SHA `0a398ad3…`、十年协议、30 信号、公开主张与 23 条历史 series 均未改；没有读取/评分 FY2027–FY2029 outcome。最终 `npm run verify` 退出 0：**148 test files / 1235 tests**，test:real **17/17**，lint 与静态 smoke 通过；原 capture plan 已同步标记为 `withdrawn-before-outcome-read`，preflight 对已撤回 registration 拒绝读取/评分。独立复核复审 PASS（无 P0/P1；确认 effective-ledger 守卫、文档撤回标记、17/21 baseline 覆盖披露与冻结文件未改）。
### D134 · 2026-12-28 银行首报/每股口径对账、入场前设计预检、research-preview 页面一致性

**1. 首次申报与每股/总额对账（development-only）。** 新增 `docs/V4_BANK_FIRST_FILED_SHARE_RECONCILIATION_2026-12-28.md`、`docs/evidence/v4-bank-first-filed-share-reconciliation-2026-12-28.json`、`scripts/research/v4-bank-filing-share-reconciliation.mjs` 与测试。样本为已消费 cohort 的 7 家完整银行（CBSH/BNY/FITB/ASB/SNV/PB/RF，2014→2019）和 2 家并购退出（FNFG/FMER），另复核用户点名的 CBSH FY2013。首次申报规则改为先锁定该财年最早 `form=10-K, fy=财年, fp=FY` accession，再只在该 accession 内选字段或派生。CBSH FY2013 首报为 `0000022356-14-000010`（2014-02-24）：净利归母 260,961k、优先股 0、TCE 2,062,453k、股利 82,104k、回购 69,353k、发行现金 10,242k；附注的期权/SAR 行权收款 9,426k 不是现金流发行行。旧提取器把净利 direct tag 取自 2015 比较列（数值相同），但漏掉首报发行行。7 家完整银行的基准/期末 TCE 与 H5 普通股净利不变；SNV 首报修正 FY2016 TCE 2,715,820→2,729,043k（H2 资本误差 +6.3831→+5.9255pp，−0.4576pp）和 FY2018 TCE 2,861,397→2,871,272k（H4，不影响 1/2/3/5/10）。旧历史 H5 distribution 在 38 行只有 5 个案例、本样本只有 BNY/SNV/RF；用首报逐行映射后本样本 7 家可算（FITB 五年均无普通股现金发行行，按 0 计；RF 现金流没有单列发行行，但首报附注披露 FY2015–FY2019 期权行权收款 4/11/8/11/5m，合计 39m，按 39m 计入发行现金；首报展示/现金口径已在证据 `cashFlowNote` 逐家注明）。CBSH 五年首报现金流发行行为 +1,914/−6/−8/−10/−8k，只将正数 1,914k 计为发行现金，实际分配率为 42.4663%；RF 实际分配率 71.8812%，与旧提取器合计相同，分布误差变化为 0。BNY 旧提取器只计 direct issuance 148m，首报另有 stock-option proceeds 1,340m；首报实际分配率 133.242→123.590%，分布误差改变 9.652pp。SNV 实际分配率变化 −0.1953pp。首报修复对 7 家 H5 盈利/资本误差不变，但旧 distribution 汇总不可直接沿用。每股与总额口径：CBSH 5 次 5% 股票股利（1.05^5）、首报封面期初/期末股数与并购/回购桥全部对上；模型输入每股账面与首报 TCE/股差 −2.8% 至 +16.2%；每股−总额增长差 −52.9 至 +36.7pp；PB 误差从总额 −34.8pp 变每股 +18.1pp，RF +8.9→−27.8pp，BNY 0% 资本预测（growth=0→retention=0）与实际总 25.7%/每股 57.3% 的差距说明不能把资本结构/口径差当作 fade 失败。FITB 2019 MB Financial、ASB 2018 Bank Mutual、SNV 2019 FCB、PB 2019 LegacyTexas 的换股数分别约 122.50m、19.5m、49.5m、26.228m（FITB 为按 MBFI 84,479,464 股×1.45 推算）；FNFG/FMER 2016 并购后无独立 FY2016 10-K，不能替代为收购方报表。报告明确标注 development-only、非验证、非 public claim；未读取被撤回注册的 outcome。

**2. 入场前设计预检（不通过，未注册新验证）。** 新增 `docs/V4_BANK_DESIGN_PRECHECK_2026-12-28.md`、`docs/evidence/v4-bank-design-precheck-2026-12-28.json`、`scripts/research/v4-bank-design-precheck.mjs` 与测试。只用当前 v4 入场输入和 2026 前年度历史：41 家有模型路径发行人的 model 与 constant-driver benchmark 预测差在 H1 三项均为 0；H3 中位差 earnings 0.5782pp / capital 0.9000pp / distributions 0.9762pp，H10 为 16.1394/19.3606/13.3362pp。入场前年度 ROE 变化银行内标准差中位 3.8200pp（p90 9.9371pp；41 家，缺失 EPS 跳过、不按 0 计），H3 差异低于该噪声；近期盈利的基数差（base 相对 latest FY EPS / TTM EPS / 5 年中位 EPS）中位为 0.8743 / 2.1460 / 0.7482pp，说明若目标是一年盈利应直接检验基数而非 fade。当前 42 家/41 模型覆盖、可用历史 cohort 38 行/24 银行均为已消费，未使用独立发行人 0 家。预检失败项：无 30 家未参与开发的独立样本、H1 恒等、H3 fade 差低于入场前 ROE 波动；结论 `do-not-register-new-validation`，不得据此冻结方案或开始独立评分。

**3. 研究预览发布预检与页面一致性。** `npm run research:v4:published-candidate:check-claim` 结果为 `publishedClaim=research-preview`、currentPolicy `04c9ce77…`、历史验证报告 `bfd058cf…`、`matchesCurrentPolicy=false`、`contractValid=true`、`bindingIssues=[]`、`supportedClaimForCurrentPolicy=null`、`releaseAllowed=true`；`releaseAllowed` 只允许研究预览表述，不是 validated 证据。黑盒检查 artifact 状态（197 可比+边际、3 可比但 comparisonStatus 阻断、670 情景、67 不可点估、182 拒估）后，在 `src/lib/watchlistView.js` 修复三处列表状态不一致：拒估行现在可见显示“暂无估值”而非仅 n/a；有 `comparisonStatus` 时优先显示具体状态（如“现金流情景”）；`cash_scenario` 的 value 在自选/对比页也显示（之前被置空，与个股页不一致）。`WatchlistPage/ComparePage` 增加 `list_margin_note`，`comparability_desc` 说明只有可比点估计显示安全边际；无安全边际来自 pointEstimateAllowed/comparability/quote/unit/date/status 任一条件不满足，不是漏算。新增 `tests/unit/preview-state-consistency.test.js`（5）并扩充 `tests/unit/watchlistView.test.js`（现 9），记录 `docs/V4_PREVIEW_RELEASE_PREFLIGHT_AND_UI_CONSISTENCY_2026-12-28.md`；定向 Playwright `watchlist/compare/dcf` 为 **55 passed (1.3m)**。未推送、未部署。

**4. 验证与边界。** 新增/更新测试包括 `tests/unit/v4-bank-filing-share-reconciliation.test.js`（7）、`preview-state-consistency`（5）、`watchlistView`（9）；`npm run verify` 退出 0：**150 test files / 1250 tests**，test:real **17/17**，lint 与静态 smoke 通过。独立复核先回报 2 个 P1（CBSH FY2013 把附注期权收款当现金流发行行；CBSH 五年发行现金和 RF 期权行权收款口径不完整），已按首报原文修正证据、报告和断言。独立复核确认 PASS（无 P0/P1）：CBSH FY2013 发行 10,242k、五年正数发行 1,914k / 分配率 42.4663%；RF 五年期权行权收款 39m / 分配率 71.8812% 且旧值不变；BNY 数值不变，确定性重建通过。原冻结银行协议/ledger/scorer（9c42b5c9…/0a398ad3…）、十年协议 9776e3b7…、30 信号、公开主张和 23 条历史 series 未改；未读取/评分 FY2027–FY2029 outcome；本轮没有新验证注册，没有 push/deploy。

### D135 · 2026-12-28 网站文案改用直白说法（不改变口径与披露）

按 `shuorenhua` 技能做局部修订，范围是用户可见的界面说明、警告和方法页文案；不顺手改名词、参数名、法务披露或没有问题的句子。

- `src/i18n/zh-Hans.json` / `en-US.json`：收紧 `stress_owner_note`、`stress_bank_note` 中“还剩多少余地：正数表示还有余地”的绕写；`comparability_desc` 去掉重复的“按情景阅读”壳子，`list_margin_note` 收紧“记录”措辞，并在复核后补上“历史估值/股份单位待确认”两类阻断；`signals_lead` 把“两臂/不再使用”的内部说法改成 v4、v3 的直说；`growth_zeroed_note`、`dcf_terminal_desc` 把“体制/regime”换成“经营环境/短期环境”。八成、3/1 个百分点、10% 门槛、0% 起始和估值符号含义都保留。
- `src/i18n/legal-messages.js`：`warning_SHORT_HISTORY`、`warning_NO_WINDOW_ZERO_START`、`warning_LATEST_FY_BASE`、`warning_PERSISTENT_STEP_BASE`、`warning_THROUGH_CYCLE_BASE`、`warning_BASE_CASH_CONFIRMED`、`warning_NEGATIVE_HISTORY_ZEROED`、`warning_REGIME_UNCERTAIN` 去掉“不再/而不是/这不是”的变更记录腔；`method_rule_growth` 把“两扇窗口/硬帽/regime”等内部说法改成普通说明，并保留 0%、15%、10%、五年/十年窗口和再投资上限；`method_cash_upside`、`method_rule_band` 去掉“不再/代为保守”式旁白，`method_rule_horizon` 同步换掉“体制”说法。可自然对应的英文警告和方法句也同步改写。
- 刻意保留：`rdcf_implied_desc` 的“不是采用增速/不是历史增速”、`method_legal_body` 的“不是目标价/非投资建议”、`signals_evidence_note*` 的未确认数字与仅研究声明、`仅供*` 限制、`warning_RECENT_BASE_LAG` 的旧文件说明，以及所有原因码、参数名、阈值和免责声明。没有把“不是已验证信号”改成肯定表述，没有改公开主张、冻结协议、发布门禁或历史 series。
- 测试：`tests/unit/copy-policy.test.js` 新增 1 个回归断言组，锁住 0%/3%/4%/10%/15% 等关键数字和警示在改稿后仍在；全量 `npm run verify` 退出 0（**150 test files / 1250 tests**，test:real **17/17**，lint、静态 smoke 通过）；定向 Playwright `compare/dcf/signals/watchlist` 为 **59 passed (1.3m)**。未推送、未部署。

### D136 · 2026-12-28 复核 P2 跟进：预检缺失值、证据口径与列表说明

在 `f268c12` 之后，针对同一轮复核的 P2（P0/P1 已在 `f268c12` 修复）做非结论性收尾：

- **预检缺失值。** 年度 ROE 只用 EPS 与每股账面均为数值、且账面值为正的年份；null/非数值跳过，不按 0 计，至少需要 3 个可用年度。PNFP 的 FY2022 EPS 为 null，改由 2023–2025 三年计算。41 家银行噪声中位从 3.8228 变为 **3.8200pp**，p90 9.9371pp、最大 16.7989pp 不变。5 年 EPS 中位数在偶数个年度时取中间两值均值。方法文本补充“至少 3 个可用年度”和“尺度对照不是统计功效”；重新生成预检证据。失败项仍为 3 个，`do-not-register-new-validation` 不变。
- **对账证据口径。** `firstFilingFieldChanges` 更名为 `firstFiledExampleCount`（5 条重点样例，不代表全部年度字段变更）；`oldH5DistributionMembers` 现列出 38 行中的全部 5 个案例（补 CFR@2012）；封面股数明确为首报 10-K 的 cover-page shares，不再写成 period-end 股数；证据限制项和报告第 8 节明确多数金额是脚本硬编码、没有逐字段逐年 accession 来源，确定性重建只能证明文件与脚本一致，不能替代完整原始申报审计。
- **列表文案。** `list_margin_note` 再列出“历史估值/股份单位待确认”两类安全边际阻断，与四类带 comparisonStatus 的不可点估记录对齐；比较状态优先的标签规则未动，仍不显示假 margin 或排名变化。
- **验证。** 定向 Vitest 3 files/31 tests 通过；定向 Playwright `watchlist/compare` **15 passed (28.5s)**；`npm run verify` 退出 0：**150 test files / 1250 tests**，test:real **17/17**，lint 与静态 smoke 通过。未改冻结银行协议/ledger/十年协议/30 信号/公开主张；未读 FY2027–FY2029 outcome；未 push/deploy。

### D137 · 2026-12-29 研究预览验收：折现率说明按政策版本、暂停筛选条数与本批预检

**1. 折现率说明。** `discount_rate_desc` 原来写的是 v3 的“向上取整后再加 6”，而当前 v4 `v4RateEvidence()` 是 `yield + 6` 后夹在 10%–30%。新增 `src/lib/discountCopy.js`，由交付元数据的 `policyVersion` 选择 `discount_rate_desc_v4` / `discount_rate_desc_v3`；参数弹窗优先使用当前发布记录的版本，缺失时回落到 `POLICY_VERSION`。同时也修正 `method_limit_body` 中英文里同一处旧规则，并删除未被渲染且过时的 `rate_live_note`。真实 JPM v4 记录的 `rate.yieldPct=4.98`、`equityPremium=6`、`discountRate=10.98`；旧取整路径会得到 11。新增 `tests/unit/discount-rate-copy.test.js`（2 tests）与 `tests/e2e/dcf.spec.js` 的真实 JPM 弹窗断言。

**2. 暂停筛选展示。** `signals_evidence_note_paused` 原写死“下方 85 条”，当前 `lastQualified.rows` 为 47。现改为 `{count}`，`SignalsPage` 传入当前参考 `rows.length`，中英文同步；`tests/e2e/signals.spec.js` 与 `tests/e2e/upload-gate.spec.js` 断言页面显示 47 条而不是旧常量。

**3. 本批本地预检。** 用 `/valueprobe/` 子路径、直接传输、站点 URL 构建拟发布 `dist/`。交付 release `99d122e118936ad21f00`，publish batch `892f23ab6f6a5ef6f2e34139eb8531d314fe3448eb45ae50a970b0e20045cd52`，数据日 2026-12-24；policy hash `04c9ce77…`；1119 条中 937 有值、182 拒估。新增 `scripts/preview-release-preflight.mjs` 与 npm `preflight:preview`，证据 `docs/evidence/v4-preview-release-preflight-2026-12-29.json`：详情/summary 的 value、margin、comparisonEligible 与 `publishedRow` 标签 1119 条全部一致，无 margin 泄露，无缺报价日或快照日期不一致。主展示状态：197 可比+边际、25 具体 comparisonStatus、652 情景、63 不可点估、182 拒估。报价日 12-21 146 条、12-18 971 条、12-01 1 条、12-02 1 条；相对批次日只有 TECH、AES 两条触发 STALE_PRICE，且与重新计算一致。暂停信号为 0 条当前 / 47 条参考，state/paused 与信号 SHA 一致。

**4. 检查与决定。** 构建后上传门前置检查 **9 passed**（含 JPM 折现率、暂停筛选），`smoke:pages -- --built` 全部通过，四个定向 Playwright 套件 **60 passed (1.4m)**；`npm run verify` 退出 0：**151 test files / 1252 tests**，test:real **17/17**，lint 与静态 smoke 通过。公开主张仍是 `research-preview`，历史验证 `matchesCurrentPolicy=false`、`status=blocked`，`releaseAllowed=true` 只允许研究预览。验收日 2026-12-29 上，1119 条报价全部超过 7 天（最新 12-21，最早 12-01），因此本次**决定不推送、不部署**；等刷新报价后的新批次重新跑同一预检，或收到明确发布指令后再决定。报告见 `docs/V4_PREVIEW_ACCEPTANCE_2026-12-29.md`。

### D138 · 2026-12-29 银行评分字段首报来源最小验证、PB 更正与预检输入冻结

**1. 三行来源验证。** 新增 `scripts/research/v4-bank-first-filed-provenance.mjs`、源数据 `scripts/research/v4-evidence/v4-bank-first-filed-scoring-source-2026-12-29.json`、证据 `docs/evidence/v4-bank-first-filed-scoring-provenance-2026-12-29.json` 和报告 `docs/V4_BANK_FIRST_FILED_SCORING_PROVENANCE_2026-12-29.md`。只覆盖 CBSH、BNY、PB 三家已消费历史样本；每家记录 26 个评分金额（TCE 2014–2019，普通股净利润/现金股利/回购/现金发行 2015–2019）和 6 个期末股数。每个组成项可回到首报 accession、filed 日期、10-K 索引 URL、报表、行标签、XBRL 标签（如适用）、报告期、报表原单位、换算倍数和 USD 值；所有 78 个金额记录都来自该年首报 accession，未使用后续年报比较列。

**2. 发现与更正。** (a) CBSH FY2018 首报资产负债表文本为 111,886,450 股已发行，但 SEC companyfacts 同一 accession 的 `CommonStockSharesIssued` 为 11,886,450（少一位）；证据用报表文本，不用 XBRL 值。CBSH 现金流股票计划发行行 2016–2019 年为 −6/−8/−10/−8 千美元，按正数毛额规则不计入发行，只有 2015 年 +1,914k 计入。 (b) PB 旧五年回购 247,655k 与首报现金流不符：2015 无该行、2016 为 51,057k、2017/2018 为 0、2019 为 94,484k，合计 **145,541k**；实际分配率由 56.3979% 改为 **48.6129%**。旧证据、旧报告、源码和测试已同步更正并在旧报告顶部加追注。 (c) PB 2019 LegacyTexas 并购在首报权益变动表发行 26,228,148 股（非现金，约 1,797,944k）；不计入现金普通股发行（该项仍为五年 1,216k），计入期末股数。股数滚动 69,846,825 + 26,228,148 + 144,277 − 1,473,231 = 94,746,019。

**3. 同日期实际股数与每股账面。** 期末股数改用首报同一日期实际在外股数（CBSH 为首报资产负债表已发行股数−库存股；BNY/PB 为 12 月 31 日 `CommonStockSharesOutstanding`）；封面股数只作对照。CBSH/BNY/PB 2019 实际期末股数分别 112,349,653 / 900,683,038 / 94,746,019；2014 年分别 96,463,490 / 1,118,227,559 / 69,779,565。2014/2019 实际 BVPS：CBSH 21.137925/25.291088、BNY 12.415183/19.371965、PB 18.797595/28.083080。CBSH 同口径五年每股增长用 1.05^5 调整股数后为 52.7044%（旧封面口径 53.0309%），BNY 56.0345%（旧 57.2581%），PB 49.3972%（旧 49.9438%）。旧报告每股部分为封面口径，三家以新报告为准，其余四家尚未重做。

**4. 预检输入冻结。** 新冻结文件 `scripts/research/v4-evidence/v4-bank-design-precheck-inputs-2026-12-28.json`，SHA-256 `027e35b6344a29b574bd4fc1e11968aca0e4460887edd1c8e17b127ba0d65b05`，包含 41 家入场输入、年度 EPS/每股账面序列及 v4/ledger/historical/41 快照来源哈希。`v4-bank-design-precheck.mjs` 改为读取该文件并校验锁定哈希及 ledger/historical 哈希，不再读 public/data；输出数值不变：噪声中位 3.8200pp、p90 9.9371pp，失败项和 `do-not-register-new-validation` 不变。未来批次应另存新日期文件，不能覆盖。

**5. 扩展决定与验证。** 三家最小链路已跑通，但出现需人工判断的三类边界，且历史样本已被开发消费；**暂不扩展到其余四家**，等样本盘点（见 D139）决定优先路线。新测试 `tests/unit/v4-bank-first-filed-provenance.test.js`（6 tests）；`v4-bank-filing-share-reconciliation.test.js` 增加 PB 更正和冻结预检断言。定向 lint/unit 通过；`npm run verify` 退出 0：**152 test files / 1258 tests**，test:real **17/17**，lint 与静态 smoke 通过。未读取 FY2027–FY2029 outcome，未注册新验证，未推送或部署。

### D139 · 2026-12-29 银行下一财年 EPS：未使用成熟样本 0 个，停止冻结

**1. 样本盘点。** 新增 `docs/evidence/v4-bank-earnings-sample-inventory-2026-12-29.json` 与 `docs/V4_BANK_EARNINGS_SAMPLE_INVENTORY_2026-12-29.md`。只使用入场元数据、冻结的入场前年度序列和既有报告中的使用状态；未联网获取新的银行名单，未读取 post-entry outcome。当前 42 簇 / 41 模型覆盖 / 47 listing（46 模型覆盖）对应首个完整入场后财年 FY2027，尚未成熟。当前 42 家与已消费历史 24 家重叠 7 家（BNY、CBSH、FITB、JPM、PB、RF、VLY），与 2015 入场特征文件重叠 10 家，与更宽的 DIA/PIT 面板重叠 AXP、JPM。历史 24 家 / 38 行、2015 三份入场特征文件（689 行 / 547 个唯一 CIK，银行 cohort 从中抽取）、11 个 DIA/PIT 面板、MidCap 2016（129 个报价匹配入场行 / 113 个 v3 估计）、SPY 2011-09-30 一次性检验、Russell 1000 2015（1,031 roster / 211 锁定成员）、2013 supplemental 均已消费或已用于先前研究/预览。2013–2015 财务 SIC 名单 38 行中有 21 家银行：11 家已在历史队列、10 家在当前 universe、3 家（BBT、CMA、STI）两者都不在；它不能构成新的 30 家银行样本。**合格的新鲜成熟独立样本为 0。**

**2. 字段覆盖与样本量。** 当前 42 家的既有 FY2025 源审计显示五字段全部可由标准源完成的只有 4/42，其余 38 家至少一项需附注；历史 24 家 / 38 行中 base TCE 为正的 17 行、base 普通股净利润可用 31 行。第 2 项对 CBSH/BNY/PB 的 78 个评分金额行 + 18 个股数行验证了首报路径，但都是已消费银行，不计入新样本。

样本量规划：以 40 家（1 家可用年度少于 6 个被排除；40 家预测年份均为 2025-12）的入场前年度序列，用 1–5 线性加权的五年 EPS 作为归一化代理（非完整 v4 base，未加 quality/trend），预测下一财年 EPS。代理误差中位数 2.2643pp，上一财年 EPS 1.7452pp，五年中位数 1.9308pp；配对平均改善 −0.6308pp（对上一财年）/ +0.0338pp（对中位数），标准差 2.1884 / 1.0978。按规划 MMI 0.50pp、单侧 α=0.05、80% power，所需配对发行人数对上一财年 **119**、对五年中位数 **30**；两个基准同时作为共同主要终点（Bonferroni α=0.025）时为 151 / 38。MMI 取 0.25 / 0.5 / 0.75 / 1 / 1.5pp 时，所需数分别为 474 / 119 / 53 / 30 / 14（上一财年）与 120 / 30 / 14 / 8 / 4（中位数）。当前 41 家模型覆盖银行可检测的改善约 0.85pp / 0.43pp；等权代理下 0.5pp 所需数变为 213 / 21 家，且平均表现更差。**0.50pp 是规划假设，不是冻结门槛。**

**3. 决定。** 没有成熟、未消费、发行人独立的银行样本，**不冻结新协议、不评分**；不把首报来源验证扩展到其余四家历史银行；当前自动筛选继续暂停，公开主张仍为 `research-preview`。按代理，即使当前 41 家以后成熟，对上一财年的 0.50pp 改善也达不到所需样本量（119 家）；对中位数单独比较时 30 家门槛虽可能满足，但当前样本仍不成熟、不独立且非未使用。长期回报收敛、十年公允价精度和恢复自动筛选各自需要独立证据，本清单不能替代。下一轮若继续，须先取得决策日晚于 2018 年、发行人独立、已有完整 FY+1 首报普通股 EPS 与股数的名单，冻结入场输入后再盘点与估算样本量，满足条件前不注册协议。

**4. 验证。** `npm run verify` 退出 0：**152 test files / 1258 tests**，test:real **17/17**，lint 与静态 smoke 通过。第 3 项只新增报告和证据 JSON，没有新增产品代码或测试；未推送或部署。

### D140 · 2026-12-29 成熟软件首报对账：SBC 口径换掉唯一可比发行人；不建软件专用模型

**1. 样本和工件。** 按用户 2026-12-29 的下一行业指示，固定成熟软件五家 ADBE、ADSK、CRM、NOW、PAYC；模型基线为本地 v4 `generatedAt=2026-12-24`（SHA-256 `c41e9c7262e338cf7a69f5ceda9ae317dcde2ff8e22c345d934cf952ec58f967`），来源切点为 2026-12-24。新增冻结样本 `scripts/research/v4-evidence/v4-software-sample-freeze-2026-12-29.json`（SHA-256 `47530f9cc38e4a866d24859950bea083548d416aba39310d9d0b976430563828`）、首报来源 `scripts/research/v4-evidence/v4-software-first-filed-source-2026-12-29.json`（SHA-256 `3d3ad61e180039a8baa8175ec6dd143f757c0a8baa7cf2a7343b8e74f60ac970`）、证据 `docs/evidence/v4-software-first-filed-reconciliation-2026-12-29.json`、构建/检查脚本 `scripts/research/v4-software-first-filed-reconciliation.mjs`、单测 `tests/unit/v4-software-first-filed-reconciliation.test.js`，以及 `docs/V4_SOFTWARE_FIRST_FILED_RECONCILIATION_2026-12-29.md`。只使用 2026-12-24 前已提交的最近三个完整财年的首次申报 10-K；未读 post-2026-12-24 申报或任何未来结果。NOW 的 5-for-1 拆股（2025-12-17 生效）按 FY2025 10-K 追溯调整；其余四家本窗口无拆股。

**2. 当前为什么是可比值或情景值。** 五家基线都能由当前引擎精确重放（值、排序后的 warnings 一致）：5/5 有值、0 拒估；只有 **PAYC 可比**（值 160.51，margin −51.39%，无阻断理由），其余四家为情景。ADBE（271.82）与 CRM（161.58）为 `cash-conversion-proxy`，有 `V4_PROXY_PATH` 与 `V4_CASH_PROXY_UNINDEPENDENT`，共同原因是 tangible book 为负（−4.0492、−5.8724）、funding ROE 不可得，只能用现金/earnings 推导 payout，同一现金观测又用于现金核对。ADSK（63.45）为 `assumed-payout-proxy`，只因 `V4_PROXY_PATH` 阻断；NOW（35.32）走 `owner-funding-consistent`，但现金核对值 75.83 与主值的模型比较差距 72.89% 超过 50%，触发 `V4_MODEL_DISAGREEMENT`。允许项 `V4_BASE_TREND_ADJUSTED` 不阻断。

**3. 首报对账。** 15/15 个年度的 FCF/股、SBC/股、D&A/股可由首报复现，最大绝对差分别为 **$0.0009 / $0.0001 / $0.0008**（供应商值四舍五入和 PAYC FY2023 后续 10-K 以百万列示造成的小差额）；v4 现金中位数 5/5、首报 FCF 中位数 5/5 一致。核心字段（OCF、capex、SBC、D&A、加权稀释股数、期末股数、回购现金）15/15 均有；并购现金 12/15（PAYC 三年无该行，仅在敏感性中按 0 处理并逐行标记）。**PAYC FY2024 的 SBC −$22.9m 是真实的**：首报和 FY2025 比较列一致，FY2024 10-K 说明 2024-02-07 因 1.61m 限制性股票被没收而冲回 $117.5m 此前确认的 SBC；现有 ownerCashBridge 把负 SBC 判为 `missingFields: share_based_comp_per_share`，不是供应商符号错。**资本化软件没有形成 capex 之外的调整**：ADSK 明示无重大金额，NOW 的开发成本在不可行前费用化且无重大资本化，ADBE/CRM 三份 10-K 未见单独资本化软件现金行，PAYC 的资本化软件增加额 $96.7m/$125.7m/$152.9m 已含在物业设备（capex）中，不能再加。三年现金合计（百万美元）：ADBE OCF 25,389/capex 722/SBC 5,493/并购 17/回购 25,181；ADSK 5,372/114/2,174/895/3,049；CRM 38,322/1,988/9,479/12,084/28,045；NOW 13,109/2,414/5,305/1,479/3,074；PAYC 1,697.8/656.4/225.6/0/734.9。期末实际股数变化：ADBE −9.23%、ADSK −0.93%、CRM −4.33%、NOW **+2.31%**、PAYC −3.06%；首报加权稀释股数变化同向。现有 owner-cash 诊断只在 funding-consistent 路径计算：NOW 完整、PAYC 因负 SBC 不完整、其余三家未计算。

**4. 单一口径敏感性。** 每次只改一个口径并跑当前 v4 引擎；点估覆盖在所有变体中都是 5 有值/0 拒估/1 可比/1 margin，变化的是唯一可比公司的身份。**(a) 现金扣 SBC**：ADBE 271.82→**245.49**（区间 193.99–417.65→175.20–377.19，−9.69%），cash base 17.5072→13.4311；ADSK、CRM 主值不变；NOW 转为可比（cash base 3.277→1.6016，比较差距 4.81%），PAYC 转为情景（cash base 6.0573→5.1554，`V4_CASH_SHORTFALL`，119.30 低于中点 160.51 的 75%）。**(b) 现金扣并购**：所有主值/区间/资格均不变；cash base ADSK 7.2212→5.6111、CRM 12.7659→9.5691、NOW 3.277→3.1686，ADBE/PAYC 不变。**(c) SBC+并购（补充联合透镜）**：CRM 161.58→**138.82**（区间 114.86–249.24→98.68–214.13，−14.09%），NOW 保持可比，其他主值不变。**(d) 期末实际股数替换加权稀释股数用于 FCF/股**：cash base 分别为 ADBE 17.8526、ADSK 7.3224、CRM 12.9252、NOW 3.3077、PAYC 6.1002，主值/区间/资格无变化。**资本化软件**为不可加的零调整。没有变体增加点估覆盖；老 owner-cash 覆盖一直为完整 1（NOW）、不完整 1（PAYC）、未计算 3。

**5. 决定。** 不建设软件专用模型、不改 policy/主值/区间/信号/公开主张，也不启动新验证。ADBE/ADSK/CRM 的 proxy 阻断来自负有形账面和缺失正 funding ROE，属跨行业的资产/回报锚点问题。最优先的共用修复候选是 **SBC 一致的现金交叉核对/cash-conversion payout**（把现有 owner-cash 逻辑覆盖到所有 owner 路径，固定股数口径，先在更广 universe 做影子并独立评审）；它不提高本样本的点估数量，且会降低 ADBE 主值、交换 NOW/PAYC 的资格，必须独立评审后才能动 headline。第二是**并购现金 envelope**（不自动进主值）；PAYC 负 SBC 保留逐家说明，仅改善诊断的缺失/一次性标签。长期回报收敛、十年公允价精度和恢复自动筛选仍需各自独立证据；本轮不进入上游油气，待软件结论和修复范围确认。

**6. 验证。** `npm run verify` 退出 0：**153 test files / 1265 tests**，test:real **17/17**，lint、数据检查与静态 smoke 通过；新增 `tests/unit/v4-software-first-filed-reconciliation.test.js`（7 tests）。`npm run research:v4:software-first-filed:check` 退出 0。未推送或部署。

### D141 · 2026-12-29 成熟软件对账验收修正：归档复算与缺失语义

**1. 背景。** 验收复核 `333e020` 发现两项工程问题：(P1) 复算直接读实时 `public/data/intrinsic/v4.json` 与五家快照并要求哈希与历史批次一致，正常行情刷新（即使只改样本外公司报价 0.01 美元）会让全量单测失败；(P2) 缺失字段以 `?? 0` 参与差额，两边都缺时差额为 0 被判匹配（删除 ADBE FY2023 首报 D&A 与快照对应字段后仍报 15/15）。验收同时确认 15 份首报、30 个文档哈希、243 条原始数值核对通过，SBC 口径结论保留，暂不支持软件专用模型。

**2. P1 修复：冻结归档复算。** 新增 `scripts/research/v4-evidence/v4-software-reconciliation-archive-2026-12-29.json`（SHA-256 `29b6e2b8c713a2519c946e9a070cae32867d5483aacad2a225b5132fcf914e1a`），内含五家公司原始快照全文、对应五条 v4 估值条目、利率、generatedAt/policyVersion/policyHash 与样本冻结哈希。`v4-software-first-filed-reconciliation.mjs` 改为只读该归档（不再读实时 V4_PATH 或快照），并校验归档与样本冻结、v4 哈希、各快照哈希一致；证据 `modelState` 改为 `{source:'archive', archive:{file,sha256}, archivedModel:{…}, liveDataRead:false}`。实时 `public/data` 变化不再影响历史复算。

**3. P2 修复：缺失/明确为零/匹配分态。** 新增导出 `compareProviderField(firstFiled, provider)`，返回 matched / mismatched / missing-first-filed / missing-provider / missing-both；只有两边都是有效数值才计入匹配。每行新增 `firstFiledStatus`（fact-present / fact-zero / fact-absent）与 `providerComparison`；`providerWithinTolerance` 要求 FCF/SBC/D&A 三项全 matched。checks 新增 `providerRowsMatched`、`providerRowsWithMissingFields`、`providerExplicitZeroDisclosures`（ADBE FY2023/FY2024、ADSK FY2026 并购明确为零）。并购现金缺行继续按“已披露缺失按零处理”单独标记 `acquisitionStatus=disclosed-absent-treated-as-zero`（PAYC 三年），与明确为零区分。OCF/capex/SBC 缺失时每股值保持 null，不再以 0 参与差额。

**4. 测试与验证。** 单测由 7 项增至 10 项：新增 compareProviderField 九种分态、归档来源不读实时数据（源码扫描 + modelState 断言）、删除 ADBE FY2023 D&A 后匹配数 15→14 且该行 missing-first-filed。`npm run verify` 退出 0：**153 test files / 1268 tests**，test:real **17/17**，lint、数据检查与静态 smoke 通过；`research:v4:software-first-filed:check` 退出 0。对账数值、敏感性结果与决定均未改变；未推送或部署。

### D142 · 2026-12-29 上游油气样本与数据可用性盘点（停在诊断）

按用户 2026-12-29 指示，软件线后续并行推进上游油气盘点。新增 `docs/V4_OILGAS_DATA_AVAILABILITY_INVENTORY_2026-12-29.md` 与 docs/README 索引。结论：当前 v4 工件与 watchlist 中可识别油气上游/综合公司 17 家，用户首批 EOG、DVN、COP、FANG、OXY 均为 `ok`，PSX 为 `refused`（CAPPED_GROWTH、MODEL_CAVEAT）不宜纳入首批。现有快照 `financials.annual`/`history` 只有财务报表字段（EPS、FCF、D&A、SBC、账面、OCF、capex 等），**缺产量、实现售价、套保与维持产量所需资本开支**；edgar-xbrl 已对油气单独使用 `PaymentsToAcquireOilAndGasPropertyAndEquipment` 并排除其他 capex 概念。仓库另有 2013–2015 已消费的证实储量/runoff 历史研究（proved-reserve-runoff），不能当新鲜样本。**决定：本轮停在盘点，不选定最终样本、不注册协议、不读取未来结果；跨周期油气现金流研究需先做运营数据采购并冻结首报口径。** 纯文档变更，无代码或测试改动；未推送或部署。

### D143 · 2026-12-29 跨行业 SBC 现金口径影子评估（诊断，不改模型）

按用户 2026-12-29 验收后指示，在比五家软件更广的样本上评估“扣 SBC 现金”口径。新增 `scripts/research/v4-sbc-cash-shadow.mjs`、证据 `docs/evidence/v4-sbc-cash-shadow-2026-12-29.json`、报告 `docs/V4_SBC_CASH_SHADOW_2026-12-29.md`、单测 `tests/unit/v4-sbc-cash-shadow.test.js`（5 tests，只读证据核对不变量，不在测试套件内重放全样本）、package 脚本 `research:v4:sbc-cash-shadow(:check)` 与 docs/README 索引。

**范围与方法。** v4 工件（2026-12-24）中全部 `status=ok` 且非 residual-income 的所有者路径公司 **857 家**（跨行业）。对每一同时有 FCF 与 SBC 的年度设 `FCF=round4(FCF−SBC)`，股数不变；负 SBC 冲回按原值扣除。变体与同快照 fresh 基线比较，fresh 基线又与已发布工件做时效核对：**857 家基线重放全部一致（currency 0 失配）**。713 家至少一年可扣，其中 627 家扣减触及现金基数并产生下游影响，86 家落在现金基数窗口外、无影响（如实计数）。

**结果。** 估值/区间变化 **71 家，全部下降、无上升**（最大 DY −40.88%、AVGO −28.12%、PTC −25.24%）；可比资格变化 **28 家**（20 家 comparable→scenario：AMZN、META、WMT、GME、PAYC、PINS、XYZ 等，因现金核对值新增 MODEL_DISAGREEMENT/CASH_SHORTFALL；8 家 scenario→comparable：NOW、VRTX、ZM、MTSI、EPAM、EVR、HLI、TTC，因现金核对值靠近盈利值移除分歧）；margin 变化 99 家；MODEL_DISAGREEMENT 新增 28、移除 53。按路径：cash-conversion-proxy 148 家中 69 家估值变化（payout 由 cashBase 推导），owner-funding-consistent 481 家中 2 家估值变化（NWSA、MRK，经 `CASH_CONFIRMED_FALLBACK` 的 `min(eps,cashBase)` 传导，属模型既有行为）、28 家资格变化，assumed-payout-proxy 84 家估值不变。估值变化**不与 SBC 大小成正比**：≥60% SBC/OCF 的 16 家估值变化为 0（多在所有者路径或 payout 被封顶）。

**重复计入规避。** 扣 SBC（现金成本口径）与预测未来稀释是捕捉同一股权激励成本的两种替代方式，不能叠加。本影子用“扣 SBC + 稳定稀释股数”，明确不另加未来稀释预测；v4 主值用已扣 SBC 费用的盈利基数，现金只作交叉核对，cash-confirmed 基数 `min(eps,cashBase)` 中 eps 已含 SBC，故不重复。若改用稀释口径须停止从现金扣 SBC。

**决定。** 仅诊断影子：**不采纳口径、不改任何已发布值/区间/资格/policy/信号、不注册验证、不恢复自动筛选。** 下一步评审聚合与按路径变化，决定是否就扣 SBC 口径提正式提案；若提，需冻结影子并独立评审后才动 headline。`npm run verify` 退出 0（含本单测）；未推送或部署。

### D144 · 2026-12-29 软件对账 null 金额收尾（小修）

验收复核 P1/P2 通过后发现同一缺失案例的下游问题：仍会算出每股股东现金、摘要仍写“15 行全部匹配”，且“首报记录保留标签但金额为 null”被当作“明确披露为零”。修复 `v4-software-first-filed-reconciliation.mjs`：`asNumber` 与 `daCandidates` 不再把 null 金额经 `Number(null)=0` 当成有效值——标签在、金额 null 判 `fact-absent`（并购另设 `label-present-amount-null`）；现金桥在所需组件缺失年份将 owner-cash / capex-envelope 均值置空并记录 `missingFirstFiledCoreFields`；摘要 `providerReconciliation` 改为按实际匹配计数动态生成，与对账表结论一致。五家冻结数据的数值与匹配结果不变（[271.82, 63.45, 161.58, 35.32, 160.51]、15 行全匹配）。单测增至 11 项（新增“标签在、金额 null”传递用例）。报告第 7 节已记录。`npm run verify` 退出 0（154 test files / 1274 tests，test:real 17/17）。未推送或部署。

### D145 · 2026-12-29 SBC 影子提案前置：归因修正、三作用点分开、输入清单

按用户 2026-12-29 反馈，提交独立评审前完成前置并补三作用点归因，均停在诊断阶段、不改公开估值。

**1. 修正 86 家“现金结果未变”归因。** 此前报告笼统归为“扣减落在现金基数窗口外”。重新核对（证据 `aggregates.noEffectCategorization`）：**80 家现金基数原本不可用**（基线 cashBase 为 null，扣减无可改变；其中 **76 家近三年现金年度确有非零扣减**，现金基数仍为 null 是因 v4 现金基数的对齐/连续财年/中位数为正等条件未满足，并非扣减在窗口外）；**4 家确实落在窗口外**（ALV、ETN、RLI、RRC）；**2 家中位数未变**（SFD、SARO）。76 + 2 = 78 家近三年现金年度有非零扣减，与用户人工核对一致。

**2. 三作用点分开归因。** 扣 SBC 只改 cashBase，但它在引擎里有三个消费点（证据 `aggregates.mechanismSummary` 与逐家 `mechanism`）：现金交叉核对（713 家适用、627 家变化；其中 642 家估值未变，为纯交叉核对效应）、派息比例（cash-conversion-proxy 148 家适用、69 家 payout 与估值同动）、现金约束盈利基数（CASH_CONFIRMED_FALLBACK 7 家适用、NWSA 与 MRK 2 家基数与估值同动）。估值变化归因：69 家派息、2 家盈利基数、642 家不变。多作用点并存的公司仅凭快照无法完全隔离，真正单作用点隔离变体需引擎级诊断钩子，列为下一步。缺失年度不扣减并计数、明确零值扣减零、负 SBC 冲回按原值扣减，分别处理。

**3. 冻结输入。** 影子读取已提交 v4 工件与 `public/data` 快照；证据 `inputManifest` 钉住本次 v4 文件哈希与 857 家快照哈希，快照刷新可被检测，刷新后应重新生成得到新诊断。857 家快照全文约 30MB+ 不宜逐字节入库，以“已提交证据 + 输入清单”方式冻结。

**4. 提案方向。** 用户认可立研究提案、暂不改公开估值；首版提案先评估“扣除 SBC 后的现金交叉核对”，把派息比例与现金约束盈利基数变化单列。报告 `V4_SBC_CASH_SHADOW_2026-12-29.md` 第 3.1、3.6、5、6 节已更新。`npm run verify` 退出 0（154 test files / 1274 tests，test:real 17/17）。未推送或部署。

### D146 · 2026-12-29 上游油气公开数据小批量试采 setup

按用户 2026-12-29 指示启动上游油气公开数据小批量试采，先做 EOG、DVN、FANG。新增 `scripts/research/v4-evidence/v4-oilgas-trial-filings-2026-12-29.json`、报告 `docs/V4_OILGAS_TRIAL_COLLECTION_2026-12-29.md` 与 docs/README 索引。

**身份核验（关键）**：用 SEC company_tickers.json 解析 ticker→CIK 并与 submissions 实体名交叉核对。EOG=821189（EOG RESOURCES INC）、DVN=1090012（DEVON ENERGY CORP/DE）、FANG=1539838（Diamondback Energy, Inc.）。**纠正一处错误**：最初假设的 FANG CIK 1547903 解析为 NMI Holdings, Inc.（房贷保险），非 Diamondback；在任何提取前拒绝并改用 1539838。

**选年与目标**：FY2014（高，WTI 约 $93/桶）与 FY2016（低，约 $37/桶），FY2020 记为极端低点备选。每家取该财年最早提交的 10-K：EOG 0000821189-15-000010 / 0000821189-17-000017；DVN 0001193125-15-056497 / 0001564590-17-001607；FANG 0001539838-15-000005 / 0001539838-17-000009。六份主文档已抓取并记录完整 SHA-256（本机临时目录），accession/URL/哈希/提交日冻结入证据；原始 SEC 文档不入库。

**数据点与口径**：分品种产量、套保前实现售价、套保结算损益、总资本开支，逐项记录来源/单位/口径；维持产量所需资本开支单列为公司披露/模型估算/不可得，不静默推断。初步扫描 EOG FY2014：井口产量与价格在 Item 1 与 Item 7 MD&A，套保在附注 12 与 MD&A 价格敏感性段，总 capex 在现金流量表。

**状态**：试采 setup 完成；四类数据点的完整提取与维持性资本开支归类在后续轮次继续，三家跑通后扩 COP、OXY 与完整周期；若公开来源有实质缺口再评估付费数据。公开来源、诊断性质，不改公开估值/policy/信号，不读取未来结果。未推送或部署。

### D147 · 2026-12-29 上游油气试采四类数据点提取

按用户 2026-12-29 指示完成 EOG/DVN/FANG × FY2014（高）/FY2016（低）共 6 份首份 10-K 的四类数据点提取。新增 `scripts/research/v4-oilgas-trial-extraction.mjs`、证据 `docs/evidence/v4-oilgas-trial-extraction-2026-12-29.json`、报告 `docs/V4_OILGAS_TRIAL_EXTRACTION_2026-12-29.md`、单测 `tests/unit/v4-oilgas-trial-extraction.test.js`（8 tests）、package 脚本 `research:v4:oilgas-trial-extraction(:check)` 与 docs/README 索引。

**提取与口径**。资本开支与套保利润表值取自 SEC companyfacts，按 tag/accession/财年钉住并程序化复核（0 失配）；分品种产量、套保前实现售价、套保结算现金流取自 10-K HTML 表格定向解析。逐项记录来源/单位/口径。EOG 产量 2014→2016 由日度改年度（单位不可直接跨比）；DVN 单列沥青；套保前价格 EOG 脚注、DVN“without hedges”行、FANG“Average Prices”行均明确为套保前。

**口径缺口（如实标注，不强行统一）**：FANG 单一 XBRL tag（2014 $845.8m）低估公司披露总 capex（$1,403.4m，含租权收购 $903.5m），因租权收购单独 tagging，取公司披露总额为准；DVN 两个 capex tag 口径不同（ProductiveAssets 较宽/PP&E 较窄），且其非 GAAP“capitalized costs including acquisitions”与单位套保结算表不能简单对账，需衍生品/收购附注定口径，已标记待核；EOG/FANG 商品衍生品不套用 hedge accounting，结算取已结算现金流并与利润表 mark-to-market 分开。

**维持性资本开支**：六份 10-K 均未披露，一律归类 unavailable-without-model（需 D&A 代理或递减型 capex 模型估算），不静默推断。交叉核对：DVN 2014 总产量 673 MBoe/d 与 EOG 2014 油价 $92.58 在两份 10-K 间一致；FANG 2014 衍生品净额 $127.5m = 现金结算 $10.4m + 未实现 $117.1m。`npm run verify` 退出 0。三家跑通后扩 COP、OXY 与完整周期。诊断/试采，不改公开估值/policy/信号，不读取未来结果。未推送或部署。

### D148 · 2026-12-29 对照试验记录规则 v0.2 与 DVN/FANG 口径已核实修正

按用户 2026-12-29 下一阶段指示（首要目标改为帮助用户判断一只股票值不值得继续研究、并找出最可能改变判断的证据），新增 `docs/WATCHLIST_COMPARISON_RECORDING_RULES_2026-12-29.md`（v0.2，按用户四点意见修订：可计算翻转条件与证据触发条件分开记；EOG 留作练习例并统一为“当前先补证据”、$5.47 为中点与市价差额，维持性 capex 与油价临界点留空；单人主试验 12 只 6 对、每只只做一次；10 分钟为首轮截点、追加时间单列）。试验用的报价/财报/估值版本在开始前一次性冻结；正式样本由用户从真实自选定。

**已核实、已收录的口径修正**（对照首份 10-K 原始披露，写入提取证据、报告与规则 §8）：
- **DVN**：现金流量表把 “Capital expenditures”（`PaymentsToAcquireProductiveAssets`，2014 $6,988m / 2016 $2,330m）与 “Acquisitions of property, equipment and businesses”（`PaymentsToAcquirePropertyPlantAndEquipment`，2014 $6,462m / 2016 $1,641m）**分列**，不得合并；非 GAAP“capitalized costs, including acquisitions”（2014 $13,559m）为两者之和口径，仅作对照。衍生品附注明确现金结算为已实现损益、公允价值变动另计，分列记录；剩余缺口是 DVN 未披露结算总额美元数（仅单位结算）。
- **FANG**：2014 总 capex 约 $1,403.4m = 钻完井及基础设施 $498.3m + 租权/矿权收购 $903.5m（2016 总 capex $1,180.1m、未披露分拆）；单一 XBRL tag（$845.8m / $611.3m）不等于任一分量，租权收购与钻完井及基建支出分列。

提取脚本与证据已重建（XBRL 复核 0 失配），单测由 8 项增至 9 项（新增 DVN 分列断言、FANG 分拆断言）。公开估值/policy/信号不变；自动筛选暂停；公开主张维持 `research-preview`；未推送或部署。

### D149 · 2026-12-29 对照试验 12 只样本与冻结清单

按用户 2026-12-29 指示「正式样本由你从真实自选里定」，从用户候选清单（2026-12-24 v4 工件扫描所得）中选定 **12 只、6 对**样本并冻结，新增 `docs/evidence/v4-watchlist-comparison-freeze-2026-12-29.json`、报告 `docs/WATCHLIST_COMPARISON_SAMPLE_AND_FREEZE_2026-12-29.md`、单测 `tests/unit/v4-watchlist-comparison-freeze.test.js`（6 tests）与 docs/README 索引。工作区无单独个人自选文件，故以用户候选清单为自选池；若名单有并非真正跟踪者由用户开跑前替换。

**覆盖**：可比市价低于下沿 2（DVN、600036）、区间内 2（QCOM、600519）、高于上沿 2（JPM、COST）、情景值 2（COP、ADBE）、有值不可点估 1（AMD）、拒估 3（SNOW 负 EPS、FCNCA 盈利基数不足、V 单位未对账，原因各异）。

**配对与轮换**：按同行业/同取证难度配 6 对——P1 上游油气 DVN(简单)/COP(VP)、P2 半导体 AMD(简单)/QCOM(VP)、P3 银行 600036(简单)/JPM(VP)、P4 软件 SNOW(简单)/ADBE(VP)、P5 消费 600519(简单)/COST(VP)、P6 金融 V(简单)/FCNCA(VP)；各 6 只，先做哪只轮换（P1/P3/P5 先简单、P2/P4/P6 先 VP）；每只只做一次，10 分钟首轮截点。

**冻结**：v4 工件（generatedAt 2026-12-24，SHA-256 钉住）、12 家快照 SHA-256 与报价日期（美股多为 2026-12-18、COP 2026-12-21、A 股 2026-12-21）、美股最新 10-K/10-Q（截至 2026-12-24，accession 见证据）、A 股快照年度与 TTM 来源、选样时已知的估值状态（作为已知信息）。练习例 EOG 不计入正式结果。规则 §1 措辞同步改为「样本由助手从候选清单选定」。`npm run verify` 退出 0；不改公开估值/policy/信号，自动筛选暂停，公开主张维持 `research-preview`；未读取未来结果；未推送或部署。

### D150 · 2026-12-29 暂停 12 只对照试验；修正 DVN 套保结算总额与 FANG 2014 capex 口径

按用户 2026-12-29 后续指示，本轮只做资料状态调整和已知错误修正。

**1. 暂停 12 只正式对照。** v0.2 规则保留为可选记录模板；12 只名单与冻结证据保留为候选与页面回归材料。明确为准备材料：来自项目覆盖示例、未经用户确认为真实自选；简单估值表一侧与 ValueProbe 一侧的估值状态分布不同（简单侧：低于下沿 2、区间内 1、有值不可点估 1、拒估 2；ValueProbe 侧：区间内 1、高于上沿 2、情景 2、拒估 1），结果难以归因给工具。已更新 `docs/WATCHLIST_COMPARISON_RECORDING_RULES_2026-12-29.md`、`docs/WATCHLIST_COMPARISON_SAMPLE_AND_FREEZE_2026-12-29.md` 与 docs/README 索引的状态；EOG 练习同暂停。等用户发来一只股票与真实问题后再做个股试用。

**2. DVN 套保结算总额（更正 D147/D148 的旧表述）。** 两份首报（FY2014 0001193125-15-056497、FY2016 0001564590-17-001607）的 Item 7 MD&A “Oil, Gas and NGL Derivatives” 表（In millions）列 Total cash settlements：**FY2014 +$55m、FY2016 −$11m**；与当期公允价值变动 Total gains (losses) on fair value changes **+$1,934m、−$190m** 分列；两项之和等于 “Oil, gas and NGL derivatives” 行 **+$1,989m、−$201m**，与利润表及 XBRL `GainLossOnOilAndGasHedgingActivity` 一致。该结算额为按期确认（recognized as components of revenues）金额，实际收付时点可能不同。删除“只披露单位结算、总额须乘产量推算”；单位 Cash settlements of hedges 口径并列保留；证据新增 cashSettlement、fairValueChange、settlementReconciliation 字段。

**3. FANG FY2014 资本开支（更正）。** 保留管理层披露总额约 **$1,403.4m**；删除不成立的 $498.3m + $903.5m = $1,403.4m（合计实为 $1,401.8m）。按 Item 7 MD&A “Investing Activities” 摘要表（in thousands）三项：Drilling, completion and infrastructure **$499,848** + Acquisition of leasehold interests **$845,826** + Acquisition of mineral interests **$57,689** = **$1,403,363 thousand = $1,403.363m**，四舍五入与披露总额一致。单一 XBRL tag `PaymentsToAcquireOilAndGasProperty` 的 $845.826m 标为**租权收购**（2016 年 $611.280m 同）；2016 保留披露总额约 $1,180.1m，本轮未按三项核对。

同步更新提取报告（§2.3/2.4/4/5/7）、证据 JSON、脚本与单测（9→11 项）；规则 §8 同步。`npm run research:v4:oilgas-trial-extraction:check` 通过（ok，6 records，xbrlChecked）；定向单测 11 项通过；`npm run verify` 退出 0（156 test files / 1291 tests，test:real 17/17）。不改公开估值/policy/信号；自动筛选暂停；公开主张维持 `research-preview`；未读取未来结果；未推送或部署。

### D151 · 2026-12-29 个股试用首例：Alphabet「感觉过于低估」

用户发来「谷歌」并给出疑问「感觉有些过于低估」。按 2026-12-29 约定做单例真实使用观察，新增 `docs/V4_SINGLE_STOCK_TRIAL_ALPHABET_2026-12-29.md` 与 docs/README 索引。未改任何代码、公开估值、policy 或信号；自动筛选暂停；公开主张维持 `research-preview`；未读取 2026-12-24 之后的申报或未来结果。

**核对过程。** GOOGL v4 条目（generatedAt 2026-12-24，报价 2026-12-18）：value 149.52、band 105.55–218.66、extendedBand 105.55–230.49、price 282.49、scenario、pointEstimateAllowed=false；base 8.338、epsLatest(TTM) 19.15、latestFyEps 10.81；growth 15（政策上限）、growth10 25.57%、growth5 29.83%；discount 10.98%；CAPM 诊断 8.94%；impliedDiscountAtPrice 7.9452%。

**原始披露核对。** Alphabet 10-Q（2026-09-30，0001652044-26-000084，2026-10-29）：2026 前九个月 OI&E +$127.478B（2025 同期 $26.604B），管理层称主要来自非上市股权投资（一家私人公司、SpaceX IPO 前）的未实现公允价值收益；9M 2026 收入 $357.269B（+23.6%）、经营利润 $121.042B（+30.0%）。FY2025 10-K（0001652044-26-000018，2026-02-05）：收入 $402.8B、经营利润 $129.039B、OI&E $29.787B、有效税率 16.78%、净利 $132.170B、摊薄 EPS $10.81、债/权益证券净收益 $24.620B；剔除 OI&E 后 EPS 约 $8.78，与 base 8.338 同量级。TTM 19.15 不能当可持续基数。

**敏感度（同一引擎，其余不变）。** base 10.81→193.84；g 25.57→209.72；r 8.94→220.79；base 10.81+g 25.57→271.90；base 10.81+g 20+r 8.94→341.71；TTM 19.15→343.40。临界值：固定 g 15、r 10.98 需 base $15.75；固定 base 8.338、g 15 需折现 ≤7.945%；增长在允许自筹区间（≤26.70%）无解。研究动作：暂缓。

**观察。** ValueProbe 把「感觉低估」化为两个可核假设；但本地 v4 工件未直接给「哪个输入最关键/到多少翻转」（base 15.75、增长无解、CAPM 对应值是我们用 `fundingConsistentOwnerEarnings` 自算）；也未显示 scenario 的具体原因。仅记录一次，不据此改产品；待同一障碍在多个案例出现再决定。纯文档变更；未推送或部署。

### D152 · 2026-12-29 Alphabet 试用记录按用户复核修订（收口）

用户复核认可「暂缓」与研究收口，并指出记录需修正/补充：
- 「TTM EPS 19.15 里大部分是未实现收益」说重了：按经营利润折算 EPS 约 **10.48**，与报告 19.15 差 **$8.67（约 45%）**，已改为精确表述。
- 341.71 对应的是 base 10.81、**g 20%**、折现 8.94%；若沿用 g 25.57% 同一引擎得 **415.76**，说明高估值情景对参数组合敏感。已补入并修正。
- **15.75 与 7.945% 只是其余参数固定时的单项诊断**；删除「只有达到这两个条件之一才重开研究」的门槛说法。
- 新增两笔账：**非经营资产**（2026-09-30：现金及可交易证券 $265.098B、非交易证券 $135.230B、长期债务 $125.102B；粗算 $275.226B ÷ 约 12.31B 摊薄股 ≈ **$22.36/股**；真正可加项还需核对经营所需现金、其他债务、税、变现折价与资金承诺）；**经营现金流 vs 资本开支**（9M 2026 OCF $127.149B − 购建固定资产 $131.953B = **−$4.804B**；上年同期 $112.311B − $63.596B = **+$48.715B**）。
- 下一条待核证据改为「**资本开支增加后，增量经营现金流能否跟上**」并给非经营资产单列一行；试用收口，不再磨目标价。
- 明确 **26.70% 再投资回报来自账面 ROE 代理**（`level-roe-fallback`，FUNDING_ROE_LEVEL_ONLY），对新增资本能赚多少缺直接证据。

已更新 `docs/V4_SINGLE_STOCK_TRIAL_ALPHABET_2026-12-29.md`（§2.1、§2.3 表、新增 §2.4、§3、§5 复核修订）与 docs/README 描述。原始披露数字已按 Alphabet 10-Q（2026-09-30）复核。纯文档变更；不改公开估值/policy/信号；自动筛选暂停；公开主张维持 `research-preview`；未推送或部署。

### D153 · 2026-12-29 历史研究证据按冻结输入复算，当前政策结果另存

`npm run research:check` 在本轮暴露了连续的版本绑定问题：旧验证报告绑定 `bfd058cf`，工作树却按当前 `04c9ce77` 重算；修复验证报告后，下游 `v4-release-sample-intake --check` 和 `v4-release-outcome-panel --check` 也要求用当前政策重建旧证据。处理原则是**历史证据不改写、当前政策结果另存、旧研究预注册不改写**。

**1. 验证报告冻结回放。** 新增 `scripts/research/v4-research-validation-history.mjs`、冻结回放证据 `scripts/research/v4-evidence/v4-research-validation-frozen-policy-bfd058cf.json`（SHA-256 `8235795bff37f298c6ce26ad315092b7c870c9bc8f9221e84eb065ee85b49e4d`）和当前政策诊断 `docs/evidence/v4-research-validation-current-policy-diagnostic-2026-12-29.json`。冻结证据从旧报告 `public/research/v4-research-validation.json`（SHA-256 `ead25c26aca36e7b1e786b2b5196de3b01e26dbabd2080079c0bb279a304ead9`，policy `bfd058cf`）的 36 个最终 holdout 行提取旧政策发布值；旧代码 `c12bfaf` 的独立工作树复算核对 YHOO 3.54、WDC 10.73 与报告一致（AVGO 在旧报告为 refused 且无发布值，属正常）。历史报告现在只用冻结发布值 + `bfd058cf` 重放；`buildV4ResearchValidation` 接受显式 `releaseCandidatePolicySha256`，不再隐式绑定当前常量。新增 `--diagnostic` / `--diagnostic-check`：当前政策 `04c9ce77` 下的重建写入诊断，记录旧报告/冻结证据 SHA-256、当前报告仍 `blocked`（`V4_RESEARCH_PRIMARY_MARGIN_NOT_MET`、`V4_RESEARCH_SAMPLE_INSUFFICIENT`）以及 holdout 仅 4 个值叶差（YHOO `fairValue/modelValue` 3.54→3.58；WDC 10.73→15.26）；诊断`evidenceUse=diagnostic-only`、`confirmatory=false`、`notValidation=true`、`publicClaimEffect=none`。两份校验均接入 `research:v4:research(:check)`；新增 `tests/unit/v4-research-validation-version-binding.test.js`（5 tests）。

**2. 2015 发布样本与结果评分。** `v4-release-sample-intake.mjs` 原来把冻结于 2026-12-13 的 2015 Russell 1000 样本写成当前 `POLICY_V4_HASH`，现固定为当时候选 `v4-shadow-12` / `bfd058cf`，样本 JSON 未改。`v4-release-outcome-panel.mjs` 的标准评分原来用当前 `publishedValue` 重建旧样本，现新增冻结证据 `scripts/research/v4-evidence/v4-release-sample-2015-frozen-published-values-bfd058cf.json`（194 个旧政策发布值：134 出值、60 拒估、0 quoteComparable；SHA-256 `752a7c578daa8f7ddda0cb28816d71a93abb2c7b546a338ff6e5e23f7a812c83`），并校验其来源样本、面板和 score 文件哈希；标准评分只用这份旧政策发布值。新增 `tests/unit/v4-release-sample-version-binding.test.js`（3 tests）。`--evidence-repair` 是另一条历史路径，不在本次 `research:check` 链中，未改写其证据。

**3. 其他预注册与临时现金证据。** 2026-12-24 的 v4 工件（`c41e9c72…`）被多条研究预注册与临时现金序列引用；本批报价刷新后公开工件变为 `6474bbf7…`。为避免改写历史证据：ALLY/NLY/WAL 临时现金序列与 cash-per-share 产出器的来源 v4 哈希固定为 `c41e9c72…`；`v4-residual-income-global-prospective.mjs` 的 `checkGlobal` 在检测到当前 v4 工件哈希不同于注册记录时，只验证已冻结的 ledger/protocol/sector-map 哈希、政策与状态，不再用当前报价重建，并返回 `sourceArtifactChanged: true`、`frozenV4Sha256`；`v4-current-candidate-prospective` 的旧 v3 comparator 哈希、`v44-forward-shadow` 的基线信号和 `v4-refused-root-cause` 的 2026-12-24 工件哈希均由历史文件自身冻结核对。没有改写这些历史证据 JSON，也未读取任何新 outcome。

**4. 结果。** 上述修复后 `npm run research:check` 退出 0；验证报告仍绑定 `bfd058cf` 且旧哈希未变，当前政策诊断单独存在；2015 发布样本与标准结果评分继续绑定 `bfd058cf`。公共政策、阈值、`research-preview` 公开主张和暂停筛选均未变。

### D154 · 2026-12-29 二次报价/利率刷新与发布收尾批次

按用户 2026-12-29 指示，不直接推送旧的 `main`，先补齐两个发布阻塞点，再按现有 `research-preview` 定位替换线上。本批不改公开估值口径、不恢复自动筛选，不等待 Alphabet、SBC、油气研究。

**批次与报价。** `npm run snapshot -- --mode=quotes` 刷新全量 1119 条快照与利率（默认 8 workers 起步较慢，按文档改为 24 workers 并用 `--resume=1 --stage=... --install=1` 续跑完成）。新批 `generatedAt=2026-12-29`、`mode=quotes`、`publish.status=ok`、`batch=c99f1480f3046715f38349378596d53f7444b1719675019c1c31e6680f82dd03`、`previousBatch=892f23ab…`、`upstreamCheckedAt=2026-12-29T12:23:02.074Z`；`universe={declared:1119,snapshots:1119,missing:[]}`，v4 工件 **937 有值 / 182 拒估**，policy 仍为 `04c9ce77…`。利率：CNY **1.5313%**（2026-12-29）、USD **5.04%**（2026-12-28），HKD 使用 USD 代理。报价日期为 2026-12-29 101 条、2026-12-28 1013 条、2026-12-23/24/18/12-01/12-02 各 1 条，无缺失；至 2026-12-29 仍有 **3 条超过 7 天**：NASDAQ:TECH（2026-12-01）、NYSE:AES（2026-12-02）、NASDAQ:MKTX（2026-12-18），均保留真实日期与 `STALE_PRICE` 警告。旧批 1119 条全部超龄的系统性问题已解除；未修改 7 天阈值或用无日期报价填洞。

**构建与预检。** 以 `VITE_BASE=/valueprobe/`、`VITE_SITE_URL=https://logic-coder.github.io/valueprobe/`、`VITE_TRANSPORT=direct` 重建 dist，release `b59882d90bf5068834b4`；[预检证据](evidence/v4-preview-release-preflight-refreshed-2026-12-29.json) `ok=true`、`issues=[]`：工件 SHA-256 `6474bbf7…`，197 条可比点估计显示安全边际，653 条情景值，182 条拒估，62 条不可点估，25 条带具体 comparisonStatus；暂停筛选当前 0、参考 42（`pausedAt=2026-12-23T06:34:11.768Z`，meta 状态与哈希一致）。

**测试修复。** 将写死 JPM 利率的测试改为用 `V4_POLICY` 和真实发布条目验证连续相加规则（单测）及发布值动态比对（e2e/upload gate）；写死 47/39 等筛选参考条数的测试改为独立扫描、summary/rows/legacy 守恒、暂停引用列表和批次内实际数据的一致性；相关信号目标符号改为从当前参考列表动态选择。报价/利率刷新暴露出的其他当前批次数值锚点（AAPL/FUTU/VICI/ICBC 等价格与派生指标）改为从规则或已发布条目计算，并保留历史研究证据的冻结来源（见 D153）。当前 v3 比较器摘要随新批次变为 `a261d12a45d7021498106acf6b622f9dd64338a3525143a5a312145566e8a0fa`；`verify-data` 的措辞改为“v3 comparator digest pinned”，测试验证政策身份和当前摘要，不再要求旧字节。

**门禁结果。** `npm run verify` 退出 0：lint、**158 files / 1299 tests**、`test:real` **17/17**、`signals:check`（paused，0 当前 / 42 参考）、`verify:data`、prospective/claim/bank 检查、静态 smoke 全过。`npm run research:check` 退出 0；`research:kernel` 8/8、`research:cash-path -- --check` 通过；`verify:data -- --check-lineage` 全部通过；`research:v4:prospective:check` 通过；`research:v4:published-candidate:check-claim` 为 `releaseAllowed=true`、`research-preview`、当前政策仍无匹配验证；`npm run smoke:pages -- --built` 全过；`npm run test:e2e:upload` **9 passed**；全量 Playwright **134 passed / 3 skipped**（3 个为 base-path 专用场景），`npm run rehearse:pages` 两轮共 6 项全过，`npm run audit:contrast` 38 个采样全过。

**决定。** 门禁通过，按用户授权以现有 `research-preview` 定位推送 `main` 并由 Pages 工作流替换线上；自动筛选保持暂停，公开主张、政策、阈值与研究预注册均不变，未读取新 outcome。发布收尾材料见 [V4_PREVIEW_RELEASE_WRAPUP_2026-12-29.md](V4_PREVIEW_RELEASE_WRAPUP_2026-12-29.md)。

### D155 · 2026-12-30 专业改进首轮：发布前隔离已确认事实错误

按 [ValueProbe 专业估值工具改进实施方案](VALUEPROBE_PROFESSIONAL_IMPROVEMENT_PLAN.md) §3.1、§4.3、§5.1 与 §11 的首轮交办，执行 M0 发布前隔离并完成本地预检。**本批是本地验收：未推送、未部署；公开主张仍为 `research-preview`，自动筛选仍为暂停（当前 0 条）。** 模型代码、阈值、政策常量、研究预注册与已验证主张均未改。

**冻结基线。** 按提交 `36c005f9` 的原始字节建立 [baseline-2026-12-29](../scripts/research/baseline-2026-12-29/README.md)：v4 工件、当前 v3 比较器、暂停信号、manifest、publish、rates 和五条问题证券的快照输入；批次 `c99f1480…`、政策哈希 `04c9ce77…`、1,119 条（有值 937 / 拒估 182），暂停参考 42 条。参考清单按基线当时规则重算，不是暂停前批准名单；证据见[问题登记](evidence/known-fact-issue-register-2026-12-30.json) 与[新旧差异](evidence/publication-withholding-diff-2026-12-30.json)。

**五条问题记录。** BPOP、WTFC、RJF、UBSI 为银行控股/证券经纪业务，基线却走普通企业 `owner-funding-consistent` 路径（金额分别 $188.49、$154.55、$181.90、$38.35）；IBKR 已走剩余收益，但旧每股有形账面 $46.01 混入合并权益中的非控股权益（2025 10-K：母公司权益 $5,363m、非控股权益 $15,109m、合计 $20,472m，百万美元；Class A 期末 445,439,458 股）。每条记录含 SEC 链接、原文摘录、影响字段、发现日、关联证券、待核事项；IBKR 的反例只用于定位范围，不把 $11.97/$14.93 当修正目标。

**隔离规则。** 新增 `src/config/knownFactIssues.js` 与 `src/lib/publicationWithholdings.js`，一个共享函数层用于发布出口、交付视图和客户端；原因码 `KNOWN_FACT_ISSUE_WITHHELD` 不是模型拒绝原因。`policy-artifact.mjs` 在 v4 工件入口应用：`status=refused`、`inputs.model=withheld`，清空 value/band/extendedBand/cash/margin/情景边际/compareStatus，输入白名单只保留币种、报价与单位/费率来源；`policy-delivery.mjs` 的明细与摘要同样门控并撤下 pe/pb。Vite 插件在 dev 和 dist 截断五条快照的财务/图表/试算字段（保留报价、证券信息与 `quote_as_of`），仓库原始快照仍可供后续按原表重建。

**客户端与缓存。** 策略 API 在明细/摘要读取后再次应用同一规则；股票、财务和图表 API 在 `resolve()` 之后掩码，缓存回退也不能绕过；被撤下记录的试算默认值全部留空，保留报价，完全由用户填写的试算仍可计算；详情加载失败可页内重试并重新核对发布元数据。2026-12-24 的旧 release body、旧缓存与旧图表均不能恢复 BPOP 的 $188.49 或旧输入。

**参考表与文案。** 暂停信号参考表从 42 条重算为 **39 条**，移除 BPOP/WTFC/RJF；UBSI/IBKR 原本不在参考表。暂停信号加入 `reference.kind='recomputed-reference'`、`notApprovalRecord=true`；中英文页面改称「按当前批次重算的参考清单」，不再称「上一批 V4.4 结果」。v4 主区间文案改为同一模型的折现率×起始增速四组合范围（非概率/置信区间），明确现金只作单独对照；保留 v3 旧说明与 v3 `CASH_MIDPOINT` 解释，新增 v4 的 `warning_CASH_MIDPOINT_v4`；情景说明不再归因于现金口径变化。

**研究历史绑定。** 没有改写历史证据 JSON、预注册或 outcome。为让历史测试继续核对原版本：cost-of-equity/capex/owner-cash 与 HK 路线、coverage-gap audit 的单测固定到 2026-12-29 基线；coverage-gap audit 增加显式 artifact/v3 文本入口；residual-income 子模型预注册在公开条目被 `withheld` 隐藏模型时使用已冻结的 71 行成员关系；当前工件的覆盖和撤下一致性另测。旧 v3 比较器继续按原规则生成，作为信号比较臂/研究对照，不作为五条证券的页面估值。

**批次差异。** 新批次 `1840ef63a65ad4b6140a7a1b44fcc1de8c70c40ef7f1ced31030839198dbfca2`（`previousBatch=c99f1480…`，`generatedAt=2026-12-29`，`publish.status=rebuilt`，`mode=intrinsic`）；有值 937→**932**、拒估 182→**187**、`KNOWN_FACT_ISSUE_WITHHELD=5`；只改五条工件条目；政策哈希仍 `04c9ce77…`，当前 v3 比较器摘要仍 `a261d12a…`。工件 SHA-256 `9986b8dd…`，manifest `65f629fb…`，signals `30f749a3…`。

**门禁。** `npm run verify` 退出 0：lint、**160 files / 1314 tests**、`test:real` 17/17、`signals:check`、`verify:data`、prospective/claim/bank 检查与静态 smoke 全过。`npm run research:check` 退出 0（证据审计 `issues:0`）；`research:kernel` 8/8；`research:cash-path -- --check` 通过；`verify:data -- --check-lineage` 通过。`npm run test:e2e:upload` **10/10**；全量 Playwright **139 passed / 3 skipped**（其中 2 个子路径/离线场景以 `PW_BASE=1 PW_DIST=1` 单独运行 **2 passed**，1 个为需 `rehearse:pages` 的快照 variant）；最终预检 [v4-publication-isolation-preflight-2026-12-30.json](evidence/v4-publication-isolation-preflight-2026-12-30.json) `ok=true`、`issues=[]`：release `7e07a3e2c2d7bc297b32`，1,119 个 detail/summary 行，eligible 192、scenario 653、nonComparable 62、comparisonStatus 25、refused 187；暂停信号 0 当前 / 39 参考。

**边界。** 五条仍保持撤下，**没有恢复**任何受影响估值；B1/B2 的源表重建、输入变化、影响范围和独立复算，以及 58 条（含 UBSI/IBKR）逐条复核与全量 1,119 条主体/路由/权益扫描，均留待后续批次。未读取新 outcome，未改公开主张/阈值/自动筛选。首轮验收记录见 [V4_PROFESSIONAL_ISOLATION_BATCH_2026-12-30.md](V4_PROFESSIONAL_ISOLATION_BATCH_2026-12-30.md)。

### D156 · 2026-12-30 优先队列复核与全量语义风险扫描

按方案 §11 后续交办，从 58 条正边际加 UBSI、IBKR 组成 60 条优先队列，并输出 1,119 条主体、路由与权益风险机器扫描。仍为本地续作：**未推送、未部署；公开主张 `research-preview`、自动筛选暂停；模型代码、阈值和政策哈希未改**。

**来源与方法。** 建立并提交 [SEC 美国主体/SIC 索引](../scripts/research/v4-evidence/sec-us-identity-index-2026-12-30.json)：1,018 条美国条目中 1,016 条映射到 1,015 个 SEC CIK，1,014 条有最新年度申报；NASDAQ:TECH 与 NYSE:AES 无当前 SEC ticker 映射。来源为 SEC company_tickers 与 submissions，SIC 仅作筛查/定位线索，业务与模型适用性另读相应 10-K。全量扫描脚本 [v4-semantic-risk-scan.mjs](../scripts/research/v4-semantic-risk-scan.mjs) 及两个 npm check 命令可复算输出：[优先队列 60 条](evidence/v4-priority-review-60-2026-12-30.json)、[全量扫描 1,119 条](evidence/v4-semantic-risk-scan-1119-2026-12-30.json)。

**新增撤下。** 优先队列/全量扫描发现并把三条新证券加入同一 `KNOWN_FACT_ISSUES` 规则：
- **ELV**（Elevance Health）：2025 10-K 确认是美国最大健康保险公司之一、收入来自风险保费与管理费，SIC 6324；旧条目却用普通企业 `owner-funding-consistent` 模型给出 $390.52、+0.10% 的可比点估计。
- **VICI**（VICI Properties）：2025 10-K 确认是 REIT，持有 93 处体验式物业并长期 triple-net 出租，SIC 6798；旧条目用普通企业模型给出 $26.37、+8.04%。
- **ELS**（Equity LifeStyle Properties）：2025 10-K 确认自 1993 税年选择按 REIT 纳税，SIC 6798；旧条目用普通企业模型给出 $30.72、−107.62%。
三条均登记 SEC 原表链接、摘录、影响字段和待核事项，公开原因分别为 `KNOWN_FACT_ISSUE_WITHHELD`；当前撤下 8 条、有值 929、拒估 190（此前 932/187）。同一基线提交中的 ELV/VICI/ELS 原始快照输入追加进 2026-12-29 冻结归档（manifest 标 `extendedAt`；原文件/摘录未改）。

**保留判断。** 对全量扫描中仍带正式点估计的金融宽口径 SIC 条目逐一看最新 10-K：CME（衍生品市场/清算）、Tradeweb（电子交易市场平台）、TPL（土地与油气特许权）的主营业务不是银行、保险承保或券商资产负债表业务，保留 `owner-funding-consistent`；SIC 6200/6792 只作线索。NYSE:MOD 为 SEC 名称变更（CIK 不变）；NYSE:VFC 的名称差异是标点/缩写假阳性，已修正归一化。

**主体身份待核（未当作已清理）。** NYSE:BEP 快照 `eps_source` CIK 0001533232 与当前 ticker 映射 CIK 0002154631（Brookfield Renewable Partners Inc.）不同；NYSE:SYY 快照 CIK 0000096021（Sysco Corporation）与当前 ticker 映射的 Sysco Holdings Corp CIK 0002134688 不同；两者均已标 `SEC_ISSUER_CIK_CHANGED`，基线分别拒估/无点估计。NASDAQ:TECH、NYSE:AES 的旧 CIK 于 2026-12-14 提交 15-12G/15-15D，当前 SEC ticker 表无映射；基线 `pointEstimateAllowed=false` 且报价较旧，保留为历史报价、列为身份待核。

**扫描暴露与下一步。** 全量 1,119 条中 200 条属于金融相关 SIC；124 条仍走普通企业路线，其中只有 CME、TW、TPL 三条仍为正式点估计（均非正边际）；高风险行 15 = 已撤下 8 + 保留复核 3 + 身份待核 4；高风险且正边际 5 条（BPOP、WTFC、ELV、RJF、VICI）全部撤下。95 条基线 residual-income 条目仍标 `EQUITY_BRIDGE_NOT_VERIFIED`（优先队列 29 条），B2 的 SEC XBRL 权益/优先权益/期末股数桥尚未实现；其余 124 条金融 SIC 候选也未逐条完成 B1 原表复核。**这不是对 1,119 条人工清账，也不产生任何恢复估值的授权。**

**批次与门禁。** 新批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`（previousBatch `1840ef63…`，generatedAt 2026-12-29，rebuilt/intrinsic）；工件 SHA-256 `7e15e767…`，manifest `47124dc3…`，signals `17d0264d…`；政策哈希仍 `04c9ce77…`，v3 比较器摘要 `a261d12a…`，信号当前 0 / 参考 39。`npm run verify` 退出 0（lint；**161 files / 1319 tests**；test:real 17/17；signals:check；verify:data；prospective/claim/bank 检查；smoke）。`npm run research:check` 退出 0（432 证据文件、issues:0）；research:kernel 8/8；research:cash-path --check 通过；verify:data --check-lineage 通过；semantic-scan:check 通过。`npm run test:e2e:upload` 10/10；全量 Playwright **139 passed / 3 skipped**；最终预检 [v4-priority-review-preflight-2026-12-30.json](evidence/v4-priority-review-preflight-2026-12-30.json) `ok=true`、`issues=[]`：release `329011a89b26e949f3ff`，1,119 detail/summary，eligible 189、scenario 653、nonComparable 62、comparisonStatus 25、refused 190；暂停信号元数据哈希一致。

**边界。** 不改模型政策/阈值/预注册，不改公开主张或自动筛选，不推送不部署。下一步按方案做 B1 业务/适用模型证据与政策版本化、B2 权益桥，再处理剩余金融 SIC、BEP/SYY/TECH/AES 等身份待核，以及 BEP/SYY/TECH/AES 等身份待核条目的期间有效主体核对。记录见 [V4_PRIORITY_REVIEW_AND_RISK_SCAN_2026-12-30.md](V4_PRIORITY_REVIEW_AND_RISK_SCAN_2026-12-30.md)。

### D157 · 2026-12-30 B1/B2 候选层：主体/业务/模型证据与首报权益桥（影子，未激活）

按方案 §4.1–§4.2 进入 B1/B2。本批只实现候选/影子层：**未接入当前 hashed v4 模块，未改政策哈希、公开工件、公开主张或自动筛选，未恢复撤下估值，未推送、未部署**。

**B1。** 新增 [issuerRouteEvidence.js](../src/config/issuerRouteEvidence.js) 与 [issuerRouteResolution.js](../src/lib/issuerRouteResolution.js)，以 SEC 首报/直接原文、filed 日期和有效期间支持发行人、业务和适用模型分别判断，SIC 与第三方字段只作筛查。11 条记录中 8 条 verified-route（BPOP、WTFC、RJF、UBSI、IBKR 为 financial + residual-income；CME、TW、TPL 为 owner-funding-consistent），3 条 pending-model（ELV；VICI、ELS 的行业模型未定）。BEP、SYY 仍为发行人 CIK 冲突，AES、TECH 仍为当前 SEC ticker 无映射；同日证据冲突、证券类别不匹配、历史生效日、只有筛查证据及“financial=true + owner 模型 verified”的冲突均由解析器和测试覆盖。IBKR 使用 2026-02-27 原始 10-K，而不是仅修订 Item 9A 控制意见日期的 10-K/A。

**B2。** 新增 [equityBridge.js](../src/lib/equityBridge.js) 与 SEC companyfacts 证据切片，独立按首报/期间选择母公司权益、NCI、优先股、商誉/无形资产、实际流通股与 EPS 两对。IBKR 首报显示母公司权益 5,363,000,000、NCI 15,109,000,000、合并权益 20,472,000,000、无形资产 52,000,000（合并口径、NCI 分摊未披露）、普通股 445,439,858（2026-02-23 封面日）；母公司普通账面/股为 **$12.0398**，有形账面因 NCI 分摊未核实仍未决，封面日股数亦阻止正式点估。旧 `$46.0055` 被精确复现为 `(20,472,000,000 − 52,000,000) ÷ 443,859,546`；只把 `$11.9230–$12.0398` 作为披露范围诊断，不作为目标。四家银行的影子桥均未达到正式点估：BPOP/RJF 有 NCI 分摊待核，WTFC 优先股证据缺项，UBSI 无形资产证据缺项且用封面日股数。B2 对合并权益历史更长、修订/重述、无 NCI、优先股与 NCI 共存、不同期间股数、商誉比例归属、拆股只换算一次、不同经济权利、单位与符号、年度流量与重复值冲突等反例做了测试。

**影子台账与验证。** [v4-b1-b2-shadow-2026-12-30.json](evidence/v4-b1-b2-shadow-2026-12-30.json) 记录 B1 11 条、身份控制 4 条和 B2 5 条 residual 候选；B2 0 条 `pointEstimateReady`。新增测试 **3 个文件 / 30 项**。`npm run verify` 退出 0（**164 个文件 / 1349 项测试**；test:real 17/17；数据门、信号门、prospective/claim/bank 检查、smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0）；B1/B2 影子复算与语义扫描复算均通过。政策哈希仍 `04c9ce77…`，批次仍 `571bc304…`，公开覆盖仍 929/190/8，信号暂停、当前 0 / 参考 39；工件/ manifest / signals 指纹为 `7e15e767…` / `47124dc3…` / `17d0264d…`。**本批未改 UI 或公开数据，未重跑 Playwright/上传门禁；上一批结果仍为 139 passed / 3 skipped、upload gate 10/10。**

**边界与下一步。** 激活需要新政策版本、接入 EDGAR/标准化/估值并独立复核，不能直接导入当前 v4。银行优先补 WTFC 优先股、BPOP/RJF 的 NCI 与商誉/无形资产归属、UBSI 无形资产/NCI 证据；IBKR 需补无形资产 NCI 分摊和同一经济口径的全经济流量分母。剩余 95 条基线 residual-income 与 29 条优先队列权益桥待核，BEP/SYY/AES/TECH 身份仍待核。记录见 [V4_B1_B2_CANDIDATE_2026-12-30.md](V4_B1_B2_CANDIDATE_2026-12-30.md)。

### D158 · 2026-12-30 B2 银行权益与同期股数补证（候选影子更新）

在 B1/B2 候选实现之后，用四家银行的 10-K 原文补齐 B2 待核组件，并复核 IBKR 无形资产 NCI 归属。仍为候选/影子层：**未接入 hashed v4、未改公开工件或政策哈希、未解除任何 KNOWN_FACT_ISSUE_WITHHELD、未恢复撤下估值、未推送未部署。** 前一轮台账保留不改；新台账见 [v4-b1-b2-shadow-bank-evidence-2026-12-30.json](evidence/v4-b1-b2-shadow-bank-evidence-2026-12-30.json)。

**新增证据。** [equity-bridge-components-2026-12-30.json](../scripts/research/v4-evidence/equity-bridge-components-2026-12-30.json) 收录 10-K 原文摘录、候选组件和校验：
- BPOP：10-K Table 12 从 Total stockholders’ equity 6,249,079 千美元扣除优先股 22,143、商誉 789,954、其他无形资产 5,076，得到有形普通股权益 5,431,906 千美元；期末普通股 65,719,385 股，公司披露有形账面/股 $82.65。权益部分无 NCI 行，companyfacts 无 MinorityInterest 标签。
- WTFC：Series F 优先股 425,000 千美元；无 NCI 行、10-K 无 NCI 披露。商誉 797,960 + 其他收购相关无形资产 97,999 = 895,959；期末实际普通股 66,974,913 股（67,062,182 发行 − 87,269 库存）。公司非 GAAP 对账给出有形普通股权益 5,937,756 千美元、有形账面/股 $88.66。
- UBSI：无已发行优先股、无 NCI；Note E 核心存款无形资产净额 32,267 千美元（137,929 毛利 − 105,662 累计摊销）；商誉 2,018,848 千美元。财年末实际普通股 139,880,247 股（150,856,999 发行 − 10,976,752 库存），替代后来 2026-01-31 封面日 139,419,485 股。
- RJF：NCI 76 百万美元，其中收购 GreensLedge 多数权益增加 40 百万美元；GreensLedge 收购确认商誉 133 百万美元、可辨认无形资产 31 百万美元。10-K 未披露 NCI 在商誉/无形资产中的份额，保留待核。
- IBKR：首报母公司权益 5,363 百万美元、NCI 15,109 百万美元、无形资产净额 52 百万美元；10-K 未披露无形资产 NCI 归属，保留待核。

**候选结果。** B2 5 条 residual 候选变为 3 条 complete（BPOP、WTFC、UBSI）、2 条 `book-complete-tangible-pending`（RJF、IBKR），0 条 incomplete；3 条 B2 候选 `pointEstimateReady=true`。所有条目 `usedForPublication=false`，B1 计数仍为 8 条 verified-route / 3 条 pending-model。上述结果只表示 B2 候选输入完整，不表示已发布或已独立复核。

**验证与边界。** 新增 [v4-b2-bank-equity-evidence.test.js](../tests/unit/v4-b2-bank-equity-evidence.test.js)（9 项）；`npm run verify` 退出 0（165 个文件 / 1358 项测试；test:real 17/17；数据门、信号门、prospective/claim/bank 检查、smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0）；新旧 B1/B2 影子复算与语义扫描复算均通过。政策哈希仍 `04c9ce77…`、批次仍 `571bc304…`、公开覆盖仍 929/190/8、信号暂停（当前 0 / 参考 39）。本批未改 UI，未重跑 Playwright/上传门禁。

**下一步。** 仍需新政策版本与独立复核后才能激活；先解决 RJF（GreensLedge NCI 商誉/无形资产分摊）和 IBKR（无形资产 NCI 归属、全经济流量分母），再处理 ELV/VICI/ELS 的 B1 模型与其余 95 条 residual-income 权益桥。记录见 [V4_B2_BANK_EQUITY_EVIDENCE_2026-12-30.md](V4_B2_BANK_EQUITY_EVIDENCE_2026-12-30.md)。

### D159 · 2026-12-30 优先队列 8 条美国标的 B2 机器首轮（持续目标启动）

用户要求建立目标并持续推进。目标定为 M1/P0-B 的剩余优先队列覆盖：先处理 8 条美国 residual-income 标的，再盘点 21 条非美国挂牌的 B1/B2 缺口；保持公开政策/数值不变、不恢复撤下估值、不推送。本轮只完成第一阶段机器 pass，目标保持进行中。

**范围与输入。** AGNC、ARCC、JXN、LNC、NLY、RNR、SYF、WAL 的 SEC companyfacts（2026-12-30 抓取，来自各自最新 10-K/10-K/A 中 2024 年以后相关标签）保存为 [priority-us8-equity-facts-2026-12-30.json](../scripts/research/v4-evidence/priority-us8-equity-facts-2026-12-30.json)；用现有 B2 权益桥运行首轮机器诊断，没有任何人工组件 overlay。B1 全部标记 `pending-primary-source-review`，SIC/当前公开 route 只作筛查背景。

**结果。** 8 条中 0 条 `pointEstimateReady`：6 条 `book-complete-tangible-pending`（AGNC、JXN、NLY、RNR、SYF、WAL），2 条 incomplete（ARCC、LNC）。缺口为商誉缺项 4 条、商誉 NCI 分摊未核实 4 条、无形资产缺项 4 条、无形资产 NCI 分摊未核实 4 条、优先股证据缺项 2 条；RNR 另有可赎回 NCI 展示位置与 EPS 基本/稀释差异，WAL 有母公司+NCI 与合并权益相差 100,000 美元及封面日股数问题。所有公司均不点估、不写回公开工件。

**交付。** 机器台账 [v4-priority-us8-b2-shadow-2026-12-30.json](evidence/v4-priority-us8-b2-shadow-2026-12-30.json)，脚本 `research:v4:priority-us8-b2-shadow` / `:check`，新增 [v4-priority-us8-b2-shadow.test.js](../tests/unit/v4-priority-us8-b2-shadow.test.js)（6 项）。下一轮继续做这 8 条的 B1 发行人/业务/模型原文证据和 B2 原始 10-K 组件对账；之后再盘点 21 条非美国挂牌数据契约。无公开工件、政策哈希、信号或撤下名单变化。

**验证。** `npm run verify` 退出 0（166 个文件 / 1364 项测试；test:real 17/17；数据门、信号门、prospective/claim/bank 检查、smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0）；US8/银行/旧 B1/B2 影子复算均通过。未改 UI，未重跑 Playwright/上传门禁。记录见 [V4_PRIORITY_US8_B2_MACHINE_PASS_2026-12-30.md](V4_PRIORITY_US8_B2_MACHINE_PASS_2026-12-30.md)。

### D160 · 2026-12-30 优先队列美国 8 条 B1 候选复核

持续目标中的 B1 阶段记录。8 家美国 residual-income 标的（AGNC、ARCC、JXN、LNC、NLY、RNR、SYF、WAL）以各自原始 10-K 的业务摘录，对照既有 [INDUSTRY_EVIDENCE](../src/config/industry.js) 与第十六、十七轮行业证据决定复核；全部解析为 `verified-route` / `residual-income` / financial=true，无身份或证据冲突。

具体背景：AGNC、NLY 为 mortgage REIT（financial=true，继续 residual；不是 equity REIT 的 trial-only 处理）；ARCC 的 SEC submissions 没有 SIC，但原始 10-K 明确其为 closed-end management investment company 与 BDC，既有证据列为 financial；JXN、LNC 为 life-insurance（life=true），保留 `LIFE_BOOK_QUALITY` 警示；RNR 为 insurance/reinsurance；SYF 为 consumer-finance；WAL 为 bank。所有来源与摘录在 [priority-us8-issuer-route-evidence-2026-12-30.json](../scripts/research/v4-evidence/priority-us8-issuer-route-evidence-2026-12-30.json)，12 个摘录片段均已与 10-K 核对。

新增 B1 影子台账 [v4-priority-us8-b1-shadow-2026-12-30.json](evidence/v4-priority-us8-b1-shadow-2026-12-30.json)（8 条 verified、0 条 pending）与测试 [v4-priority-us8-b1-shadow.test.js](../tests/unit/v4-priority-us8-b1-shadow.test.js)（5 项）。这不改变 B2 机器 pass 的 0/8 可点估、6 条有形待核、2 条不完整，也不解除任何公开资格限制。B1 核验与 B2 缺口分别记录，目标继续保持进行中。

**验证。** `npm run verify` 退出 0（167 个文件 / 1369 项测试；test:real 17/17；数据门、信号门、prospective/claim/bank 检查、smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0）；US8 B1/B2 影子复算均通过。政策哈希仍 `04c9ce77…`、批次仍 `571bc304…`、公开覆盖仍 929/190/8、信号暂停（当前 0 / 参考 39）；未改 UI，未重跑 Playwright/上传门禁。记录见 [V4_PRIORITY_US8_B1_REVIEW_2026-12-30.md](V4_PRIORITY_US8_B1_REVIEW_2026-12-30.md)。

### D161 · 2026-12-30 优先队列美国 8 条 B2 组件推进（ARCC / JXN / SYF）

持续目标中的 B2 来源组件阶段。用原始 10-K 为 ARCC、JXN、SYF 补组件；B1 的 8 条 verified-route 结论不变。仍未改公开政策、公开数值、撤下名单或信号状态，未推送。

- **JXN**：优先股 533 百万美元、NCI 389 百万美元、Total shareholders’ equity 9,953 百万美元、Total equity 10,342 百万美元；合并资产负债表没有 goodwill 或 intangible assets 行；期末普通股 66,825,632 股（精确）。候选桥给出母公司普通股权益 9,420 百万美元、普通账面和有形账面均为 140.9639 美元/股，B2 状态 complete、候选 `pointEstimateReady=true`。
- **ARCC**：合并资产负债表没有优先股、NCI、goodwill 或无形资产；Total stockholders’ equity 14,318 百万美元，公司 Net asset value per share 19.94 美元；期末股数按百万列示（718 百万），使用 10-K 封面 2026-01-29 的精确 718,022,845 股。B2 状态 complete-with-date-disclosure，普通账面和有形账面 19.9409 美元/股，候选 `pointEstimateReady=false`。
- **SYF**：优先股 1,222 百万美元、商誉 1,363 百万美元、无形资产 1,255 百万美元、无 NCI；普通股权益 15,544 百万美元、有形普通股权益 12,926 百万美元；使用 10-K 封面 2026-01-30 的精确 347,596,279 股（资产负债表为 347 百万取整）。B2 状态 complete-with-date-disclosure，普通账面 44.7185、有形账面 37.1868 美元/股，候选 `pointEstimateReady=false`。
- 剩余 AGNC、LNC、NLY、RNR、WAL 仍待原始 10-K 组件与对账；公开比较不得利用这些候选值，激活仍需新政策版本与独立复核。

本轮输入与记录：[priority-us8-equity-components-2026-12-30.json](../scripts/research/v4-evidence/priority-us8-equity-components-2026-12-30.json)、[v4-priority-us8-b2-components-shadow-2026-12-30.json](evidence/v4-priority-us8-b2-components-shadow-2026-12-30.json)、[V4_PRIORITY_US8_B2_COMPONENTS_2026-12-30.md](V4_PRIORITY_US8_B2_COMPONENTS_2026-12-30.md)、测试 [v4-priority-us8-b2-components-shadow.test.js](../tests/unit/v4-priority-us8-b2-components-shadow.test.js)（6 项）。

**验证。** `npm run verify` 退出 0（168 个文件 / 1375 项测试；test:real 17/17；数据门、信号门、prospective/claim/bank 检查、smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0）；B2 组件影子与旧 B2 机器台账复算均通过。公开批次/政策哈希/覆盖/信号均未变；本轮未改 UI，未重跑 Playwright/上传门禁。

### D162 · 2026-12-30 优先队列美国 8 条 B2 组件第二阶段（AGNC）

持续目标中的下一阶段。用 AGNC 原始 10-K 补 B2 组件，上一阶段台账保留不改。仍未改公开政策、公开数值、撤下名单或信号状态，未推送。

- 合并资产负债表：Total stockholders’ equity `$12,393` 百万美元；Goodwill `$526` 百万美元；没有 NCI 行、没有无形资产行。
- 优先股 GAAP 账面价值 `$1,968` 百万美元，aggregate liquidation preference `$2,033` 百万美元。公司自己的 net book value per common share `$9.35` / tangible `$8.88` 使用清算优先权与期末约 1,107.6 百万股（报表按 0.1 百万取整）；本候选使用优先股账面价值，并以 2026-01-31 封面精确 1,108,770,670 股计算：普通账面 `$9.4023`、有形账面 `$8.9279`。优先股应扣账面价值还是清算优先权保持为 open policy question，未在本轮作最终政策选择。
- 候选桥：状态 `complete-with-date-disclosure`、`pointEstimateReady=false`（封面股数晚于期末）。当前 8 条美国标的中 sourceReviewed 4、sourcePending 4、complete 1、completeWithDateDisclosure 3、bookCompleteTangiblePending 3、incomplete 1、pointEstimateReady 1。
- 仍待核：LNC（优先股/无形资产/NCI）、NLY（商誉/NCI 分摊）、RNR（可赎回 NCI/商誉/无形资产/EPS）、WAL（100,000 美元取整差异/NCI 分摊/封面股数）。

证据：[priority-us8-agnc-equity-components-2026-12-30.json](../scripts/research/v4-evidence/priority-us8-agnc-equity-components-2026-12-30.json)；影子台账：[v4-priority-us8-b2-components-stage2-shadow-2026-12-30.json](evidence/v4-priority-us8-b2-components-stage2-shadow-2026-12-30.json)；测试：[v4-priority-us8-b2-components-stage2-shadow.test.js](../tests/unit/v4-priority-us8-b2-components-stage2-shadow.test.js)（5 项）；记录：[V4_PRIORITY_US8_B2_COMPONENTS_STAGE2_2026-12-30.md](V4_PRIORITY_US8_B2_COMPONENTS_STAGE2_2026-12-30.md)。

**验证。** `npm run verify` 退出 0（169 个文件 / 1380 项测试；test:real 17/17；数据门、信号门、prospective/claim/bank 检查、smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0）；第二阶段与第一阶段影子复算均通过。未改 UI，未重跑 Playwright/上传门禁。

### D163 · 2026-12-30 优先队列美国 8 条 B2 组件第三阶段（LNC / NLY / RNR / WAL）

持续目标中的 B2 来源组件阶段。8 条美国优先标的的原始 10-K 来源复核全部完成；公开政策、公开数值、撤下名单和信号状态未改，未推送。

- **LNC**：优先股 Series C/D 各 493 百万美元、合计 986 百万美元；无 NCI；商誉净额 1,144 百万美元（gross 1,744 减累计减值 600）；Note 8 specifically identifiable intangibles gross 712 减累计摊销 301 = 净额 411 百万美元；期末 190,051,477 股。候选桥给出普通股权益 9,920 百万美元、普通账面 52.1964 美元/股、有形普通股权益 8,365 百万美元、有形账面 44.0144 美元/股；状态 complete、pointEstimateReady=true。DAC/VOBA/DSI 12,827 百万美元为单列保险资产，未按 B2 契约扣除，列为政策问题。
- **NLY**：优先股 1,802,480 千美元；NCI 69,139 千美元；总权益 16,159,911 千美元；无 goodwill；assembled-workforce 无形资产 6,726 千美元，由 Company 在 2020 年 management internalization 中确认并视为母公司层面；期末 706,972,452 股。候选桥给出普通股权益 14,288,292 千美元、普通账面 20.2105 美元/股、有形普通股权益 14,281,566 千美元、有形账面 20.2010 美元/股；状态 complete、pointEstimateReady=true。
- **RNR**：可赎回 NCI 7,602,092 千美元列在股东权益之外（DaVinci、Medici、Vermeer、Fontana）；优先股 750 百万美元；普通股权益 10,858,657 千美元、普通账面 247.0036 美元/股；Note 4 合并 goodwill 300,534 千美元、other intangibles net 332,553 千美元，合计 633,087 千美元；类别明细表的 332,736 千美元还包含 183 千美元 equity-method intangibles，不等于合并资产负债表行。Note 13 basic/diluted EPS 56.23/56.03 在扣除参与普通股股东分配 42,424 千美元后可对账。当前桥不能消费 redeemable NCI placement 或 EPS 参与股分配，且 10-K 未披露合并 goodwill/intangibles 对可赎回 NCI 持有人的分摊；仍为 book-complete-tangible-pending、pointEstimateReady=false。
- **WAL**：权益变动表显示优先股 294.5 百万美元、NCI 293.3 百万美元、总权益 7,945.9 百万美元（资产负债表取整为 295/293/7,946）；期初已发行 112,491,068 股减库存股 2,981,687 股，期末精确 109,509,381 股；goodwill 527 百万美元、无形资产净额 122 百万美元（gross 178 减累计摊销 56），公司 TCE 表在扣除 NCI 后仍扣全部 649 百万美元，本候选据此把 NCI 对 goodwill/intangibles 的份额记为零。桥给出普通股权益 7,358 百万美元、普通账面 67.1906 美元/股、有形普通股权益 6,709 百万美元、有形账面 61.2642 美元/股，状态 complete、pointEstimateReady=false；唯一缺口是 XBRL parent 7,653,000 千美元 + NCI 293,000 千美元对 total 7,945,900 千美元的 100 千美元舍入差。
- **阶段计数**：sourceReviewed=8、sourcePending=0、complete=4、completeWithDateDisclosure=3、bookCompleteTangiblePending=1、incomplete=0、pointEstimateReady=3（JXN、LNC、NLY）。剩余 gap 为 WAL 的 `PARENT_TOTAL_NCI_RECONCILIATION_MISMATCH`，以及 RNR 的 redeemable NCI placement、goodwill/intangibles NCI 分摊、EPS 参与股分配，共 5 个 reason 计数。

**验证。** `npm run verify` 退出 0（170 个文件 / 1387 项测试；test:real 17/17；数据门、信号门、claim 与 bank 系列检查、smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0）；B1 与 B2 第一至第三阶段影子复算均通过；新增 7 项第三阶段测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下及暂停信号未变；未改 UI，未重跑 Playwright/上传门禁。

### D164 · 2026-12-30 优先队列非美国 21 条 B1/B2 数据契约缺口盘点

持续目标中的非美国优先队列盘点。只读取仓库现有证据，未抓取新的原始年报、未重算估值；公开政策、数值、撤下名单和信号状态未改，未推送。

- **范围**：优先队列非美国挂牌 24 条，按 `equity-bridge-pending` 选取 21 条（HKSE 8、SHSE 12、SZSE 1），对应 13 家发行主体（8 组 A/H 双上市共 16 条挂牌，另 5 家 A 股独有银行）；行业提示为 15 条银行挂牌、6 条保险挂牌。另 3 条非美国 `no-machine-route-flag`（SHSE:601857、SZSE:000568、SZSE:000651）不在范围。
- **B1**：8 条港股有 V4 金融路由证据（5 条 issuer/filing primary、3 条 media secondary）；8 条 A 股 peer 只能经冻结 v4.crossListing 的 issuerKey 关联到同一发行人的港股证据；5 家 A 股独有银行没有任何路由证据。全部 21 条没有 US8 式的原始业务/模型证据记录。当前 v4 仍把 21 条都列为 comparable/residual-income，但只有 8 条港股带 `inputs.v4FinancialRouteEvidence`，本盘点未改其公开状态。
- **B2**：21/21 没有契约可用的 reviewed components；公共记录只有每股 `tangible_book`、年度 `book_value_per_share`、`ttm_eps`（21/21）。10 家 A 股银行发行主体（覆盖 15 条银行挂牌，含 5 组 A/H）有 FY2025 原始便利源余额快照，但该协议已撤回，不能用作 B2 或估值证据；6 条保险挂牌没有对应余额快照。
- **原始字段可用性（15 条银行挂牌，非 B2 ready）**：parent equity 15、total equity 15、NCI 14、share capital 15、other equity tool 15、preferred shares 13、perpetual bond 14、treasury shares 0、goodwill 10、intangibles 13；利润快照有 parent net profit / basic EPS / diluted EPS 各 15，但没有加权平均股数。null 不等于零。
- **股本/优先股**：13 个 A 股 source 的 FY2025 `SHARE_CAPITAL` 按发行主体映射覆盖 21 条挂牌，普通股数数值与 2026-09-30 覆盖一致；`SHARE_CAPITAL` 是 CNY 金额行，现有覆盖把它当普通股数，仍需面值/总股数来源核对。FY2025 `PREFERRED_SHARES` 有 13 条挂牌非空，选中 2026-09-30 覆盖只有 11 条；该列是金额而非已核股数。8 条港股的股数通过 A 股 peer 映射，仍需与 H 股申报交叉核对；全部挂牌 treasury shares 为 null/缺失。
- **全局契约缺口**：缺少非美国 CAS/IFRS 来源适配器与会计标准映射；缺 NCI 对 goodwill/intangibles 的分摊；EPS 分子与加权股数、期末精确普通股、库存股、报告币种发行主体证据均有缺口。详细 21 条台账：`docs/evidence/v4-priority-nonus21-b1-b2-gap-inventory-2026-12-30.json`；说明：`docs/V4_PRIORITY_NONUS21_B1_B2_GAP_INVENTORY_2026-12-30.md`。
- **目标状态**：持续目标要求的美国 8 条 B1/B2 证据、机器影子桥与缺口清单，以及本次非美国 21 条 B1/B2 数据契约缺口盘点均已完成；B2 的实际来源补齐仍需后续协议和原始年报工作，不在本轮恢复为估值。

**验证。** `npm run verify` 退出 0（171 个文件 / 1394 项测试；test:real 17/17；数据门、信号门、claim 与 bank 系列检查、smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0）；非美国 21 条台账 `--check` 通过；新增 7 项盘点测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下及暂停信号未变；未改 UI，未重跑 Playwright/上传门禁。

### D165 · 2026-12-31 优先队列美国 B2 来源覆写第四阶段（WAL / RNR）

持续目标（美国 8 条 + 港交所/上交所/深交所 24 条非美国优先挂牌）中的美国 B2 阶段。历史 B1/B2 阶段台账、公开政策与公开数值未改，未推送。

- `equityBridgeFromFacts` 新增 opt-in `sourceOverrides`；只在显式开启时消费 reviewed 的 parentEquity、totalEquity、noncontrollingInterest、redeemableNoncontrollingInterest、temporaryEquity 覆盖。既有调用不开启，历史阶段输出保持字节不变。
- EPS 新增可选 `participatingShareAllocation`，从 basic/diluted numerator 中扣除并记录分配后 numerator；未提供该字段时不新增字段。Stage 4 通过 `sourceOverrides` + reviewed `epsEvidence` 注入。
- **WAL**：采用 2025 10-K 股东权益变动表 0.1 百万美元值：优先股 294.5、NCI 293.3、total equity 7,945.9，parent equity 7,652.6（total less NCI，亦等于各权益行之和）。覆盖后 reconciliation 为 0，普通账面 67.1915 美元/股、有形账面 61.2651 美元/股；状态 complete、pointEstimateReady=true。
- **RNR**：消费 reviewed redeemable NCI 的 outside-parent-equity placement，并扣除 Note 13 参与股分配 42,424 千美元；EPS numerator 变为 2,604,535 千美元，basic/diluted 56.23/56.03 对账通过。仍缺合并商誉 300,534 千美元与无形资产 332,553 千美元对可赎回 NCI 持有人的分摊披露，状态仍 book-complete-tangible-pending、pointEstimateReady=false；实质 gapReasons 只剩两个 NCI allocation 缺口。
- **阶段计数**：sourceReviewed=8、sourcePending=0、complete=4、completeWithDateDisclosure=3、bookCompleteTangiblePending=1、incomplete=0、pointEstimateReady=4（JXN、LNC、NLY、WAL）。非美国 24 条扩围与 RNR allocation 仍需后续工作，目标保持 active。

**验证。** `npm run verify` 退出 0（172 个文件 / 1402 项测试；test:real 17/17；数据门、信号门、claim/bank 系列检查、smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0）；B1 及 B2 第一至第四阶段影子复算均通过；新增 6 项第四阶段测试和 2 项权益桥 opt-in 单测。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、信号 paused/当前 0 行未变；未改 UI，未重跑 Playwright/上传门禁。

### D166 · 2026-12-31 优先队列非美国范围扩为港交所/上交所/深交所三地市场全部 24 条

按用户确认，非美国优先范围从 21 条 `equity-bridge-pending` 子集扩为港交所、上交所、深交所三地市场的全部 24 条优先挂牌；旧 21 条台账保留为历史 residual-income 子集。未抓取新申报、未重算估值、未改公开政策或数值，未推送。

- **新增 3 条**：SHSE:601857（中国石油）、SZSE:000568（泸州老窖）、SZSE:000651（格力电器）。它们当前 v4 均为 `valuationPath=owner-funding-consistent`，因此按当前 B1/B2 候选契约列入 **B1-only**：需要补 B1 业务/模型证据，B2 权益桥不适用，不计 B2 缺口。
- **当前范围**：24 条挂牌、16 家发行主体；HKSE 8 / SHSE 13 / SZSE 3；8 组 A/H 双上市共 16 条，A 股独有 8 条。
- **B1**：直接 V4 路由证据仍为 8 条港股（5 primary / 3 secondary）；8 条 A 股 peer 通过发行主体映射关联港股证据；无路由证据从 5 条增至 8 条（含 3 条 owner）。24 条均无已来源复核 B1 业务记录；新增 owner 3 条标出 `B1_OWNER_ROUTE_EVIDENCE_MISSING`。
- **B2**：适用于 21 条 residual-income 挂牌，3 条 owner 不适用；适用 21 条中 contract-ready 仍为 0。B2 缺口计数与旧 21 条台账相同（23 个缺口码），原 21 条记录和来源保持不变。
- **边界**：当前 v4 仍将 24 条全部列为 comparable，但只有 8 条港股带 `inputs.v4FinancialRouteEvidence`；本盘点不改公开路由、数值或信号。

**验证。** `npm run verify` 退出 0（173 个文件 / 1408 项测试；test:real 17/17；数据门、信号门、claim/bank 系列检查、smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0）；旧 21 条与当前 24 条台账复算均通过；新增 6 项 24 条范围测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下和 paused/0 信号未变；未改 UI，未重跑 Playwright/上传门禁。

### D167 · 2026-12-31 优先队列非美国 24 条 B1 原始证据与候选路由影子

持续目标中的非美国 B1 阶段。为三地市场全部 24 条优先挂牌补齐发行人级 B1 原始业务与模型路由证据，并新增候选影子台账；公开政策、数值、撤下名单、信号状态与既有公开路由对象均未改变，未推送。

- **来源**：16 家发行人各一份 FY2025 正式中文年报，均来自 CNINFO；逐条保存公告 ID、URL、PDF SHA-256、页、章节、原文摘录和公告日期。A/H 双上市发行人使用同一份 A 股年报作为发行人级业务证据，8 组 A/H 共 16 条挂牌共享 8 条发行人记录；5 家 A 股独有银行及 3 条 A 股独有 owner 挂牌各自 1 份。中国银行采用正式 A 股年报公告 `1225058470`，不是 H 股公告。
- **日期复核**：临时元数据按 UTC 转换，导致 8 条 A/H 年报的公告日比 CNINFO 正式公告页面早一天；最终证据改为直接取 CNINFO `finalpage` 公告日（北京时间），`availableAt` 与 `filedAt` 一致。该错误未进入已提交文件。
- **候选结果**：24 条全部 `verified-route`；21 条财务业务为 `residual-income`（15 条银行、6 条保险），3 条 owner 为 `owner-funding-consistent`（SHSE:601857、SZSE:000568、SZSE:000651），pending/unresolved 为 0。现有公开 v4 仍只有 8 条港股带 `inputs.v4FinancialRouteEvidence`（5 primary、3 secondary）；新影子不写入公开 artifact。
- **B2 边界**：B2 仍为 21 条适用、3 条不适用、适用中 0 条 contract-ready；影子条目不包含 B2 桥，不解析任何 B2 缺口。24 条缺口台账保留为 B1 之前的基线；已撤回银行协议快照未被用作证据。
- **影子解析器**：非美国检查在 `v4-priority-nonus24-b1-shadow.mjs` 内单独实现，不复用依赖 SEC CIK/ticker 的 `resolveIssuerRoute`。校验发行人/挂牌映射、CNINFO 主要来源、FY2025、公告 ID 与 URL、PDF SHA-256、页和摘录、可用日期、`business.financial` 与模型路线、公开 v4 `valuationPath` 与已有路由对象一致性。
- **美国 8 条**：美国 B1/B2 及既有阶段影子保持不变，仍在目标范围内；截至本轮候选可出值仍为 4 条（JXN、LNC、NLY、WAL），RNR 仍待商誉/无形资产 NCI 分摊。

**验证。** `npm run verify` 退出 0（174 个文件 / 1415 项测试；test:real 17/17；数据门、信号门、prospective/claim/bank 检查、smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；24 条缺口台账与 B1 影子复算均通过，新增 7 项影子测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下和 paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

影子：[v4-priority-nonus24-b1-shadow-2026-12-31.json](evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json)；原始证据：[priority-nonus-b1-issuer-route-evidence-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json)；说明：[V4_PRIORITY_NONUS24_B1_EVIDENCE_2026-12-31.md](V4_PRIORITY_NONUS24_B1_EVIDENCE_2026-12-31.md)。

### D168 · 2026-12-31 工程评审后续：删除无引用临时模块、拆分 verify 与 Vitest forks 并发试验

处理此前工程评审中可直接执行的低风险项。未改核心估值模型、公开政策、公开数值或 B1/B2 证据；未推送、未部署。

- **删除临时模块**：工作区中的 `src/lib/tmp-marginStressOld.js`（3,037 字节，被 `.gitignore` 的 `tmp-*` 规则忽略、未被 Git 跟踪）在删除前全仓检索无引用，现已移除；该删除不会出现在 Git 提交中。
- **verify 分层**：原 13 步 `verify` 拆为 `verify:core`（`lint → test → test:real → signals:check → verify:data`）和 `verify:research`（原有 7 项 `research:v4:*` 检查）；`verify` 聚合两者后再执行 `smoke:pages`。步骤集合与原顺序不变。`README.md`、`docs/POLICY.md` 与 `copy-policy` / `release-claim-entry` 测试同步改为展开 wrapper，继续锁住完整 13 步及 claim check 的接入。两个子链只用于定位失败，不是发布门禁，也不替代独立的 `npm run research:check`。
- **Vitest 并发实验**：原 `fileParallelism: false`（默认 threads）全量测试约 246 秒，并在本机外部负载下出现过一次 `snapshot-refresh` 重命名 EPERM。临时以 CLI `--pool=forks --fileParallelism` 运行 3 次，均 **174 个文件 / 1415 项测试**通过（60.81、87.84、98.76 秒）。据此在 `vite.config.js` 采用 `pool: 'forks'` 与 `fileParallelism: true`；`--no-file-parallelism` 保留为受限 Windows 主机的显式回退。配置切换后的完整 `verify` 作为第 4 次验证，结果见下。
- **仍未做（不声称完成）**：研究脚本共享 `--write/--check` 框架；`evaluateV4` / `dcf.js` 拆分与 characterization tests（须绑定新 policy 版本、重建冻结工件和独立复核）；comparison coverage 的逐条归因；`.gz` / 大 JSON 迁移与离线恢复清单演练。`policy.js` 导入 `valuationV4.js`，后者不导入前者，仍是单向调用加 `prepared` 隐式契约，并非循环依赖；本轮没有做核心重构。
- **目标关系**：持久 B1/B2 目标保持 active；本工程提交不改变公开批次、政策哈希、撤下名单或暂停信号，也未推送。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`）：**174 个文件 / 1415 项测试**，测试阶段 Duration 84.79 秒，为改用 forks 并启用文件并行后的第 4 次全量通过；`test:real` 17/17；lint、信号门、数据门、7 项研究检查与 smoke 均通过。`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）。两项针对性单测 26/26 通过。公开目录、政策哈希与 B1/B2 工件未改；未推送。

位置：`package.json`、`vite.config.js`、`README.md`、`docs/POLICY.md`、`tests/unit/copy-policy.test.js`、`tests/unit/release-claim-entry.test.js`；删除：`src/lib/tmp-marginStressOld.js`。

### D169 · 2026-12-31 非美国 B2 首个发行人级试点（平安银行）与 RNR NCI 披露复核

持续目标中的非美国 B2 首个发行人级来源与候选机器桥。只读取原始 CNINFO 年报、既有只读工件和 B1 证据；未改公开政策、公开数值、撤下名单或信号，未推送。

- **美国 RNR 复核**：再次检索 RNR 2025 10-K 的 Note 3（Validus 收购）、Note 4（商誉与无形资产）、Note 10（非控制性权益）和 Note 16（分部），没有发现合并商誉/无形资产对可赎回 NCI 持有人的分摊披露；未把商誉范围改为 parent，也未把 NCI 份额设为 0，RNR 仍为 `book-complete-tangible-pending`、`pointEstimateReady=false`。美国 8 条其余 B1/B2 证据与影子未改。
- **试点对象**：SZSE:000001 平安银行，A 股独有 residual-income 挂牌，B2 适用；原始 FY2025 中文年报 CNINFO 公告 `1225022887`、2026-03-21、288 页、SHA-256 `2273565ecbe1b32536631fd4a019a4f4a990f4c793cfd5b70eae90d44d3ff16c`；9 个来源页保存完整摘录。
- **桥接结果**：总股东权益 551,184 百万元，无 NCI；其他权益工具合计 99,953 百万元映射至 `preferredStock` 槽位（优先股 19,953 + 永续债 80,000），普通股权益 451,231 百万元，普通账面 23.2522 元/股（披露 23.25）；商誉 7,568 百万元、无形资产 5,760 百万元，有形普通股权益 437,903 百万元、22.5654 元/股；期末普通股 19,405,918,198 股，无库存股行；普通股净利润 40,114 百万元（42,633 − 优先股股息 874 − 永续债利息 1,645），基本/稀释 EPS 披露 2.07、桥计算 2.0671；候选桥 `complete`、`pointEstimateReady=true`、reasons 为空。
- **范围计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；本试点后仍有 20 条挂牌 / 12 家发行人待做，不能把 1 条试点的 `complete` 当作非美国 B2 整体完成。
- **政策边界**：`preferredStock` 槽位映射全部 CAS 其他权益工具；`intangibles` 取合并无形资产总额 5,760 百万元，包含土地使用权 3,523 百万元。两者均为候选映射并需政策复核；公开 TTM 值（2026-09）与 FY2025 年报值分列，TTM 只读对照，不作为 B2 证据。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；175 个文件 / 1421 项测试，test:real 17/17，测试阶段 Duration 68.28 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；B2 试点影子与 24 条基线台账复算均通过，新增 6 项 B2 试点测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-ping-an-bank-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-ping-an-bank-2026-12-31.json)；影子：[v4-priority-nonus-b2-pilot-ping-an-bank-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilot-ping-an-bank-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOT_PING_AN_BANK_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOT_PING_AN_BANK_2026-12-31.md)。

### D170 · 2026-12-31 非美国 B2 阶段 2：民生银行加入当前批次，Ping An 保持候选完整

持续目标中的非美国 B2 阶段。保留阶段 1 的 Ping An Bank 记录，并新增民生银行（SHSE:600016）的发行人级原始来源；只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **美国 RNR**：继续保留原缺口。本轮未改美国 8 条 B1/B2 或影子；RNR 2025 10-K 没有披露商誉/无形资产对可赎回 NCI 的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。
- **阶段 2 当前批次**：2 家发行人 / 2 条挂牌，来源复核 2/2；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank 为 `book-complete-tangible-pending`、`pointEstimateReady=false`，唯一桥缺口为 `INTANGIBLES_NCI_ALLOCATION_UNVERIFIED`。阶段 1 的 Ping An 影子文件保留且字节不变。
- **民生银行账面结果**：归属于本行股东权益 689,637 百万元；其他权益工具 125,000 百万元（优先股 20,000 + 永续债 105,000），普通股权益 564,637 百万元，普通账面 12.8964 元/股（披露 12.90）；少数股东权益 13,560 百万元，权益对账 703,197 − 689,637 − 13,560 = 0；商誉 208 百万元来自全资子公司民银国际（100.00%），按母公司范围扣除；无形资产合并 8,811 百万元、母公司 8,154 百万元，NCI 对无形资产的分摊未披露，故有形权益保持待补。
- **民生银行 EPS**：归属于普通股股东净利润 27,451 百万元（30,563 − 其他权益持有者净利润 3,112）；加权平均普通股 43,782 百万股；基本/稀释 EPS 披露 0.63、桥计算 0.6270，已对账。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 2 已有 2 条挂牌 / 2 家发行人进入候选批次，19 条挂牌 / 11 家发行人尚未试点。按 pointEstimateReady 口径仍有 20 条 / 12 家没有候选可出值（含民生银行的待分摊）。
- **公开字段口径**：民生银行公开年度 `eps_without_nri=0.64` 为不含非经常性项目口径，年报基本/稀释 EPS 为 0.63；本候选只用年报原始基本/稀释 EPS。公开 2026-09 TTM 与 FY2025 年报值只读分列，不作 B2 证据。
- **政策边界**：`preferredStock` 槽位承载全部 CAS 其他权益工具；`intangibles` 为合并无形资产总额（含土地使用权）；NCI 对无形资产的分摊未披露时绝不设为零。上述映射仍需政策复核才能激活。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；176 个文件 / 1428 项测试，test:real 17/17，测试阶段 Duration 66.68 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 2 影子与 24 条基线台账复算均通过，新增 7 项阶段 2 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-minsheng-bank-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-minsheng-bank-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage2-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage2-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE2_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE2_2026-12-31.md)。

### D171 · 2026-12-31 非美国 B2 阶段 3：兴业银行加入当前批次

持续目标中的非美国 B2 阶段。保留阶段 1 Ping An Bank 与阶段 2 Minsheng Bank 记录，并新增兴业银行（SHSE:601166）的发行人级原始来源；只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **当前批次**：3 家发行人 / 3 条挂牌，来源复核 3/3；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank 保持 `book-complete-tangible-pending`（`INTANGIBLES_NCI_ALLOCATION_UNVERIFIED`）；Xingye Bank 为 `book-complete-tangible-pending`、`pointEstimateReady=false`，缺口为 `GOODWILL_NCI_ALLOCATION_UNVERIFIED` 与 `INTANGIBLES_NCI_ALLOCATION_UNVERIFIED`。阶段 2 影子保持字节不变。
- **兴业银行账面结果**：归属于母公司股东权益 901,716 百万元；其他权益工具 82,612 百万元（优先股 0、永续债 80,000、可转换债券权益成分 2,612）；桥 `preferredStock` 只扣永续债 80,000 百万元，可转债权益成分留在普通股权益中，普通股权益 821,716 百万元、普通账面 38.8282 元/股（披露 38.83）；少数股东权益 11,930 百万元，权益对账 913,646 − 901,716 − 11,930 = 0；期末普通股 21,162,855,196 股。
- **兴业银行 EPS**：普通股净利润 72,736 百万元（77,469 − 优先股股东净利润 2,597 − 永续债净利润 2,136），基本加权平均股数 21,001 百万股，基本 EPS 披露 3.46、桥计算 3.4635；稀释净利润 73,924 百万元（加回可转债税后利息 1,188），稀释加权平均股数 23,021 百万股，稀释 EPS 披露 3.21、桥计算 3.2112；基本和稀释均对账。
- **兴业银行 NCI 缺口**：商誉 532 百万元来自 73% 持股的兴业国际信托（2015 年增持兴业期货）；无形资产合并 1,059 百万元、母公司 927 百万元（子公司差额 132 百万元）。年报未披露商誉或无形资产对 NCI 持有人的分摊，桥保留两个缺口；未计算有形普通股权益，不将 NCI 份额设为零。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 3 已有 3 条挂牌 / 3 家发行人进入候选批次，18 条挂牌 / 10 家发行人尚未试点；按 pointEstimateReady 口径仍有 20 条 / 12 家没有候选可出值（含民生银行、兴业银行的待分摊）。
- **政策边界**：`preferredStock` 槽位只承载永续债/优先股等普通股优先索取权，可转债权益成分不自动按优先索取权扣除。无形资产（含可能的土地使用权）是否作为有形权益扣除项、其他权益工具映射和非美国 CAS 适配器仍需政策复核，不能直接激活。
- **公开字段**：兴业银行公开 2026-09 TTM 为账面 40.33、EPS 3.36；公开年度 2025 `eps_without_nri=3.44`（非经常性调整口径），年报基本/稀释 EPS 为 3.46/3.21，账面 38.83。本候选只用年报原始基本/稀释 EPS。
- **美国 RNR**：未改美国 8 条 B1/B2 或影子；RNR 10-K 仍未披露可赎回 NCI 对商誉/无形资产的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；177 个文件 / 1435 项测试，test:real 17/17，测试阶段 Duration 60.29 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 3 影子与 24 条基线台账复算均通过，新增 7 项阶段 3 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-xingye-bank-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-xingye-bank-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage3-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage3-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE3_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE3_2026-12-31.md)。

### D172 · 2026-12-31 非美国 B2 阶段 4：浦发银行加入当前批次

持续目标中的非美国 B2 阶段。保留阶段 1–3 的 Ping An Bank、Minsheng Bank、Industrial Bank 记录，并新增上海浦东发展银行（SHSE:600000）的发行人级原始来源；只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **当前批次**：4 家发行人 / 4 条挂牌，来源复核 4/4；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank、Industrial Bank、Pudong Bank 均为 `book-complete-tangible-pending`、`pointEstimateReady=false`。阶段 3 影子保持字节不变。
- **浦发银行账面结果**：归属于母公司股东权益 816,914 百万元；其他权益工具 79,919 百万元（优先股净额 29,920 + 永续债余额 49,999）；普通股权益 736,995 百万元，普通账面 22.1281 元/股（披露 22.13）；少数股东权益 7,516 百万元，权益对账 824,430 − 816,914 − 7,516 = 0；期末普通股 33,305,838,300 股（2025 年浦发转债转股新增 3,953,659,998 股）。
- **浦发银行 EPS**：普通股净利润 46,280 百万元（50,017 − 优先股股东净利润 1,362 − 永续债利息 2,375）；基本加权平均股数 30,422 百万股，基本 EPS 披露 1.52、桥计算 1.5213；稀释净利润 47,369 百万元（加回可转债税后利息 1,089），稀释加权平均股数 33,316 百万股，稀释 EPS 披露 1.42、桥计算 1.4218；基本和稀释均对账。
- **浦发银行 NCI 缺口**：商誉 5,351 百万元来自 97.33% 持股的上海信托（并分摊至上海信托资产组 4,739 和子公司资产组 612）；无形资产合并 9,217 百万元、母行 6,737 百万元（子公司差额 2,480 百万元）。年报未披露商誉或无形资产对 NCI 持有人的分摊，桥保留两个缺口；未计算有形普通股权益，不将 NCI 份额设为零。年报称每家公司少数股东权益单独不重大，但合并 NCI 7,516 百万元不为零，不能据此归零。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 4 已有 4 条挂牌 / 4 家发行人进入候选批次，17 条挂牌 / 9 家发行人尚未试点；按 pointEstimateReady 口径仍有 20 条 / 12 家没有候选可出值（含三家待分摊发行人）。
- **其他权益工具口径**：浦发银行全部其他权益工具（优先股 + 永续债）作为普通股优先索取权，普通股权益=816,914−79,919=736,995；2025 年末没有可转债权益成分（2024 年的 2,782 百万元已不在期末权益中）。无形资产含土地使用权与品牌/特许经营权，扣除口径仍需政策复核。
- **公开字段**：浦发银行公开 2026-09 TTM 为账面 22.8、EPS 1.41；公开年度 2025 `eps_without_nri=1.53`（非经常性调整口径），年报基本/稀释 EPS 为 1.52/1.42，账面 22.13。本候选只用年报原始基本/稀释 EPS。
- **美国 RNR**：未改美国 8 条 B1/B2 或影子；RNR 10-K 仍未披露可赎回 NCI 对商誉/无形资产的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；178 个文件 / 1442 项测试，test:real 17/17，测试阶段 Duration 55.43 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 4 影子与 24 条基线台账复算均通过，新增 7 项阶段 4 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-pudong-bank-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-pudong-bank-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage4-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage4-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE4_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE4_2026-12-31.md)。

### D173 · 2026-12-31 非美国 B2 阶段 5：招商银行加入当前批次

持续目标中的非美国 B2 阶段。保留阶段 1–4 的 Ping An Bank、Minsheng Bank、Industrial Bank、Pudong Bank 记录，并新增招商银行（SHSE:600036）的发行人级原始来源；只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **当前批次**：5 家发行人 / 5 条挂牌，来源复核 5/5；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank、Industrial Bank、Pudong Bank、China Merchants Bank 均为 `book-complete-tangible-pending`、`pointEstimateReady=false`。阶段 4 影子保持字节不变。
- **招商银行账面结果**：归属于本行股东权益 1,272,875 百万元；其他权益工具 177,457 百万元（优先股 27,468 + 永续债 149,989）；归属于本行普通股股东的权益 1,095,418 百万元，普通账面 43.4348 元/股（披露 43.43）；少数股东权益 8,024 百万元，权益对账 1,280,899 − 1,272,875 − 8,024 = 0；期末普通股 25,219,845,601 股（A 股 20,628,944,429 + H 股 4,590,901,172）。
- **招商银行 EPS**：归属于本行股东净利润 150,181 百万元，减优先股股东净利润 996、永续债投资者净利润 5,311，普通股净利润 143,874 百万元；加权平均普通股 25,220 百万股；基本/稀释 EPS 年报均披露 5.70，桥计算均 5.7048，已对账。
- **招商银行 NCI 缺口**：商誉净额 9,954 百万元（原值 10,533 − 减值 579；招商永隆银行 10,177 + 招商基金 355 + 招银网络科技 1）；无形资产合并 6,000 百万元、本行 5,043 百万元（子公司差额 957）。年报未披露商誉或无形资产对 NCI 持有人的分摊，桥保留两个缺口；未计算有形普通股权益，不将 NCI 份额设为零。年报称没有重要少数股东权益子公司，但合并 NCI 8,024 百万元不为零。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 5 已有 5 条挂牌 / 5 家发行人进入候选批次，16 条挂牌 / 8 家发行人尚未试点（均为 A/H 银行与保险发行人）；按 pointEstimateReady 口径仍有 20 条 / 12 家没有候选可出值（含四家待分摊发行人）。
- **其他权益工具口径**：招商银行全部其他权益工具（优先股 + 永续债）作为普通股优先索取权，普通股权益=1,272,875−177,457=1,095,418，与年报口径一致。无形资产含土地使用权、软件及核心存款，扣除口径仍需政策复核。
- **公开字段**：招商银行公开 2026-09 TTM 为账面 46.87、EPS 5.84；公开年度 2025 `eps_without_nri=5.70`、账面 43.43，与年报基本 EPS 5.70 一致；仍只作只读对照，不作为 FY2025 B2 证据。
- **美国 RNR**：未改美国 8 条 B1/B2 或影子；RNR 10-K 仍未披露可赎回 NCI 对商誉/无形资产的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；179 个文件 / 1449 项测试，test:real 17/17，测试阶段 Duration 55.23 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 5 影子与 24 条基线台账复算均通过，新增 7 项阶段 5 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-cmb-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-cmb-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage5-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage5-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE5_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE5_2026-12-31.md)。

### D174 · 2026-12-31 非美国 B2 阶段 6：首个 A/H 发行人农业银行加入当前批次

持续目标中的非美国 B2 阶段。保留阶段 1–5 的五家 A 股独有银行记录，并新增首个 A/H 发行人农业银行（HKSE:01288 / SHSE:601288）；只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **当前批次**：6 个发行人级条目 / 7 条挂牌，来源复核 6/6；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank、Industrial Bank、Pudong Bank、China Merchants Bank、Agricultural Bank 均为 `book-complete-tangible-pending`、`pointEstimateReady=false`。阶段 5 影子保持字节不变。
- **A/H 共享证据**：农业银行一份 FY2025 A 股年报（公告 `1225056196`）提供发行人级 CNY 证据，同时覆盖 HKSE:01288 与 SHSE:601288；两条挂牌共享同一桥结果，但覆盖统计按挂牌分别计数。当前 `counts` 新增 `listings` 字段，阶段 6 覆盖 7 条挂牌。
- **农业银行账面结果**：归属于母公司股东权益 3,237,182 百万元；其他权益工具 470,000 百万元（优先股 80,000 + 永续债 390,000）；普通股权益 2,767,182 百万元，普通账面 7.9066 元/股（披露 7.91）；少数股东权益 6,189 百万元（普通股 NCI 4,189 + NCI 其他权益工具 2,000），权益对账 3,243,371 − 3,237,182 − 6,189 = 0；期末普通股 349,983,033,873 股（A 股 319,244,210,777 + H 股 30,738,823,096）。
- **农业银行 EPS**：归属于母公司股东当年净利润 291,041 百万元，减其他权益持有者净利润 17,085，普通股净利润 273,956 百万元；加权平均普通股 349,983 百万股；基本/稀释 EPS 年报均披露 0.78，桥计算均 0.7828，已对账。
- **农业银行 NCI 缺口**：商誉合并 10,921 / 母行 9,540 百万元（2024 年合并 1,381 / 母行无）；无形资产合并 28,853 / 母行 27,992 百万元。年报未披露商誉或无形资产对 NCI 持有人的分摊，且 PDF 商誉附注文本层不可靠，未推断收购原因或 NCI 份额；桥保留两个缺口，未计算有形普通股权益，不将 NCI 份额设为零。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 6 已有 6 家发行人 / 7 条挂牌进入候选批次，14 条挂牌 / 7 家发行人尚未试点；按 pointEstimateReady 口径仍有 20 条 / 12 家没有候选可出值（含五家待分摊发行人）。
- **公开字段**：农业银行 A 股公开 2026-09 TTM 为账面 8.2765 元、EPS 0.84 元，2025 年度账面 7.91、EPS 0.78；H 股公开字段以 HKD 计（TTM 账面 9.6736、EPS 1.0243；2025 年度账面 9.2412、EPS 0.9117）。两条挂牌只读分列，不混用为 CNY 桥证据。
- **其他权益工具**：农业银行全部其他权益工具作为普通股优先索取权；NCI 中含 2,000 百万元其他权益工具，桥仍以 NCI 总额 6,189 对账。无形资产扣除与非美国 CAS 适配器仍需政策复核。
- **美国 RNR**：未改美国 8 条 B1/B2 或影子；RNR 10-K 仍未披露可赎回 NCI 对商誉/无形资产的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；180 个文件 / 1456 项测试，test:real 17/17，测试阶段 Duration 54.50 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 6 影子与 24 条基线台账复算均通过，新增 7 项阶段 6 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-abc-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-abc-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage6-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage6-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE6_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE6_2026-12-31.md)。

### D175 · 2026-12-31 非美国 B2 阶段 7：第二个 A/H 发行人交通银行加入当前批次

持续目标中的非美国 B2 阶段。保留阶段 1–6 的六家发行人记录，并新增第二个 A/H 发行人交通银行（HKSE:03328 / SHSE:601328）；只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **当前批次**：7 个发行人级条目 / 9 条挂牌，来源复核 7/7；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank、Industrial Bank、Pudong Bank、China Merchants Bank、Agricultural Bank 与交通银行均为 `book-complete-tangible-pending`、`pointEstimateReady=false`。阶段 6 影子保持字节不变。
- **A/H 共享证据**：交通银行一份 FY2025 A 股年报（公告 `1225047367`）提供发行人级 CNY 证据，同时覆盖 HKSE:03328 与 SHSE:601328；两条挂牌共享同一桥结果，并按挂牌分别计入覆盖统计。
- **交通银行账面结果**：归属于母公司股东权益 1,269,232 百万元；其他权益工具 126,450 百万元（优先股 44,952 + 永续债 81,498）；普通股权益 1,142,782 百万元，普通账面 12.9327 元/股（披露 12.93）；少数股东权益 11,050 百万元（普通股 NCI 8,350 + NCI 其他权益工具 2,700，后者为交银人寿发行永续债），权益对账 1,280,282 − 1,269,232 − 11,050 = 0；期末普通股 88,363,784,223 股（A 股 53,351,921,593 + H 股 35,011,862,630）。
- **交通银行 EPS**：归属于母公司股东净利润 95,622 百万元，减优先股股利 1,832、永续债利息 4,870，普通股净利润 88,920 百万元；加权平均普通股 82,028 百万股（2025 年 A 股增发 14,101,057,578 股按时间加权），基本/稀释 EPS 年报均披露 1.08，桥计算均 1.084，已对账。
- **交通银行 NCI 缺口**：商誉 407 百万元来自 85% 持股的交银国际信托、交银人寿及 80% 持股的交通银行（巴西）；无形资产合并 4,820 百万元、母行 4,379 百万元。年报未披露商誉或无形资产对 NCI 持有人的分摊，桥保留两个缺口；未计算有形普通股权益，不将 NCI 份额设为零。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 7 已有 7 家发行人 / 9 条挂牌进入候选批次，12 条挂牌 / 6 家发行人尚未试点；按 pointEstimateReady 口径仍有 20 条 / 12 家没有候选可出值（含六家待分摊发行人）。
- **公开字段**：交通银行 A 股公开 2026-09 TTM 为账面 13.4385 元、EPS 1.07 元，2025 年度账面 12.93、EPS 1.08；H 股公开字段以 HKD 计（TTM 账面 15.7069、EPS 1.3212；2025 年度账面 15.1157、EPS 1.2623）。两条挂牌只读分列，不混用为 CNY 桥证据。
- **其他权益工具**：交通银行全部其他权益工具作为普通股优先索取权；NCI 中含 2,700 百万元其他权益工具，桥仍以 NCI 总额 11,050 对账。无形资产扣除与非美国 CAS 适配器仍需政策复核。
- **美国 RNR**：未改美国 8 条 B1/B2 或影子；RNR 10-K 仍未披露可赎回 NCI 对商誉/无形资产的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；181 个文件 / 1463 项测试，test:real 17/17，测试阶段 Duration 56.81 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 7 影子与 24 条基线台账复算均通过，新增 7 项阶段 7 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-bocom-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-bocom-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage7-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage7-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE7_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE7_2026-12-31.md)。

### D176 · 2026-12-31 非美国 B2 阶段 8：第三个 A/H 发行人工商银行加入当前批次

持续目标中的非美国 B2 阶段。保留阶段 1–7 的七家发行人记录，并新增第三个 A/H 发行人工商银行（HKSE:01398 / SHSE:601398）；只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **当前批次**：8 个发行人级条目 / 11 条挂牌，来源复核 8/8；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank、Industrial Bank、Pudong Bank、China Merchants Bank、Agricultural Bank、交通银行与工商银行均为 `book-complete-tangible-pending`、`pointEstimateReady=false`。阶段 7 影子保持字节不变。
- **A/H 共享证据**：工商银行一份 FY2025 A 股年报（公告 `1225047240`）提供发行人级 CNY 证据，同时覆盖 HKSE:01398 与 SHSE:601398；两条挂牌共享同一桥结果，并按挂牌分别计入覆盖统计。
- **工商银行账面结果**：归属于母公司股东的权益 4,244,259 百万元；其他权益工具 384,657 百万元（优先股 114,927 + 永续债 269,730）；普通股权益 3,859,602 百万元，普通账面 10.8292 元/股（披露 10.83）；少数股东权益 27,765 百万元（较上年 17,425 增加，2025 年权益变动表显示子公司发行其他权益工具 7,000 百万元计入 NCI），权益对账 4,272,024 − 4,244,259 − 27,765 = 0；期末普通股 356,406,257,089 股（A 股 269,612,212,539 + H 股 86,794,044,550）。
- **工商银行 EPS**：归属于母公司股东净利润 368,562 百万元，减其他权益持有者净利润 11,764，普通股净利润 356,798 百万元；加权平均普通股 356,407 百万股；基本/稀释 EPS 年报均披露 1.00，桥计算均 1.0011，已对账。
- **工商银行 NCI 缺口**：商誉集团净额 18,862 百万元、无形资产集团净额 24,749 百万元（土地使用权 13,381、软件 11,216、其他 152）；年报未披露商誉或无形资产对 NCI 持有人的分摊，桥保留两个缺口；未计算有形普通股权益，不将 NCI 份额设为零。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 8 已有 8 家发行人 / 11 条挂牌进入候选批次，10 条挂牌 / 5 家发行人尚未试点；按 pointEstimateReady 口径仍有 20 条 / 12 家没有候选可出值（含七家待分摊发行人）。
- **公开字段**：工商银行 A 股公开 2026-09 TTM 为账面 11.2394 元、EPS 1.05 元，2025 年度账面 10.83、EPS 1.00；H 股公开字段以 HKD 计（TTM 账面 13.1366、EPS 1.2602；2025 年度账面 12.6572、EPS 1.1688）。两条挂牌只读分列，不混用为 CNY 桥证据。
- **美国 RNR**：未改美国 8 条 B1/B2 或影子；RNR 10-K 仍未披露可赎回 NCI 对商誉/无形资产的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；182 个文件 / 1470 项测试，test:real 17/17，测试阶段 Duration 67.92 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 8 影子与 24 条基线台账复算均通过，新增 7 项阶段 8 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-icbc-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-icbc-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage8-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage8-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE8_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE8_2026-12-31.md)。

### D177 · 2026-12-31 非美国 B2 阶段 9：第四个 A/H 发行人中国银行加入当前批次

持续目标中的非美国 B2 阶段。保留阶段 1–8 的八家发行人记录，并新增第四个 A/H 发行人中国银行（HKSE:03988 / SHSE:601988）；只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **当前批次**：9 个发行人级条目 / 13 条挂牌，来源复核 9/9；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank、Industrial Bank、Pudong Bank、China Merchants Bank、Agricultural Bank、交通银行、工商银行与中国银行均为 `book-complete-tangible-pending`、`pointEstimateReady=false`。阶段 8 影子保持字节不变。
- **A/H 共享证据**：中国银行一份 FY2025 A 股年报（公告 `1225058470`）提供发行人级 CNY 证据，同时覆盖 HKSE:03988 与 SHSE:601988；两条挂牌共享同一桥结果，并按挂牌分别计入覆盖统计。
- **中国银行账面结果**：归属于母公司所有者权益合计 3,064,044 百万元；其他权益工具 369,953 百万元（优先股 99,969 + 永续债 269,984；附注总额 370,000 减发行费用 69）；普通股权益 2,694,091 百万元，普通账面 8.3612 元/股（披露 8.36）；少数股东权益 144,080 百万元（中银香港（集团）105,010、中银集团投资 16,294、澳门大丰银行 11,092、其他 11,684），权益对账 3,208,124 − 3,064,044 − 144,080 = 0；期末普通股 322,212,411,814 股（A 股 238,590,135,419 + H 股 83,622,276,395），2025 年 6 月向财政部发行 27,824,620,573 股 A 股。
- **中国银行 EPS**：归属于母公司股东净利润 243,021 百万元，减母公司优先股/永续债当期宣告股息/利息 13,834，普通股净利润 229,187 百万元；加权平均普通股 309,482 百万股；基本/稀释 EPS 年报均披露 0.74，桥计算均 0.7406，已对账；年报称无稀释性潜在普通股。
- **中国银行 NCI 缺口**：商誉集团净额 2,757 百万元（母行 0）、无形资产集团净额 32,352 百万元（母行 28,364；集团土地使用权 5,935 + 电脑软件及其他 26,417）；年报未披露商誉或无形资产对 NCI 持有人的分摊，桥保留两个缺口；未计算有形普通股权益，不将 NCI 份额设为零。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 9 已有 9 家发行人 / 13 条挂牌进入候选批次，8 条挂牌 / 4 家发行人尚未试点；按 pointEstimateReady 口径仍有 20 条 / 12 家没有候选可出值（含八家待分摊发行人）。
- **公开字段**：中国银行 A 股公开 2026-09 TTM 为账面 8.6615 元、EPS 0.74 元，2025 年度账面 8.36、EPS 0.74；H 股公开字段以 HKD 计（TTM 账面 10.1236、EPS 0.9172；2025 年度账面 9.7726、EPS 0.8649）。两条挂牌只读分列，不混用为 CNY 桥证据。
- **美国 RNR**：未改美国 8 条 B1/B2 或影子；RNR 10-K 仍未披露可赎回 NCI 对商誉/无形资产的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；183 个文件 / 1477 项测试，test:real 17/17，测试阶段 Duration 54.09 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 9 影子与 24 条基线台账复算均通过，新增 7 项阶段 9 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-boc-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-boc-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage9-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage9-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE9_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE9_2026-12-31.md)。

### D178 · 2026-12-31 非美国 B2 阶段 10：第五个 A/H 发行人建设银行加入当前批次

持续目标中的非美国 B2 阶段。保留阶段 1–9 的九家发行人记录，并新增第五个 A/H 发行人建设银行（HKSE:00939 / SHSE:601939）；只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **当前批次**：10 个发行人级条目 / 15 条挂牌，来源复核 10/10；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank、Industrial Bank、Pudong Bank、China Merchants Bank、Agricultural Bank、交通银行、工商银行、中国银行与建设银行均为 `book-complete-tangible-pending`、`pointEstimateReady=false`。阶段 9 影子保持字节不变。
- **A/H 共享证据**：建设银行一份 FY2025 A 股年报（公告 `1225046718`）提供发行人级 CNY 证据，同时覆盖 HKSE:00939 与 SHSE:601939；两条挂牌共享同一桥结果，并按挂牌分别计入覆盖统计。
- **建设银行账面结果**：归属于本行股东权益 3,663,411 百万元；其他权益工具 199,977 百万元（优先股 59,977 + 永续债 140,000）；普通股权益 3,463,434 百万元，普通账面 13.2394 元/股（披露 13.24）；少数股东权益 22,666 百万元，权益对账 3,686,077 − 3,663,411 − 22,666 = 0；期末普通股 261,600,381,459 股（A 股 21,183,061,579 + H 股 240,417,319,880），2025 年 6 月向财政部发行 11,589,403,973 股 A 股。
- **建设银行 EPS**：归属于本行股东净利润 338,906 百万元，减其他权益工具持有者净利润 5,420，普通股净利润 333,486 百万元；加权平均普通股 256,107 百万股；基本/稀释 EPS 年报均披露 1.30，桥计算均 1.3021，已对账；优先股转股触发事件未发生，对 EPS 无影响。
- **建设银行 NCI 缺口**：商誉集团净额 2,416 百万元（母行 0）、报告无形资产集团净额 5,611 百万元（母行 4,565；集团软件 5,374 + 其他 237）；年报未披露商誉或无形资产对 NCI 持有人的分摊，桥保留两个缺口；未计算有形普通股权益，不将 NCI 份额设为零。
- **单独列示的土地使用权**：集团 11,548 百万元、母行 11,036 百万元，在资产负债表单列，不包含于“无形资产”5,611 百万元；阶段 10 影子以 `separatelyPresentedLandUseRights` 独立输出，不进入桥的 `intangibles` 槽位；是否纳入有形普通股权益扣除仍待政策复核。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 10 已有 10 家发行人 / 15 条挂牌进入候选批次，6 条挂牌 / 3 家发行人尚未试点；按 pointEstimateReady 口径仍有 20 条 / 12 家没有候选可出值（含九家待分摊发行人）。
- **公开字段**：建设银行 A 股公开 2026-09 TTM 为账面 14.051 元、EPS 1.33 元，2025 年度账面 13.24、EPS 1.30；H 股公开字段以 HKD 计（TTM 账面 16.4228、EPS 1.5896；2025 年度账面 15.4742、EPS 1.5194）。两条挂牌只读分列，不混用为 CNY 桥证据。
- **美国 RNR**：未改美国 8 条 B1/B2 或影子；RNR 10-K 仍未披露可赎回 NCI 对商誉/无形资产的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；184 个文件 / 1484 项测试，test:real 17/17，测试阶段 Duration 54.28 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 10 影子与 24 条基线台账复算均通过，新增 7 项阶段 10 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-ccb-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-ccb-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage10-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage10-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE10_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE10_2026-12-31.md)。

### D179 · 2026-12-31 非美国 B2 阶段 11：第六个 A/H 发行人中国人寿加入当前批次

持续目标中的非美国 B2 阶段。保留阶段 1–10 的十家发行人记录，并新增第六个 A/H 发行人中国人寿（HKSE:02628 / SHSE:601628）；只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **当前批次**：11 个发行人级条目 / 17 条挂牌，来源复核 11/11；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank、Industrial Bank、Pudong Bank、China Merchants Bank、Agricultural Bank、交通银行、工商银行、中国银行、建设银行与中国人寿均为 `book-complete-tangible-pending`、`pointEstimateReady=false`。阶段 10 影子保持字节不变。
- **A/H 共享证据**：中国人寿一份 FY2025 A 股年报（公告 `1225030448`）提供发行人级 CNY 证据，同时覆盖 HKSE:02628 与 SHSE:601628；两条挂牌共享同一桥结果，并按挂牌分别计入覆盖统计。
- **中国人寿账面结果**：归属于母公司股东的股东权益 595,205 百万元，合并股东权益 608,393 百万元，少数股东权益 13,188 百万元；合并及公司资产负债表均无其他权益工具，商誉亦不存在；普通股权益 595,205 百万元，普通账面 21.0582 元/股（披露 21.06）；权益对账 608,393 − 595,205 − 13,188 = 0。
- **中国人寿股份与 EPS**：已发行普通股 28,264,705,000 股，年内无变动；附注 26 仅按百万元列示 A 股 20,824m、H 股 7,441m，不推断精确 A/H 拆分。归属于母公司股东的净利润 154,078 百万元，等于普通股净利润；加权平均普通股 28,265 百万股；基本/稀释 EPS 年报均披露 5.45，桥计算均 5.4512，已对账。
- **中国人寿单项缺口**：商誉与其他权益工具均按 reported-absent 处理（桥扣减为 0）；无形资产集团净额 8,090 百万元（土地使用权 7,376 + 其他 714），公司数 6,768 百万元；年报未披露 NCI 分摊，桥仅保留 `INTANGIBLES_NCI_ALLOCATION_UNVERIFIED`；未计算有形普通股权益，不将 NCI 份额设为零。桥输出的 tangibleRange（低 20.772、高 21.0582 元/股）仅为诊断区间，不是点估计。
- **机器影子增强**：阶段 11 脚本在验证与 `componentMapping` 中新增 preferredStockStatus、goodwillStatus、intangiblesStatus，明确区分 reported-absent 与零分摊。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 11 已有 11 家发行人 / 17 条挂牌进入候选批次，4 条挂牌 / 2 家发行人尚未试点；按 pointEstimateReady 口径仍有 20 条 / 12 家没有候选可出值（含十家待分摊发行人）。
- **公开字段**：中国人寿 A 股公开字段（`eps_without_nri`）2026-09 TTM 为账面 23.0605 元、EPS 2.68 元，2025 年度账面 21.06、EPS 5.46；公开年度 EPS 5.46 与年报基本 EPS 5.45 属不同口径，候选桥使用年报 5.45。H 股公开字段以 HKD 计（TTM 账面 26.9533、EPS 3.1305；2025 年度账面 24.6128、EPS 6.37）。两条挂牌只读分列，不混用为 CNY 桥证据。
- **美国 RNR**：未改美国 8 条 B1/B2 或影子；RNR 10-K 仍未披露可赎回 NCI 对商誉/无形资产的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；185 个文件 / 1491 项测试，test:real 17/17，测试阶段 Duration 55.31 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 11 影子与 24 条基线台账复算均通过，新增 7 项阶段 11 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-china-life-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-china-life-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage11-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage11-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE11_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE11_2026-12-31.md)。

### D180 · 2026-12-31 非美国 B2 阶段 12：第七个 A/H 发行人中国太保加入当前批次

持续目标中的非美国 B2 阶段。保留阶段 1–11 的十一家发行人记录，并新增第七个 A/H 发行人中国太平洋保险（HKSE:02601 / SHSE:601601）；只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **当前批次**：12 个发行人级条目 / 19 条挂牌，来源复核 12/12；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank、Industrial Bank、Pudong Bank、China Merchants Bank、Agricultural Bank、交通银行、工商银行、中国银行、建设银行、中国人寿与中国太保均为 `book-complete-tangible-pending`、`pointEstimateReady=false`。阶段 11 影子保持字节不变。
- **A/H 共享证据**：中国太保一份 FY2025 A 股年报（公告 `1225035569`）提供发行人级 CNY 证据，同时覆盖 HKSE:02601 与 SHSE:601601；两条挂牌共享同一桥结果，并按挂牌分别计入覆盖统计。
- **中国太保账面结果**：归属于母公司股东权益 302,143 百万元，合并股东权益 334,224 百万元，少数股东权益 32,081 百万元；母公司无其他权益工具，普通股权益 302,143 百万元，普通账面 31.4067 元/股（披露 31.41）；权益对账 334,224 − 302,143 − 32,081 = 0。NCI 含太保寿险永续债 20,134 百万元；扣除该已报告其他权益工具后的剩余 NCI 为 11,947 百万元。
- **中国太保股份与 EPS**：期末普通股 9,620,341,455 股（A 股 6,845,041,455 + H 股 2,775,300,000），年内无变动；归母净利润 53,505 百万元；基本 EPS 5.56（9,620 百万股，桥计算 5.5619），稀释 EPS 5.54（调整后归母净利润 53,906 百万元 / 9,734 百万股，桥计算 5.5379），均已对账。
- **可转债**：2025 年 9 月发行 15,556,000,000 港元零息 H 股可转债，2030 年到期，初始转换价 39.04 港元/股，可转换为 398,463,114 股 H 股；年内无转股或赎回。期末股数不含潜在转换股份；转债本金、转换价、潜在股数、稀释净利润与稀释股数在 `epsEvidence` 与影子中保留。
- **中国太保 NCI 缺口**：商誉集团净额 1,357 百万元（母公司 0；长江养老 149、City Island 813、国联安基金 395、博瑞和铭 15，减减值 15），无形资产集团净额 7,257 百万元（母公司 274；土地使用权 3,369、软件使用权 3,241、特许经营权 646、其他 1）；年报未披露 NCI 分摊，桥保留 `GOODWILL_NCI_ALLOCATION_UNVERIFIED` 与 `INTANGIBLES_NCI_ALLOCATION_UNVERIFIED`；未计算有形普通股权益，不将 NCI 份额设为零。
- **机器影子增强**：阶段 12 校验并输出 `nciOtherEquityInstruments`（20,134 百万元）与 `nciResidualAfterOtherEquityInstruments`（11,947 百万元），区分 NCI 中的永续债与剩余 NCI。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 12 已有 12 家发行人 / 19 条挂牌进入候选批次，2 条挂牌 / 1 家发行人（中国平安）尚未试点；按 pointEstimateReady 口径仍有 20 条 / 12 家没有候选可出值（含十一家待分摊发行人）。
- **公开字段**：中国太保 A 股公开字段（`eps_without_nri`）2026-09 TTM 为账面 34.3187 元、EPS 4.21 元，2025 年度账面 31.41、EPS 5.44；公开年度 EPS 5.44 与年报基本 EPS 5.56 属不同口径，候选桥使用原始年报基本 5.56 与稀释 5.54。H 股公开字段以 HKD 计（TTM 账面 40.1103、EPS 5.371；2025 年度账面 36.7082、EPS 6.4752）。两条挂牌只读分列，不混用为 CNY 桥证据。
- **美国 RNR**：未改美国 8 条 B1/B2 或影子；RNR 10-K 仍未披露可赎回 NCI 对商誉/无形资产的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；186 个文件 / 1498 项测试，test:real 17/17，测试阶段 Duration 56.57 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 12 影子与 24 条基线台账复算均通过，新增 7 项阶段 12 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-cpic-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-cpic-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage12-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage12-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE12_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE12_2026-12-31.md)。

### D181 · 2026-12-31 非美国 B2 阶段 13：最后一个 A/H 发行人中国平安加入，B2 适用范围候选来源覆盖完成

持续目标中的非美国 B2 阶段。保留阶段 1–12 的十二家发行人记录，并新增第八个 A/H 发行人中国平安（HKSE:02318 / SHSE:601318）；至此 B2 适用的 13 家发行人 / 21 条挂牌全部进入候选来源批次（另 3 条 owner 为 B1-only、B2 不适用）。只读取 CNINFO 年报与既有只读工件，未改公开政策、公开数值、撤下名单或信号，未推送。

- **当前批次**：13 个发行人级条目 / 21 条挂牌，来源复核 13/13；Ping An Bank 保持 `complete`、`pointEstimateReady=true`；Minsheng Bank、Industrial Bank、Pudong Bank、China Merchants Bank、Agricultural Bank、交通银行、工商银行、中国银行、建设银行、中国人寿、中国太保与中国平安均为 `book-complete-tangible-pending`、`pointEstimateReady=false`。阶段 12 影子保持字节不变。
- **A/H 共享证据**：中国平安一份 FY2025 A 股年报（公告 `1225038263`）提供发行人级 CNY 证据，同时覆盖 HKSE:02318 与 SHSE:601318；两条挂牌共享同一桥结果，并按挂牌分别计入覆盖统计。
- **中国平安账面结果**：归属于母公司股东权益 1,000,419 百万元，合并股东权益 1,415,988 百万元，少数股东权益 415,569 百万元；母公司无其他权益工具，普通股权益 1,000,419 百万元，普通账面 55.2484 元/股（披露 55.25）；权益对账 1,415,988 − 1,000,419 − 415,569 = 0。
- **中国平安股份与 EPS**：期末普通股 18,107,641,995 股（A 股 10,660,065,083 + H 股 7,447,576,912），2025 年 9 月回购股份注销导致减少 102,592,612 股 A 股；归母净利润 134,778 百万元；基本 EPS 7.68（17,556 百万股，桥计算 7.6770），稀释 EPS 7.44（18,107 百万股，加回核心人员持股计划与长期服务计划合计 551 百万股，桥计算 7.4434），均已对账。
- **可转债**：2024 年 35 亿美元 0.875% 可转债（2029 年到期，调整后转换价 40.49 港元，潜在 674,923,437 股 H 股）与 2025 年 117.65 亿港元零息可转债（2030 年到期，调整后转换价 54.00 港元，潜在 217,870,370 股 H 股）均未转换；2025 年因反稀释不计入稀释 EPS。合计潜在 H 股 892,793,807 股，若全部转换总股本为 19,000,435,802 股；明细保留在 `epsEvidence` 与影子中。
- **库存股**：期末为 0；年初 5,001 百万元，年内减少 5,001 至 0，对应注销 102,592,612 股回购 A 股。董事会报告称年内未购买、出售或赎回上市证券，也未出售库存股。
- **中国平安 NCI 缺口**：NCI 415,569 百万元；附注 41 说明平安寿险、平安融资租赁、平安证券的 NCI 主要为永续债，但未量化永续债在 NCI 中的完整金额；2025 年权益变动表显示子公司发行/赎回其他权益工具增加 39,816 百万元。商誉集团净额 38,130 百万元（母公司 0），无形资产集团净额 22,196 百万元（母公司 6 百万元）；年报未披露 NCI 对商誉/无形资产的分摊，桥保留两个缺口；未计算有形普通股权益，不将 NCI 份额设为零。
- **机器影子增强**：阶段 13 校验并输出 `nciOtherEquityInstrumentsStatus: reported-qualitative-not-quantified`，金额字段保持 null，避免把未量化永续债当作零。
- **覆盖计数**：24 条范围中 B2 适用 21 条挂牌 / 13 家发行人，基线 contract-ready 为 0；阶段 13 候选批次 13 家发行人 / 21 条挂牌，未试点 B2 挂牌和发行人均为 0；按 pointEstimateReady 口径仍只有 1 条 / 1 家候选可出值，20 条 / 12 家没有候选可出值（十二家待分摊发行人）。
- **公开字段**：中国平安 A 股公开字段（`eps_without_nri`）2026-09 TTM 为账面 57.6743 元、EPS 5.74 元，2025 年度账面 55.25、EPS 8.19；公开年度 EPS 8.19 与年报基本 EPS 7.68 属不同口径，候选桥使用年报基本 7.68 与稀释 7.44。H 股公开字段以 HKD 计（TTM 账面 67.411、EPS 6.3622；2025 年度账面 64.5743、EPS 8.6959）。两条挂牌只读分列，不混用为 CNY 桥证据。
- **美国 RNR**：未改美国 8 条 B1/B2 或影子；RNR 10-K 仍未披露可赎回 NCI 对商誉/无形资产的分摊，保持 `book-complete-tangible-pending`、`pointEstimateReady=false`。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；187 个文件 / 1505 项测试，test:real 17/17，测试阶段 Duration 56.67 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 13 影子与 24 条基线台账复算均通过，新增 7 项阶段 13 测试。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-nonus-b2-pilot-ping-an-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b2-pilot-ping-an-2026-12-31.json)；当前批次影子：[v4-priority-nonus-b2-pilots-stage13-shadow-2026-12-31.json](evidence/v4-priority-nonus-b2-pilots-stage13-shadow-2026-12-31.json)；说明：[V4_PRIORITY_NONUS_B2_PILOTS_STAGE13_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE13_2026-12-31.md)。

### D182 · 2026-12-31 优先队列权益桥剩余契约缺口统一登记册

持续目标中的缺口清单与机器影子工作。新增候选登记册与负向检索审计，汇总美国 8 条 residual-income 标的与非美国 B2 适用 13 家发行人；只读取既有候选影子、来源证据与原始年报，未新增或推断任何来源事实，未改公开政策、公开数值、撤下名单或信号，未推送。

- **范围**：优先队列合计 32 条挂牌（非美国 24 条，其中 B2 适用 21 条、owner/B1-only 3 条；美国 8 条）。B2 适用合计 21 家发行人 / 29 条挂牌。
- **当前状态**：美国 8 条 `complete` 4、`complete-with-date-disclosure` 3、`book-complete-tangible-pending` 1（RNR），候选可点估 4；非美国 B2 适用 13 家 / 21 条挂牌中 `complete` 1（平安银行）、`book-complete-tangible-pending` 12，候选可点估 1。合计 `complete` 5、日期披露 3、待分摊 13；候选可点估 5/21 家。
- **开放缺口**：13 个主体（RNR + 12 家非美国）；商誉 NCI 分摊缺口 11 家、无形资产 NCI 分摊缺口 13 家；单缺口仅民生银行与中国人寿（均为无形资产），双缺口为 RNR 与十家非美国发行人。AGNC、ARCC、SYF 无分摊缺口，但因股数日期在期末之后不可点估。
- **RNR**：商誉 300,534 千美元、无形资产 332,553 千美元仍待可赎回 NCI 分摊；可赎回 NCI 7,602,092 千美元已以 outside-parent-equity placement 放置；`gapReasons` 仍为两项，未关闭。
- **负向检索审计**：对 12 家非美国待分摊发行人的 FY2025 年报做“商誉/无形资产—少数股东/非控股”邻近检索，共 11 个命中页、0 个明确 NCI 分摊披露，覆盖 22 个开放缺口原因；命中页仅为会计政策、监管资本扣除、资本管理叙述、企业合并附注或无关计量页面。该结果不构成零分摊依据。
- **关闭条件**：取得经审计附注或等效原始来源，明确 `nciShareOfGoodwill` / `nciShareOfIntangibles`，或明确建立母公司范围；不得用缺省零或推断替代。
- **政策备忘（不计入 gapReasons）**：建设银行单独列示土地使用权 11,548/11,036 百万元；中国人寿精确总股数可用但 A/H 只按百万元列示；中国太保 NCI 内永续债 20,134 百万元与可转债潜在 398,463,114 股；中国平安 NCI 内永续债未量化、两期可转债合计潜在 892,793,807 股 H 股。
- **公开边界**：登记册与审计均为 candidate-only；政策哈希、公开批次、929 有值 / 190 拒估 / 8 条撤下、paused 信号状态未变；未改 `public/` 或 UI，未推送、未部署。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；188 个文件 / 1511 项测试，test:real 17/17，测试阶段 Duration 52.19 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；统一登记册复算与阶段 1–13 历史影子测试均通过。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[v4-priority-equity-gap-closure-register-2026-12-31.json](evidence/v4-priority-equity-gap-closure-register-2026-12-31.json)；负向检索审计：[v4-priority-equity-gap-search-audit-2026-12-31.json](evidence/v4-priority-equity-gap-search-audit-2026-12-31.json)；说明：[V4_PRIORITY_EQUITY_GAP_CLOSURE_REGISTER_2026-12-31.md](V4_PRIORITY_EQUITY_GAP_CLOSURE_REGISTER_2026-12-31.md)。

### D183 · 2026-12-31 候选政策 0.1：CAS 商誉 NCI 零份额，无形资产 NCI 仍未决定

用户选择选项 2 授权准备候选政策版本后，新增候选权益桥政策 `equity-bridge-candidate-policy-0.1`、机器情景、7 项测试与说明。候选政策只被新情景脚本引用，没有接入 hashed v4 或公开数据路径；未改公开政策、公开数值、撤下名单或信号，未推送。

- **CAS 商誉 NCI 规则**：依据 CAS 20 及 CAS 8 应用指南，合并报表商誉不包括归属于少数股东的商誉；对采用 CAS、存在报告商誉和报告 NCI 的非美国发行人，将 `nciShareOfGoodwill` 设为 0。此项关闭兴业银行、浦发银行、招商银行、农业银行、交通银行、工商银行、中国银行、建设银行、中国太保、中国平安共 **10 项商誉缺口原因**。
- **未产生新的可点估发行人**：这 10 家仍都缺无形资产 NCI 分摊，仍为 `book-complete-tangible-pending`、`pointEstimateReady=false`；非美国 B2 仍只有平安银行可点估。
- **无形资产 NCI 未作分摊决定**：未采用 NCI/总权益或其他代理公式；12 家非美国发行人与 RNR 的无形资产缺口保持 open。因此合并 B2 仍为 21 家 / 29 条挂牌、`complete` 5、日期披露 3、待分摊 13、候选可点估 5；open-gap 主体 13 家不变。
- **缺口计数变化**：商誉 NCI 缺口原因 11 → **1**（仅 RNR）；无形资产缺口 13 不变；单缺口主体 2 → **12**（全部为待分摊无形资产），双缺口主体 11 → **1**（RNR）。
- **单独列示土地使用权**：按候选政策，建设银行集团土地使用权 11,548 百万元加入报告无形资产 5,611 百万元，政策输入为 17,159 百万元；商誉扣减变为 2,416 百万元，无形资产 NCI 缺口仍 open。
- **NCI 内其他权益工具**：继续留在 NCI，不重分类为母公司优先股；中国太保 NCI 内永续债 20,134 百万元和中国平安的定性披露均保留在 NCI。
- **股数/BPS/EPS**：普通账面使用期末股数，基本/稀释 EPS 使用年报披露值；中国太保 5.56/5.54 与中国平安 7.68/7.44 的候选计算不变。
- **RNR 与其他美国条目**：RNR 为 US GAAP，不应用 CAS 商誉规则，商誉与无形资产两项缺口保持；其余美国条目状态不变（JXN/LNC/NLY/WAL 可点估，AGNC/ARCC/SYF 日期披露不可点估）。
- **仍需决定或取得来源**：`nciShareOfIntangibles` 的明确分摊方法/披露；RNR 的可赎回 NCI 商誉与无形资产分摊。若用户授权明确的公式，可作为候选政策 0.2 追加，不覆盖 0.1。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；189 个文件 / 1518 项测试，test:real 17/17，测试阶段 Duration 65.76 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；候选政策情景复算与阶段 1–13 历史影子测试均通过。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[v4-priority-equity-bridge-policy-candidate-2026-12-31.json](evidence/v4-priority-equity-bridge-policy-candidate-2026-12-31.json)；候选政策模块：[equityBridgePolicyCandidate.js](../src/lib/equityBridgePolicyCandidate.js)；说明：[V4_PRIORITY_EQUITY_BRIDGE_CANDIDATE_POLICY_2026-12-31.md](V4_PRIORITY_EQUITY_BRIDGE_CANDIDATE_POLICY_2026-12-31.md)。

### D184 · 2026-12-31 美国 B2 阶段 5：RNR 商誉与无形资产 NCI 分摊由公司 8-K 补充材料关闭

持续目标中的美国 8 条 B2 组件阶段。仅新增 RNR 来源复核并更新 RNR；阶段 1–4 及非美国阶段历史台账保持字节不变；未改公开政策、公开数值、撤下名单或信号，未推送。

- **新增来源**：RNR Q4 2025 Financial Supplement（Form 8-K Exhibit 99.2，accession `0000913144-26-000003`，2026-02-03）的 Tangible Book Value Per Common Share 调节表：每股账面价值 $247.00，减收购相关商誉及其他无形资产 $14.40、其他商誉及无形资产 $0.21、收购相关购买会计调整 $2.29，得到有形每股账面价值 $230.10。
- **金额勾稽**：脚注 (1) 列示 2025-12-31 收购相关商誉及其他无形资产 **$633.1m**（Validus $408.0m、TMR $25.0m、Platinum $200.1m），与 10-K 合并商誉及无形资产 **$633,087 thousand** 一致；$14.40 × 43,961,539 股 ≈ $633.0m。
- **NCI 份额为 0 的依据**：调节起点为归属于 RenaissanceRe 的普通股权益（已扣优先股）；可赎回 NCI $7,602,092 thousand 位于股东权益之外。公司仍从普通股权益扣除全部合并商誉及无形资产，支持 `nciShareOfGoodwill=0` 与 `nciShareOfIntangibles=0`。
- **RNR 结果**：商誉扣减 $300,534 thousand、无形资产扣减 $332,553 thousand；有形普通股权益 **$10,225,570 thousand**、有形账面 **$232.6026/股**；普通账面 $247.0036/股；EPS 基本 $56.23 / 稀释 $56.03 对账；可赎回 NCI 保持 `outside-parent-equity` placement。状态变为 **`complete`、`pointEstimateReady=true`**；`gapReasons=[]`，bridge reasons 仅留非阻断 placement 记录。
- **与公司非 GAAP 指标的差异**：公司有形每股账面价值 $230.10 还扣除了 $8.9m 权益法商誉/无形资产以及收购相关购买会计调整（未摊销 VOBA/收购成本、准备金公允价值调整等，约 $100.8m）；这些不在本桥的 goodwill/intangibles 输入，故本桥有形账面 $232.6026/股高于公司指标约 $2.50/股。
- **美国 8 条计数**：`complete` 5（JXN、LNC、NLY、WAL、RNR）、`complete-with-date-disclosure` 3（AGNC、ARCC、SYF）、`book-complete-tangible-pending` 0、`incomplete` 0、候选 `pointEstimateReady` 5；商誉/无形资产 NCI 缺口均为 0。
- **跨队列边界**：非美国 12 家待分摊发行人仍保持 `book-complete-tangible-pending`；既有跨队列缺口登记册和候选政策 0.1 情景均为阶段 4 时点快照，写有 RNR open；需在后续阶段刷新以反映 RNR 关闭。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；190 个文件 / 1524 项测试，test:real 17/17，测试阶段 Duration 73.17 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；阶段 5 影子复算与阶段 1–4 历史影子测试均通过。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[priority-us8-stage5-equity-components-2026-12-31.json](../scripts/research/v4-evidence/priority-us8-stage5-equity-components-2026-12-31.json)；当前批次影子：[v4-priority-us8-b2-components-stage5-shadow-2026-12-31.json](evidence/v4-priority-us8-b2-components-stage5-shadow-2026-12-31.json)；说明：[V4_PRIORITY_US8_B2_COMPONENTS_STAGE5_2026-12-31.md](V4_PRIORITY_US8_B2_COMPONENTS_STAGE5_2026-12-31.md)。

### D185 · 2026-12-31 跨队列缺口登记册与候选政策情景刷新到 US8 阶段 5

持续目标中的缺口清单与机器影子刷新。按 US8 阶段 5 的 RNR 来源关闭更新统一缺口登记册（`registerVersion=2`）和候选政策情景（`scenarioRevision=2`）；未新增来源事实、未改公开政策、公开数值、撤下名单或信号，未推送。原登记册与政策情景版本保存在 Git 历史，D182/D183 为历史记录。

- **US8**：RNR 已由公司 Q4 2025 财务补充材料关闭商誉与无形资产两项可赎回 NCI 缺口，`complete`、`pointEstimateReady=true`、`gapReasons=[]`；美国 8 条计数为 `complete` 5（JXN、LNC、NLY、WAL、RNR）、`complete-with-date-disclosure` 3（AGNC、ARCC、SYF）、待分摊 0、候选可点估 5。
- **合并 B2**：21 家 / 29 条挂牌；`complete` 6、日期披露 3、待分摊 12、`incomplete` 0、候选可点估 6/21 家；开放缺口主体 12 家，全部为非美国 B2 发行人。
- **缺口计数**：商誉 NCI 缺口 10 家（全部非美国）、无形资产 NCI 缺口 12 家（全部非美国）；单缺口 2 家（民生银行、中国人寿，仅无形资产）、双缺口 10 家（非美国）；`gapRequirements` 受影响数同步为 10 和 12。
- **候选政策 0.1（修订 2）**：基线商誉缺口 10、无形资产缺口 12；政策后商誉缺口 0、无形资产缺口 12；仍无新增可点估发行人（可点估保持 6/21 家）。10 项非美国商誉缺口原因关闭；RNR 的关闭来自来源证据而非 CAS 政策；美国 GAAP 规则状态改为 `not-applicable`。
- **负向检索审计不变**：12 家非美国待分摊发行人、11 个命中页、0 个明确 NCI 分摊披露、覆盖 22 个缺口原因。
- **公开边界**：政策哈希、公开批次、929 有值 / 190 拒估 / 8 条撤下、paused 信号状态未变；未改 `public/` 或 UI，未推送。

**验证。** `npm run verify` 退出 0（`verify:core → verify:research → smoke:pages`；190 个文件 / 1524 项测试，test:real 17/17，测试阶段 Duration 83.52 秒；lint、信号门、数据门、prospective/claim/bank 检查与 smoke 均通过）；`npm run research:check` 退出 0（432 证据文件、issues:0；源事实归档 104 个文件、解压字节 412,964,277、清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`）；登记册与候选政策情景复算和相应测试均通过。公开批次、政策哈希、929 有值 / 190 拒估 / 8 条撤下、paused/当前 0 行信号未变；未改 `public/` 或 UI，未推送、未部署。

证据：[v4-priority-equity-gap-closure-register-2026-12-31.json](evidence/v4-priority-equity-gap-closure-register-2026-12-31.json)；候选政策情景：[v4-priority-equity-bridge-policy-candidate-2026-12-31.json](evidence/v4-priority-equity-bridge-policy-candidate-2026-12-31.json)；说明：[V4_PRIORITY_EQUITY_GAP_CLOSURE_REGISTER_2026-12-31.md](V4_PRIORITY_EQUITY_GAP_CLOSURE_REGISTER_2026-12-31.md)。
