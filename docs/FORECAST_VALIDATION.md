# 预测检验工具

这是给维护者复核口径用的内部工具，不是面向普通投资者的功能，也不构成改官方增速或折现率的许可证。不要把它做成站点上的研究工作台，也不要把结果当作官方发布值。不要把检验数字或「领先 / 不领先」写进产品文案。

## 版本边界

线上发布固定为 v3；本地研究与验证只推进 v4。版本晋升必须由维护者显式决定，研究脚本不得自动创建下一版本、修改官方发布版本或提升 `promoted` 状态。

六阶段研究实现保留在 `v4-research-*` 脚本与 `valuationV4Research.js` 中，版本号为 `v4`；原有 `v4-shadow-9` 作为早期影子研究记录保留，不自动替代或晋级。

最终留出报告同时保留一年现金预测与十年安全边际的验收状态。十年评分只在已登记面板、预先锁定的哈希、发行人独立性和基线可判定信号数量通过后运行。一年预测通过时仍须取得同一面板的十年门禁结果。漏判以全样本中实际支持入场价的公司为分母，模型拒估计入漏判，分母为零时留空。逐行业剔除检验在同一剩余样本内比较候选和真实 v3。

正式十年验收以实际入场日的十周年为成熟线，取满足至少十个连续财年且期末跨过成熟线的最短窗口。入场所在的首个财年往往只有部分现金落在持有期内。历史诊断组仍按其原协议的十份财报复算。扩展归档可读取的结果期后，2016 年的 36 家未开封留出公司中有 6 家具备成熟、连续的经营现金记录，10 个 v3 正信号中有 3 个可判定。预检只核对样本是否具备评分条件。

单家公司可以在公开资料足以支持每股估值时出值，上市年限没有十年门槛。可用正常化历史较短时沿用 v3 已披露的短历史口径。有正的可信盈利基数但缺少长期增速窗口时，起始增速采用零增长回退。续营候选继承这些出值条件。招股书中的历史财务也可以提供入场信息，前提是入场前已公开，且经营主体、期间与每股口径经核对。Uber 于 2019 年 5 月 10 日上市，2026 年 11 月的 v3 发布快照仍能出值，并披露起始增速的回退。 [Uber 2019 年报](https://www.sec.gov/Archives/edgar/data/1543151/000154315120000010/fy2019q410kfinancialst.htm)

新批次按 1、3、5 年盘点较短观察，并保留完整十年作为长期验收。入场时有估值、但后续观察不足十年的公司仍计入估值覆盖，对应的十年结果待成熟。已到观察期但缺少资料的公司保留为证据缺口。归档中的财报份数描述当前可核验资料，上市时间另由证券记录证明。

### 续营压力测试与独立验证

`npm run research:v4:attribution` 复算前十年现金和续营价值的归因、入场时的 2% 与 0% 续营情景，以及发布快照的信号翻转数。入场情景沿用 v3 的显式期预测和折现率，只调整显式期结束以后的增长率。个股页在业主盈利模型的压力测试中显示这些情景，并按当前输入的参考报价计算安全边际。

2016 年诊断组的十年研究有 14 家可判定。把十年后的起始现金分别取末年和最后三年中位数，再组合 0%、2%、4% 续营增长，v3 的正信号被推翻 1 至 4 个。六种口径下，可由十年显式现金覆盖入场价的公司均为 0 家，漏掉已获经营现金支持机会的数量因此记为缺乏判定依据。Deere 的财年标签校正单独作为敏感性复算保存。

`npm run research:v4:continuation-study` 在既有 2016 诊断组比较真实 v3 与一个只限制续营增长的候选。候选沿用前十年预测及 v3 拒估状态，在可复算的业主盈利模型中把显式期之后的增速限制在 2%。需要其他模型或无法复算时沿用 v3。既有诊断组已用于选取情景，这个比较用于探索。候选保留了 35 家的出值和 33 家的报价比较覆盖，正信号由 10 个降至 7 个。可判定正信号由 4 个降至 2 个，其中被推翻的由 3 个降至 1 个。同组没有可核验的已支持机会，漏判率留空。正式验收需要独立登记本规则、冻结名单及结果口径。

截至 2026-11-28 的发布快照有 1,119 个标的及 114 个正安全边际信号。按上述口径，2% 情景有 27 个转为零或负安全边际，0% 情景有 38 个。这两档用于展示对长期增长的依赖。检验默认规则的效果需要在新批次评分前固定要比较的规则、入场日与可判定的机会口径，再分别统计推翻信号、失去的已支持机会及估值覆盖。2013 年末和 2014 年末的 SEC 行业基金持仓提供了更早入场批次的名单来源，财报、报价、公司行动与发行人去重仍需逐项对账。[2013 年末 SEC 持仓](https://www.sec.gov/Archives/edgar/data/1064641/000095012314002962/b30282a1nvq.htm) · [2014 年末 SEC 持仓](https://www.sec.gov/Archives/edgar/data/1064641/000095012315003723/b30373a1nvq.htm)

`npm run research:v4:holdings:intake` 核对两个持仓日的能源、材料、科技三只基金的 289 条普通股持仓。每条保留原始证券名称、股数、市值和来源行号，六张表均按原申报的普通股合计对账。工件中的 `signedOn` 是申报正文签署日。正式择样须核实 EDGAR 披露日期，并使用当时可交易的日期。跨时点的重复证券名称仍保留在原始持仓中，正式样本按发行人 CIK 和公司行动去重。

同一命令也核验 2014 年末同份申报余下六个行业的 359 条普通股持仓。补充名单覆盖可选消费、必需消费、金融、医疗、工业和公用事业，各表股数与市值逐行保存，市值合计与原报对账。名单按原基金持仓锁定，沿用 2015-03-03 入场日和原先登记的模型与评分协议。已出现于原三行业名单或更早研究的发行人及其经济继承主体须排除。待核实的证券保留在台账中。359 条是原报证券行数，发行人去重、入场复算和结果核验另行完成。 [SEC 原持仓表](https://www.sec.gov/Archives/edgar/data/1064641/000095012315003723/b30373a1nvq.htm)

同一命令核验另一批次的中型股名单。SPDR S&P MidCap 400 ETF 截至 2012-09-30 的经审计报表列出 400 条普通股多头持仓，逐行市值合计为 10,002,211,249 美元，与披露一致。空头另列，未混入多头名单。所选 Form 497 于 2013-01-29 美东时间 16:54 提交，冻结的入场日为 2013-01-30，利率输入采用 1 月 28 日已发布的 1.98% 十年期国债收益率。批次规则沿用原候选、原结果口径和原门槛，排除先前批次的同一发行人及已核实的经济承继主体。两个入场日不同，部分十年观察期重叠。400 是证券行数，目前还没有通过身份、报价和结果核验的评分样本。 [MDY 原持仓表](https://www.sec.gov/Archives/edgar/data/936958/000119312513028262/d465957d497.htm) · [原始申报时点](https://www.sec.gov/Archives/edgar/data/936958/000119312513028262/0001193125-13-028262.txt) · [联储同期 H.15](https://www.federalreserve.gov/releases/h15/20130128/)

`python scripts/research/v4-fsds-intake.py --midcap-identities --check` 用入场前的 SEC 文件初筛中盘批次的 400 条持仓。368 条得到唯一发行人线索，16 条与旧批次或已知继承主体重叠，另有 15 条暂未匹配、1 条匹配歧义。全部原始证券行保留。ACI Worldwide 的 CIK 及历史交易代码可由其同期申报复核。WIKI 原始收盘价显示，其基金期末对应交易日为 2012-09-28，42.26 美元与持仓隐含单价一致，2013-01-30 记录为 47.01 美元。单项报价用于核对入场时间，后续仍需逐条复核全批次报价和证券权利。 [ACI Worldwide 同期身份与代码](https://www.sec.gov/Archives/edgar/data/935036/000119312512461815/R1.htm)

`python scripts/research/v4-supplemental-quote-evidence.py --midcap --check` 使用 `midcap-400-market-sources-2013.json` 中锁定指纹的两季度持股申报及 2013 年 1 月两份 SEC 结算归档。交易代码由入场前至少两个不同申报日印证，基金隐含单价与 2012-09-28 的 WIKI 原始收盘价对账，2013-01-30 入场收盘价再与 SEC 1 月 31 日记录的前一交易日收盘价核对。368 条发行人线索中，128 条完成报价核验，142 条缺少可用的 SEC 结算佐证，69 条未通过期末价格核验，29 条未核实代码。128 条仍须核对入场上市股类并复算估值。 [SEC 持股申报归档](https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets) · [SEC 结算价格字段](https://www.sec.gov/data/foiadocsfailsdatahtm)

`python scripts/research/v4-exchange-cover-intake.py --midcap --check` 从已核报价的 128 家核对入场前最近一份可用年报。116 家通过普通股和上市地检查，其中 NYSE 100 家、Nasdaq 16 家。9 家仍需核对交易所或股份类别，2 家未核实证券登记表，1 家的原报封面尚不可用。报告保留来源与封面文本指纹，并继续保留所有待核记录。 [Acuity Brands 同期年报](https://www.sec.gov/Archives/edgar/data/1144215/000114421512000139/ayi-2012831x10k.htm)

`python scripts/research/v4-companyfacts-intake.py --midcap` 提取并匹配 116 家在入场日前的 377,391 条财报事实。Apple 和 3M 只作档案对照，共核对 462 条同期事实。随后运行 `npx vite-node --script scripts/research/v4-supplemental-entry-replay.mjs --midcap --check`。115 家进入估值复算，101 家有可比公允价，v3 有 18 个正安全边际信号，候选有 13 个，5 个由正转非正。三批共录得 309 家可比、77 个 v3 正信号和 49 个候选正信号，结果期仍须核验。不同批次的发行人和已知继承路径按冻结规则排除重叠，行业门槛需等同期行业与现金归属证据完成后独立核对。

中盘批次结果期可顺序运行 `v4-fsds-intake.py --annual-map --midcap`、`v4-fsds-intake.py --cash-scope --midcap`、`v4-filing-date-evidence.py --midcap` 和 `v4-ownership-cash-evidence.py --midcap` 重建。早期财报列示补齐了 2013 年一季度至 2015 年一季度的 9 个固定版本分片，下载时核验提交和 SHA-256，研究工件保存输入指纹。971 份首次年报和过渡申报中有 970 份核实了准确财年期间，912 份经营现金与其期间匹配。Acuity Brands 2023 年原报用于抽查 5.781 亿美元经营现金、6,670 万美元资本开支和 3,180.6 万基本加权股。 [SEC 财报档案说明](https://www.sec.gov/data-research/sec-markets-data/financial-statement-data-sets) · [Acuity Brands 2023 年报](https://www.sec.gov/Archives/edgar/data/1144215/000114421523000090/ayi-20230831.htm)

`npm run research:v4:continuation-intake` 的 `midcapOutcomeCoverageBeforeClaimAttribution` 显示，中盘批次同时具备可比入场价与连续结果字段的 1、3、5、10 年样本分别为 48、37、32、22 家。十年组有 7 个 v3 正信号、6 个候选正信号。三批合并盘点有 79 家达到十年字段覆盖，其中候选正信号 24 个。若维持已知 49 个候选正信号，25% 未判定上限要求至少 37 个可判定信号。即使现有 24 个全部通过现金归属核验，仍至少差 13 个。各批都保留股权承继和现金归属待核项，合并盘点用于衡量资料缺口，正式评分仍为 0。

资本开支提取按标准 XBRL 标签和原报科目文字识别，并与经营现金取自同一张现金流量表。净物业购置单独保留口径，扣除施工应付款及保留款的列示保留现金支付额。补充批次抽核了六份原报，包括单列的软件与设备合计，以及附有少数股东和无形资产待核项的现金流。三批分别恢复 16、73、64 份经营现金与资本开支配对。并购、投资证券、租赁本金及普通股股东归属继续按各自来源核对。 [净物业购置原报](https://www.sec.gov/Archives/edgar/data/38777/000003877715000278/R7.htm) · [施工资本开支原报](https://www.sec.gov/Archives/edgar/data/1174922/000117492216000144/R7.htm) · [含软件的资本开支原报](https://www.sec.gov/Archives/edgar/data/820027/000082002716000168/R7.htm)

进一步用经营和投资现金小计锁定原报的投资段，核对工具模具与其余设备购置的分项和，以及公用事业施工费用中的资本化权益资金成本。Xcel 2015 年报告施工支出 36.83359 亿美元，投资段冲回的 0.55936 亿美元与经营段调整金额相同，现金施工支出为 36.27423 亿美元。CMS 将资产退役付款另列，原报资本开支不含资本租赁资产。两项均保留原始口径供后续归属核查。本轮恢复 66 份现金科目配对，Eaton、Illinois Tool Works 和 WEC 的十年字段连续性得到补全。 [Xcel 原报](https://www.sec.gov/Archives/edgar/data/72903/000007290316000123/xcel1231201510-k.htm) · [CMS 原报](https://www.sec.gov/Archives/edgar/data/811156/000110465916095725/R5.htm) · [Mattel 分项原报](https://www.sec.gov/Archives/edgar/data/63276/000162828016011701/mat1231201510-k.htm)

同一张现金流量表的融资活动段用于定位已付股权激励代扣税和已付或有收购对价。按经营、投资及融资小计核对所在段落，避免重复扣除已在经营现金流中的付款，也避免把非现金应计项当成付款。三批结果档案分别有 608 和 165 份首发或过渡报表对齐了这两类金额。三处有符号待核或空数值的列示保持待核。现金证据的缺项继续留空。 [FICO 代扣税原报](https://www.sec.gov/Archives/edgar/data/814547/000081454723000022/fico-20230930.htm) · [Deckers 跨科目原报](https://www.sec.gov/Archives/edgar/data/910521/000091052114000013/deck331201410-q.htm) · [FASB 现金流分类](https://storage.fasb.org/ASU%202016-15.pdf#page=17)

债务现金按原报显示方向合计，并要求融资段已列行的金额对上融资小计。债务发行与偿还、股息、回购及尚未归类的现金分别保留。Flowserve 2024 年融资净流入 1.17495 亿美元，已识别净借款为 2.70607 亿美元。2025 年融资净流出 3.26928 亿美元，已识别净借款为流入 0.71921 亿美元。配对复算仅将已核借款加入显式现金，继续沿用经营现金续营基数。其他融资归属、到期偿债与可分配现金仍待核。 [Flowserve 2024 年报](https://www.sec.gov/Archives/edgar/data/30625/000003062525000039/fls-20241231.htm) · [Flowserve 2025 年报](https://www.sec.gov/Archives/edgar/data/30625/000003062526000003/fls-20251231.htm) · [SEC 列示符号定义](https://www.sec.gov/files/financial-statement-data-sets.pdf)

融资小计对账还需要核对债务分类的完整性。Republic Services 2023 年的融资流入含 413.934 亿美元已识别借款，另有 404.108 亿美元的信贷和票据偿还，净额为 9.826 亿美元。若只识别借款标签，会将周转融资误计为股东现金。原报仍有未分类债务行的期间退出净借款敏感性。部分期间有可用借款时，只报告已核金额对显式现值的影响。整段融资仍有未归类现金的案例留空条件判断。 [Republic Services 2023 年报](https://www.sec.gov/Archives/edgar/data/1060391/000106039124000142/rsg-20231231.htm)

三个归档共 1,131 份首发或过渡报表通过已识别借款的融资段和期间核对，另有 1,059 份因债务科目或报告口径待核而暂缓使用。已有连续数据的 10 个被移除信号都至少有一期可用的净借款证据，其中 3 个覆盖整个复算窗口。各案例仍有融资性质待核，即使窗口内每期都找到了借还款，也继续留空融资口径的条件判断。

`pairedCashReadinessBeforeClaimAttribution` 将三批共 309 个可比入场按信号变化盘点。候选保留 49 个正信号，移除 28 个，新增 0 个。两组已有连续十年现金与股数字段的分别为 24 和 10 个，其中已定位股权激励代扣税的分别为 8 和 4 个。移除信号组同时影响候选减少误判和漏掉机会的判定。这些数字用于安排股东归属复核，正式评分仍待具备可归属的结果。

`npx vite-node --script scripts/research/v4-paired-cash-sensitivity.mjs --check` 对全部 309 个可比入场统一盘点，保留每项缺失原因。73 家具备业主盈利模型的条件复算资料，另有 5 家字段连续但使用其他估值口径，1 家因会计前身发生变化等待接续。四个情景交叉比较原报现金与扣除已披露收购、代扣税和递延收购付款，以及跨十周年的完整财年与仅使用十周年内的完整报表期间。非完整财年保留在显式现金，续营基数取完整财年。已定位的额外支出只进入显式现金扣减，未知数仍属待核。股权承继、少数股东、其他融资和临界季度仍须核实。

拆并股依据原报首次明确追溯调整的申报编号换算加权股数。目前核实了 7 家公司的 10 次拆并股。Copart 在 2023 年原报中同时追溯两次二拆一，其中一次发生于财年结束后。CF Industries 的五拆一使入场同单位的显式现金现值由 29.20 修正至 146.00 美元，条件判断改为依赖续营。Nabors 五十并一后，修正前的 36.39 美元降至 −0.08 美元。Dr Pepper 的 2018 年报更换了会计前身，保留股权和现金的接续缺口。有缺口的公司仍列在入场样本中。 [Copart 原报](https://www.sec.gov/Archives/edgar/data/900075/000090007523000034/cprt-20230731.htm) · [CF Industries 原报](https://www.sec.gov/Archives/edgar/data/1324404/000132440416000019/cf-12312015x10k.htm) · [Nabors 原报](https://www.sec.gov/Archives/edgar/data/1163739/000155837021001631/nbr-20201231x10k.htm) · [Keurig Dr Pepper 原报](https://www.sec.gov/Archives/edgar/data/1418135/000141813519000007/kdp-10kx12312018.htm)

按修正拆并股后的原报现金与完整财年回放，34 个 v3 正信号中有 18 个被条件推翻，候选保留的 24 个中有 13 个被推翻。只使用十周年内的完整期间并扣除已知支出后，两者分别为 21/34 和 14/24。候选相对 v3 的条件推翻率差从高 1.23 个百分点变为低 3.43 个百分点。保留组有 6 家、移除组有 4 家的分类随场景变化。完整期间切法省略两端未分出的现金，推翻和支持均只描述该口径下的结果。样本选择与股东归属仍限制正式验收。

`npx vite-node --script scripts/research/v4-cash-event-timing-pilot.mjs --check` 复算 Flowserve 的现金发生时点。入场价为 61.77 美元，v3 和候选分别为 72.12 和 60.95 美元。首年有 3.41545 亿美元现金收购发生在入场前，十周年后的 2025 年报则包含 2.5 亿美元并购终止费。用跨过十周年的整年现金并按原报末年续营，四种续营情景中的最高条件现值为 24.38 美元。已收到的终止费仍计入显式现金，仅从续营起点移除后，该上限为 18.43 美元。仅纳入观察窗口内可单独核对的完整期间，含续营的条件现值最高为 22.83 美元。另行扣除已披露的收购现金，并分别检查续营继续扣除与仅扣实际付款的情景。各组均低于入场价。2% 续营上限改变了入场信号，候选每股估值与回放所得现金现值仍相差较大。少数股东、融资和窗口边界内现金尚待归属，正式评分仍为 0。 [首季原报](https://www.sec.gov/Archives/edgar/data/30625/000003062515000048/fls3-31x15financialstateme.htm) · [2025 年报](https://www.sec.gov/Archives/edgar/data/30625/000003062526000003/fls-20251231.htm)

`npx vite-node --script scripts/research/v4-entry-share-cash-pilot.mjs --check` 复算 FICO。入场价 44.44 美元，v3 和候选分别为 48.09 和 40.54 美元。入场日季报盘后才披露 3,549.36 万流通股，固定股数情景采用此前已披露的 3,491.57 万股。用逐年基本加权股数、按合并经营现金减设备购置计算，显式现值为 51.25 美元，固定入场股数则为 42.74 美元。固定股数情景用于隔离分母敏感性。 [入场前年报](https://www.sec.gov/Archives/edgar/data/814547/000119312512473516/d411764d10k.htm) · [入场日季报](https://www.sec.gov/Archives/edgar/data/814547/000119312513029957/d453682d10q.htm)

沿用逐年股数，扣除现金收购后显式现值为 48.66 美元，再纳入融资活动中实际支付的股权激励结算代扣税款后为 39.35 美元。首个不完整财年全部省略时，两组分别为 47.26 和 38.13 美元，仍在入场价两侧。用报表股权激励费用模拟现金替代则是另一项敏感性，不与实际代扣税款叠加。FICO 的股数、回购及融资结构共同影响长期每股现金。该例仍待确定一致的股东现金归属，保留为条件复算，正式评分为 0。 [早期代扣税款对照](https://www.sec.gov/Archives/edgar/data/814547/000081454715000019/fico10-k2015.htm) · [融资列示说明](https://www.sec.gov/Archives/edgar/data/814547/000081454717000014/fico10-k2017.htm) · [FICO 2023 年报](https://www.sec.gov/Archives/edgar/data/814547/000081454723000022/fico-20230930.htm)

中盘批次识别 `10-QT` 和 `10-KT` 过渡申报。过渡期现金采用对应期间的原报值，并与前后期核对实际起止日。过渡申报和完整财年分开计数，十周年要求继续按日历日核验。Deckers 在 2014 年首个过渡季度报告经营现金 4,790.9 万美元、物业设备购置 1,760.3 万美元。Oshkosh 在 2021 年末过渡季度报告经营现金净流出 1.631 亿美元、物业设备购置 3,940 万美元，另有租赁设备投资和回款待归属。这两条记录都按原始期间接续，不做年化。 [Deckers 过渡申报](https://www.sec.gov/Archives/edgar/data/910521/000091052114000013/deck331201410-q.htm) · [Oshkosh 过渡申报](https://www.sec.gov/Archives/edgar/data/775158/000095012322000535/osk-10qt_20211231.htm)

`npx vite-node --script scripts/research/v4-cash-boundary-pilot.mjs --check` 复算 Deckers 的十年现金窗口。2013 年入场价为 39.42 美元。首年按日比例、末年用完整财年，经营现金减物业设备购置的每股显式现值为 45.65 美元。两端改用十年窗口内已披露的完整季度，再扣除单列在融资现金流中的股权激励代扣税和递延收购对价，显式现值为 43.35 美元。季度现金期间与披露日期分别记录。该复算保留窗口边界内无法单独识别的现金和入场股份归属问题，正式评分仍为 0。 [期初季报](https://www.sec.gov/Archives/edgar/data/910521/000110465913040207/a13-8405_110q.htm) · [期末季度原报](https://www.sec.gov/Archives/edgar/data/910521/000091052123000005/deck-20221231.htm) · [递延收购对价原报](https://www.sec.gov/Archives/edgar/data/910521/000091052117000008/deckfy2017331201710-kdocum.htm)

`python scripts/research/v4-fsds-intake.py --supplemental-identities --check` 用同一批入场前 SEC 申报初筛补充名单。62 条与旧名单或既有研究的发行人 CIK 重叠，1 条为重复发行人线索，1 条有多个名称匹配，49 条暂无匹配，余下 246 条具有唯一发行人线索。名称匹配只用于寻找同期原报，上市证券、股份类别与经济继承仍须核实。目前补充名单无已评分样本。

`python scripts/research/v4-supplemental-quote-evidence.py --check` 从同一批 246 个发行人线索核对历史交易代码及入场报价。命令读取 `tmp-sec-fsds/2015q1_form345-complete.zip`，按归档指纹校验 SEC 一季度持股申报，且与 176 份先前查明的原始 XML 对账。代码须有两个入场前的不同申报日支持，且该窗口内对应唯一发行人。基金持仓市值除以股数须与 WIKI 年末原始收盘价吻合，入场日原始收盘价再与次日的 SEC 结算记录对账。179 条完成报价核验，41 条待核入场收盘价，5 条待核年末持仓价格，21 条待核代码。后续估值仍须核实交易所、股份类别与股权承继。 [SEC 持股申报归档](https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets) · [SEC 结算字段说明](https://www.sec.gov/data/foiadocsfailsdatahtm)

`python scripts/research/v4-exchange-cover-intake.py --supplemental --check` 从已核报价的 179 家读取入场前可取得的年报封面。在 150 家中核实了普通股及交易所，其中 NYSE 128 家、Nasdaq 22 家。另有 18 家需复核交易所或股份类别，11 家未核实证券登记表。档案逐项保留原始申报和封面摘要指纹。这一步用于确定入场每股口径，后续股权承继及可归属现金仍待复核。

`python scripts/research/v4-companyfacts-intake.py --supplemental` 从锁定指纹的 Company Facts 档案提取入场日前披露的 1,297,165 条事实，另有 756 条因申报索引未匹配而排除。完整压缩提取文件保存在本地 `tmp-sec-fsds/`，正式研究工件记录解压内容的 SHA-256。随后运行 `npx vite-node --script scripts/research/v4-supplemental-entry-replay.mjs --check`，复核真实 v3 与续营候选共用同一入场财报和折现输入的结果。

补充批次 150 家完成复算，145 家有可比估值。v3 有 37 个正安全边际信号，候选有 18 个。两批当前共有 208 家可比、59 个 v3 正信号和 36 个候选正信号，均为入场时的记录。补充批次中有 19 个 v3 正信号被候选移除，待核对股权承继及十年股东可归属现金后，才能区分避免的错误与失去的机会。医疗和必需消费的补充样本目前没有候选正信号，整体样本增量不能解决这些分组的验证缺口。

`node scripts/research/v4-claim-event-pilot.mjs --check` 核对 8 个被候选移除信号的已披露交易。每股按连续持有普通股的比例追踪，交易换股保留新发行人 CIK，分拆保留原股并增记分拆股，现金收购注销对应持股。默认与主动选择的收购条款分别复算。现金使用已披露支付日，日期只有交割日时按交割日折现。仅汇总已核交易的税前现金对价和明确列入的交割股息。常规股息、后续现金与零碎股结算仍需另外核实。

- Aetna 每股收到 145 美元现金及 0.8378 股 CVS。仅现金按 10% 折回 2015-03-03 值 101.52 美元，覆盖 99.79 美元入场价。CVS 与 Dominion 都在同批名单中，分别与 Aetna 和 SCANA 共享后续股权路径。归属现金复算中折现的收购款单列，两条相关路径不可当作独立样本。 [Aetna 交割申报](https://www.sec.gov/Archives/edgar/data/1122304/000112230418000178/form8-k.htm) · [Dominion 交割申报](https://www.sec.gov/Archives/edgar/data/715957/000119312519000622/d681735d8k.htm)
- PPL 原股保留，分得约 0.1249 股 Talen。Talen 后续以每股 14 美元被收购，折合每股原始 PPL 对应约 1.7486 美元现金，入场现值约 1.4781 美元。Time Warner Cable 的两种收购选项分别按实际新 Charter 股数 0.48908178 和 0.41249604 记录。 [PPL 分拆条款](https://www.sec.gov/Archives/edgar/data/922224/000092222416000165/form11k.htm) · [Talen 交割申报](https://www.sec.gov/Archives/edgar/data/1622536/000119312516786494/d306108d8k.htm) · [Time Warner Cable 退市通知](https://www.sec.gov/Archives/edgar/data/1377013/000087666116000980/ruleprovisionnotice.htm)
- Nordstrom 在整十年观察日仍有普通股权利。随后交割的 24.25 美元对价和 0.3962 美元交割相关股息进入延长观察，不能提前算入十周年的现金。试点没有为这 8 家赋予正式经营现金评分，也没有把持股变现结果折算成内在价值。 [Nordstrom 私有化最终申报](https://www.sec.gov/Archives/edgar/data/72333/000110465925051013/tm2515454d1_sc13e3a.htm)

`node scripts/research/v4-distressed-claim-replay.mjs --check` 核对四个被 v3 和候选同时保留的正信号。Arch Coal 旧普通股于 2016 年注销，重整计划未向该股类分配。对于按十股整数倍连续持有至注销的股东，按 2013 年全年的股息和已核后续派息计，每股原始股票税前现金上界为 0.13 美元，入场价为 7.03 美元。这里用持有人直接收到的现金检验权利路径。 [Arch 重整计划](https://www.sec.gov/Archives/edgar/data/1037676/000110465916144709/a16-18078_2ex2d1.htm) · [原股股息](https://www.sec.gov/Archives/edgar/data/1037676/000104746914001604/a2218540z10-k.htm) · [并股和后续派息](https://www.sec.gov/Archives/edgar/data/1037676/000110465916105176/a15-23239_210k.htm)

Denbury 旧股换得 Series B 权证，权证在 ExxonMobil 交割前已到期。到期前按现金方式充分行权并持有新股至交割，每股被注销的旧普通股对应约 0.00218 股 ExxonMobil，且需支付行权价。Diamond Offshore 的旧股也先换得认股权证。Noble 收购后，90 天内仍可行权。按初始行权价计算，Noble 股价达到约 101.77 美元才覆盖行权成本。行权结果、零碎股结算与其余分配仍属待核。Endo 的普通股在入场次年一比一换入新控股公司，2024 年的股权注销发生在 2023 年十周年之后。四例资料用于记录可执行的股东权利，正式经营现金评分仍待核。 [Denbury 重整条款](https://www.sec.gov/Archives/edgar/data/945764/000094576420000137/den-20200918x8kemergen.htm) · [Denbury 权证到期](https://www.sec.gov/Archives/edgar/data/945764/000094576423000167/den-20230930.htm) · [Noble 权证承接](https://www.sec.gov/Archives/edgar/data/949039/000119312524212705/d886651dex101.htm) · [Endo 旧股注销](https://www.sec.gov/Archives/edgar/data/2008861/000200886125000007/ndoi-20241231.htm)

`npx vite-node --script scripts/research/v4-endo-claim-cash-replay.mjs --check` 接续 Endo 两个发行主体的 11 份首次年报。旧公司是会计前身，Paladin 从 2014-02-28 起纳入合并。2014 年跨交割年报只计一次。按报表合并经营现金减固定资产购置折现，每股显式现值为 7.90 美元。加入已披露的专利及许可支出、资本化利息和法院保障付款后为 6.10 美元。仅用十周年内的完整报表期间，两组为 5.89 和 5.07 美元。入场价为 31.66 美元。这个跨发行人路径独立保留，少数股东、发行融资及两端部分期间仍待归属。 [旧公司 2013 年报](https://www.sec.gov/Archives/edgar/data/1100962/000144530514000793/endp-12312013x10k.htm) · [会计前身申报](https://www.sec.gov/Archives/edgar/data/1593034/000119312515014120/d853837dex991.htm) · [交割年首发年报](https://www.sec.gov/Archives/edgar/data/1593034/000159303415000005/endp-12312014x10k.htm)

Endo 2023 年经营现金减固定资产购置为正 3.40773 亿美元。融资段另列已付法院保障款 5.92759 亿美元，计入这笔实际现金后为负 2.51986 亿美元。同期约 6.38 亿美元的合同利息因破产程序未确认。以合同利息替代临时安排、并加回 2.613 亿美元重整经营现金支出的年末情景，余额约为负 0.35927 亿美元。合同利息情景和实际融资支付分别核算。2023 年完整财年跨过十周年，用于延长窗口的敏感性复算。 [Endo 2023 年报现金流及债务附注](https://www.sec.gov/Archives/edgar/data/1593034/000159303424000007/endp-20231231.htm)

`node scripts/research/v4-refinancing-diagnostic.mjs --check` 比较入场前已披露的最新原始年报。预先锁定的诊断同时要求经营现金低于物业设备购置，以及披露的流动债务下界高于账面现金。309 个可比入场中，268 个采用业主盈利模型，116 个有两项均可判断的数据。v3 的 77 个正信号中有 31 个可判断，触发数为 0。10 个触发样本均未获两套模型的正信号。单独比较经营利润与正的实付利息时，34 个可判断的 v3 正信号中有 2 个触发，候选均予保留。这一年度筛法没有证明可改善正信号。 [SEC 对流动性披露的说明](https://www.sec.gov/files/rules/interp/2010/33-9144.pdf) · [持续经营与重整价值研究](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/valquestions/distresspaper.htm)

Arch Coal 和 Endo 在 2013-01-30 入场前最近可用的是 2011 财年的原报，均未触发当期资金诊断。Diamond Offshore 在 2015 年原报的经营现金字段无法与统一标签对齐，判断留空。Denbury 历史 v3 使用的是残差模型，未进入业主盈利的资金诊断。行业归属、报告滞后、债务到期及备用融资额度需另核。这三个已看过结果的批次只用于诊断，未改变正式验收期或口径。

`python scripts/research/v4-entry-sic-evidence.py --check` 按同一历史申报编号、CIK 和披露日核对 41 个残差模型样本，40 个有同期 SIC 证据。`npx vite-node --script scripts/research/v4-historical-route-diagnostic.mjs --check` 先复现原 v3 结果，再用同期经营行业证据复算由缺列推断金融属性的记录。7 家进入业主盈利模型，7 家均仍有公允价，正信号从 1 个增至 3 个。Denbury 的历史入场价为 8.58 美元，残差模型为 13.09 美元，同一基本面按业主盈利口径为 29.82 美元，限制续营增速后的值为 25.19 美元。同期行业证据修正了模型选择，周期现金与偿债仍需要独立验证。Ford 主业的 SIC 也无法完成汽车金融业务的现金归属。这一组复算单独保留在研究中。 [SEC SIC 定义](https://www.sec.gov/search-filings/standard-industrial-classification-sic-code-list) · [Denbury 入场前年报与行业原始索引](https://www.sec.gov/Archives/edgar/data/945764/000094576415000013/0000945764-15-000013-index.htm)

#### 探明储量的有限期现金

`python scripts/research/v4-entry-sic-evidence.py --proved-reserves --check` 与 `node scripts/research/v4-proved-reserve-runoff.mjs --check` 用同一入场前年报筛查三个批次。309 个可比入场核实了 307 个同期 SIC，其中 17 家归入 1311，8 家的合并探明储量现金表和普通股分母可以核对。报表口径、缺项和历史股数日期随工件保存。标准化储量现值采用原报规定的 10% 折现，参考过去十二个月的价格及已披露合同安排。复算固定生产、开发、所得税与原报隐含的折现时点，分别使用原销售现金流的 70%、100% 和 130%。 [FASB Topic 932](https://storage.fasb.org/ASU%202010-03%20-%20Extractive%20Industries%20Oil%20and%20Gas%20Topic%20932%20Oil%20and%20Gas%20Reserve%20Estimation%20and%20Disclosures.pdf#page=25) · [SEC 报告主体范围](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)

按同一入场普通股报价和已披露股数，市值减去储量现金现值显示报价还依赖多少其他净价值。它同时涵盖净债务、其他资产、储量接替和估计差异。8 个可比较样本中，3 个该差额在原报假设下为负，在销售现金流下调 30% 后转为正。Denbury 的储量现金现值从 59.08 亿美元降至 8.44 亿美元，约 30.60 亿美元的入场市值随之需要约 22.16 亿美元的其他净价值。EOG 的原报储量现金现值为 279.23 亿美元，报价还对应约 216.40 亿美元的其他净价值。该差额供核对普通股估值还依赖哪些经营或融资假设。产量、成本、税和储量边界在真实周期中也会变化，机械压力值仅作诊断。 [Denbury 原始储量表](https://www.sec.gov/Archives/edgar/data/945764/000094576415000013/dnr-20141231x10k.htm) · [EOG 原始储量表](https://www.sec.gov/Archives/edgar/data/821189/000082118915000010/a2014123110-k.htm)

`node scripts/research/v4-reserve-remeasurement.mjs --check` 使用 Denbury、EOG 和 Range Resources 的下一年首次年报检验情景联动。把 2015 年报中的预期流入代入 2014 年成本、税和时点，三家都得出负的机械现金现值。2015 年原报同步更新其余条件后，探明储量现值分别为 18.90、96.21 和 27.26 亿美元。按两期平均折现因子和净现金做可加分解，Denbury 的流入变化对应 −111.28 亿美元，生产和开发成本及所得税变化抵消约 65.55 亿美元，时点变化抵消约 5.55 亿美元。流入项目混有价格、储量和计划生产量变化。分解用于定位假设的影响，尚未测量事前预测误差或实际股东现金。 [Denbury 2015 年储量表](https://www.sec.gov/Archives/edgar/data/945764/000094576416000092/dnr-20151231x10k.htm) · [EOG 2015 年储量表](https://www.sec.gov/Archives/edgar/data/821189/000082118916000054/a2015123110-k.htm) · [Range Resources 2015 年储量表](https://www.sec.gov/Archives/edgar/data/315852/000156459016013402/rrc-10k_20151231.htm)

`python scripts/research/v4-fsds-intake.py --upstream-outflows --check` 在冻结报表之上单独核对 14 份申报。开发和油田服务资产支出按同表互补分项相加，单列矿权购置作为独立现金项目。恢复了 11 份报表的现金字段。ConocoPhillips 另有 3 份年报以自定义标签列示资本支出和投资合计，复核后继续保留宽口径。Range Resources 2025 年开发及油田服务资产现金支出为 5.84701 亿美元，另付矿权购置 0.56814 亿美元。 [Range Resources 2025 年现金流量表](https://www.sec.gov/Archives/edgar/data/315852/000119312526067292/rrc-20251231.htm) · [ConocoPhillips 2025 年原报](https://www.sec.gov/Archives/edgar/data/1163165/000116316526000009/cop-20251231.htm)

`npx vite-node --script scripts/research/v4-paired-cash-sensitivity.mjs --upstream-outflows --check` 使用新证据接续 Range Resources 的 11 份首次年报。2015 年入场价 50.27 美元，v3 为 67.60 美元，限制续营增速后的估值为 56.87 美元，两者都给出正信号。按原报支出回放，显式现金现值约 2.54 美元，扣除已查明的支出后约 0.84 美元。扣除情景把单列矿权购置同时保留在续营现金基数内。该个案在四种条件回放中均为推翻，融资及股东归属仍待核。加入后，候选正信号达到十年现金与股数字段标准的从 24 增至 25 个。按完整财年原报口径，候选条件推翻率比 v3 高 1.71 个百分点。仅用十周年内完整期间且扣除已知支出时低 2.86 个百分点。两种结果仍指向不同方向，正式评分为 0。既有冻结回放和已登记的现金预测工件保留原值。 [Range Resources 2015 年首次年报](https://www.sec.gov/Archives/edgar/data/315852/000156459016013402/rrc-10k_20151231.htm) · [Range Resources 2025 年首次年报](https://www.sec.gov/Archives/edgar/data/315852/000119312526067292/rrc-20251231.htm)

#### 可持续现金的符号和入场基数

`python scripts/research/v4-signed-cash-benchmark.py --check` 按登记规则比较三年带符号中位数、三年带符号均值与末年现金。三种规则均假设现金保持不变，仅比较选择基数的影响。项目 v3 的现金中位数要求三期完整且均为正，允许负值会增加试算覆盖。固定入场日，三批共 93 家具有连续三年同口径入场现金。之后 1、3、5、10 个完整财年累计现金的配对样本数分别为 65、53、42、33。按入场现金尺度标准化后，十年累计折现误差中位数依次为 0.748、0.683、0.721。逐户比较带符号中位数和末年值，十年分别胜 12 家、负 10 家、打平 11 家。

十年组中 6 家至少有一个非正的入场现金年，现有正现金锚会拒绝整段。其三种基数的十年标准化误差中位数依次为 2.618、2.426、2.427。覆盖扩大后，这些案例仍需要核对资本开支用途、融资和结构变化。回放观察合并经营现金减物业购置的敏感度，保留负数和缺数的区别。错误方向及个别极端误差随工件保存。它未覆盖普通股归属或完整 v3 DCF，也未验证盈利增长规则。 [所有者盈余的源头讨论](https://www.berkshirehathaway.com/letters/1986.html) · [按时间顺序检验预测](https://otexts.com/fpp3/toolbox.html)

`python scripts/research/v4-signed-cash-benchmark.py --comparative-as-filed --check` 固定上述财年与后续实际现金，改用入场前已经公开的最近一份原始年报内同表列示的三年可比数据。可匹配三年入场现金的发行人从 93 家增至 140 家，十年可配对从 33 家增至 50 家。共同覆盖的 93 家中有 21 家的较早财年现金被重列。以相同入场现金尺度检验共同的 33 家，三种基数的十年误差中位数均未变化。总体覆盖改善与在同一组公司的预测效果分别记录。

`node scripts/research/v4-cash-scale-diagnostic.mjs --check` 在计算前登记三种平坦现金预测。第一种用三年带符号现金中位数，另两种用三年现金收入比的中位数，分别乘末年收入和三年收入中位数。现金与收入对齐到同一申报和期间。结果沿用原现金预测的实际现金、折现权重和误差尺度。309 家中 112 家有三年可比现金与收入，1、3、5、10 年分别有 77、62、50、40 家可共同比较。十年标准化绝对误差中位数依次为 0.739、0.659、0.700。末年收入法有 18 胜、12 负、10 平。五年中位误差略高于现金中位数基准。补充参照显示，十年同样本的三年现金均值为 0.697，末年现金为 0.720。 [Damodaran 对规模变化与盈利正常化的讨论](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/valquestions/normearn.htm)

周期用途仍缺少覆盖。历史基金归为能源或材料的 44 家中，5 家进入十年共同组。末年收入法为 2 胜、1 负、2 平。该分组只包含一家能源公司，且其末年收入法与现金中位数相同。收入同时反映售价、销量和业务组合，乘末年收入会保留一部分价格周期。产量或产能可以作为后续量纲，前提是同单位数据在入场前可得，并能处理收购、退出和经营成本变化。本实验检验合并现金预测，尚未验证股票公允价、续营估值或股东现金归属，正式评分为 0。

Occidental Petroleum 在分拆 California Resources 后，将 2012–2014 年该业务现金列入终止经营。2012 年经营现金减物业购置按首份年报数据为 10.86 亿美元，按 2014 年报可比列示为 34.25 亿美元。现金标签相同的比较窗口仍可能涉及不同业务范围。基准按历史估值路由识别业主盈利样本，混合金融业务与受监管子公司的经济归属还需独立核对。 [Occidental 对分拆及列示口径的说明](https://www.sec.gov/Archives/edgar/data/797468/000079746815000003/R10.htm)

`python scripts/research/v4-entry-sic-evidence.py --financial --check` 与 `npx vite-node --script scripts/research/v4-historical-route-diagnostic.mjs --financial --check` 在 309 个可比入场中核实了 307 个同期行业代码。36 家带有银行、储蓄机构或保险承保行业代码，其中 35 家在同份 10-K 的期末合并口径有可核对的正存款或保险赔付准备金。Aetna 的对应准备金未在该工件的标准标签中核实，保留原路由。已有明确行业依据的公司，包括归为控股公司的 Loews，保留原归类。 [SEC 行业代码](https://www.sec.gov/search-filings/standard-industrial-classification-sic-code-list)

8 家原为业主盈利路径的公司切到剩余收益试算后均仍有估值，其中 4 家为存款机构，4 家有承保业务。公允价高于入场价的个数从 3 降至 0。Capital One 的入场价为 79.14 美元，估值从 211.94 降至 58.97 美元。State Street 从 74.96 降至 36.09 美元。按这些公司退出经营现金比较重计，1、3、5、10 年比较样本从 96、78、65、50 家变为 93、76、64、50 家。归类会改写入场信号和短期限预测样本，十年现金对照的覆盖未受影响。保险准备金证明了发行人承担承保负债，混业公司的其余分部仍需分别核对。剩余收益值也有待用资本充足、净资产质量和可分配利润检验。该试算尚未加入发布政策，未用于长期回测计分。 [State Street 入场前申报](https://www.sec.gov/Archives/edgar/data/93751/000009375115000042/0000093751-15-000042-index.htm) · [Capital One 入场前申报](https://www.sec.gov/Archives/edgar/data/927628/000092762815000026/0000927628-15-000026-index.htm)

`npx vite-node --script scripts/research/v4-cash-transition-pilot.mjs --check` 检验交割年报表是否可接续。Cigna 的旧普通股一比一换成新控股公司普通股。旧 Cigna 是会计上的收购方，交割年年报延续了旧公司的期间，Express Scripts 从 2018-12-20 起计入。程序只使用这一份跨交割日的合并年报，对照两侧发行人、财报有效日期和现金期间，校验 11 个财年无缺口、无重叠。2015 年经营现金从首次披露的 27.17 亿美元到后来同口径的 29.33 亿美元，有两项会计重分类可逐项核对。将重分类列为敏感性，首次披露主序列保留原值。 [换股申报](https://www.sec.gov/Archives/edgar/data/1739940/000114036118045479/form8k12b.htm) · [会计承继申报](https://www.sec.gov/Archives/edgar/data/1739940/000114036119013495/nt10002634x5_424b3.htm) · [交割年财报](https://www.sec.gov/Archives/edgar/data/1739940/000104746919000792/a2237767z10-k.htm) · [2016 年重分类说明](https://www.sec.gov/Archives/edgar/data/701221/000104746917000899/a2230937z10-k.htm)

Cigna 的入场价为 121.11 美元。用各年基本加权股数，报表经营现金减物业购置的显式期现值为 126.50 美元，再扣除所披露的净现金收购付款后为 51.79 美元。前者覆盖入场价，后者依赖续营。交割年收购和发股发生在年末，年度平均股数只是试算口径。2018 年合并经营现金 37.70 亿美元，母公司单体经营现金 1.45 亿美元，保险子公司上划股息有监管约束。完成债务融资和资本约束核对前，两种口径都只作条件复算。 [Cigna 2018 年报](https://www.sec.gov/Archives/edgar/data/1739940/000104746919000792/a2237767z10-k.htm) · [Cigna 2025 年报](https://www.sec.gov/Archives/edgar/data/1739940/000173994026000006/ci-20251231.htm)

Total System Services 每股换入 0.8101 股 Global Payments。已核实的旧公司上半年与新公司第四季度之间有 92 天缺口。新公司第四季度可以用同口径全年减九个月复算，经营现金为 4,188.9 万美元，资本开支为 10,685.1 万美元。旧公司上半年加入外购和自研软件现金支出后，经营现金减投资从 3.65 亿美元降至 2.79 亿美元。两段现金间保留缺口，未分摊重叠的合并报表，也未产生正式评分。 [旧公司二季报](https://www.sec.gov/Archives/edgar/data/721683/000155837019006687/tss-20190630x10q.htm) · [新公司三季报](https://www.sec.gov/Archives/edgar/data/1123360/000112336019000034/gpn20190930-10q.htm) · [新公司年报](https://www.sec.gov/Archives/edgar/data/1123360/000112336020000009/gpn20191231-10k.htm)

补充批次的结果期可用 `v4-fsds-intake.py --annual-map --supplemental`、`v4-fsds-intake.py --cash-scope --supplemental`、`v4-filing-date-evidence.py --supplemental` 和 `v4-ownership-cash-evidence.py --supplemental` 依序重建。150 家中，115 家具有经过确切财年日期核对的十年年报路径，44 家有连续的已匹配现金科目与同期基本加权股数。叠加入场报价和估值后，1、3、5、10 年分别有 74、68、56、43 家。十年组有 19 个 v3 正信号、12 个候选正信号，另 7 个由正转非正。两批合计有 57 家达到十年字段覆盖，其中候选正信号 18 个。字段连续的样本仍需核对股权承继和现金归属，当前已评分家数为 0。

`npm run research:v4:continuation-intake` 的 `knownCoverageBeforeClaimAttribution` 同时检查两条样本门槛。维持已知的 36 个候选正信号时，25% 的未判定上限意味着至少需要 27 个可判定信号。就算目前有连续字段的 18 个全部可判定，也还差至少 9 个，未判定占比下限为 50%。按原基金行业，必需消费、医疗、公用事业、工业、材料和科技的已知候选正信号数分别为 0、0、1、3、4、4。即使补齐所有已知信号的现金，每组 5 个的数量条件仍需扩大可比入场范围。报告保留两组已核实的共用继承路径，正式配对与误判、漏判分析仍以能够归属的现金证据为准。

原始现金流量表只披露物业设备净购置时，归档保留净额标签及原始科目，且只从经营现金所在的同一张报表取值。两批各有 2 份和 4 份年报补齐了现金科目。若基本股数采用其他 XBRL 标签，仅在同一申报和期间的净利润除以基本 EPS 与该股数在 1% 内吻合时采纳，补充批次有 8 份年报满足该条件。Humana 的十年字段因此接续，Cigna 的旧发行人现金得到修补。净购置可能包括资产处置回款，现金归属复算仍须区分总投入和收回款。 [Humana 2022 年报](https://www.sec.gov/Archives/edgar/data/49071/000004907123000011/hum-20221231.htm) · [Cigna 2016 年报](https://www.sec.gov/Archives/edgar/data/701221/000104746917000899/a2230937z10-k.htm)

福特 2025 年年报用于抽查原始归档。合并经营现金 212.82 亿美元、资本开支 88.15 亿美元，基本加权股数为 39.79 亿股，涵盖普通股与 B 类股。合并经营现金减资本开支得 124.67 亿美元，当年投资现金流另有 557.47 亿美元用于取得融资应收和经营租赁资产，以及 457.10 亿美元的回收。把这两行也纳入现金敏感性复算后只剩 24.30 亿美元。该对账保留金融子公司的资金口径问题，现金归属仍需结合业务结构和融资一并核实。 [福特 2025 年年报](https://www.sec.gov/Archives/edgar/data/37996/000003799626000015/f-20251231.htm)

结果期股数用同一申报编号、财年期间的净利润和对应 EPS 检查尺度。仅在出现数量级差异，且千或百万单位换算能够把股数与该财报的算术关系对到 1% 以内时修正。原始值、核对依据和修正值随工件保存。严重冲突且无法确定尺度的股数不参与现金归属。两批共识别 9 份申报中的 15 个股数尺度错误。原始年报确认，Kohl’s 2021 财年为 1.46 亿基本加权股，PACCAR 2018 财年为 3.51 亿股，ConocoPhillips 2021 财年为 13.24194 亿股。以 Kohl’s 为例，当年合并经营现金减资本开支为 16.66 亿美元，用归档值 146 作分母会得到每股约 1,141 万美元。按原报尺度复算约为每股 11.41 美元。该核验用于结果期，入场估值与安全边际不使用这些事后数据。 [Kohl’s 2021 年报](https://www.sec.gov/Archives/edgar/data/885639/000095017022004076/kss-20220129.htm) · [PACCAR 2018 年报](https://www.sec.gov/Archives/edgar/data/75362/000156459019003670/pcar-10k_20181231.htm) · [ConocoPhillips 2021 年报](https://www.sec.gov/Archives/edgar/data/1163165/000156276222000031/cop10k2021.htm)

结果期另存经营租金、融资租赁利息及融资本金。两批共有 523 份财报能对齐 `FinanceLeasePrincipalPayments`，其余年份仍需查原始合并现金行或附注。`npx vite-node --script scripts/research/v4-supplemental-lease-pilot.mjs --check` 用 Kohl’s 的 11 份财年现金路径做条件复算。旧报将资本租赁和物业融资还款合计，新报分列融资租赁本金与其他物业融资还款。经营租金与归入经营现金流的利息已经扣除。试点分别比较原现金代理、扣还款、扣还款并计入原报融资收入三种口径，以观察融资收入如何改变边界。

该案例入场报价为 74.50 美元，以末年现金为基数的 2% 续营情景从 78.24 美元变为 70.06–70.81 美元。按登记的末年和末三年中位现金、0% 和 2% 续营四种组合，判定从依赖续营转为有条件地推翻。若按末年现金以 4% 续营，情景值仍可达 83.43–84.33 美元。本例继续保留为敏感性复算，尚未核完全部股东归属，也未验证更高的长期增速是否可持续。 [Kohl’s 2015 年报](https://www.sec.gov/Archives/edgar/data/885639/000088563916000033/kohls_10kx2015.htm) · [Kohl’s 2018 年报](https://www.sec.gov/Archives/edgar/data/885639/000156459019009005/kss-10k_20190202.htm) · [Kohl’s 2025 年报](https://www.sec.gov/Archives/edgar/data/885639/000119312526115982/kss-20260131.htm)

2014 年末持仓的 SEC 提交头显示，EDGAR 于 2015-03-02 美东 17:14:42 接收，盘后披露规则给出的首个可用报价日历日为 2015-03-03。行情源试点中，VLO 和 STX 的首个实际报价交易日均为 2015-03-03。试点保留来源行情窗和响应指纹，正式样本名单与结果另行冻结。2013 年末持仓仍缺提交时间证据。[SEC 原始提交](https://www.sec.gov/Archives/edgar/data/1064641/000095012315003723/0000950123-15-003723.txt)

入库命令列出 14 个附同期 SEC 申报的发行人身份，以及 73 个现行 SEC 目录名称匹配线索。Baker Hughes、Noble 和 SanDisk 的历史 CIK 与当前目录 CIK 冲突，按历史申报追踪。其余待核、未匹配的名称也保留在原名单，避免因公司已经退市或改名漏选。已核实的公司行动附申报和已知的换股、现金条款。完成十年现金对账前，这些事件保留为待重建。已进入旧面板或个案研究的标的继续用于诊断。

固定 2015 年候选规则和 143 条持仓的清单见 `scripts/research/v4-continuation-preregistration-2015.json`。`npm run research:v4:continuation-intake` 逐条对账持仓、历史身份和待核验状态。可选的 `v4-fsds-intake.py` 从忽略目录 `tmp-sec-fsds/` 中读取固定镜像提交 `10990903244941e14a354db9882057f32968a2a7` 的 SEC Financial Statement Data Sets 转存，需在本地研究环境安装 DuckDB。文件按 `sub-2014q4.parquet`、`num-2015q1.parquet` 命名，提交编号保存在 `revision.txt`。默认命令核验历史 CIK 和两份首发报表的样例金额，`--annual-map` 用 2012 年第一季度至 2026 年第三季度的申报索引盘点不同观察期限。两条路径都支持 `--check`。FSDS 期末日期按月取整，正式计算仍用原始财报的准确日期和已核对的股权归属。 [SEC 数据集定义](https://www.sec.gov/files/financial-statement-data-sets.pdf)

143 条持仓中，136 个名称由入场前同期申报匹配到唯一 CIK，对应 135 家不同发行人。14 个已人工核对的历史 CIK 与批量结果一致。排除已研究发行人和已识别的关联继承路径后，1、3、5、10 年有连续申报线索的发行人分别为 85、77、69、54 家。此处核验的是申报覆盖。用 `--cash-quarter 2015q4` 按首次申报编号提取 6 份原始现金流事实，保存全部原始标签和金额，待确认资本开支范围及股权归属。各期限的估值覆盖和正式结果分别记录。

`--cash-inventory` 从 44 个结果季度提取 85 家发行人的 731 份首发现金流事实。`--cash-scope` 联结同期 PRE 报表行名与 NUM 数值，只用合并现金流表的非分部记录。标准标签与明确报表行名一致时采用报告值。油气资产与其他固定资产是分列的补充分项时，只在同一表内核对并加总。资本支出与投资合计、终止业务和额外投入分别列出。主行匹配数由 358 增至 424 份，18 家的十年申报路径每期都匹配主行。其余 307 份中，214 份的现金或支出主行仍待核，13 份含投资合计，62 份需对齐终止业务，18 份有额外投入待核。所有路径仍须核验实际期间、股权归属和报价。

原报抽查中，PPG 单列 4.76 亿美元资本支出和 3.20 亿美元收购付款。EOG 的油气和其他固定资产两行合计 50.13163 亿美元，投资活动另列 4.999 亿美元营运资金流出。该项目使用发行人自定义标签，从原始报表保留在现金归属证据中。Range Resources 的 10.35085 亿美元固定资产分项之外还有单列的油气矿权购置，因此保留额外投入复核状态。ConocoPhillips 的 100.50 亿美元是资本支出与投资合计，单列为更宽口径。 [PPG 2015 年报](https://www.sec.gov/Archives/edgar/data/79879/000007987916000065/ppg-20151231x10k.htm) · [EOG 2015 年报](https://www.sec.gov/Archives/edgar/data/821189/000082118916000054/a2015123110-k.htm) · [Range Resources 2015 年报](https://www.sec.gov/Archives/edgar/data/315852/000156459016013402/rrc-10k_20151231.htm) · [ConocoPhillips 2015 年报](https://www.sec.gov/Archives/edgar/data/1163165/000119312516472901/d145414d10k.htm)

`--entry-inventory` 从 13 个入场前资料季度压缩归档 93 家发行人的 351 份年报及 17,549 条数值事实，涵盖每股盈利、股数、现金、账面价值和盈利质量相关字段。登记日限制了可用申报。正式复算 v3 还需要对齐各期间的原始申报日期、入场份额以及当时最新的季报。原始下载仅留在忽略目录，两份归档均有来源指纹和 `--check`。

`v4-filing-date-evidence.py` 按提交编号从同一固定版本的 EDGAR submissions 转存核对原始财年末和申报日，检查 92 个分片的文件指纹。入场和结果两端分别核对了 347、729 份财报，102 份的准确期末不同于月末近似。Valero 和 Helmerich & Payne 的原始 SEC 接收时间均早于转存时间五小时。两份索引无法相互印证时，仅保留申报日期，使用既有保守披露规则。准确期间下，1、3、5、10 年连续路径分别为 85、76、67、53 家，其中每期现金主行均匹配的分别为 43、33、27、20 家。入场资料单独记录入场日、申报索引分片和入场前申报的指纹，结果期的口径修订可以独立审计。 [Valero 原始接收记录](https://www.sec.gov/Archives/edgar/data/1035002/000103500215000009/0001035002-15-000009-index.htm) · [Helmerich & Payne 原始接收记录](https://www.sec.gov/Archives/edgar/data/46765/000104746915008958/0001047469-15-008958-index.htm)

`npm run research:v4:security-quotes` 读取暂存的 13 只已核验证券的历史日线响应，离线核对入场窗口、交易单位与证据指纹。2026 年 11 月 30 日的采集取得 12 条可继续核验的报价。Ball 的原始报表披露 2015 年第一季度每股价格区间为 62.71–77.20 美元，行情源给出的 36.15 美元超出该区间，已停用。区间用于事后核验报价单位。其余报价仍需对齐入场股东的证券份额和后续公司行动。 [Ball 2015 年报](https://www.sec.gov/Archives/edgar/data/9389/000110465916097390/a15-23354_110k.htm) · [Ball 拆股申报](https://www.sec.gov/Archives/edgar/data/9389/000000938917000018/f-8k.htm)

`python scripts/research/v4-companyfacts-intake.py --check` 复核同一镜像版本的 420 个 Company Facts 分片和 92 个申报索引分片。93 家候选发行人的 816,031 条事实对上了申报索引，1,430 条对不上并被剔除。只纳入入场日前已申报的事实，保留原始期间和申报编号，包括季报。苹果和 3M 各自六项核心数据与已归档的 SEC 原始 Company Facts 一致，共 778 条。两个对照用于验证数据与复算路径，均在正式候选样本之外。 [SEC Company Facts 接口与覆盖说明](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)

`npx vite-node --script scripts/research/v4-continuation-entry-replay.mjs --check` 在同一输入上分别复算 v3 与续营候选。13 只历史身份已核对的证券中，各有 9 只得出估值，其中 6 只的增长窗口有限。v3 按自身规则拒估 3 只，Kinder Morgan 的 Class P 口径另待核对。两个模型的估值可复算，但每股口径、报价和结果现金尚待对账，当前没有计入正式评分的样本。

入场前的股数用原始年报或季报封面交叉核对，保留申报编号、股数日期和股份类别。13 只中有 11 只的数字、日期与归档标签一致，另两只的结构化记录留待复核。Martin Marietta 年报封面披露 67,201,902 股，同一申报的 XBRL 标签却为 46,158,811 股。用后者分摊同一笔现金会把每股金额抬高 45.6%。Transocean 的封面为 2015-02-17 的 362,297,133 股，结构化记录为次日的 362,242,494 股，日期与数量均未对齐。核对通过的股数表示有日期的入场前观察值，买卖当日的股份数量和后续股东归属仍须对账。 [Martin Marietta 10-K 封面](https://www.sec.gov/Archives/edgar/data/916076/000119312515060008/d877241d10k.htm) · [同份申报的 XBRL 实例](https://www.sec.gov/Archives/edgar/data/916076/000119312515060008/mlm-20141231.xml) · [Transocean 10-K 封面](https://www.sec.gov/Archives/edgar/data/1451505/000145150515000029/form10_k2014.htm)

独立批次的折现输入采用 2015-03-02 已发布的 H.15 周报中 2 月 27 日的 2.00%。此前入场日的 FRED 观察值为 2.12%，两者通过 v3 规则均得到 10% 折现率，复算估值相同。 [美联储同期 H.15 周报](https://www.federalreserve.gov/releases/h15/20150302/)

`python scripts/research/v4-historical-quote-audit.py --check` 用完整 Quandl WIKI 归档的原始 `close` 字段对账。13 只的入场收盘价均已核对，其中两只在入场日一致、附近日期有差异，一只核实存在拆股口径差异。Ball 的六个交易日均与原行情的两倍吻合至舍入精度。用 72.30 美元替代 36.15 美元后，v3 安全边际从 +43.06% 变为 −13.88%，续营候选从 +32.51% 变为 −34.99%。CF Industries 的 311.23 美元与独立来源原价一致。13 只中两套规则各有 9 只有估值，v3 有 3 个入场时的正信号，续营候选有 2 个。短期样本及未解决的现金归属仍在台账中。 [Nasdaq Data Link WIKI 说明](https://data.nasdaq.com/databases/WIKIP) · [Ball 拆股申报](https://www.sec.gov/Archives/edgar/data/9389/000000938917000018/f-8k.htm) · [CF Industries 拆股申报](https://www.sec.gov/Archives/edgar/data/1324404/000162828015004271/exhibit99-01.htm)

完整行情也核对三个既有回放包的 200 条报价。185 条吻合至半美分，1 条相差不到一美分，5 条差异达到一美分，1 条缺同行情记录，8 条超出 WIKI 的日期覆盖。2016 年诊断组的 Rockwell Collins 原报价为 59 美元，落在 SEC 申报披露的同季度 76.03–93.20 美元之外。使用 WIKI 的 92.21 美元做单项敏感性复算，v3 正信号从 10 个降到 9 个，续营候选从 7 个降到 6 个。该样本的十年结果待核，两套规则的可判定正信号数量分别仍为 4 个和 2 个。旧冻结报告保留，`npm run research:v4:attribution` 单列这项复算。 [Rockwell Collins 股东申报的历史成交区间](https://www.sec.gov/Archives/edgar/data/101829/000119312517307079/d449927ds4.htm)

扩大的入场复算从 93 家发行人线索出发。176 份入场前原始 Form 3/4/5 核对了发行人 CIK 和历史代码，85 家在不同日期重复出现同一代码。对应原基金持仓，89 家的年末持仓金额除以股数，与 WIKI 同日的原始价格吻合。77 家的入场收盘价同时匹配 SEC 结算档案。结算资料用于事后核对当时的报价，3 月 4 日的字段记录前一日收盘价。2016 年 4 月 1 日同项记录也独立核实 Rockwell Collins 的 92.21 美元。 [SEC 持股申报数据说明](https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets) · [SEC 结算数据的价格字段说明](https://www.sec.gov/data/foiadocsfailsdatahtm)

同期年报封面为其中 80 家核对了普通股及上市地。结合此前已核实的证券，`npx vite-node --script scripts/research/v4-expanded-entry-replay.mjs --check` 复算了 82 家，74 家出值，63 家可比较入场价。v3 与续营候选分别有 22、18 个正信号。Google 的持仓列为 Class A，持股申报的发行人代码指向 Class C，年末每股核验未通过。2015 年的换股公告又证实 Google 与候选登记时已排除的 Alphabet 是同一经济继承链，因此该记录保留在核验台账并排除出独立复算。 [Google 和 Alphabet 换股申报](https://www.sec.gov/Archives/edgar/data/1652044/000119312515336577/d82837d8k12b.htm)

合并入场数据与结果方的字段覆盖后，`npm run research:v4:continuation-intake` 显示，报价可比且现金与加权股数资料连续的 1、3、5、10 年样本分别为 29、21、16、14 家。十年组中 v3 与候选分别有 8 个和 6 个正信号，股东归属仍待核对。EOG 的入场判断由正变为非正，其投资营运资金和股东归属仍需核对。登记的长期验收要求至少 20 个可判定正信号和至少 20 个配对发行人。现有 63 家可比较入场价的公司共支持 18 个候选正信号，即便全部补全结果，也需要新增可比较样本。个股仍沿用已披露的短历史出值规则。

`python scripts/research/v4-ownership-cash-evidence.py --check` 将 85 家的 731 份首次年报与同申报编号的 Company Facts 对齐。686 份对上了经营现金的确切期间，649 份对上了同期基本加权股数。已核对历史证券身份的 13 家中，143 份年报有 142 份对上经营现金期间。完整覆盖入场日期、连续现金和加权股数的 1、3、5、10 年路径分别有 41、30、23、16 家。Ball、NetApp 和 CF Industries 等原始年报用于抽查。现金分配、收购付款、投资营运资金和少数股东融资分别保留，缺报项目留空。

现金流归档单列尚未支付的资本开支。731 份年报中，32 份保留了这类披露，8 份因此解除额外现金投资待核。Oracle 和 Sealed Air 的十年现金字段因此接续。Oracle 2024、2025 两年资本开支的现金付款分别为 68.66 亿和 212.15 亿美元，另行披露的未付资本开支分别为 16.37 亿和 29.70 亿美元。未付款用于追踪后续投入义务，当年实际现金复算采用现金流量表的已付款行。 [Oracle 2024 年报](https://www.sec.gov/Archives/edgar/data/1341439/000095017024075605/orcl-20240531.htm) · [Oracle 2025 年报](https://www.sec.gov/Archives/edgar/data/1341439/000095017025087926/orcl-20250531.htm)

`npx vite-node --script scripts/research/v4-ownership-cash-pilot.mjs --check` 比较三种不同经济情形。CF Industries 按入场前固定股数计算的显式经营现金现值为 118.76 美元，按每年基本加权股数并换算回入场份额为 146.00 美元，扣除少数股东现金分配后为 112.55 美元。CHS 2016 年入股支付的 28 亿美元单列为融资。NetApp 的固定股数、逐年股数、逐年股数且扣除已报告现金收购三种口径分别为 21.13、27.22、21.40 美元。NetApp 的入场报价 38.03 美元高于三种显式现金现值，后续价值仍依赖续营假设。以上均为每一股入场股份的现值，首个不完整财年按天数分摊。条件比较保留为敏感性结果，股东归属待核的样本仍计为未评分。 [CF Industries 2016 年报](https://www.sec.gov/Archives/edgar/data/1324404/000132440417000007/cf-12312016x10k.htm) · [CF Industries 2025 年报](https://www.sec.gov/Archives/edgar/data/1324404/000132440426000007/cf-20251231.htm) · [NetApp 2025 年报](https://www.sec.gov/Archives/edgar/data/1002047/000095017025083705/ntap-20250425.htm)

财报试点从 VLO 和 STX 的 2014 年 10-K 核对三年经营现金和资本开支。VLO 单列炼厂检修和催化剂投入。2014 年扣除这项额外投资前后的经营现金代理分别为 20.88 亿与 14.39 亿美元。STX 在 2021 年完成母公司置换，每一股换同一交易代码的新母公司一股，后续现金仍须核对。上述工件用于验证采集口径。[Valero 10-K](https://www.sec.gov/Archives/edgar/data/1035002/000103500215000009/vloform10-kx12312014.htm) · [Seagate 10-K](https://www.sec.gov/Archives/edgar/data/1137789/000104746914006770/a2221037z10-k.htm) · [Seagate 换股申报](https://www.sec.gov/Archives/edgar/data/1137789/000119312521166088/d181016ds8pos.htm)

`npm run research:v4:cash-pilot` 用 VLO 2015–2025 年各期最初 10-K 离线复算。2015-03-03 入场，US$60.08，使用当时披露的 514,888,348 股普通股与 v3 的 10% 折现率。首个财年按持有天数分摊。十份年报覆盖 9.83 年，增加 2025 年报后覆盖 10.83 年。后者在仅扣资本开支主行、扣全部资本开支行、再扣检修和催化剂三种口径下，显式经营现金现值为 US$57.82、US$53.86、US$43.75。加上末年零增长续营后分别为 US$93.15、US$88.65、US$71.01。三种口径均依赖续营。该案例使用固定入场股数与合并现金代理，少数股东、融资和其他归属仍需核对，保留为已研究样本。

## 怎么跑

`npx vite-node --script scripts/research/v4-currency-replay.mjs /path/to/filing-evidence.json` 复核报告币种及其估值影响。输入包含 `symbol`、`presentationCurrency`、`filedAt`、`source` 和 `annualDilutedEps`。每条每股收益证据记录 `periodEnd`、`value` 和报告小数位数 `decimals`。命令核对申报时间，并用快照的汇率将同一财年的每股收益对齐到报价口径。通过后单独复算报告币种对折现率的影响，同时展示 v3 和 2% 续营情景。结果输出到标准输出，适用于独立复核。

`node scripts/research/trailing-eps-evidence.mjs /path/to/eps-evidence.json` 复核较新中报能否与年报接续。输入包含 `asOf`、`annual`、`priorYtd` 和 `currentYtd`；每条稀释每股收益记录包括 `issuer`、`accountingBasis`、`consolidationBasis`、`currency`、`shareUnit`、`start`、`end`、`filedAt`、`source` 和 `value`。会计准则、合并范围和每股单位由复核者按原报填明。中报当期和同期比较必须来自同一份披露，累计期间长度差最多七天，以容纳周制财年。

复算按全年减上年同期、加本年同期，沿用原披露币种和证券单位。各期稀释加权股数可能不同，因此结果为滚动每股收益近似值。换算到报价证券前还要独立核对存托凭证比例与汇率。该工具输出到标准输出，公开估值、盈利正常化和增速规则均沿用原有发布路径。

在仓库根目录：

```bash
npm run research:forecast            # 跑冻结面板，写入 scripts/research/forecast-validation-official.json
npm run research:forecast -- --check # 核对已提交官方结果
npm run research:forecast -- --historical
npm run research:forecast -- --historical --check
```

`npm run research:check` 包含官方与历史结果的 `--check`。默认输入是已冻结的 2006-03-15 入场现金面板 `scripts/research/cash-path-inputs.json`。扩大样本的面板放在 `scripts/research/forecast-validation-panels/`，输出一律放在 `scripts/research/`，不进入 `public/`，也不会出现在方法页。

## 现行官方检验：与发布路径对齐的因子实验

`scripts/research/forecast-validation-official.json` 是维护者因子实验，不是通用验收，也不是改官方规则的许可证。

- **发布路径。** 预测值调用 `presentValue()`：显式期按官方起始增速线性淡出到有效终值，再加 10 年有限终值期和延续价值，与 `policy.js` 的所有者模型发布路径相同。折现是 `max(10%, ceil(当地十年期)+6)`，终值增速 4%。折现与终值不随本样本或市价调整。
- **基数。** `earnings` 是 `toStock()` 的官方盈利基数（五年加权正常化，或确认持续台阶时的最近三年加权值）；`cash` 是三年正的税后资本开支后现金中位数（或现金路径确认台阶时的最近三年中位数）；`midpoint` 是两边都为正时的算术中点，只作因子，不自动等于发布基数；`officialSelected` 是 `blendOfficialBase()` 的结果：差距不到 50% 以盈利为主，50%–200% 取中点，超过约三倍拒绝。金融机构剩余收益路径不用现金中点。
- **增速。** `zero` 为起点 0%（发布路径仍淡出到 4% 终值）；`five` / `ten` 是五年、十年盈利窗经 0% 下限与 15% 上限裁剪后的值；`slower` 是 `officialGrowth()`（两窗都在时取较慢者）。留存硬约束在扩展面板的正式 `prediction` 路径由 `policyValue()` 计算；因子表的 `slower` 仍只是两窗诊断，不要混为留存绑定后的发布增速。
- **怎么读表。** 同一行比较同一基数下的不同增速；同一列比较同一增速下的不同基数。不要再把「慢窗 + 五年盈利中位数」和「零增长 + 三年现金中位数」放在同一张主表里当作增速比较。
- **事后对照。** 可实现现金：入场后十年的税后资本开支后每股现金，按同一折现折现，再从最后一年观察值接上与发布路径相同的有限终值期和延续价值。业主盈利：同一套评分用在入场后的每股收益上（在 M≈D 假设下 OE=E）。2006 年调试面板目前只有现金结果、没有入场后盈利，故业主盈利目标在该集上暂缺。事后十年之后仍由同一模型外推，因此对照值也不是已实现的全生命周期现金。

冻结的 2006-03-15 六名美股（通用电气、UPS、波音、英特尔、IBM、威瑞森）只是 **调试集**。威瑞森因 2006 拆分且没有完整现金路径被排除，实际现金评分五家；它不是对通用算法的验收，击败零增长也不是发布门禁。

### v4 shadow 面板的混合策略与区间评分

`public/research/v4-validation-*.json` 使用同一套事后现金目标比较 v3、v4 和一个研究用混合策略。混合策略在 `comparable` 行采用 v4，其余行回退 v3；这些 `comparable` 只由入口日信息决定，不按事后结果筛选。因此点估计门禁评估的是混合策略相对 v3 的边际效应，而不只是 v4 子集精度。全样本混合策略的 SMAPE、区间评分和 bootstrap 仍只作诊断，不改变官方 v3 或 v4 的 `promoted` 状态。

区间同时报告相对宽度 `(high-low)/realisedCash`、覆盖率和相对 Winkler interval score。评分约定 `alpha=0.2`：区间内计宽度，区间外按 `2/alpha` 惩罚低估或高估距离，再除以 `realisedCash`。这里的 alpha 只是统一的评分约定，不表示现有情景包络已经校准为 80% 置信区间。

覆盖率因 v4 与 v3 区间取并集而只能不降，所以保留为诊断，不再进入布尔门禁。comparable 点估计门禁要求 interval score 的中位数和 nearest-rank p90 均不高于 v3，同时保留 SMAPE、胜场和最小样本量条件；区间边界缺失、顺序无效或 `realisedCash <= 0` 时失败关闭，报告分别给出 `missingBounds` 和 `nonPositiveRealisedCash`，避免把结果无效误报成边界缺失。

已知限制：严重未命中时，p90 interval score 可能由越界距离主导，即使中位评分改善也近乎持平，因此不能把它当作独立的校准证据。当前绝对评分普遍很高，只能作同面板相对比较，不能引用为置信水平或准确率。`alpha=0.1 / 0.5` 的敏感性尚未分析，留到新的独立面板与验收规则一起预声明；是否成为发布策略也必须在那个面板上验收。

### 调试集上的现行发布路径结果（对可实现现金）

| 指标 | 官方增速规则 | 同基数零增长对照 |
| --- | ---: | ---: |
| 中位 SMAPE | 51.8355% | 36.4910% |
| nearest-rank p90 SMAPE | 69.0108% | 84.4364% |
| 区间覆盖率 | 40%（5 家中 2 家） | — |
| 拒绝出值率 | 0%（0/5 eligible） | — |

同基数逐家比较的 SMAPE 差值（官方减零增长）：中位 -6.713 个百分点，p90 +15.3445 个百分点；官方较好 3 家、较差 1 家、持平 1 家。官方规则在这五家里没有稳定胜过简单基准，尤其不能把中位数优势解释成通用精度。五家全部来自同一入场年份、同一现金确认回退路径，不能据此断言全市场平均误差是 51.84%。

**40% 覆盖率是这五次事后实现值落入假设情景包络的频率，不是 40% 置信水平，也不是统计置信区间。** 拒绝率分母也不能掩盖缺失数据：本集五家都可评分，业主盈利五家全部因缺事后结果而 blocked，无法计算误差或覆盖率。

完整因子中位数（对可实现现金）：

| 基数 | 零增长 | 五年窗 | 十年窗 | 慢窗 |
| --- | ---: | ---: | ---: | ---: |
| 盈利 | 36.4910% | 51.8355% | 35.9117% | 51.8355% |
| 现金 | 43.9535% | 43.4394% | 27.0336% | 43.4394% |
| 中点（因子） | 40.3331% | 55.5436% | 26.0406% | 55.5436% |
| 官方选定 | 36.4910% | 51.8355% | 35.9117% | 51.8355% |

英特尔仍能说明「不要混基数」：当前官方盈利基数 1.4、现金基数 1.4284，二者只差 2.03%，官方选定为盈利侧 1.4，不是旧口径的中点 1.1392。差异必须按同一家公司、同一基数和同一事后目标比较。

## 退役口径：不要与现行主表混读

- `scripts/research/forecast-validation-research-2006.json` 是 2026-11-22 在研究分支口径下记录的历史跑数：朴素十年 CAGR、5/10/1 混合增速、写死的 11% 折现、不含终值。样本 4 家（通用电气、UPS、英特尔、IBM）。中位误差：零增长 14.83%，折半混合 26.02%，混合 29.995%，历史外推 37.52%。这不是官方 v3 结果。当时的 11% 恰好等于 `ceil(4.73) + 6`，但历史模式必须保持写死的 11%，以免被后来的官方口径改动带偏。
- `scripts/research/forecast-validation-official-legacy-gordon-2006.json` 冻结了旧官方文件：显式期用恒定增速，再一次性加上戈登终值，并且主表把五年盈利中位数 + 慢窗（76.69%）和三年现金中位数 + 零增长（43.97%）放在一起。那不是增速比较。新官方结果里的 `legacyConstantGordon` 仍可复现该拆分：固定五年盈利中位数时，长窗 57.38%、慢窗 76.69%；按当前基数选择与现金中点做该旧评分的静态近似时，长窗 55.45%、慢窗 51.64%、同基数零增长 43.97%。结论会随基数定义翻转。更早官方列含终值、对照列尚未对齐时约 71.68%，或不含终值时约 49.75%，都不要再当作现行口径。

## 扩大样本：当前 blocked

扩大结果必须单独标注，不能把调试样本的输赢写成通用验收。诚实的扩大需要：入场日就固定的样本宇宙（不是今天的存活者回填）、只用当时已披露字段做预测（申报日与期间截止日过滤，禁止前视）、以及随后十年的现金和盈利结果。

本仓库目前没有真实扩大面板：`forecast-validation-panels/` 已提交 JSON 为 0 个，没有带日期的 SEC as-of 事实缓存，也没有 2006 调试集以外同时含入场后现金与盈利的 walk-forward 面板。因此扩大状态必须是 `blocked`，组合、跨年份和分行业结果保持空值，不能以合成数据替代真实历史验收。2006 调试集本身也缺入场后每股收益，业主盈利还不能在该集上计分。

### 冻结扩展面板契约

每个真实 JSON 面板必须包含：

- `asOf`、`yieldPct`、`universeFrozenAt`、`universeRule`，以及由 `panelUniverseHash()` 对排序后的 ticker/CIK/industry 成员清单计算的 `universeHash`。
- `companies[]` 的公司身份、行业、带日期的 `epsSeries`、`baseYears`、可选 `revenueChecks`，以及 `observations` / `cashObservations` 和 `epsObservations`。
- 每条事实的 `fy`、`periodEnd`、`availableAt`、`source`；现金行还需有限 `ocf`、`capex` 和正 `shares`，盈利行需有限 `val`（入场）或 `eps`（结果）。null、undefined 和空串不是零，必须拒绝。
- 现金与盈利结果各恰好十个财年，并严格对应最新可见入场 EPS 财年的 FY+1…FY+10。

`npm run research:forecast` 会拒绝缺日期、冻结日过期、成员哈希不符和错误结果年份的面板，并把期间截止日或披露日晚于 asOf 的事实从入场输入中过滤。汇总同时报告 eligible、refused、entry/outcome blocked、scored；分组按 `entryYear` 与 `industry` 输出。中位误差、nearest-rank p90、区间覆盖率、两种拒绝率分母和同基数零增长比较均只对有真实结果的行计算。

当前扩展评分入口仍固定 NYSE/USD 每股口径；**不能宣称真实 A/H walk-forward 已受支持**。要纳入 A/H，必须先补上市地、申报币种、报价币种和每股汇率的显式契约，再用真实冻结面板验证，而不是把本地币数字直接标成美元。

## 不会改什么

本工具不改 `POLICY_V1`、政策哈希、`calGr2fv`，也不重算或覆盖 `public/data/intrinsic/v3.json`。门禁只检查重算结果与已提交文件一致，不要求某种增速规则击败零增长基准，也不为贴近市价或调试集输赢调整折现或终值。
