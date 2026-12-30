# BoboSquish｜Crunchy Squishy 美国英语 SEO 执行方案

2026-12-25 · [线上首页](https://squishy.appbobo.com/) · 美国 / 英语 · 首轮 90 天

**第一目标：让在 Google 搜索捏捏游戏的美国用户进入首页，实际捏碎或挤压一次。** 用自然搜索带来的有效试玩会话数判断投入价值，搜索展示、排名和点击用来解释变化。付费转化单独跟踪。

**本轮决策：沿用新品牌和现有标题，先优化首页，不急着建 `/crunchy-squishy/`。** 现在首页已经明确承接 Crunchy Squishy ASMR，再做同名专题容易重复。把新增内容留给“怎么玩”和“模拟器能做什么”。只有确认搜索意图与首页不同，才开发第二个入口。

## 1. 改名后的线上基线

12 月 25 日以英语请求公开首页，检查 HTTP 响应和初始 HTML。以下不是 Google 已收录或美国用户实际看到搜索结果的证明；尚未接入站长后台、实测美国排名或验证购买回传。

| 线上实测 | 执行决定 |
|---|---|
| 首页 HTTP 200，`lang="en"`，未见 robots noindex 或 X-Robots-Tag 限制 | 保持地址不变。用 GSC 检查渲染、收录及 Google 选择的规范网址 |
| Title：**Crunchy Squishy ASMR Game – Play Online \| BoboSquish** | 已覆盖特色、品类、在线体验与品牌，先保留作为基线 |
| Description：Play Crunchy Squishy ASMR online. Crack crispy shells, squeeze gooey centers and enjoy satisfying virtual squishies. No download needed. | 内容具体，无需为重复关键词而重写 |
| `og:site_name` 为 **BoboSquish**；首页主标题 **Crunchy Squishy**；另有玩具标题 **Digital Squishies**，两者都是 H1 | 站点品牌用 BoboSquish，游戏名用 Crunchy Squishy。玩具名按界面层级改为次标题，不必为 SEO 改游戏名称。两个 H1 本身不是处罚依据 |
| 已有 Crunchy、Ball-Skin、Fizzy 等分类及 DIY Wax Studio；初始 HTML 未发现常规 `<a href>` 导航 | 以已有玩法写说明。按钮继续负责游戏操作，跨页面导航使用可抓取链接 |
| 已有 OG 和 Twitter 标题、描述；未检出分享图、`og:url`、canonical 或 JSON-LD | 优先补规范网址；分享图和站点名称标记放在第二批 |
| [robots.txt](https://squishy.appbobo.com/robots.txt) 和 [sitemap.xml](https://squishy.appbobo.com/sitemap.xml) 均返回 404 | 这不等于禁止收录。单页站可先提交首页，再补两项，方便后续扩展 |

改名同步检查：浏览器标题、分享预览、游戏入口、YouTube 频道简介与广告文案是否清楚表达“BoboSquish 的 Crunchy Squishy 游戏”。不要全局替换 `Crispy`：玩具名和描述质感的普通形容词可以保留。广告审核期间不改目标 URL、跳转、价格或支付路径，不向爬虫展示另一版本。

## 2. 六份美国关键词数据如何转化为页面决策

数据源：用户提供的 Google Ads Keyword Planner 六份导出，地区与语言由用户确认。统计期 2025-12-01 至 2026-11-30。按导出时间排列：16:23:52（74）、16:25:06（7）、16:26:02（164）、16:32:54（358）、16:33:19（908）、16:33:42（56）。共 1,567 行，按关键词文本去重后 1,476 条。

| 关键词 | 月均搜索导出值 | 近三个月 / 同比 | 用途 |
|---|---:|---|---|
| squishy game | 5,000 | 0% / +900% | 首页第一目标，用户明确找游戏 |
| squishy game online | 500 | 0% / +900% | 玩法说明第一句，强调直接玩 |
| squishy simulator | 500 | 0% / +900% | 说明挤压、剥壳与手感反馈 |
| crunchy squishy | 50,000 | 0% / +99,900% | 已由游戏名覆盖；分开观察购物、视频和游戏意图 |
| squishy asmr | 5,000 | 0% / +900% | 游戏声音与演示内容 |
| crunchy squishy asmr | 500 | 0% / +900% | 保留当前标题，承接精准特色词 |
| asmr games | 5,000 | +900% / +900% | 优先验证是否需要独立的声音玩法入口 |
| asmr games online | 500 | +900% / +900% | 同上，不按词序重复建页 |
| satisfying games | 5,000 | 0% / 0% | 自然出现在体验介绍中，不做游戏目录 |
| wax cracking | 5,000 | 0% / +900% | 用真实碎壳演示验证意图，不单独建泛词页 |
| diy squishy game | 50 | ∞ / ∞ | 有实际 DIY 玩法，先做说明，不以增长比例决定建页 |

**解读边界：**导出值高度分档，近似变体可能共享数据，不能求和估算访问量。极端增长或 ∞ 可能来自低基数；广告竞争指数不是自然排名难度。`squishy maker` 也有 50,000 档，但相关结果可能是实体制作套装；先排除明显的商店、配送、Amazon、其他品牌下载需求。尚未验证搜索结果构成，以上意图是待检验假设。

## 3. 第 1 周：先建立基线，再发布最小改动

### 3.1 站长与数据负责人：上线前

- [ ] 在 [Search Console](https://search.google.com/search-console) 添加网址前缀 `https://squishy.appbobo.com/`，验证所有权。已有覆盖子域的网域资源可直接使用，按该主机筛选。
- [ ] 检查首页 → 测试实际网址 → 查看已测试页面 HTML 和截图。核对英文标题、游戏名、说明文字、资源加载与是否出现阻塞层。另存索引状态和 Google 选定的规范网址；实时测试通过不代表已收录。
- [ ] 导出已有的美国网页搜索数据，记下改名、SEO 上线、广告启停和素材调整日期。没有历史数据就从验证日开始，不把缺失记录当作零。
- [ ] 同意统计后用 GA4 DebugView 验证从加载、首次互动到完成的事件，未同意时保持现有隐私策略。不要用真实付费订单做常规测试。

### 3.2 开发：技术配置与验收

首页 `<head>` 新增以下两项，不重复输出已有标签：

```html
<link rel="canonical" href="https://squishy.appbobo.com/">
<meta property="og:url" content="https://squishy.appbobo.com/">
```

让带 `utm_*`、`gclid` 等跟踪参数、内容相同的首页也声明上述地址。**不强制跳转去参**，避免破坏广告归因。以后内容独立的页面使用自己的绝对规范网址。规范网址是信号，最终以 GSC 为准。[Google 规范网址指南](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)

根路径 `robots.txt` 建议起点（先确认无需合并其他现有规则）：

```text
User-agent: *
Allow: /
Sitemap: https://squishy.appbobo.com/sitemap.xml
```

根路径 `sitemap.xml` 初版只列已上线的公开首页：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://squishy.appbobo.com/</loc></url>
</urlset>
```

- [ ] 两个文件分别返回 200 和正确文本/XML，不是游戏 HTML 兜底。不要加入支付回调、账号、试验参数、锚点或尚未上线的页面。敏感资源依靠鉴权，不能靠 robots 保护。
- [ ] 首页和带测试参数的首页各只有一个 canonical。首页、脚本、样式、玩具资源可正常访问；不存在的公开页面返回真实 404。
- [ ] GSC 提交站点地图，重新测试首页后请求编入索引。后续检查发现、抓取和编入索引三个状态，不反复提交同一页。[站点地图指南](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)

### 3.3 内容：不挤占游戏首屏的英文文案

在选玩具界面增加轻量的 **How to play** 入口。说明放在初始 HTML 的可访问区域，例如用户可展开的 `<details>`，不用进游戏、登录或执行 3D 操作才能获取文字。保留现有主标题和首屏按钮，英文与其他语言走同一套本地化逻辑。检查 JS 加载后标题未回退到旧品牌。[JavaScript SEO 指南](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)

**建议直接采用的英文初稿**（上线前逐条用手机和桌面实玩核对）：

> **How to play Crunchy Squishy**
>
> Play a 3D squishy game online with BoboSquish. Pick a toy, crack its shell, then squeeze the soft center. No app download needed.
>
> **What makes the squishy simulator sound crunchy?**
>
> Try a wax-coated squishy with the sound on. Listen for the first snap as the shell breaks, then switch to peel mode to remove it piece by piece.
>
> **Can I make my own squishy?**
>
> Open DIY Wax Studio to customize a squishy. Check the options shown in the studio before you start.

若某功能需要解锁，紧邻相关说明标出真实限制；不承诺全免费、治疗焦虑或所有玩具都能剥壳。不要为富媒体结果堆 FAQ。

## 4. 第 2–4 周：验证品牌显示、访问体验和美国搜索意图

**品牌与分享**：首页可补以下 `WebSite` 标记，让站点名称与 `og:site_name` 一致。首次到访的用户也应能在可见区域识别 BoboSquish。Google 是否采用该名称由其系统决定。[站点名称指南](https://developers.google.com/search/docs/appearance/site-names)

```html
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"WebSite","name":"BoboSquish","url":"https://squishy.appbobo.com/"}
</script>
```

用真实游戏画面做一张 1200×630 分享图，展示完整外壳、碎片与软芯。上线可访问的绝对图片地址后再补 `og:image`、`twitter:image` 与 `summary_large_image`。分享优化不计作排名收益。

**移动性能**：在 [PageSpeed Insights](https://pagespeed.web.dev/) 对首页做发布前后同条件测试。另用真实手机记录打开到首次可操作耗时，避免 SEO 图文或视频抢占游戏资源。优先延迟加载非首屏演示，不自动加载全部 3D 玩具。现场数据充足时，按移动端第 75 百分位检查 LCP ≤ 2.5 秒、INP ≤ 200 毫秒、CLS ≤ 0.1；没有现场数据时保留实验室基线。[核心网页指标](https://web.dev/articles/vitals)

**美国搜索意图抽样**：用美国位置、英语、移动端检查 `squishy game`、`squishy simulator`、`crunchy squishy`、`crunchy squishy asmr`、`asmr games online`、`wax cracking`。每词记录前 10 条自然结果的日期、网址和类型（能直接玩、应用商店、购物、视频、教程）；另记购物和视频模块，不计作自然网页名次。两周后复查。

| 观察信号 | 决定 |
|---|---|
| 购物或视频占主导，几乎没有在线体验 | 保留首页特色词，用 Shorts 展示真实操作，不追求泛词页面数量 |
| 多次出现直接可玩的游戏，GSC 也有对应查询 | 优先优化首页如何开始、可试玩内容和加载速度 |
| ASMR 查询连续两周有展示，搜索结果允许单款游戏，且能提供独立声音体验 | 试做 `/asmr-games/`；若只有重复介绍，继续保留在首页 |
| DIY 搜索以实体套装为主 | 不为 `squishy maker` 建购物式页面；等有明确线上制作需求再评估 |

## 5. 第 5–12 周：一次只验证一个新入口

若满足上表条件，第二页做成**声音试听与玩法选择页**，而不是复制首页。标题可用 `Squishy ASMR Sounds – Crack, Peel & Squeeze | BoboSquish`。用真实录音提供三种可点击试听，介绍对应玩具，让用户直接进入对应玩法。只有在深链或状态传递已经验证时才承诺一键进入。首页与专题页使用普通链接互链，专题自指 canonical 并加入站点地图。

**开发前必须处理的归因问题**：当前项目 [GA4 配置](<js/ga4.js#L27-L41>) 将 `page_location` 从 `location.origin + '/'` 构造。若新页面复用它，GA4 可能把专题访问记到首页。只允许已批准的公开路径进入统计，保留现有参数白名单和同意控制；不要上传任意查询、支付回调、账号路径或片段。专题到首页的站内链接不用 UTM，单独记录入口点击。验收时查看两页 `page_location`、着陆页和会话来源是否正确。

**首页标题实验**：若 `squishy game` 一组在相近排名、相同国家和设备下有稳定展示但点击偏低，才测试 `Squishy Game Online – Crunchy ASMR | BoboSquish`。记录 Google 实际显示的标题；不要同时更改主文案。对比改动前后各 28 个完整日，若有效试玩没有改善，恢复原标题或延长观察。小样本不宣布胜负。

## 6. 如何验证有没有带来真正的玩家

### 6.1 GSC：看用户为什么来

效果 → 搜索结果 → 网页 → 美国；按查询、网页和设备拆开。先做以下互斥标签，导出后从上到下首次匹配即归类：

| 分组 | 正则示例 | 解读 |
|---|---|---|
| 明确品牌 | `(?i)(bobo[ -]?squish|appbobo)` | 可能含广告带来的品牌回搜 |
| 旧名或新游戏名混合意图 | `(?i)(crispy[ -]?squishy|crunchy[ -]?squishy)` | 新游戏名也是品类词，单列，不能全部算品牌或非品牌增量 |
| 明确游戏意图 | `(?i)(squishy games?|squishies games?|squishy simulator|asmr games?|satisfying games?)` | 重点看新增曝光与点击 |
| 其他 | 其余查询 | 人工复查 DIY、视频、购买及无关词 |

GSC 单独使用筛选器可能产生重叠；匿名查询也会使查询明细之和与总量不同。不要把查询词硬关联到单个 GA4 用户。

### 6.2 GA4：看用户有没有玩

流量获取或探索 → 会话来源/媒介 `google / organic` → 国家 United States → 按着陆页、设备拆分。用会话维度而非首次用户来源，单独看 YouTube 投流。现有事件定义见 [游戏埋点](<js/account.js#L1105-L1158>)、[结账埋点](<js/account.js#L357-L390>)。代码存在不代表已回传。

| 指标 | 计算口径 |
|---|---|
| **有效试玩会话（主指标）** | 触发 `first_crack` 或 `first_squeeze` 的自然搜索会话，按会话去重，同一会话两者都触发仅计一次 |
| 试玩率 | 有效试玩会话 ÷ 自然搜索会话；同时看 `game_loaded` 覆盖率，排查加载或统计缺口 |
| 完成率 | 有效试玩会话中触发 `squishy_completed` 的会话 ÷ 有效试玩会话 |
| 付费表现 | 分别看 `paywall_view`、`begin_checkout` 和已核验 `purchase` 的会话。购买需核对交易去重及服务器会话归因，未验证标“待核验” |

每周固定记录：`日期｜广告状态｜GSC 游戏意图展示/点击/CTR/排名｜GA4 自然会话｜有效试玩数/率｜完成率｜已核验订单｜发布改动`。按最近完整 28 天对比此前 28 天；首次不足 28 天仅记基线。站点采用同意后统计，GSC 点击与 GA4 会话不要求相等。[Google 联合分析指南](https://developers.google.com/search/docs/monitor-debug/google-analytics-search-console)

### 6.3 复盘节点与下一步

| 时间 | 验收与处理 |
|---|---|
| 第 7 天 | 首页可抓取、英文说明可见、规范地址正确、地图已提交；未收录时看 GSC 具体原因，不把提交视作成功收录 |
| 第 28 天 | 有收录无展示：复查搜索意图和渲染。已有展示无点击：先分排名和设备，再看标题。已有点击无试玩：先排查同意、事件和加载 |
| 第 56 天 | 看游戏意图点击与有效试玩是否同时改善。只有品牌回搜增长时，结合广告时间线，不归功于 SEO 改动 |
| 第 90 天 | 决定保留首页、扩大声音专题或暂停扩页。若两个页面在同类查询交替出现且合计有效试玩不增，先明确分工，内容重复才考虑合并 |

**完成标准：**能够回答“哪些美国查询带来点击、哪个入口带来真实试玩、哪些变化可能来自广告”。这比以泛词搜索量推算收入，或一次上线多个相似页面，更适合当前阶段。
