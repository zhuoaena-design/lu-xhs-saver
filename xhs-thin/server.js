// LU小红书保存助手 · 服务器 v4（零依赖 Node.js）
// v4126-thin1（2026-12-18 Jn 定：同仓库分文件夹）：本文件只进仓库 xhs-thin/ 文件夹、只跑瘦版服务
//    lu-xhs-thin，仓库根目录旧版 server.js（v4125，服务 lu-xhs-saver）一字不动、继续兜底。
//    瘦版与旧线共用同一套 Redis 卡密数据（key lu-xhs-saver:data 不变，瘦版认旧卡、一卡一设备对得上）；
//    购买/取卡/后台只走旧线：瘦版 /buy /claim /admin 跳回旧域名，对应 API 关闭，防两个后台发卡搞混。
//    瘦版自己生成的链接（签名更新链接）按请求域名生成，天然走瘦版域名；媒体地址不变。
// v4124 改动（2026-12-18 Jn 决定红书助手加「保存封面」；在未部署的 v4123 基础上叠加，部署一次到位）：
//    parse / live-sound 响应纯附加封面字段 coverUrl/coverW/coverH/coverFilename，指令菜单加一项即可消费。
//    封面选取：优先 media 里 role='cover' 的 spectrum 封面（视频笔记），没有则取第一张 type='image'
//    （图文/实况笔记首图即封面，规格书 §3.3）；地址均为既有 ci.xiaohongshu.com 原文件地址，不新增
//    任何上游/付费调用。字段在响应组装时现算（不入缓存），旧缓存结果也自动带封面字段，缓存键不升版。
//    media/groups/text/stats/meta/comments 等旧字段逐字不变，已验收的单图/作品数据/实况线路不动。
//    coverFilename 按 LU保存助手 luFileName 同规则：LU小红书-<标题>@Yelan516_-<yyyyMMdd-HHmmss>（无扩展名、无「封面」后缀，与 LU 一致）。
// v4.10.16 改动（2026-12-12 Jn 决定：取消更新口令，改服务器签发更新链接）：/api/check 与解析 426 的
//    updateUrl 改为本站签名链接 /update?t=<token>（HMAC-SHA256，绑定卡号+设备+latestVer，30 分钟有效），
//    不再下发 updateCode、不再读更新中心 Redis 口令；后台填的 iCloud 更新链接只在验签通过的 /update 页
//    以安装按钮出现，链接过期/无效只显示过期提示。旧版指令弹窗与打开 updateUrl 的行为不变，直接受益。
// v4.10.15 改动（2026-12-12 Jn 决定：更新弹窗只告知版本几→版本几+更新教程，updateNote 转内部备注不下发买家）
// v4.10.14 改动（Jn 2026-12-12 定：实况原声按需付费）：解析不再预买实况有声升级——页面完整但实况无声时
//    直接交付无声版并回 liveSoundPending:true，零付费调用；买家选实况照片/一键全存时指令才调
//    POST /api/live-sound 拿有声配对（缓存有声版免费、预算封顶 ¥1.5/月不变、预算拦住照常交付无声版 ok:'true'）。
//    media/groups 的 live_video/live 配对新增 audio 标记；升级成功回写缓存，后续买家免费。
// v4.10.13 改动（Jn 2026-12-12 定：一卡一台设备）：卡密与设备绑定以服务器为准，卡密存 LU Moment App 钥匙串，
//    退役 iCloud 云盘许可文件（LU-XHS-license.txt）；activate 绑定客户端上报的稳定 deviceId，check/parse 必须
//    带同一 deviceId（缺失或不一致一律拒绝，文案统一「这张卡已绑定其他设备，换设备请联系客服」）；
//    取消 24 小时设备码轮换与旧码宽限（App 内 deviceId 稳定，不再需要回写许可文件）；换设备由客服后台解绑后
//    在新设备重新激活，到期日不变。后台卡列表新增绑定设备列（脱敏显示）。
// v4.10.12 改动：取卡页/隐私页/后台页眉对齐统一展示风格（眉题+大标题+瓷砖步骤），逻辑不变。
// v4.10.11 改动：购买页对齐全产品统一展示风格（眉题+大标题+功能瓷砖墙+4K 金徽章），订单逻辑不变。
// v4.10.10 改动：App 门禁验签（LU Moment「LU 校验」动作 HMAC 签名，密钥在 App 二进制 + 服务器环境变量 APP_GATE_SECRET，两边一致）。后台 appGate 开关默认关；开启后解析必须带有效 appSig（卡号|设备号|链接|时间戳，10 分钟有效），扒走指令文件也调不通。App 上架、指令插入校验动作后再开启。
// v4.10.9 改动（2026-12-11 真机视频保存失败「帧框加载已中断」）：①媒体链接 http→https 改写（转码视频流上游给 http，快捷指令下载 http 易中断，实测同地址 https 可用）；②短链解析时页面路线已拿到完整新鲜结果就不再回头吃缓存（旧缓存里的视频 CDN 地址会过期 404，新鲜页面结果被缓存挡掉是真机失败根源之一）；③缓存有效期 7 天→12 小时，视频/实况流地址过期快。
// v4.10.8 改动：后台「今日热门帖子」加原帖链接（Jn 2026-12-11 要求后台可点开查看）——记账时存下提交的链接，仪表盘返回 url，后台标题可点 + 「查看原帖」列；旧记录无链接时按 noteId 拼 explore 链接兜底。失败记录同步带链接列。
// v4.10.7 改动：TikHub share_text 优先传完整分享文本（含口令/标题）而非裸链接——实测刚复制的新 xhslink 短链裸链接传 TikHub 返回 HTTP 400、页面路线被跳回首页，两条路都解析不了新链；完整分享文本待部署后用新链实测。parse 接口 body.text/body.url 原文透传到 parseNote；诊断口支持 rawText 原文透传。
// v4.10.6 改动：①activate/check/parse 三个指令消费的接口 ok 改为字符串 'true'/'false'——快捷指令把布尔 false 转文字不是 'false'（中文系统），失败闸门永远不触发、静默进空菜单（2026-12-11 真机实证）；改字符串后现有指令闸门直接生效、无需重签。②备注含 TEST 的测试卡免付费预算拦截（仍记账），避免测试烧完额度后兜底被关。③诊断口返回卡预算状态与 budgetBlocked，区分预算拦截与 TikHub 本身失败。背景：刚复制的新 xhslink 短链网页解析被跳回首页（新链为 App 深链、网页端暂不解析），免费页面路线对新链必失败，TikHub 兜底是实际主路径，成本模型待 Jn 定。
// v4.10.5 改动：隐私页借鉴 AIO Downloader 隐私页的完整性结构补四处（事实均为本产品真实行为）：①网络地址短暂处理（安全/防滥用）与内容链接不长期保存；②用户查询/删除数据的权利；③新增「安全」一节；④未成年人/联系我们/变更顺延编号。仍保持 v4.10.3 的压缩风格，不写实现细节。
// v4.10.4 改动：合并去重修复——页面/TikHub 两条路线的 fileId 形态不一致（前缀差异）导致有声升级合并时同一张图重复交付（实测 14 图变 28 图、9 对变 18 对）；去重键改为取 fileId 最后一段；缓存命名空间 v2→v3，作废已被双份结果污染的缓存条目。
// v4.10.3 改动：隐私政策页压缩版（Jn 2026-12-10：不想让同行从政策页看懂做法照抄）——一、二两节合并为一段「数据说明」，只保留苹果强制披露的数据类别（卡号/设备标识/内容链接）与用途，删去 IG 登录会话、服务器换链等全部实现细节；其余各节保留。含 v4.10.2 的全部复核结论。
// v4.10.2 改动：隐私政策页全页复核重写（Jn 2026-12-10 要求：不止圈注两处、表达要严谨）——按 App 代码实测行为逐条核对：实况生成全程本机处理不联网；App 真正发送的只有 IG 高清流程里的卡号与帖子音视频地址（发往服务器换合并下载链接），设备标识是配套快捷指令发送的、文中已分清主体；删去无实现承诺的“App 内提示告知”、SDK/Bundle ID 等内部术语与“我们的服务器”类对内口径。含 v4.10.1 的两处修改。
// v4.10.1 改动：隐私政策页两处措辞改面向用户表述（Jn 2026-12-10 圈注）：删去内部防共享说明（原“防止卡号被转卖共享”）与对内口径的“不上传到我们的服务器”，事实不变、只换说法。
// v4.10 改动：①TikHub/App 通道实况流提取修复——流不在条目 stream 字段里，而是藏在 live_photo 子结构中（v4.9 诊断实证：流描述 livephoto_r256_1080p_66_ios），normImage 新增深搜兜底；②实况有声升级——页面路线实况流为无声变体（音频字段全 0），App 通道流自带音频轨（实测 audioBitrate≈60kbps），页面完整但实况无声时多调一次 TikHub 拿有声配对，合并规则改为有声胜无声，预算拦住则照常交付无声版；③新增 GET /privacy 隐私政策页（LU Moment 提审用，内容与代码实际行为一致）；④诊断口增加 livePhotoSample（首个实况条目的 live_photo 原文样本）。
// v4.9 改动：①新增 POST /api/diag/live 诊断口（凭有效卡调 TikHub App 通道，返回实况流结构与全响应音频字段深搜结果，排查实况声音/配对丢失）；②缓存实况完整性自愈：有实况静图却无动态配对的残缺结果不再入缓存、读到即作废重算（v4.8 只验空、验不出这种残缺）。
// v4 = v2 双通道解析（与 server-v2.js 逐字保留）+ 镜像 LU 的卡密系统（独立存储，见下方「卡密系统」段）。
// 只做小红书：POST /api/parse {url} -> {ok, platform:'xiaohongshu', media, text, stats}
// v2 改动（针对 v1 线上实测的三个问题）：
//  1) 图片一律交付作者原文件 https://ci.xiaohongshu.com/<fileId>。
//     TikHub 返回的是带 imageView2 的 1440 宽 q45 压缩衍生图，v1 在没有 fileId 字段时直接透传了 —— v2 改为
//     从任何来源的条目里抽 fileId（字段优先，否则解析 URL 路径）再拼原图地址，绝不交付 imageView2 衍生图。
//     例外：spectrum 封面交付 https://ci.xiaohongshu.com/spectrum/<fileId> 并标 role:'cover'。
//  2) 视频笔记 v1 只回了封面 —— v2 的 TikHub 视频分支先查图文详情里是否自带 video_info_v2，
//     没有再调视频详情接口，且全程打日志，不再静默失败。
//  3) 实况图 v1 走 TikHub 拿不到动态流 —— v2 改为双路线合并：页面路线 + TikHub 路线都跑，
//     图片按 fileId 取并集（页面路线的实况配对保留），视频取两条路线里画质最高的一档。
// v4.4 改动：①解析缓存（按 noteId 存 Redis 独立 key 'lu-xhs-saver:cache:<id>'，无 Redis 时内存兜底；
//    永久保存但 7 天自动刷新——命中时跳过 TikHub 付费调用，页面免费抓取仍会发生（短链需它换 noteId）；
//    XHS_CACHE_OFF=1 可关）；②评论抽取（页面路线从 __INITIAL_STATE__ 里按形状找评论数组，含楼中楼，
//    按点赞降序取前 20，评论图一律 originUrl 原图）；③笔记元数据 meta（发布时间/点赞/收藏/评论/分享数，
//    双路线 tolerant 抽取，合并时 TikHub 非空优先）。
// v4.8 改动：①购买页 /buy（其他平台上架用，与 LU 同款流程）：买家填联系方式下单得系统订单号 →
//    订单页显示微信/支付宝收款码（后台「💰 购买设置」上传，PayPal 链接可选）→ 买家付款点
//    「我已付款」→ Server酱推送 Jn → 后台「🛍️ 购买订单」一键发卡 → 卡出现在买家订单页。
//    与 /claim 分工：小红书店内订单走 claim（平台订单号），其他平台走 buy（系统订单号）。
//    ②解析缓存修复（2026-12-09 手机验收事故）：cacheGet 旧版只验时间不验内容，一份空结果
//    被缓存后 7 天内同笔记解析全回空成功——改：读缓存验内容（media 非空且文案有标题或正文），
//    缓存 key 换 v2 命名空间一次性作废旧缓存；findNote 收紧（空壳页不再当成功）；
//    parseViaPage 全空时抛错；handler 层再加一道空结果断言（落失败列表，不再静默空成功）；
//    tikhub 预算默认值 0 → 1.5（配置缺失时不至于静默关停全部付费兜底）。
// v4.7.1 改动：后台时间显示统一转北京时间——createdAt/activatedAt/expiresAt 存的是 UTC ISO，
//    旧渲染直接切片显示导致后台时间比实际慢 8 小时（Jn 指出）；新增 fmtT() 展示层 +8h 转换。
// v4.7 改动：小红书取卡系统（核对后发卡，Jn 定稿、与 LU 同款）：固定发货链接指向 /claim，
//    买家提交订单号+联系方式生成待核对申请（可选 Server酱推送，env XHS_PUSH_KEY）；Jn 在千帆
//    核对已付款后于后台「🎫 小红书取卡」一键发卡——卡在这一刻才现生成并绑定订单号，无预生成
//    卡池；一单一卡、重复提交不新建、错联系方式只给笼统报错、提交/查询限流。买家文案按话术
//    纪律：只说系统核对/系统自动发卡、等待 5 分钟内、久等归因系统繁忙/高峰期。claims 存主数据
//    文档（Redis 持久化已于 v4.6.1 修复并实测存活后才上线本功能）。
// v4.6.1 热修：Redis 令牌环境变量名拼写修复——旧代码把 TOKEN 拆成 'TO','KEN' 再 join('_')，
//    拼出的名字多个下划线（…_TO_KEN），永远读不到 Render 里的 UPSTASH_REDIS_REST_TOKEN，
//    导致 USE_REDIS 恒假、store 恒 file、卡数据每次重启清零（Jn 的环境变量一直是对的，是代码的错）。
// v4.6 改动（成本保命版，Jn 定 ¥25.9 不变）：①页面优先——免费页面路线结果完整就直接交付，
//    TikHub 只在页面失败/不完整时兜底（原图/原画/实况/评论全出自页面数据，画质口径不变）；
//    ②每卡每月付费预算（appConfig.paidBudgetRmb，默认 ¥1.5，按钱封顶，TikHub 涨价也击穿不了；
//    年付费成本 ≤ ¥18 < 售价 ¥25.9）；③每卡每日总解析上限（appConfig.dailyCap，默认 200，
//    防搬运与服务器 IP 被封；触发时的话术只讲平台风控/使用频繁/IP 环境，不提我们的上限——Jn 定。
//    兜底超限时页面结果照常交付，页面也失败才报错（不向买家提预算）；
//    ④买家文案净化（Jn 通用话术纪律，与 LU ytfix21 同款）：解析失败只回净化文案，
//    上游原始报错只进后台失败列表；通道名/成本/服务器位置等内部细节绝不出现在买家可见处。
// v4.5 改动：经营记账 + 看板后台。①每次解析记一笔账（实际 TikHub 调用数×单价、耗时、成败、
// 命中缓存、热门帖子），按天聚合存 data.usage（保留 35 天）+ data.totals 累计；激活/发卡也入账，
// 营收估算 = 新激活 × appConfig.priceRmb（默认 25.9，后台可改）。②TikHub 余额走官方
// get_user_info（服务器缓存 15 分钟，美元按 USD_CNY 折人民币）。③/admin 换成 LU 同款工作台
// 看板：KPI 卡片 + 可折叠分区 + 30 秒自动刷新；新增 GET /api/admin/stats 聚合接口。
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');
// v4126-thin4（2026-12-19 Jn 定：服务器转 PNG、大图保持原图）：小图计划地址改写为
// 本站签名代理 /api/img-png，代理端 ffmpeg 转 PNG 下发；大图（>600 万像素）保持
// 图床原地址直存。ffmpeg 二进制启动时实测候选（FFMPEG_PATH → @ffmpeg-installer →
// 系统 PATH），一个都跑不起来时 FFMPEG_BIN=''，代理降级下发原字节，保存不失败。
let FFMPEG_BIN = '';
(function resolveFfmpeg() {
  let installerPath = '';
  try { installerPath = require('@ffmpeg-installer/ffmpeg').path || ''; } catch { installerPath = ''; }
  if (installerPath) { try { if (fs.existsSync(installerPath)) fs.chmodSync(installerPath, 0o755); } catch {} }
  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(['FFMPEG_PATH', process.env.FFMPEG_PATH]);
  if (installerPath) candidates.push(['@ffmpeg-installer', installerPath]);
  candidates.push(['system PATH', 'ffmpeg']);
  for (const [label, bin] of candidates) {
    try {
      execFileSync(bin, ['-version'], { timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] });
      FFMPEG_BIN = bin;
      console.log('[ffmpeg] resolved via ' + label);
      return;
    } catch {}
  }
  console.log('[ffmpeg] NO usable ffmpeg — img-png falls back to original bytes');
})();

const PORT = process.env.PORT || 10000;
const TIKHUB_KEY = process.env.TIKHUB_KEY || '';
const TIKHUB_BASE = process.env.TIKHUB_BASE || 'https://api.tikhub.io';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15';
const XHS_HOSTS = /(xiaohongshu\.com|xhslink\.com|xhslink\.cn|rednote\.com)/i;
const CI_BASE = 'https://ci.xiaohongshu.com/';
// ================= 卡密系统（镜像 LU mediasaver，存储完全独立） =================
// 存储机制与 LU 相同：优先 Upstash Redis REST（整份数据一个 key），没配则落本地 data.json。
// 与 LU 的隔离：Redis 数据 key 用 'lu-xhs-saver:data'（LU 是 'mediasaver:data'），即使共用同一个
// Upstash 库，两套卡也存在不同文档里、互不可见；环境变量优先读 XHS_ 前缀版（可指向独立的
// Upstash 库做到物理隔离），未配 XHS_ 版时才回落到与 LU 同名的变量（值可与 LU 相同，靠 key 隔离）。
const REDIS_URL = process.env.XHS_UPSTASH_REDIS_REST_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const REDIS_TOKEN = process.env[['XHS_UPSTASH_REDIS_REST_TO','KEN'].join('')] || process.env[['UPSTASH_REDIS_REST_TO','KEN'].join('')] || '';
const USE_REDIS = !!(REDIS_URL && REDIS_TOKEN);
const REDIS_DATA_KEY = 'lu-xhs-saver:data';
const DATA_FILE = process.env.XHS_DATA_FILE || path.join(__dirname, 'data.json');
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const FREE_TEST = process.env.XHS_FREE_TEST === '1';
// 瘦版分线：购买/取卡/后台的正式入口在旧线服务，瘦版页面入口跳回这里（公开域名，非机密）。
const OLD_ORIGIN = 'https://lu-xhs-saver.onrender.com';
let lastDataLoadAt = 0; // 共用数据文档最近一次从 Redis 读入的时间（瘦版与旧线双写防回滚）
let redisReady = false;
let data = { cards: [] };
let updateSecretDirty = false; // normalizeData 新生成/迁移了更新签名密钥时置位，initData 落盘一次保证重启后 token 仍可验

async function redisCmd(cmd) {
  const r = await fetch(REDIS_URL, { method: 'POST', headers: { 'Authorization': 'Bearer ' + REDIS_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d || d.error) throw new Error('redis HTTP ' + r.status + (d && d.error ? ' ' + d.error : ''));
  return d.result;
}
function loadDataFile() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
  catch { return { cards: [] }; }
}
async function initData() {
  if (USE_REDIS) {
    try {
      const raw = await redisCmd(['GET', REDIS_DATA_KEY]);
      if (raw) { const p = JSON.parse(raw); if (p && Array.isArray(p.cards)) data = p; }
      normalizeData();
      redisReady = true;
      lastDataLoadAt = Date.now();
      if (updateSecretDirty) saveData(data);
      console.log('[data] redis loaded, cards=' + data.cards.length);
      return;
    } catch (e) { console.log('[data] redis load FAIL, fallback to file:', e.message); }
  }
  data = loadDataFile();
  normalizeData();
  if (updateSecretDirty) saveData(data);
  console.log('[data] file loaded, cards=' + (data.cards || []).length);
}
// 瘦版与旧线共用同一份 Redis 数据文档且整份读写：处理请求前若距上次读入超过 10 秒就重读，
// 旧线刚发的卡/改的设置能被瘦版看见，瘦版保存也不会把旧线的新改动整份滚回去。
async function refreshDataIfStale() {
  if (!USE_REDIS || !redisReady) return;
  if (Date.now() - lastDataLoadAt < 10000) return;
  try {
    const raw = await redisCmd(['GET', REDIS_DATA_KEY]);
    if (raw) { const p = JSON.parse(raw); if (p && Array.isArray(p.cards)) { data = p; normalizeData(); } }
    lastDataLoadAt = Date.now();
  } catch {}
}
function saveData(d) {
  if (USE_REDIS && redisReady) {
    redisCmd(['SET', REDIS_DATA_KEY, JSON.stringify(d)]).catch(e => console.log('[data] redis save FAIL', e.message));
    return;
  }
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(d, null, 2)); } catch {}
}
function normalizeData() {
  if (!data || typeof data !== 'object') data = { cards: [] };
  if (!Array.isArray(data.cards)) data.cards = [];
  if (!data.appConfig || typeof data.appConfig !== 'object') data.appConfig = { latestVer: 0, updateNote: '', updateUrl: '' };
  if (data.appConfig.priceRmb === undefined) data.appConfig.priceRmb = 25.9;
  if (data.appConfig.paidBudgetRmb === undefined) data.appConfig.paidBudgetRmb = 1.5;
  if (data.appConfig.dailyCap === undefined) data.appConfig.dailyCap = 200;
  if (data.appConfig.shortcutUrl === undefined) data.appConfig.shortcutUrl = '';
  if (data.appConfig.appGate === undefined) data.appConfig.appGate = false;
  if (!Array.isArray(data.claims)) data.claims = [];
  if (!Array.isArray(data.orders)) data.orders = [];
  if (!data.buyConfig || typeof data.buyConfig !== 'object') data.buyConfig = { wechatQr: '', alipayQr: '', paypalLink: '' };
  if (!data.usage || typeof data.usage !== 'object') data.usage = {};
  if (!data.totals || typeof data.totals !== 'object') data.totals = { parses: 0, success: 0, fail: 0, cost: 0, cacheHits: 0, cacheSaved: 0, activations: 0, revenue: 0, generated: 0, cacheEntries: 0, msTotal: 0 };
  // 更新链接签名密钥：优先环境变量 UPDATE_TOKEN_SECRET，否则用持久化的 data.updateTokenSecret；
  // 首次升级时从旧更新口令密钥 updateCodeSecret 迁移（值不变，旧字段保留作回滚兼容，不再使用）。
  if (typeof data.updateTokenSecret !== 'string' || !data.updateTokenSecret) {
    data.updateTokenSecret = (typeof data.updateCodeSecret === 'string' && data.updateCodeSecret)
      ? data.updateCodeSecret : crypto.randomBytes(32).toString('hex');
    updateSecretDirty = true;
  }
  for (const c of data.cards) {
    if (c.prevDeviceId === undefined) c.prevDeviceId = null;
    if (typeof c.deviceRotatedAt !== 'number' || !Number.isFinite(c.deviceRotatedAt)) c.deviceRotatedAt = c.activatedAt ? (Date.parse(c.activatedAt) || 0) : 0;
    if (typeof c.shareSuspect !== 'boolean') c.shareSuspect = false;
    if (c.lastCurrentIp === undefined) c.lastCurrentIp = null;
    if (typeof c.useCount !== 'number') c.useCount = 0;
    if (typeof c.costTotal !== 'number') c.costTotal = 0;
    if (!c.status) c.status = 'active';
  }
}

const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
// 卡号格式与 LU 同构（3 段 4 位 hex），前缀换 XHS- 与 LU 的 MS- 卡视觉/系统双隔离
const genKey = () => {
  const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `XHS-${seg()}-${seg()}-${seg()}`;
};
// 设备码由 App 生成并存钥匙串（稳定不变），激活时上报绑定；客户端未上报时服务器生成并回传，App 存下后每次带回
const genDeviceId = () => 'dev-' + crypto.randomUUID();
const daysLeftOf = c => c.expiresAt ? Math.max(0, Math.ceil((new Date(c.expiresAt) - Date.now()) / 86400000)) : null;
function findCard(key) { return data.cards.find(c => c.key === String(key || '').trim().toUpperCase()); }
function clientIpOf(req) {
  try {
    const xff = req && req.headers ? req.headers['x-forwarded-for'] : '';
    let ip = xff ? String(xff).split(',')[0].trim() : '';
    if (!ip && req && req.socket) ip = req.socket.remoteAddress || '';
    return String(ip || '').replace(/^::ffff:/, '').slice(0, 64);
  } catch { return ''; }
}
function touchCardMeta(card, meta) {
  try {
    if (!card || !meta) return;
    if (meta.ip) { card.lastIp = meta.ip; card.lastIpAt = new Date().toISOString(); }
    if (meta.model) card.lastModel = String(meta.model).slice(0, 60);
    if (meta.os) card.lastOs = String(meta.os).slice(0, 40);
  } catch {}
}
const DEVICE_ERR = '这张卡已绑定其他设备，换设备请联系客服';
// 一卡一台设备（v4.10.13）：卡已绑定时，请求必须带同一 deviceId，缺失/不一致一律拒绝。
// 未激活或已解绑（deviceId 为空）的卡不在这里拦，由 activate 绑定、check/parse 拦未激活。
function validateCard(body, ip) {
  const card = findCard(body && body.card);
  if (!card) return { error: '卡密不存在，请检查后重试', code: 404 };
  if (card.status === 'revoked') return { error: '该卡密已被作废，请联系卖家', code: 403 };
  const out = { card };
  if (card.activatedAt && card.deviceId) {
    if (!body.deviceId || body.deviceId !== card.deviceId) {
      return { error: DEVICE_ERR, code: 403 };
    }
    out.devMatch = 'current';
    if (ip) card.lastCurrentIp = ip;
  }
  if (card.expiresAt && Date.now() > new Date(card.expiresAt).getTime())
    return { error: '年卡已到期，请联系卖家续费', code: 403, expiresAt: card.expiresAt, daysLeft: 0 };
  return out;
}
// ---------- v4.10.16 签名更新链接（取代更新口令） ----------
// check/parse-426 下发的 updateUrl 是本站 /update?t=<token>，token = base64url(JSON) + '.' + base64url(HMAC)。
// payload {c:卡号, d:设备号, v:latestVer, exp:秒级过期时间(签发+1800s)}，签名串为 'update:' + payload。
// 后台填的 iCloud 更新链接（appConfig.updateUrl）只在 /update 验签通过后以安装按钮出现，不直接下发指令。
function updateTokenSecret() {
  return String(process.env.UPDATE_TOKEN_SECRET || data.updateTokenSecret || '');
}
function signUpdateToken(card) {
  const payload = Buffer.from(JSON.stringify({
    c: card.key,
    d: card.deviceId || '',
    v: (data.appConfig && data.appConfig.latestVer) || 0,
    exp: Math.floor(Date.now() / 1000) + 1800,
  }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', updateTokenSecret()).update('update:' + payload).digest('base64url');
  return payload + '.' + sig;
}
function requestOrigin(req) {
  const h = (req && req.headers) || {};
  let proto = String(h['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto !== 'http' && proto !== 'https') proto = (req && req.socket && req.socket.encrypted) ? 'https' : 'http';
  const host = String(h['x-forwarded-host'] || h.host || '').split(',')[0].trim().replace(/[\s/\\]/g, '');
  return host ? proto + '://' + host : '';
}
function signedUpdateUrl(req, card) {
  return requestOrigin(req) + '/update?t=' + signUpdateToken(card);
}
// 验签 + 卡状态：签名恒定时间比对、未过期、卡已激活/未作废/未到期、设备与签发时一致，任一不满足都按过期处理。
function verifyUpdateToken(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const expect = crypto.createHmac('sha256', updateTokenSecret()).update('update:' + parts[0]).digest('base64url');
    const a = Buffer.from(expect), b = Buffer.from(parts[1]);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const p = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (!p || typeof p.exp !== 'number' || p.exp <= Math.floor(Date.now() / 1000)) return null;
    const card = findCard(p.c);
    if (!card || !card.activatedAt || card.status === 'revoked') return null;
    if (card.expiresAt && Date.now() > new Date(card.expiresAt).getTime()) return null;
    if (!p.d || !card.deviceId || p.d !== card.deviceId) return null;
    return { card, payload: p };
  } catch { return null; }
}
function escHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function updatePageHtml(inner) {
  return '<!DOCTYPE html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>LU小红书保存助手 · 更新</title>'
    + '<style>body{font-family:-apple-system,\'PingFang SC\',\'Microsoft YaHei\',sans-serif;margin:0;padding:22px;color:#20222a;background:linear-gradient(135deg,#FFF6EC,#FDEFF6,#EEF6FF);min-height:100vh;line-height:1.75;box-sizing:border-box}'
    + '.wrap{max-width:560px;margin:0 auto}.card{background:rgba(255,255,255,.85);border:1px solid #f3e4d3;border-radius:20px;padding:26px;margin:14px 0;box-shadow:0 8px 24px rgba(255,153,201,.14)}'
    + 'h1{font-size:24px;margin:0 0 10px}p{font-size:15px;color:#4a423b;margin:8px 0}'
    + '.btn{display:inline-block;background:#20222a;color:#fff;text-decoration:none;font-size:16px;font-weight:700;padding:13px 30px;border-radius:999px;margin-top:14px}</style></head>'
    + '<body><div class="wrap"><div class="card">' + inner + '</div></div></body></html>';
}



// ---------- v4.5 经营记账 ----------
const COST_IMAGE_CALL = parseFloat(process.env.XHS_COST_IMAGE_CALL || '0.1');
const COST_VIDEO_CALL = parseFloat(process.env.XHS_COST_VIDEO_CALL || '0.1');
const USD_CNY = parseFloat(process.env.USD_CNY || '7.2');
function dayKeyOf(ts) { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts || Date.now())); } catch { return new Date(ts || Date.now()).toISOString().slice(0, 10); } }
// v4.6：每卡付费预算按自然月（Asia/Shanghai）滚动清零；每日总解析数按自然日滚动清零
function monthKeyOf(ts) { return dayKeyOf(ts).slice(0, 7); }
function rollCardMonth(card) {
  const mk = monthKeyOf(Date.now());
  if (card.paidMonth !== mk) { card.paidMonth = mk; card.paidSpent = 0; }
  if (typeof card.paidSpent !== 'number' || !(card.paidSpent >= 0)) card.paidSpent = 0;
}
function rollCardDay(card) {
  const dk = dayKeyOf(Date.now());
  if (card.dayKey !== dk) { card.dayKey = dk; card.dayCount = 0; }
  if (typeof card.dayCount !== 'number' || !(card.dayCount >= 0)) card.dayCount = 0;
}
function dayBucket(key) {
  normalizeData();
  if (!data.usage[key]) data.usage[key] = { parses: 0, success: 0, fail: 0, users: {}, tikhubCalls: 0, cost: 0, cacheHits: 0, cacheSaved: 0, activations: 0, revenue: 0, generated: 0, msTotal: 0, failures: [], hot: {} };
  const keys = Object.keys(data.usage).sort();
  while (keys.length > 35) delete data.usage[keys.shift()];
  return data.usage[key];
}
function callCost(calls) { let c = 0; for (const p of calls || []) { if (String(p).includes('get_video_note_detail')) c += COST_VIDEO_CALL; else if (String(p).includes('get_image_note_detail')) c += COST_IMAGE_CALL; } return Math.round(c * 1000) / 1000; }
function recordParse(o) {
  try {
    const b = dayBucket(dayKeyOf(Date.now()));
    b.parses++;
    if (o.ok) b.success++; else { b.fail++; if (o.error) { b.failures.unshift({ t: new Date().toISOString(), card: o.cardKey || '', err: String(o.error).slice(0, 120), url: String(o.url || '').slice(0, 300) }); b.failures = b.failures.slice(0, 50); } }
    if (o.cardKey) b.users[o.cardKey] = 1;
    b.tikhubCalls += o.tikhubCalls || 0;
    b.cost = Math.round((b.cost + (o.cost || 0)) * 1000) / 1000;
    b.msTotal += o.ms || 0;
    if (o.cached) { b.cacheHits++; b.cacheSaved = Math.round((b.cacheSaved + (o.saved || 0)) * 1000) / 1000; }
    if (o.noteId) { const h = b.hot[o.noteId] || (b.hot[o.noteId] = { n: 0, title: '', url: '' }); h.n++; if (o.title) h.title = String(o.title).slice(0, 60); if (o.url) h.url = String(o.url).slice(0, 300); }
    data.totals.parses++;
    if (o.ok) data.totals.success++; else data.totals.fail++;
    data.totals.cost = Math.round((data.totals.cost + (o.cost || 0)) * 1000) / 1000;
    data.totals.msTotal += o.ms || 0;
    if (o.cached) { data.totals.cacheHits++; data.totals.cacheSaved = Math.round((data.totals.cacheSaved + (o.saved || 0)) * 1000) / 1000; }
    if (o.card) o.card.costTotal = Math.round(((o.card.costTotal || 0) + (o.cost || 0)) * 1000) / 1000;
  } catch {}
}
let balCache = { at: 0, val: null };
async function tikhubBalance() {
  if (!TIKHUB_KEY) return { ok: false, error: '未配置 TIKHUB_KEY' };
  if (balCache.val && Date.now() - balCache.at < 15 * 60 * 1000) return balCache.val;
  try {
    const r = await fetch(TIKHUB_BASE + '/api/v1/tikhub/user/get_user_info', { headers: { 'Authorization': 'Bearer ' + TIKHUB_KEY, 'Accept': 'application/json' } });
    const d = await r.json().catch(() => null);
    const ud = (d && d.data && d.data.user_data) || (d && d.user_data) || (d && d.data) || {};
    const usd = Number(ud.balance);
    if (!Number.isFinite(usd)) throw new Error('余额字段缺失');
    const free = Number(ud.free_credit !== undefined ? ud.free_credit : (ud.freeCredit !== undefined ? ud.freeCredit : ud.credit));
    const val = { ok: true, usd, rmb: Math.round(usd * USD_CNY * 100) / 100, freeUsd: Number.isFinite(free) ? free : null, at: new Date().toISOString() };
    balCache = { at: Date.now(), val };
    return val;
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}

// ---------- 通用小工具 ----------
function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 4 * 1024 * 1024) { reject(new Error('body too large')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// 买家常常整段粘贴分享文案（链接不在开头）：提取第一个 http(s) 链接，并去掉尾随的中英文标点
function extractLink(text) {
  const m = String(text || '').match(/https?:\/\/[^\s]+/);
  if (!m) return '';
  return m[0].replace(/[。，！？、；："'“”‘’（）《》.,!?;:)\]]+$/, '');
}

function makeText(parts, url) {
  const title = typeof parts.title === 'string' ? parts.title.slice(0, 500) : '';
  const body = typeof parts.body === 'string' ? parts.body.slice(0, 50000) : '';
  const author = typeof parts.author === 'string' ? parts.author.slice(0, 200) : '';
  return { title, body, author, url: String(url || '') };
}

function bestStream(streams) {
  // 画质优先：面积最大者胜，面积相同取体积大者
  return (streams || [])
    .filter((s) => s && (s.masterUrl || s.master_url || (Array.isArray(s.backupUrls) && s.backupUrls[0]) || (Array.isArray(s.backup_urls) && s.backup_urls[0])))
    .sort((a, b) => {
      const area = (s) => (Number(s.width) || 0) * (Number(s.height) || 0);
      return (area(b) - area(a)) || ((Number(b.size) || 0) - (Number(a.size) || 0));
    })[0] || null;
}

function streamUrl(s) {
  return s.masterUrl || s.master_url || (Array.isArray(s.backupUrls) ? s.backupUrls[0] : '') || (Array.isArray(s.backup_urls) ? s.backup_urls[0] : '') || '';
}

function streamDims(s) {
  const item = { url: streamUrl(s) };
  if (s.width) item.w = Number(s.width) || undefined;
  if (s.height) item.h = Number(s.height) || undefined;
  if (s.size) item.size = Number(s.size) || undefined;
  const ab = Number(s.audioBitrate !== undefined ? s.audioBitrate : (s.audio_bitrate || 0));
  if (ab > 0) item.audio = true;
  return item;
}

// ---------- 原图转换（v2 核心） ----------
// 从一个图片条目（TikHub images_list 条目 / 页面 imageList 条目 / 纯 URL 字符串）里抽出 fileId，
// 拼出作者原文件地址。规则：
//  - 条目带 file_id / fileId / fileID 字段时用字段值（可能自带 spectrum/ 前缀）；
//  - 否则解析 URL 路径：跳过开头的 spectrum/ 段；路径只有一段时取第一段，多段时取最后一段
//    （页面 CDN 地址形如 /日期/hash/<fileId>!样式，fileId 在最后一段），并去掉 ! 后的样式后缀。
// 返回 { url, fileId, cover }：fileId 是并集去重用的规范键（封面为 'spectrum/<id>'，普通图为 '<id>'）。
function toOriginalImage(input) {
  let fid = '';
  let urlStr = '';
  if (typeof input === 'string') {
    urlStr = input;
  } else if (input && typeof input === 'object') {
    fid = String(input.file_id || input.fileId || input.fileID || '');
    urlStr = String(input.url_size_large || input.url || '');
  }
  let cover = false;
  if (fid) {
    fid = fid.split('!')[0].trim();
    if (fid.startsWith('spectrum/')) { cover = true; fid = fid.slice('spectrum/'.length); }
  } else if (urlStr) {
    let path = urlStr;
    try { path = new URL(urlStr).pathname; } catch { path = String(urlStr).split('?')[0]; }
    const segs = path.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
    if (segs[0] === 'spectrum') { cover = true; segs.shift(); }
    if (segs.length) fid = (segs.length === 1 ? segs[0] : segs[segs.length - 1]).split('!')[0];
  }
  if (!fid) return null;
  return {
    url: cover ? CI_BASE + 'spectrum/' + fid : CI_BASE + fid,
    fileId: cover ? 'spectrum/' + fid : fid,
    cover,
  };
}

// 从 note 对象里收集全部视频流（兼容 video_info_v2.media.stream 与 video.media.stream 两种形状）
function collectStreams(note) {
  const holders = [];
  if (note && note.video_info_v2 && note.video_info_v2.media) holders.push(note.video_info_v2.media.stream);
  if (note && note.video && note.video.media) holders.push(note.video.media.stream);
  const all = [];
  for (const st of holders) {
    if (!st) continue;
    for (const codec of ['h264', 'h265', 'h266', 'av1']) {
      if (Array.isArray(st[codec])) all.push(...st[codec]);
    }
  }
  return all;
}

// v4.10：在任意嵌套结构里深搜视频流对象（带 masterUrl/backupUrls 且带尺寸或流描述），返回候选数组
function deepFindStreams(root) {
  const found = [];
  const seen = new Set();
  const walk = (o, d) => {
    if (!o || typeof o !== 'object' || d > 5 || seen.has(o)) return;
    seen.add(o);
    if (!Array.isArray(o)) {
      const hasUrl = typeof o.masterUrl === 'string' || typeof o.master_url === 'string' || (Array.isArray(o.backupUrls) && !!o.backupUrls[0]) || (Array.isArray(o.backup_urls) && !!o.backup_urls[0]);
      if (hasUrl && (o.width !== undefined || o.height !== undefined || o.streamDesc !== undefined || o.stream_desc !== undefined || o.size !== undefined)) found.push(o);
    }
    for (const k of Object.keys(o)) walk(o[k], d + 1);
  };
  walk(root, 0);
  return found;
}

// 路线内部统一形状：{ images:[{fileId,url,w,h,cover,live,liveStream:{url,w,h,size,audio?}|null}], video:{url,w,h,size}|null, text }
function normImage(orig, src) {
  const item = { fileId: orig.fileId, url: orig.url, cover: !!orig.cover, live: false, liveStream: null };
  if (src) {
    if (src.width) item.w = Number(src.width) || undefined;
    if (src.height) item.h = Number(src.height) || undefined;
    const st = src.stream && (Array.isArray(src.stream.h264) ? src.stream.h264 : null);
    let best = st ? bestStream(st) : null;
    if (!best) {
      // v4.10：TikHub/App 通道的实况流不在 stream 字段里，藏在 live_photo.media 等子结构中 — 深搜兜底
      const lp = src.live_photo || src.livePhoto;
      if (lp && typeof lp === 'object') {
        const deep = deepFindStreams(lp);
        if (deep.length) best = bestStream(deep);
      }
    }
    if (best) item.liveStream = streamDims(best);
    if (src.livePhoto || src.live_photo || item.liveStream) item.live = true;
  }
  return item;
}


// ---------- v4.4：计数归一 / 日期 / 元数据 / 评论抽取 / 解析缓存 ----------
function numVal(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : null;
  const s = String(v).trim().replace(/,/g, '');
  const m = s.match(/^([\d.]+)\s*(万|亿)?$/);
  if (!m) { const n = Number(s); return Number.isFinite(n) ? Math.round(n) : null; }
  let n = parseFloat(m[1]);
  if (m[2] === '万') n *= 1e4; else if (m[2] === '亿') n *= 1e8;
  return Number.isFinite(n) ? Math.round(n) : null;
}
function fmtDate(t) {
  let ms = Number(t);
  if (!Number.isFinite(ms) || ms <= 0) return null;
  if (ms < 1e12) ms *= 1000;
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)); } catch { return null; }
}
function extractMetaFrom(note) {
  if (!note || typeof note !== 'object') return null;
  const ii = note.interactInfo || note.interact_info || {};
  const pick = (...vals) => { for (const v of vals) { if (v !== undefined && v !== null && v !== '') return v; } return null; };
  const meta = {
    publishedAt: fmtDate(pick(note.time, note.createTime, note.create_time, note.publishTime)),
    likes: numVal(pick(ii.likedCount, ii.liked_count, note.likedCount, note.liked_count)),
    collects: numVal(pick(ii.collectedCount, ii.collected_count, note.collectedCount, note.collected_count)),
    comments: numVal(pick(ii.commentCount, ii.comment_count, note.commentCount, note.comments_count, note.comment_count)),
    shares: numVal(pick(ii.shareCount, ii.share_count, note.shareCount, note.share_count)),
  };
  return Object.values(meta).some((v) => v !== null) ? meta : null;
}
// 评论在页面状态里的位置不稳定（noteDetailMap 条目旁的 comments.list），按形状找：
// 元素带字符串 content 且带 likeCount/pictures/subComments 之一的数组里最大的那个。
function extractComments(state) {
  let best = null;
  (function walk(node, depth) {
    if (depth > 22 || !node || typeof node !== 'object') return;
    if (Array.isArray(node) && node.length && node[0] && typeof node[0] === 'object' && typeof node[0].content === 'string' && ('likeCount' in node[0] || 'pictures' in node[0] || 'subComments' in node[0])) {
      if (!best || node.length > best.length) best = node;
      return;
    }
    for (const v of Object.values(node)) walk(v, depth + 1);
  })(state, 0);
  if (!best) return [];
  const out = [];
  const seen = new Set();
  const push = (c) => {
    if (!c || typeof c !== 'object') return;
    const id = String(c.id || '');
    if (id && seen.has(id)) return;
    if (id) seen.add(id);
    const content = typeof c.content === 'string' ? c.content.trim().slice(0, 2000) : '';
    const images = [];
    if (Array.isArray(c.pictures)) for (const p of c.pictures) {
      if (!p) continue;
      let u = String(p.originUrl || p.origin_url || (p.url ? String(p.url).split('?')[0] : '') || '');
      if (u.startsWith('http://')) u = 'https://' + u.slice(7);
      if (u) images.push(u);
    }
    if (!content && !images.length) return;
    const user = c.userInfo || c.user || {};
    out.push({
      author: String(user.nickname || user.nickName || ''),
      content,
      likes: numVal(c.likeCount !== undefined ? c.likeCount : (c.like_count !== undefined ? c.like_count : c.likeViewCount)) || 0,
      ip: String(c.ipLocation || c.ip_location || ''),
      images,
    });
  };
  for (const c of best) { push(c); if (Array.isArray(c.subComments)) for (const s of c.subComments) push(s); }
  out.sort((a, b) => b.likes - a.likes);
  return out.slice(0, 20);
}
// 解析缓存：永久存 + 7 天刷新。存的是合并后的完整结果（media/text/stats/meta/comments）。
const CACHE_TTL_MS = 12 * 3600 * 1000; // v4.10.9：视频/实况 CDN 地址过期快，7 天缓存会交付死链
const CACHE_OFF = process.env.XHS_CACHE_OFF === '1';
const memCache = new Map();
async function cacheGet(id) {
  if (CACHE_OFF || !id) return null;
  try {
    let raw = null;
    if (USE_REDIS && redisReady) raw = await redisCmd(['GET', 'lu-xhs-saver:cache:v3:' + id]);
    else if (memCache.has(id)) raw = memCache.get(id);
    if (!raw) return null;
    const e = JSON.parse(raw);
    if (!e || !e.t || !e.result || Date.now() - e.t > CACHE_TTL_MS) return null;
    // v4.8：读缓存验内容——空结果（无媒体、或文案标题正文全空）一律当未命中，重新现算并覆盖
    const r = e.result;
    if (!Array.isArray(r.media) || !r.media.length || !r.text || (!r.text.title && !r.text.body)) return null;
    // v4.9：实况完整性自愈——有实况静图却没有一条动态配对的结果是残缺的（多为兜底路线丢的），当未命中重算
    if (r.media.some((m) => m && m.type === 'image' && m.live) && !r.media.some((m) => m && m.role === 'live_video')) return null;
    return r;
  } catch { return null; }
}
async function cacheSet(id, result) {
  if (CACHE_OFF || !id || !result || !Array.isArray(result.media) || !result.media.length) return;
  // v4.9：残缺实况结果不入缓存（有实况静图、无动态配对）
  if (result.media.some((m) => m && m.type === 'image' && m.live) && !result.media.some((m) => m && m.role === 'live_video')) return;
  const raw = JSON.stringify({ t: Date.now(), result });
  try { if (data.totals) data.totals.cacheEntries = (data.totals.cacheEntries || 0) + 1; } catch {}
  try {
    if (USE_REDIS && redisReady) await redisCmd(['SET', 'lu-xhs-saver:cache:v3:' + id, raw]);
    else memCache.set(id, raw);
  } catch {}
}
function noteIdFromUrl(s) { const m = String(s || '').match(/(?:discovery\/item|explore)\/([0-9a-f]{16,32})/i); return m ? m[1] : null; }

// ---------- TikHub 路线 ----------
async function tikhub(p, ctx) {
  // v4.6 付费预算闸门：这张卡本月付费已达 appConfig.paidBudgetRmb 就不再花钱（按钱封顶，先算后调）
  const callCostYuan = String(p).includes('get_video_note_detail') ? COST_VIDEO_CALL : COST_IMAGE_CALL;
  if (ctx && ctx.card && !FREE_TEST) {
    rollCardMonth(ctx.card);
    const budget = Number((data.appConfig && data.appConfig.paidBudgetRmb) || 1.5);
    if (!/TEST/i.test(String(ctx.card.note || '')) && ctx.card.paidSpent + callCostYuan > budget + 1e-9) { ctx.budgetBlocked = true; return null; }
    ctx.card.paidSpent = Math.round((ctx.card.paidSpent + callCostYuan) * 1000) / 1000;
  }
  if (ctx && Array.isArray(ctx.calls)) ctx.calls.push(p);
  const r = await fetch(TIKHUB_BASE + p, { headers: { 'Authorization': 'Bearer ' + TIKHUB_KEY, 'Accept': 'application/json' } });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d || (d.code !== undefined && d.code !== 200)) throw new Error('TikHub HTTP ' + r.status + (d && d.message ? '：' + d.message : ''));
  return d.data;
}

function xhsNote(data) {
  const arr = data && data.data;
  return (Array.isArray(arr) && arr[0] && Array.isArray(arr[0].note_list)) ? arr[0].note_list[0] : null;
}

async function parseViaTikhub(shareText, ctx) {
  const q = 'share_text=' + encodeURIComponent(shareText);
  const d1 = await tikhub('/api/v1/xiaohongshu/app_v2/get_image_note_detail?' + q, ctx);
  const note = xhsNote(d1);
  if (!note) throw new Error('小红书没有返回笔记内容');
  const list = Array.isArray(note.images_list) ? note.images_list : [];
  console.log('[xhs] route=tikhub type=' + String(note.type || '') + ' images=' + list.length);

  const images = [];
  for (const im of list) {
    if (!im) continue;
    const orig = toOriginalImage(im);
    if (!orig) continue;
    images.push(normImage(orig, im));
  }

  // 视频：图文详情本身可能自带 video_info_v2，先查它，没有再花钱调视频详情接口
  let video = null;
  let streams = collectStreams(note);
  const isVideo = String(note.type || '').toLowerCase() === 'video' || !!note.video_info_v2;
  if (streams.length) {
    const best = bestStream(streams);
    if (best) video = streamDims(best);
  } else if (isVideo) {
    try {
      const d2 = await tikhub('/api/v1/xiaohongshu/app_v2/get_video_note_detail?' + q, ctx);
      const vn = xhsNote(d2) || note;
      streams = collectStreams(vn);
      console.log('[xhs] videoDetail streams=' + streams.length);
      const best = bestStream(streams);
      if (best) video = streamDims(best);
    } catch (e) {
      console.log('[xhs] videoDetail error=' + (e && e.message));
    }
  }

  let videoOrigin = null;
  const tcons = (note.video && note.video.consumer) || (note.video_info_v2 && note.video_info_v2.consumer) || null;
  const tokey = tcons && (tcons.originVideoKey || tcons.origin_video_key);
  if (typeof tokey === 'string' && tokey) videoOrigin = { url: 'https://sns-video-zl.xhscdn.com/' + tokey };

  return {
    images,
    video,
    videoOrigin,
    meta: extractMetaFrom(note),
    noteId: String(note.note_id || note.id || '') || null,
    text: makeText({
      title: typeof note.title === 'string' ? note.title : '',
      body: typeof note.desc === 'string' ? note.desc : '',
      author: (note.user && (note.user.nickname || note.user.nick_name)) || '',
    }, extractLink(shareText) || shareText),
  };
}

// ---------- 页面数据路线（免费）：解析笔记页 window.__INITIAL_STATE__ ----------
// 原型验证见 xhs_proto.py；页面结构：note = 状态树里带 imageList 且带 desc/title 的那个对象。
function extractState(html) {
  const marker = 'window.__INITIAL_STATE__=';
  const i = html.indexOf(marker);
  if (i < 0) return null;
  const j = html.indexOf('</script>', i);
  if (j < 0) return null;
  const raw = html.slice(i + marker.length, j).trim().replace(/;$/, '').replace(/undefined/g, 'null');
  try { return JSON.parse(raw); } catch { return null; }
}

function findNote(state) {
  let found = null;
  (function walk(node, depth) {
    if (found || depth > 14 || !node || typeof node !== 'object') return;
    if (!Array.isArray(node) && Array.isArray(node.imageList) && (node.imageList.length > 0 || node.video) && (node.desc || node.title)) { found = node; return; }
    for (const v of Object.values(node)) walk(v, depth + 1);
  })(state, 0);
  return found;
}

async function parseViaPage(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html' } });
  if (!r.ok) throw new Error('笔记页 HTTP ' + r.status);
  const finalUrl = r.url || url;
  const html = await r.text();
  const state = extractState(html);
  if (!state) throw new Error('页面数据解析失败');
  const note = findNote(state);
  if (!note) throw new Error('页面里没有找到笔记内容');

  const images = [];
  const list = Array.isArray(note.imageList) ? note.imageList : [];
  for (const im of list) {
    if (!im) continue;
    const orig = toOriginalImage(im);
    if (!orig) continue;
    images.push(normImage(orig, im));
  }

  let video = null;
  const streams = collectStreams(note);
  if (streams.length) {
    const best = bestStream(streams);
    if (best) video = streamDims(best);
  }
  // v4.3 原画：作者上传的原始视频（consumer.originVideoKey），CDN 直链可取，画质高于所有转码档
  let videoOrigin = null;
  const okey = note.video && note.video.consumer && note.video.consumer.originVideoKey;
  if (typeof okey === 'string' && okey) {
    videoOrigin = { url: 'https://sns-video-zl.xhscdn.com/' + okey };
    try {
      const mv2 = typeof note.video.mediaV2 === 'string' ? JSON.parse(note.video.mediaV2) : note.video.mediaV2;
      if (mv2 && mv2.video && mv2.video.width) { videoOrigin.w = Number(mv2.video.width) || undefined; videoOrigin.h = Number(mv2.video.height) || undefined; }
    } catch {}
  }
  console.log('[xhs] route=page type=' + String(note.type || '') + ' images=' + images.length + ' live=' + images.filter((i) => i.liveStream).length + ' hasVideo=' + !!video + ' hasOrigin=' + !!videoOrigin);
  // v4.8：全空 = 抓到的是空壳/风控页，当失败处理（触发 TikHub 兜底），不再当成功往下走
  if (!images.length && !video && !videoOrigin && !note.title && !note.desc) throw new Error('页面里没有找到笔记内容');

  const user = note.user || {};
  return {
    images,
    video,
    videoOrigin,
    noteType: String(note.type || ''),
    meta: extractMetaFrom(note),
    comments: extractComments(state),
    noteId: noteIdFromUrl(finalUrl) || String(note.noteId || note.id || '') || null,
    text: makeText({
      title: typeof note.title === 'string' ? note.title : '',
      body: typeof note.desc === 'string' ? note.desc : '',
      author: user.nickname || user.nickName || '',
    }, url),
  };
}

// ---------- 双路线合并 ----------
function mergeResults(page, tik, url) {
  const byId = new Map();
  const order = [];
  // v4.10.4：两条路线的 fileId 形态不同（页面带 notes_pre_post/ 等目录前缀，TikHub 是裸 id），
  // 直接按 fileId 去重会把同一张图当两张（小熊笔记实测 14 张变 28 张、9 对实况变 18 对）。去重键统一取最后一段。
  const keyOf = (img) => String(img.fileId || '').split('/').pop();
  const addImage = (img, fromTik) => {
    const key = keyOf(img);
    const prev = byId.get(key);
    if (!prev) {
      byId.set(key, img);
      order.push(key);
      return;
    }
    // 同一张图两条路线都有：以先到的（页面路线先入）为准，互相补缺
    if (!prev.liveStream && img.liveStream) prev.liveStream = img.liveStream;
    else if (prev.liveStream && img.liveStream && !prev.liveStream.audio && img.liveStream.audio) prev.liveStream = img.liveStream; // v4.10：有声流胜无声流
    if (img.live) prev.live = true;
    if (prev.w === undefined && img.w !== undefined) prev.w = img.w;
    if (prev.h === undefined && img.h !== undefined) prev.h = img.h;
    if (fromTik && img.cover) prev.cover = true;
  };
  if (page) for (const img of page.images) addImage(img, false);
  if (tik) for (const img of tik.images) addImage(img, true);
  const images = order.map((k) => byId.get(k));

  // 主视频：两条路线的最佳档里再取面积最大者（同面积取体积大者，再同取 TikHub 的）
  let video = null;
  for (const cand of [page && page.video, tik && tik.video]) {
    if (!cand) continue;
    if (!video) { video = cand; continue; }
    const area = (v) => (Number(v.w) || 0) * (Number(v.h) || 0);
    if (area(cand) > area(video) || (area(cand) === area(video) && (Number(cand.size) || 0) >= (Number(video.size) || 0))) video = cand;
  }

  // 文案：逐字段优先 TikHub 的非空值，否则用页面路线的
  const pick = (t, p) => (typeof t === 'string' && t) ? t : (p || '');
  const text = makeText({
    title: pick(tik && tik.text.title, page && page.text.title),
    body: pick(tik && tik.text.body, page && page.text.body),
    author: pick(tik && tik.text.author, page && page.text.author),
  }, url);

  const videoOrigin = (page && page.videoOrigin) || (tik && tik.videoOrigin) || null;
  const media = [];
  if (video) {
    const v = { url: video.url, type: 'video', role: 'video' };
    if (video.w) v.w = video.w;
    if (video.h) v.h = video.h;
    media.push(v);
  }
  if (videoOrigin) {
    const v = { url: videoOrigin.url, type: 'video', role: 'video_origin' };
    if (videoOrigin.w) v.w = videoOrigin.w;
    if (videoOrigin.h) v.h = videoOrigin.h;
    media.push(v);
  }
  let livePairs = 0;
  images.forEach((img, idx) => {
    const item = { url: img.url, type: 'image' };
    if (img.w) item.w = img.w;
    if (img.h) item.h = img.h;
    if (img.cover) item.role = 'cover';
    if (img.live) item.live = true;
    media.push(item);
    if (img.liveStream) {
      const v = { url: img.liveStream.url, type: 'video', role: 'live_video', livePair: idx, audio: !!img.liveStream.audio };
      if (img.liveStream.w) v.w = img.liveStream.w;
      if (img.liveStream.h) v.h = img.liveStream.h;
      media.push(v);
      livePairs++;
    }
  });

  const metaMerged = {};
  for (const k of ['publishedAt', 'likes', 'collects', 'comments', 'shares']) {
    const tv = tik && tik.meta ? tik.meta[k] : null;
    const pv = page && page.meta ? page.meta[k] : null;
    metaMerged[k] = (tv !== null && tv !== undefined && tv !== '') ? tv : (pv !== undefined ? pv : null);
  }
  return {
    media,
    text,
    stats: {
      images: images.length,
      videos: media.filter((m) => m.type === 'video' && m.role !== 'live_video').length,
      livePairs,
    },
    meta: Object.values(metaMerged).some((v) => v !== null) ? metaMerged : null,
    comments: (page && page.comments) || [],
  };
}

// v4.10.14：实况原声待升级判定——有实况动态流但任一无音频轨即 pending（旧缓存无 audio 字段同样判 pending，可升级）
function liveSoundPendingOf(result) {
  const live = ((result && result.media) || []).filter((m) => m && m.role === 'live_video');
  return live.length > 0 && live.some((m) => !m.audio);
}
function buildGroups(media) {
  const groups = { images: [], video: null, videoOrigin: null, cover: null, live: [] };
  const imgByIdx = [];
  for (const m of media || []) {
    if (m.type === 'image') {
      imgByIdx.push(m.url);
      if (m.role === 'cover') { if (!groups.cover) groups.cover = m.url; groups.images.push(m.url); }
      else groups.images.push(m.url);
    } else if (m.role === 'video_origin') groups.videoOrigin = m.url;
    else if (m.role === 'video' || (m.type === 'video' && m.role !== 'live_video')) { if (!groups.video) groups.video = m.url; }
    else if (m.role === 'live_video') groups.live.push({ image: imgByIdx[m.livePair] || null, video: m.url, audio: !!m.audio });
  }
  return groups;
}
// v4124 保存封面：从既有 media 现算封面字段（纯附加，旧字段不变）。
// 优先 role='cover'（视频笔记 spectrum 封面，与 groups.cover 同源）；无则第一张图片（图文/实况首图即封面）。
// 不给首图打 role、不改 groups.cover 旧语义，避免影响保存图片/一键全存的既有过滤与计数。
function xhsStamp(d) {
  const t = new Date((d || new Date()).getTime() + 8 * 3600 * 1000); // Asia/Shanghai，与 LU luStamp 同规则
  const p2 = (n) => String(n).padStart(2, '0');
  return '' + t.getUTCFullYear() + p2(t.getUTCMonth() + 1) + p2(t.getUTCDate()) + '-' + p2(t.getUTCHours()) + p2(t.getUTCMinutes()) + p2(t.getUTCSeconds());
}
function xhsCoverFileName(text) {
  let title = String((text && (text.title || String(text.body || '').split(/\r?\n/)[0] || text.author)) || '').replace(/[\/\\:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  title = Array.from(title).slice(0, 40).join('').trim();
  return 'LU小红书' + (title ? '-' + title : '') + '@Yelan516_-' + xhsStamp();
}
function coverFieldsOf(result) {
  const media = (result && Array.isArray(result.media)) ? result.media : [];
  const cov = media.find((m) => m && m.type === 'image' && m.role === 'cover' && typeof m.url === 'string' && m.url)
    || media.find((m) => m && m.type === 'image' && typeof m.url === 'string' && m.url)
    || null;
  if (!cov) return { coverUrl: null, coverW: null, coverH: null, coverFilename: null };
  return {
    coverUrl: cov.url,
    coverW: Number(cov.w) > 0 ? Number(cov.w) : null,
    coverH: Number(cov.h) > 0 ? Number(cov.h) : null,
    coverFilename: xhsCoverFileName(result && result.text),
  };
}
function imageFilenamesOf(result) {
  const g = buildGroups((result && result.media) || []);
  const base = xhsCoverFileName(result && result.text);
  return { imageFilenames: g.images.map((u, i) => base + '_' + (i + 1)) };
}
function pageComplete(pg) {
  if (!pg) return false;
  const imgs = Array.isArray(pg.images) ? pg.images : [];
  if (!imgs.length && !pg.video && !pg.videoOrigin) return false;         // 没有任何媒体
  if (pg.noteType === 'video' && !pg.video) return false;                 // 视频帖必须有转码流（原画只是加分项，音频/高清档都靠它）
  if (imgs.some((im) => im.live && !im.liveStream)) return false;         // 实况图缺动态配对
  const t = pg.text || {};
  if (!t.title && !t.body) return false;                                  // 文案全空
  return true;
}

// v4123：短链先免费跟随跳转解开长链（拿 noteId 查缓存；TikHub 首调失败时用长链重试一次）。
// 背景（2026-12-17 实测）：xhslink.com/o/ 短链跳转后无 xsec_token，页面路线拿不到笔记，
// 只剩 TikHub 一条路；首调形态失败时无重试就直接 422。解链是免费 GET，不花付费额度。
async function resolveShortLink(url) {
  if (!/xhslink\.(com|cn)/i.test(url)) return null;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html' } });
    const finalUrl = r.url || '';
    try { if (r.body) await r.body.cancel(); } catch {}
    return (finalUrl && finalUrl !== url) ? finalUrl : null;
  } catch { return null; }
}

async function parseNote(url, ctx, rawText) {
  // v4.10.7：TikHub share_text 优先传完整分享文本（含口令），新短链只传裸链接时上游 HTTP 400
  const shareText = (rawText && String(rawText).includes(url)) ? String(rawText) : url;
  const resolvedUrl = await resolveShortLink(url);
  // v4.4 缓存：长链直接按 noteId 查；短链先走免费页面路线拿到 noteId 再查——命中就跳过 TikHub 付费调用
  let noteId = noteIdFromUrl(url) || noteIdFromUrl(resolvedUrl || '');
  if (noteId) {
    const c = await cacheGet(noteId);
    if (c) { console.log('[xhs] cache hit ' + noteId); const hit = Object.assign({}, c, { cached: true }); hit.liveSoundPending = liveSoundPendingOf(hit); return hit; }
  }
  let page = null, tik = null, lastErr = null;
  try { page = await parseViaPage(url); } catch (e) { lastErr = e; console.log('[xhs] route=page failed: ' + (e && e.message)); }
  if (page && page.noteId) noteId = page.noteId;
  // v4.10.9：页面路线完整时用新鲜结果，不吃缓存（缓存视频地址可能已过期）
  if (noteId && !pageComplete(page)) {
    const c = await cacheGet(noteId);
    if (c) { console.log('[xhs] cache hit ' + noteId); const hit = Object.assign({}, c, { cached: true }); hit.liveSoundPending = liveSoundPendingOf(hit); return hit; }
  }
  // v4.6 页面优先：免费路线结果完整就直接交付，TikHub 一次不调
  if (pageComplete(page)) {
    // v4.10.14 实况原声按需付费：页面完整直接交付（实况为无声版），不再预调 TikHub 买有声配对；
    // 是否待升级由 liveSoundPending 标记，买家选实况功能时指令才调 /api/live-sound。
    const merged = mergeResults(page, null, url);
    if (merged.media.length) {
      merged.noteId = noteId;
      merged.liveSoundPending = liveSoundPendingOf(merged);
      console.log('[xhs] route=page-only images=' + merged.stats.images + ' videos=' + merged.stats.videos + ' livePairs=' + merged.stats.livePairs + ' comments=' + (merged.comments ? merged.comments.length : 0));
      if (noteId) cacheSet(noteId, merged).catch(() => {});
      return merged;
    }
  }
  if (TIKHUB_KEY) {
    try { tik = await parseViaTikhub(shareText, ctx); } catch (e) { lastErr = e; console.log('[xhs] route=tikhub failed: ' + (e && e.message)); }
    // v4123：首调失败且有解开的长链、且长链与首调形态不同 → 用长链重试一次（预算闸门照常计数）
    if (!tik && resolvedUrl && resolvedUrl !== shareText && !(ctx && ctx.budgetBlocked)) {
      try { tik = await parseViaTikhub(resolvedUrl, ctx); } catch (e) { lastErr = e; console.log('[xhs] route=tikhub retry-resolved failed: ' + (e && e.message)); }
    }
  }
  if (ctx && ctx.budgetBlocked) console.log('[xhs] tikhub skipped/blocked by monthly paid budget');
  if (tik && tik.noteId && !noteId) noteId = tik.noteId;
  if (!page && !tik) throw lastErr || new Error('解析失败');
  const merged = mergeResults(page, tik, url);
  if (!merged.media.length) throw new Error('没有解析到任何媒体');
  merged.noteId = noteId;
  merged.liveSoundPending = liveSoundPendingOf(merged);
  console.log('[xhs] merged images=' + merged.stats.images + ' videos=' + merged.stats.videos + ' livePairs=' + merged.stats.livePairs + ' comments=' + (merged.comments ? merged.comments.length : 0));
  if (noteId) cacheSet(noteId, merged).catch(() => {});
  return merged;
}

// ---------- v4.7 取卡系统（核对后发卡） ----------
const PUSH_KEY = process.env.XHS_PUSH_KEY || '';
function pushNotify(title, desp) {
  if (!PUSH_KEY) return;
  try {
    fetch('https://sctapi.ftqq.com/' + PUSH_KEY + '.send', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'title=' + encodeURIComponent(title) + '&desp=' + encodeURIComponent(desp) }).catch(() => {});
  } catch {}
}
const claimHits = new Map();
function claimRate(key, max, windowMs) {
  const now = Date.now();
  const arr = (claimHits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  claimHits.set(key, arr);
  return arr.length <= max;
}
const CLAIM_HTML = `<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>LU小红书保存助手 · 领取卡密</title>
<style>
body{font-family:-apple-system,system-ui,sans-serif;margin:0;padding:22px;color:#20222a;background:linear-gradient(135deg,#FFF6EC,#FDEFF6,#EEF6FF);min-height:100vh}
.wrap{max-width:520px;margin:0 auto}
.card{background:rgba(255,255,255,.9);border:1px solid #f3e4d3;border-radius:16px;padding:20px;margin:14px 0;box-shadow:0 8px 24px rgba(255,153,201,.14)}
h1{font-size:21px;margin:0 0 6px}
.sub{color:#8a8f98;font-size:13px;line-height:1.6}
input{font-size:15px;padding:10px 12px;border:1px solid #e5ddd2;border-radius:10px;width:100%;box-sizing:border-box;margin:6px 0 12px;background:#fff}
button{background:#20222a;color:#fff;cursor:pointer;border:none;padding:11px 18px;border-radius:10px;font-size:15px;width:100%}
button.ghost{background:#fff;color:#20222a;border:1px solid #e5ddd2}
.key{font-size:22px;font-weight:700;letter-spacing:1px;text-align:center;padding:14px;background:#FFF6EC;border-radius:12px;margin:10px 0;word-break:break-all}
.ok{color:#0A6635}.warn{color:#E53917}
.small{font-size:12px;color:#8a8f98;line-height:1.7}
.eyebrow{font-size:12px;letter-spacing:3px;color:#E53917;font-weight:700}
.hero h1{font-size:28px;margin:6px 0 8px}
.step{display:flex;gap:10px;margin:8px 0;font-size:14px;line-height:1.6}
.step b{background:#FFD3E6;border-radius:50%;width:22px;height:22px;text-align:center;line-height:22px;flex:none;font-size:13px}
</style></head>
<body><div class="wrap">
<div class="card hero">
<div class="eyebrow">LU MOMENT · XIAOHONGSHU</div>
<h1>领取年卡卡密</h1>
<p class="sub">付款完成后，在这里输入你的<b>小红书订单号</b>和下单时留的<b>联系方式</b>（手机号或微信号），系统核对订单后自动发卡，一般 5 分钟内完成。</p>
<label>小红书订单号</label>
<input id="ord" placeholder="在小红书订单详情里复制订单号" autocomplete="off">
<label>联系方式</label>
<input id="con" placeholder="手机号或微信号" autocomplete="off">
<button onclick="go()">查看卡密</button>
<div id="out" style="margin-top:14px"></div>
</div>
<div class="card">
<h2 style="font-size:16px;margin:0 0 10px">使用方法</h2>
<div class="step"><b>1</b><span>拿到卡密后点「复制卡密」</span></div>
<div class="step"><b>2</b><span>打开快捷指令「LU小红书保存助手」运行一次，按提示粘贴卡密即可激活（年卡自激活日起 365 天有效）</span></div>
<div class="step"><b>3</b><span>如遇系统繁忙、高峰期处理较慢，请稍后再回到本页查看；长时间未完成可联系卖家核实，请勿重复提交</span></div>
</div>
</div>
<script>
var out=document.getElementById('out');
function esc(s){return String(s||'').replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function copyKey(k){if(navigator.clipboard)navigator.clipboard.writeText(k);var b=document.getElementById('cpb');if(b)b.textContent='已复制 ✅'}
async function go(){
  var orderNo=document.getElementById('ord').value.trim();
  var contact=document.getElementById('con').value.trim();
  if(!orderNo||!contact){out.innerHTML='<span class="warn">请先填写订单号和联系方式</span>';return}
  out.textContent='查询中…';
  try{
    var r=await fetch('/api/claim/check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({orderNo:orderNo,contact:contact})});
    var d=await r.json();
    if(!d.ok){out.innerHTML='<span class="warn">'+esc(d.error||'查询失败，请稍后重试')+'</span>';return}
    if(d.status==='issued'){
      var h='<p class="ok">🎉 系统已核对通过，你的年卡卡密：</p><div class="key">'+esc(d.card)+'</div><button id="cpb">复制卡密</button>';
      if(d.shortcutUrl)h+='<a href="'+esc(d.shortcutUrl)+'" target="_blank" style="text-decoration:none"><button class="ghost" style="margin-top:10px">📥 安装 LU小红书保存助手</button></a>';
      out.innerHTML=h;var cb=document.getElementById('cpb');if(cb)cb.onclick=function(){copyKey(d.card)};
    }else if(d.status==='rejected'){
      out.innerHTML='该订单暂未通过系统核对。如确认订单已付款，请联系卖家核实，请勿重复提交。';
    }else{
      out.innerHTML='✅ 已提交！系统正在核对订单，核对通过后<b>系统自动发卡</b>。一般 5 分钟内完成，请稍后回到本页，输入相同的订单号和联系方式查看卡密。如遇高峰期处理较慢，请耐心等待。';
    }
  }catch(e){out.innerHTML='<span class="warn">网络有点忙，请稍后再试</span>'}
}
</script>
</body></html>`;

// ---------- v4.8 购买页（其他平台上架用；小红书店内订单走 /claim） ----------
function genOrderNo() {
  const day = dayKeyOf(Date.now()).replace(/-/g, '');
  for (let i = 0; i < 20; i++) {
    const no = 'XHS' + day + '-' + String(Math.floor(1000 + Math.random() * 9000));
    if (!data.orders.some((o) => o.orderNo === no)) return no;
  }
  return 'XHS' + day + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}
function buyPayable() { const bc = data.buyConfig || {}; return !!(bc.wechatQr || bc.alipayQr || bc.paypalLink); }
const BUY_HTML = `<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>LU小红书保存助手 · 购买年卡</title>
<style>
body{font-family:-apple-system,system-ui,sans-serif;margin:0;padding:22px;color:#20222a;background:linear-gradient(135deg,#FFF6EC,#FDEFF6,#EEF6FF);min-height:100vh}
.wrap{max-width:520px;margin:0 auto}
.card{background:rgba(255,255,255,.9);border:1px solid #f3e4d3;border-radius:16px;padding:20px;margin:14px 0;box-shadow:0 8px 24px rgba(255,153,201,.14)}
h1{font-size:21px;margin:0 0 6px}
h2{font-size:16px;margin:0 0 10px}
.sub{color:#8a8f98;font-size:13px;line-height:1.7}
.price{font-size:34px;font-weight:800;color:#E53917}
.price small{font-size:14px;color:#8a8f98;font-weight:400}
.feat{font-size:14px;line-height:2;padding-left:18px;margin:6px 0}
input{font-size:15px;padding:10px 12px;border:1px solid #e5ddd2;border-radius:10px;width:100%;box-sizing:border-box;margin:6px 0 12px;background:#fff}
button{background:#20222a;color:#fff;cursor:pointer;border:none;padding:11px 18px;border-radius:10px;font-size:15px;width:100%}
button.ghost{background:#fff;color:#20222a;border:1px solid #e5ddd2}
.key{font-size:22px;font-weight:700;letter-spacing:1px;text-align:center;padding:14px;background:#FFF6EC;border-radius:12px;margin:10px 0;word-break:break-all}
.ok{color:#0A6635}.warn{color:#E53917}
.small{font-size:12px;color:#8a8f98;line-height:1.7}
.qr{text-align:center}
.qr img{width:210px;height:210px;object-fit:contain;border:1px solid #f3e4d3;border-radius:12px;background:#fff}
.step{display:flex;gap:10px;margin:8px 0;font-size:14px;line-height:1.6}
.step b{background:#FFD3E6;border-radius:50%;width:22px;height:22px;text-align:center;line-height:22px;flex:none;font-size:13px}
.eyebrow{font-size:12px;letter-spacing:3px;color:#E53917;font-weight:700}
.hero h1{font-size:30px;margin:6px 0 8px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:10px;margin:14px 0}
.tile{border-radius:16px;padding:14px 10px;text-align:center;font-size:13px;font-weight:600;line-height:1.5}
.tile .ic{font-size:22px;display:block;margin-bottom:4px}
.t1{background:#FDEFF6}.t2{background:#FFF7E0}.t3{background:#EEF6FF}.t4{background:#F1EFFF}.t5{background:#FFF1E6}.t6{background:#EAFBF2}
.badge4k{display:inline-block;background:linear-gradient(135deg,#F6C453,#E8A020);color:#fff;font-weight:800;border-radius:999px;padding:3px 12px;font-size:13px}
.pill{display:inline-block;background:#20222a;color:#fff;border-radius:999px;padding:4px 12px;font-size:12px;margin:2px}
</style></head>
<body><div class="wrap">
<div class="card hero">
<div class="eyebrow">LU MOMENT · XIAOHONGSHU</div>
<h1>LU小红书保存助手</h1>
<p class="sub">复制链接，点一下指令，图片、视频、实况、文案全部存好。</p>
<p><span class="badge4k">最高支持 4K 原画</span> <span class="pill">作者原图</span> <span class="pill">实况带原声</span></p>
<div class="tiles">
<div class="tile t1"><span class="ic">🌸</span>一键全存</div>
<div class="tile t2"><span class="ic">📸</span>保存图片<br>作者原图</div>
<div class="tile t3"><span class="ic">🎬</span>保存视频<br>原画 / 高清</div>
<div class="tile t4"><span class="ic">◎</span>实况照片<br>动态效果</div>
<div class="tile t5"><span class="ic">💾</span>存到文件</div>
<div class="tile t6"><span class="ic">🖼</span>保存封面</div>
<div class="tile t2"><span class="ic">🎧</span>提取音频</div>
<div class="tile t3"><span class="ic">📋</span>复制文案</div>
<div class="tile t1"><span class="ic">📥</span>备份到备忘录</div>
<div class="tile t4"><span class="ic">💬</span>热门评论</div>
<div class="tile t6"><span class="ic">💌</span>反馈给卖家</div>
</div>
<p class="small">视频原画为作者原始文件，作者上传 4K 即可保存 4K；图片为作者原文件，上传 PNG 就是 PNG。实况照片配合免费的 LU Moment App 生成。</p>
<p class="price">¥<span id="price">25.9</span> <small>/ 年卡 · 激活起 365 天 · 一人一卡</small></p>
</div>
<div class="card">
<h2>🛒 购买年卡</h2>
<div class="step"><b>1</b><span>填联系方式下单，记住你的订单号</span></div>
<div class="step"><b>2</b><span>在订单页扫码付款，点「我已付款」</span></div>
<div class="step"><b>3</b><span>系统核对后自动发卡，回本页凭订单号 + 联系方式取卡，复制卡密运行快捷指令即可激活</span></div>
<input id="contact" placeholder="联系方式（微信号 / 手机号 / 邮箱，取卡时要对上）">
<button id="orderBtn">下单 · ¥<span id="price2">25.9</span></button>
<p class="small">下单后请在订单页完成付款；未付款的订单不会发卡。</p>
</div>
<div class="card" id="orderCard" style="display:none">
<h2>🧾 我的订单</h2>
<div id="orderOut" class="small">加载中…</div>
</div>
<div class="card">
<h2>🔍 查询订单 / 取卡</h2>
<input id="qOrderNo" placeholder="订单号（如 XHS20261209-1234）">
<input id="qContact" placeholder="下单时填的联系方式">
<button class="ghost" id="queryBtn">查询</button>
</div>
<div class="card">
<h2>❓ 常见问题</h2>
<p class="small"><b>多久能拿到卡密？</b>付款后系统核对，一般 5 分钟内发到订单页；高峰期可能较慢，稍后回本页查询即可，请勿重复下单。<br>
<b>卡密怎么用？</b>复制卡密后运行快捷指令会自动识别激活；也可以运行时在弹窗里粘贴。激活起 365 天有效，一人一卡。<br>
<b>换手机了怎么办？</b>联系卖家解绑后，在新手机上重新激活即可，到期日不变。<br>
<b>支持哪些内容？</b>小红书图文、视频、实况笔记都可以保存；图片为作者原文件，视频有原画时可选原画。</p>
</div>
</div>
<script>
var curOrder='',curContact='',pollTimer=null;
function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;')}
async function api(p,b){const r=await fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b||{})});return r.json()}
function copyText(t){if(navigator.clipboard)navigator.clipboard.writeText(t)}
async function loadInfo(){try{const r=await fetch('/api/buy/info');const d=await r.json();if(d.ok){$('price').textContent=d.price;$('price2').textContent=d.price;if(!d.payable){$('orderBtn').disabled=true;$('orderBtn').textContent='支付通道维护中，请稍后再来';$('orderBtn').style.opacity=.6}}}catch(e){}}
async function createOrder(){
  var c=$('contact').value.trim();
  if(c.length<3){alert('请先填写联系方式（至少 3 个字）');return}
  $('orderBtn').disabled=true;$('orderBtn').textContent='正在下单…';
  try{
    const d=await api('/api/buy/order',{contact:c});
    if(!d.ok){alert(d.error||'下单失败，请稍后再试');$('orderBtn').disabled=false;$('orderBtn').textContent='下单';return}
    curOrder=d.orderNo;curContact=c;
    showOrder();
  }catch(e){alert('网络有点忙，请稍后再试');$('orderBtn').disabled=false;$('orderBtn').textContent='下单'}
}
async function showOrder(){
  if(!curOrder)return;
  $('orderCard').style.display='block';
  try{
    const d=await api('/api/buy/check',{orderNo:curOrder,contact:curContact});
    var out=$('orderOut');
    if(!d.ok){out.innerHTML='<span class="warn">'+esc(d.error||'查询失败')+'</span>';return}
    var h='<p>订单号</p><div class="key">'+esc(curOrder)+'</div>';
    if(d.status==='issued'){
      h+='<p class="ok">✅ 卡密已发放，复制后运行快捷指令即可激活：</p><div class="key">'+esc(d.card)+'</div><button id="cpb">复制卡密</button>';
      if(d.shortcutUrl)h+='<a href="'+esc(d.shortcutUrl)+'" target="_blank" style="text-decoration:none"><button class="ghost" style="margin-top:10px">📥 安装 LU小红书保存助手</button></a>';
      h+='<p class="small">激活起 365 天有效，一卡一台设备。换设备请联系客服。</p>';
      out.innerHTML=h;var cb=$('cpb');if(cb)cb.onclick=function(){copyText(d.card);cb.textContent='已复制 ✅'};
      stopPoll();return;
    }
    if(d.status==='rejected'){out.innerHTML=h+'<span class="warn">该订单暂未核对到付款信息。如确认已付款，请联系卖家核实，请勿重复下单。</span>';stopPoll();return}
    if(d.paid){
      h+='<p class="ok">✅ 已收到你的付款信息，系统正在核对，卡密会发到本页。一般 5 分钟内完成，高峰期处理较慢请耐心等待，刷新本页或稍后回来查询。</p>';
    }else{
      h+='<p>应付金额：<b style="color:#E53917;font-size:18px">¥'+esc(d.price)+'</b></p>';
      if(d.wechatQr)h+='<div class="qr"><p class="small">微信扫码付款</p><img src="'+d.wechatQr+'"></div>';
      if(d.alipayQr)h+='<div class="qr"><p class="small">支付宝扫码付款</p><img src="'+d.alipayQr+'"></div>';
      if(d.paypalLink)h+='<p><a href="'+esc(d.paypalLink)+'" target="_blank">🌍 海外买家：用 PayPal 付款</a></p>';
      h+='<button id="paidBtn" style="margin-top:10px">我已付款</button><p class="small">付款时请备注你的订单号后四位，核对更快。</p>';
    }
    out.innerHTML=h;
    var pb=$('paidBtn');if(pb)pb.onclick=markPaid;
    startPoll();
  }catch(e){$('orderOut').innerHTML='<span class="warn">网络有点忙，请稍后再试</span>'}
}
async function markPaid(){
  try{const d=await api('/api/buy/paid',{orderNo:curOrder,contact:curContact});if(d.ok)showOrder();else alert(d.error||'提交失败')}
  catch(e){alert('网络有点忙，请稍后再试')}
}
function startPoll(){if(pollTimer)return;pollTimer=setInterval(function(){if(curOrder)showOrder()},20000)}
function stopPoll(){if(pollTimer){clearInterval(pollTimer);pollTimer=null}}
$('orderBtn').onclick=createOrder;
$('queryBtn').onclick=function(){var no=$('qOrderNo').value.trim(),c=$('qContact').value.trim();if(!no||!c){alert('请填写订单号和联系方式');return}curOrder=no;curContact=c;showOrder();$('orderCard').scrollIntoView({behavior:'smooth'})};
loadInfo();
</script>
</body></html>`;

// ---------- HTTP 服务 ----------
const sessions = new Set();
function isAdmin(req) { const t = (req.headers.cookie || '').match(/xhs_admin=([a-f0-9]+)/); return t && sessions.has(t[1]); }

const ADMIN_HTML = `<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>LU小红书保存助手 · 经营看板</title>
<style>
body{font-family:-apple-system,system-ui,sans-serif;margin:0;padding:22px;color:#20222a;background:linear-gradient(135deg,#FFF6EC,#FDEFF6,#EEF6FF);min-height:100vh}
h1{font-size:21px;margin:0 0 4px}
.sub{color:#8a8f98;font-size:12px;margin-bottom:14px}
input,button,textarea{font-size:14px;padding:6px 10px;border:1px solid #e5ddd2;border-radius:8px;background:#fff}
button{background:#20222a;color:#fff;cursor:pointer;border:none;padding:7px 14px}
button.ghost{background:#fff;color:#20222a;border:1px solid #e5ddd2}
table{border-collapse:collapse;width:100%;margin-top:10px}
td,th{border-bottom:1px solid #f0e7da;padding:6px 8px;font-size:13px;text-align:left}
.card{background:rgba(255,255,255,.88);border:1px solid #f3e4d3;border-radius:16px;padding:16px;margin:14px 0;box-shadow:0 8px 24px rgba(255,153,201,.14)}
pre{background:#faf3ea;padding:10px;border-radius:8px;white-space:pre-wrap}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:10px;margin:14px 0}
.kpi{border-radius:14px;padding:12px 14px}
.kpi .n{font-size:22px;font-weight:700}
.kpi .l{font-size:12px;color:#5c6068;margin-top:2px}
.p1{background:#FFD3E6}.p2{background:#FFF0B3}.p3{background:#CDEFFA}.p4{background:#D8F5E3}.p5{background:#E4DFFF}.p6{background:#FFE3C2}
.money{color:#E53917}.good{color:#0A6635}.warn{color:#E53917;font-weight:700}
details.card summary{cursor:pointer;font-weight:700;font-size:15px;list-style:none}
details.card summary::-webkit-details-marker{display:none}
.bar{height:8px;border-radius:4px;background:#87D7F5;display:inline-block;vertical-align:middle}
.small{font-size:12px;color:#8a8f98}
</style></head>
<body>
<div style="font-size:12px;letter-spacing:3px;color:#E53917;font-weight:700">LU MOMENT · XIAOHONGSHU</div>
<h1 style="font-size:26px">LU小红书保存助手 · 经营看板</h1>
<div class="sub">数据每 30 秒自动刷新 · <span id="updAt">未加载</span> <button class="ghost" onclick="loadStats()">立即刷新</button></div>
<div class="card" id="loginBox"><p>管理员口令（ADMIN_KEY）：</p><input id="pw" type="password" style="width:260px"> <button onclick="login()">登录</button> <span id="loginTip"></span></div>
<div id="main" style="display:none">
<div class="kpis">
<div class="kpi p1"><div class="n" id="kUsers">-</div><div class="l">今日使用人数</div></div>
<div class="kpi p2"><div class="n" id="kParses">-</div><div class="l">今日使用人次</div></div>
<div class="kpi p3"><div class="n" id="kAct">-</div><div class="l">今日新激活</div></div>
<div class="kpi p4"><div class="n" id="kGen">-</div><div class="l">今日发卡数</div></div>
<div class="kpi p5"><div class="n money" id="kRev">-</div><div class="l">今日营收（估算）</div></div>
<div class="kpi p6"><div class="n" id="kCost">-</div><div class="l">今日成本</div></div>
<div class="kpi p3"><div class="n money" id="kProfit">-</div><div class="l">今日净盈利（估算）</div></div>
<div class="kpi p4"><div class="n" id="kRate">-</div><div class="l">今日成功率 / 平均耗时</div></div>
</div>
<details class="card" open><summary>💰 余额与成本</summary><div id="balBox" style="margin-top:10px">加载中…</div></details>
<details class="card" open><summary>⚡ 缓存战绩（省钱系统）</summary><div id="cacheBox" style="margin-top:10px">加载中…</div></details>
<details class="card" id="claimsSec"><summary>🎫 小红书取卡（待核对 <span id="claimPending">0</span>）</summary><div id="claimsBox" style="margin-top:10px">加载中…</div><p class="sub">买家在取卡页提交订单号后会出现在这里。你先在千帆核对订单已付款，再点「一键发卡」——卡在点击时才生成并绑定该订单号。买家回取卡页凭订单号+联系方式查看卡密。</p></details>
<details class="card" id="ordersSec"><summary>🛍️ 购买订单（待发卡 <span id="orderPending">0</span>）</summary><div id="ordersBox" style="margin-top:10px">加载中…</div><p class="sub">购买页（/buy，其他平台上架用）的订单：买家下单付款后点「我已付款」会标 ⚡ 并推送你。核对到账后点「一键发卡」，卡会出现在买家订单页。</p></details>
<details class="card"><summary>💰 购买设置（收款码）</summary>
<p style="margin-top:10px">微信收款码 <input type="file" id="bcWxFile" accept="image/*"> <img id="bcWxPrev" style="width:64px;height:64px;object-fit:contain;vertical-align:middle;border:1px solid #eee;border-radius:8px"> <button class="ghost" id="bcWxClear">清除</button></p>
<p>支付宝收款码 <input type="file" id="bcAliFile" accept="image/*"> <img id="bcAliPrev" style="width:64px;height:64px;object-fit:contain;vertical-align:middle;border:1px solid #eee;border-radius:8px"> <button class="ghost" id="bcAliClear">清除</button></p>
<p>PayPal 收款链接 <input id="bcPaypal" style="width:340px" placeholder="https://www.paypal.com/paypalme/你的名字/25.9（可空）"> <button onclick="saveBuyCfg()">保存购买设置</button> <span id="bcTip"></span></p>
<p class="sub">收款码图片选好即自动保存（2MB 以内）。购买页 /buy 会显示已配置的收款方式；一个都没配时买家看到「支付通道维护中」。</p>
</details>
<details class="card"><summary>📈 近 7 天趋势</summary><div id="trendBox" style="margin-top:10px">加载中…</div></details>
<details class="card" open><summary>🪪 卡密管理</summary>
<p style="margin-top:10px"><b>生成卡密</b>　数量 <input id="n" type="number" value="5" style="width:70px"> 备注 <input id="note" style="width:200px" placeholder="如：买家昵称"> <button onclick="gen()">生成</button></p>
<pre id="newKeys">（新卡出现在这里）</pre>
<p><b>卡密列表</b>　<span class="small" id="cardMeta"></span> <input id="q" placeholder="搜卡号/备注" style="width:200px" oninput="refresh()"> <button class="ghost" onclick="refresh()">刷新</button></p>
<div id="list"></div>
</details>
<details class="card"><summary>👥 买家成本榜（累计解析成本 Top 10）</summary><div id="topCostBox" style="margin-top:10px">加载中…</div></details>
<details class="card"><summary>🔥 今日热门帖子</summary><div id="hotBox" style="margin-top:10px">加载中…</div></details>
<details class="card"><summary>⚠️ 今日失败记录</summary><div id="failBox" style="margin-top:10px">加载中…</div></details>
<details class="card"><summary>⚙️ 版本 / 更新 / 定价</summary>
<p style="margin-top:10px">latestVer <input id="cfgVer" type="number" step="0.1" style="width:80px"> 内部备注（不显示给买家） <input id="cfgNote" style="width:240px"> 更新链接（新版 iCloud 链接，只在签名更新页里显示给已验卡买家，不直接下发） <input id="cfgUrl" placeholder="新版快捷指令 iCloud 链接" style="width:240px"> 年卡售价 ¥ <input id="cfgPrice" type="number" step="0.1" style="width:80px"> 每卡月付费预算 ¥ <input id="cfgBudget" type="number" step="0.1" style="width:80px"> 每卡日解析上限 <input id="cfgCap" type="number" step="1" style="width:80px"> <button onclick="saveCfg()">保存</button> <span id="cfgTip"></span></p>
<p><label><input type="checkbox" id="cfgAppGate"> App 门禁（开启后解析必须经 LU Moment 校验，App 上架后再开）</label></p>
<p>取卡页安装链接 <input id="cfgSCUrl" style="width:340px" placeholder="最终销售版快捷指令 iCloud 链接（填了买家取卡后能看到安装按钮）"> <span class="sub">改完点上面「保存」一起生效</span></p>
</details>
</div>
<script>
async function api(p,o){const r=await fetch(p,Object.assign({headers:{'Content-Type':'application/json'}},o||{}));return r.json()}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;')}
function fmtT(s){if(!s)return '-';var d=new Date(s);if(isNaN(d))return String(s);var p=function(n){return (n<10?'0':'')+n};var t=new Date(d.getTime()+8*3600000);return t.getUTCFullYear()+'-'+p(t.getUTCMonth()+1)+'-'+p(t.getUTCDate())+' '+p(t.getUTCHours())+':'+p(t.getUTCMinutes())}
function fy(n){return '¥'+(Math.round((+n||0)*100)/100).toFixed(2)}
async function login(){const d=await api('/api/admin/login',{method:'POST',body:JSON.stringify({key:pw.value})});if(d.ok){loginBox.style.display='none';main.style.display='block';loadStats();refresh();loadCfg();loadClaims();loadOrders();loadBuyCfg();setInterval(function(){loadStats();loadClaims();loadOrders()},30000)}else loginTip.textContent=d.error||'口令错误'}
async function loadClaims(){const d=await api('/api/admin/claims');if(!d.ok)return;claimPending.textContent=d.pending;if(d.pending>0)claimsSec.open=true;claimsBox.innerHTML=d.claims.length?('<table><tr><th>提交时间</th><th>订单号</th><th>联系方式</th><th>状态</th><th>卡密</th><th>操作</th></tr>'+d.claims.map(function(c){var st=c.status==='issued'?'已发卡':(c.status==='rejected'?'已驳回':'待核对');var ops=c.status==='pending'?('<button data-issue="'+c.id+'">一键发卡</button> <button class="ghost" data-reject="'+c.id+'">驳回</button>'):'';return '<tr><td>'+esc(fmtT(c.createdAt))+'</td><td>'+esc(c.orderNo)+'</td><td>'+esc(c.contact)+'</td><td>'+st+'</td><td>'+esc(c.cardKey||'-')+'</td><td>'+ops+'</td></tr>'}).join('')+'</table>'):'暂无申请';claimsBox.querySelectorAll('[data-issue]').forEach(function(b){b.onclick=function(){issueClaim(b.getAttribute('data-issue'))}});claimsBox.querySelectorAll('[data-reject]').forEach(function(b){b.onclick=function(){rejectClaim(b.getAttribute('data-reject'))}})}
async function issueClaim(id){if(!confirm('确认这个订单已付款？点确认后立刻生成卡密，买家即可取卡。'))return;const d=await api('/api/admin/claims/issue',{method:'POST',body:JSON.stringify({id:id})});if(d.ok){loadClaims();refresh();loadStats()}else alert(d.error||'发卡失败')}
async function rejectClaim(id){if(!confirm('驳回这个申请？买家会看到「暂未通过系统核对」。'))return;await api('/api/admin/claims/reject',{method:'POST',body:JSON.stringify({id:id})});loadClaims()}
async function loadOrders(){const d=await api('/api/admin/orders');if(!d.ok)return;orderPending.textContent=d.pending;if(d.orders.some(function(o){return o.status==='pending'&&o.paidAt}))ordersSec.open=true;ordersBox.innerHTML=d.orders.length?('<table><tr><th>下单时间</th><th>订单号</th><th>联系方式</th><th>状态</th><th>卡密</th><th>操作</th></tr>'+d.orders.map(function(o){var st=o.status==='issued'?'已发卡':(o.status==='rejected'?'已驳回':(o.paidAt?'⚡已付款待发卡':'待付款'));var ops=o.status==='pending'?('<button data-oissue="'+o.id+'">一键发卡</button> <button class="ghost" data-oreject="'+o.id+'">驳回</button>'):'';return '<tr><td>'+esc(fmtT(o.createdAt))+'</td><td>'+esc(o.orderNo)+'</td><td>'+esc(o.contact)+'</td><td>'+st+'</td><td>'+esc(o.cardKey||'-')+'</td><td>'+ops+'</td></tr>'}).join('')+'</table>'):'暂无订单';ordersBox.querySelectorAll('[data-oissue]').forEach(function(b){b.onclick=function(){issueOrder(b.getAttribute('data-oissue'))}});ordersBox.querySelectorAll('[data-oreject]').forEach(function(b){b.onclick=function(){rejectOrder(b.getAttribute('data-oreject'))}})}
async function issueOrder(id){if(!confirm('确认这个订单已付款？点确认后立刻生成卡密，买家即可在订单页取卡。'))return;const d=await api('/api/admin/orders/issue',{method:'POST',body:JSON.stringify({id:id})});if(d.ok){loadOrders();refresh();loadStats()}else alert(d.error||'发卡失败')}
async function rejectOrder(id){if(!confirm('驳回这个订单？买家会看到「暂未核对到付款信息」。'))return;await api('/api/admin/orders/reject',{method:'POST',body:JSON.stringify({id:id})});loadOrders()}
var bcWx='',bcAli='';
async function loadBuyCfg(){const d=await api('/api/admin/buy-config');if(!d.ok)return;bcWx=d.wechatQr||'';bcAli=d.alipayQr||'';bcWxPrev.src=bcWx;bcAliPrev.src=bcAli;bcPaypal.value=d.paypalLink||''}
async function saveBuyCfg(){const d=await api('/api/admin/buy-config',{method:'POST',body:JSON.stringify({paypalLink:bcPaypal.value.trim()})});bcTip.textContent=d.ok?'已保存 ✅':(d.error||'保存失败')}
async function saveQr(){const d=await api('/api/admin/buy-config',{method:'POST',body:JSON.stringify({wechatQr:bcWx,alipayQr:bcAli})});bcTip.textContent=d.ok?'收款码已保存 ✅':(d.error||'保存失败')}
function bindQr(inputId,which){var el=document.getElementById(inputId);if(!el)return;el.onchange=function(){var f=el.files&&el.files[0];if(!f)return;if(f.size>2000000){alert('图片太大，请用 2MB 以内的收款码截图');return}var r=new FileReader();r.onload=function(){if(which==='wx'){bcWx=r.result;bcWxPrev.src=bcWx}else{bcAli=r.result;bcAliPrev.src=bcAli}saveQr()};r.readAsDataURL(f)}}
bindQr('bcWxFile','wx');bindQr('bcAliFile','ali');
var bcWxClearEl=document.getElementById('bcWxClear');if(bcWxClearEl)bcWxClearEl.onclick=function(){bcWx='';bcWxPrev.src='';saveQr()};
var bcAliClearEl=document.getElementById('bcAliClear');if(bcAliClearEl)bcAliClearEl.onclick=function(){bcAli='';bcAliPrev.src='';saveQr()};
async function loadStats(){const d=await api('/api/admin/stats');if(!d.ok)return;const t=d.today;
kUsers.textContent=t.users;kParses.textContent=t.parses;kAct.textContent=t.activations;kGen.textContent=t.generated;
kRev.textContent=fy(t.revenue);kCost.textContent=fy(t.cost);kProfit.textContent=fy(t.profit);
kRate.textContent=(t.successRate==null?'-':t.successRate+'%')+' / '+(t.avgMs==null?'-':(Math.round(t.avgMs/100)/10)+'s');
updAt.textContent='更新于 '+new Date().toLocaleTimeString();
const b=d.balance||{};
if(b.ok){let warn=(d.runwayDays!=null&&d.runwayDays<3)?' <span class="warn">⚠️ 余额不足 3 天用量，请及时充值</span>':'';balBox.innerHTML='TikHub 余额 <b class="money" style="font-size:18px">'+fy(b.rmb)+'</b> <span class="small">($'+b.usd+(b.freeUsd!=null?'，免费额度 $'+b.freeUsd:'')+'，'+esc(String(b.at||'').slice(0,16).replace('T',' '))+' 拉取)</span><br>按近 7 天日均成本推算还能撑 <b>'+(d.runwayDays==null?'—':d.runwayDays+' 天')+'</b>'+warn+'<br><span class="small">今日已调 TikHub '+t.tikhubCalls+' 次 · 今日成本 '+fy(t.cost)+' · 累计成本 '+fy(d.totals.cost)+' · 累计营收（估算） '+fy(d.totals.revenue)+' · 累计净盈利（估算） '+fy((d.totals.revenue||0)-(d.totals.cost||0))+'</span>'}
else balBox.innerHTML='TikHub 余额拉取失败：'+esc(b.error||'未知')+'<br><span class="small">今日已调 TikHub '+t.tikhubCalls+' 次 · 今日成本 '+fy(t.cost)+'</span>';
cacheBox.innerHTML='今日命中 <b>'+t.cacheHits+'</b> 次 · 命中率 <b>'+(t.cacheRate==null?'-':t.cacheRate+'%')+'</b> · 今日省下 <b class="good">'+fy(t.cacheSaved)+'</b><br><span class="small">累计命中 '+d.totals.cacheHits+' 次 · 累计省下 '+fy(d.totals.cacheSaved)+' · 当前缓存帖子约 '+d.totals.cacheEntries+' 篇（永久存，7 天自动刷新）</span>';
let mx=1;for(const s of d.series7)mx=Math.max(mx,s.parses);
trendBox.innerHTML='<table><tr><th>日期</th><th>人次</th><th></th><th>新激活</th><th>成本</th><th>营收</th></tr>'+d.series7.map(function(s){return '<tr><td>'+s.date+'</td><td>'+s.parses+'</td><td style="width:40%"><span class="bar" style="width:'+Math.round(s.parses/mx*100)+'%"></span></td><td>'+s.activations+'</td><td>'+fy(s.cost)+'</td><td>'+fy(s.revenue)+'</td></tr>'}).join('')+'</table>';
cardMeta.textContent='共 '+d.cards.total+' 张 · 已激活 '+d.cards.activated+' 张 · 未来 7 天到期 '+d.cards.expiring7+' 张';
topCostBox.innerHTML=d.cards.topCost.length?('<table><tr><th>卡密</th><th>备注</th><th>累计成本</th><th>本月付费</th><th>今日次数</th><th>使用次数</th><th>最近使用</th></tr>'+d.cards.topCost.map(function(c){return '<tr><td>'+esc(c.key)+(c.shareSuspect?' ⚠️疑似分享':'')+'</td><td>'+esc(c.note||'')+'</td><td>'+fy(c.cost)+'</td><td>'+fy(c.monthSpent||0)+'</td><td>'+(c.dayCount||0)+'</td><td>'+c.useCount+'</td><td>'+esc(String(c.lastUsedAt||'-').slice(0,16).replace('T',' '))+'</td></tr>'}).join('')+'</table>'):'暂无数据（部署后从新解析开始累计）';
hotBox.innerHTML=d.hot.length?('<table><tr><th>帖子</th><th>链接</th><th>今日被存</th></tr>'+d.hot.map(function(h){var u=(h.url&&h.url.indexOf('https://')===0)?h.url:'';return '<tr><td>'+(u?'<a href="'+esc(u)+'" target="_blank" rel="noopener">'+esc(h.title||h.id)+'</a>':esc(h.title||h.id))+'</td><td>'+(u?'<a href="'+esc(u)+'" target="_blank" rel="noopener">查看原帖</a>':'—')+'</td><td>'+h.n+' 次</td></tr>'}).join('')+'</table>'):'今天还没有解析记录';
failBox.innerHTML=t.failures.length?('<table><tr><th>时间</th><th>卡密</th><th>原因</th><th>链接</th></tr>'+t.failures.map(function(f){var u=(f.url&&f.url.indexOf('https://')===0)?f.url:'';return '<tr><td>'+esc(fmtT(f.t).slice(11))+'</td><td>'+esc(f.card||'')+'</td><td>'+esc(f.err||'')+'</td><td>'+(u?'<a href="'+esc(u)+'" target="_blank" rel="noopener">查看</a>':'—')+'</td></tr>'}).join('')+'</table>'):'今天没有失败记录 🎉';
}
async function loadCfg(){const d=await api('/api/admin/app-config');if(d.ok&&d.config){cfgVer.value=d.config.latestVer||0;cfgNote.value=d.config.updateNote||'';cfgUrl.value=d.config.updateUrl||'';cfgPrice.value=d.config.priceRmb||25.9;cfgBudget.value=(d.config.paidBudgetRmb!==undefined?d.config.paidBudgetRmb:1.5);cfgCap.value=(d.config.dailyCap!==undefined?d.config.dailyCap:200);cfgSCUrl.value=d.config.shortcutUrl||'';cfgAppGate.checked=!!d.config.appGate}}
async function saveCfg(){const d=await api('/api/admin/app-config',{method:'POST',body:JSON.stringify({latestVer:parseFloat(cfgVer.value)||0,updateNote:cfgNote.value,updateUrl:cfgUrl.value.trim(),priceRmb:parseFloat(cfgPrice.value)||25.9,paidBudgetRmb:parseFloat(cfgBudget.value)||0,dailyCap:parseInt(cfgCap.value)||0,shortcutUrl:cfgSCUrl.value.trim(),appGate:cfgAppGate.checked})});cfgTip.textContent=d.ok?'已保存 ✅':'保存失败'}
async function gen(){const d=await api('/api/admin/generate',{method:'POST',body:JSON.stringify({count:+n.value,note:note.value})});if(d.ok){newKeys.textContent=d.keys.join('\\n');refresh();loadStats()}else alert(d.error||'生成失败')}
async function refresh(){const d=await api('/api/admin/cards'+(q.value?'?q='+encodeURIComponent(q.value):''));if(!d.ok){list.innerHTML='未登录';return}
list.innerHTML='<table><tr><th>卡密</th><th>备注</th><th>状态</th><th>设备</th><th>激活</th><th>到期</th><th>剩余</th><th>次数</th><th>累计成本</th><th>操作</th></tr>'+d.cards.map(function(c){var st=c.status==='revoked'?'已作废':(!c.activatedAt?'未激活':(c.daysLeft===0?'已过期':'使用中'))+(c.shareSuspect?' ⚠️疑似分享':'');return '<tr><td>'+esc(c.key)+'</td><td>'+esc(c.note||'')+'</td><td>'+st+'</td><td>'+(c.deviceId?esc(String(c.deviceId).slice(0,12))+'…':'未绑定')+'</td><td>'+esc(fmtT(c.activatedAt))+'</td><td>'+esc(fmtT(c.expiresAt))+'</td><td>'+(c.daysLeft==null?'-':c.daysLeft+'天')+'</td><td>'+(c.useCount||0)+'</td><td>'+fy(c.costTotal||0)+'</td><td><button class="ghost" onclick="rev(\\''+c.key+'\\')">'+(c.status==='revoked'?'恢复':'作废')+'</button> '+(c.activatedAt&&c.deviceId?'<button class="ghost" onclick="unb(\\''+c.key+'\\')">解绑</button> ':'')+'<button class="ghost" onclick="del(\\''+c.key+'\\')">删除</button></td></tr>'}).join('')+'</table>'}
async function rev(k){await api('/api/admin/revoke',{method:'POST',body:JSON.stringify({key:k})});refresh()}
async function unb(k){if(!confirm('解绑这张卡的设备？解绑后买家可在任意设备重新激活，到期日不变。'))return;await api('/api/admin/unbind',{method:'POST',body:JSON.stringify({key:k})});refresh()}
async function del(k){if(!confirm('永久删除这张卡？删了不能恢复。'))return;await api('/api/admin/delete',{method:'POST',body:JSON.stringify({key:k})});refresh()}
</script></body></html>`
;

// ---------- v4.10 隐私政策页（LU Moment · App Store 提审必填公开链接；v4.10.3 压缩版：只保留苹果强制披露的数据类别与用途，不写实现做法，防同行照抄） ----------
const PRIVACY_HTML = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>LU Moment 隐私政策</title>
<style>body{font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;margin:0;padding:22px;color:#20222a;background:linear-gradient(135deg,#FFF6EC,#FDEFF6,#EEF6FF);min-height:100vh;line-height:1.75}.wrap{max-width:720px;margin:0 auto}.card{background:rgba(255,255,255,.9);border:1px solid #f3e4d3;border-radius:20px;padding:26px;margin:14px 0;box-shadow:0 8px 24px rgba(255,153,201,.14)}.eyebrow{font-size:12px;letter-spacing:3px;color:#E53917;font-weight:700}h1{font-size:28px;margin:6px 0 8px}h2{font-size:17px;margin-top:28px}p,li{font-size:15px;color:#4a423b}small{color:#8a8f98}</style></head>
<body><div class="wrap"><div class="card">
<div class="eyebrow">LU MOMENT · PRIVACY</div>
<h1>隐私政策</h1>
<p><small>最后更新：2026 年 12 月 10 日</small></p>
<p>LU Moment 是一款实况照片制作工具：把照片和视频配对，生成 iOS 认可的实况照片并存入你的相册；同时提供 Instagram 高清内容保存功能。本政策说明我们在提供这些功能时如何处理你的数据。</p>
<h2>一、数据说明</h2>
<p>LU Moment 制作实况照片全程在你的设备上完成：你交给 App 的照片和视频不会被上传，也不会被收集。</p>
<p>当你使用需要联网的功能时，App 或配套的快捷指令会向我们的服务器发送以下信息，用于验证你的年卡授权、生成你要保存的文件：年卡卡号、设备标识、你要保存的内容链接。以上信息不会出售、出租，也不会用于这些功能之外的目的。</p>
<p>如你使用 Instagram 相关功能：你输入的账号和密码只提交给 Instagram 官方，我们接触不到；登录状态只保存在你的设备上，退出登录即可清除。</p>
<p>为保障服务安全、防止滥用，服务器会短暂处理你访问时的网络地址。你提交的内容链接仅用于完成你发起的保存处理，不长期保存。</p>
<h2>二、我们不收集的</h2>
<p>不收集你的姓名、电话、通讯录和位置信息。App 没有接入任何第三方广告或数据统计服务。</p>
<h2>三、相册权限</h2>
<p>App 只申请「添加到相册」权限，用于把生成好的实况照片存入你的相册。App 不会浏览你的相册内容；你主动交给 App 处理的照片和视频，只按你的操作使用。</p>
<h2>四、数据保存与删除</h2>
<ul>
<li>年卡与设备的绑定记录会保存在我们这里，直到年卡到期，或你联系我们解绑为止。</li>
<li>生成好的实况照片只存在于你的相册中，删除照片即完成删除。</li>
<li>如需查询或删除与你相关的数据，可通过下方邮箱联系我们。</li>
</ul>
<h2>五、安全</h2>
<p>我们采取合理的技术措施保护数据安全；但任何网络传输与存储方式都无法保证绝对安全。</p>
<h2>六、未成年人</h2>
<p>本 App 不面向 13 岁以下儿童，也不会有意收集儿童的信息。</p>
<h2>七、联系我们</h2>
<p>邮箱：Yelanxxoo@gmail.com<br>客服微信：Yelan516_</p>
<h2>八、变更</h2>
<p>本政策如有变更，会在本页更新并注明日期。</p>
</div></div></body></html>`;

// v4122: /healthz 状态接口（build/platformHealth/lastTraces/counts，不含卡密/链接）
const BUILD = 'v4126-thin16';
const traceRing = [];
const platformHealth = {};
const healthCounts = { activateOk: 0, activateFail: 0, checkOk: 0, checkFail: 0, parseOk: 0, parseFail: 0 };
let lastRequestAt = null, lastRequestStage = '';
function traceRecord(platform, stage, ok, detail) {
  const at = new Date().toISOString();
  lastRequestAt = at; lastRequestStage = stage;
  const clean = String(detail || '').replace(/https?:\/\/\S+/g, '').replace(/XHS-[A-Za-z0-9-]+/g, '').slice(0, 120);
  traceRing.push({ at, platform, stage, ok: !!ok, detail: clean });
  if (traceRing.length > 50) traceRing.shift();
  const h = platformHealth[platform] || (platformHealth[platform] = { okCount: 0, failCount: 0, lastOkAt: null, lastFailAt: null, lastFailStage: '', source: 'traffic' });
  if (ok) { h.okCount++; h.lastOkAt = at; } else { h.failCount++; h.lastFailAt = at; h.lastFailStage = stage; }
  const key = stage + (ok ? 'Ok' : 'Fail');
  if (key in healthCounts) healthCounts[key]++;
}


// v4126-thin16 全程记录（Jn 2026-12-19 问：买家点击后中断/失败/成功都要能查真实原因）：
// 每次 /api/slim 生成运行编号，验卡/须知/链接/解析/选菜单/下发计划各阶段记进同一条记录，
// App 下载结束可 POST /api/run-report 补报用时/首数据/最慢段/错误码。记录异步写 Redis 独立 key
// （lu-xhs-saver:run:<id>，30 天过期），不等待、不新增付费解析，写失败不影响保存。
// 成本闸：本实例单日记录写入超过 5000 次后只写失败/慢解析/App 补报，成功记录先停，功能照常。
// healthz 只露脱敏摘要（编号/阶段/模式/耗时，无卡密/链接/IP）；完整记录凭 ADMIN_KEY 查
// GET /api/run-trace?id=<编号>&k=<ADMIN_KEY>（瘦版需在 Render 补 ADMIN_KEY 环境变量，
// /api/admin/* 在瘦版仍被守卫 403，不会因此打开后台）。
const RUN_TRACE_TTL_SEC = 30 * 24 * 3600;
const RUN_TRACE_DAILY_WRITE_CAP = 5000;
const runTraceMem = new Map(); // 无 Redis 时的本地兜底（开发/模拟）
const lastRuns = []; // 脱敏摘要环，healthz 展示
let runTraceWriteDay = '', runTraceWritesToday = 0;
function newRunId() {
  return 'R' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();
}
function runTraceAllowed(important) {
  const day = new Date().toISOString().slice(0, 10);
  if (runTraceWriteDay !== day) { runTraceWriteDay = day; runTraceWritesToday = 0; }
  if (!important && runTraceWritesToday >= RUN_TRACE_DAILY_WRITE_CAP) return false;
  runTraceWritesToday++;
  return true;
}
function runSummary(run) {
  const last = run.events[run.events.length - 1] || {};
  return { id: run.id, at: run.updatedAt, stage: last.stage || '', ok: last.ok !== false,
    mode: run.mode || '', ms: run.ms || null, cached: run.cached ?? null,
    media: run.mediaCount ?? null, err: run.err || '' };
}
function runTraceSave(run, important) {
  try {
    run.updatedAt = new Date().toISOString();
    const sum = runSummary(run);
    const ix = lastRuns.findIndex((x) => x.id === run.id);
    if (ix >= 0) lastRuns[ix] = sum; else lastRuns.push(sum);
    while (lastRuns.length > 10) lastRuns.shift();
    if (!runTraceAllowed(!!important)) return;
    const raw = JSON.stringify(run).slice(0, 8000);
    if (USE_REDIS && redisReady) {
      redisCmd(['SET', 'lu-xhs-saver:run:' + run.id, raw, 'EX', String(RUN_TRACE_TTL_SEC)])
        .catch((e) => console.log('[run-trace] save FAIL ' + String((e && e.message) || e).slice(0, 80)));
    } else {
      runTraceMem.set(run.id, raw);
      while (runTraceMem.size > 200) runTraceMem.delete(runTraceMem.keys().next().value);
    }
  } catch {}
}
function runEvent(run, stage, ok, extra, important) {
  try {
    const ev = { t: Date.now(), stage, ok: !!ok };
    if (extra && typeof extra === 'object') {
      for (const k of ['ms','cached','media','mode','err','bytes','firstMs','slowSegMs','errorCode','w','h','items']) {
        if (extra[k] !== undefined && extra[k] !== null) ev[k] = typeof extra[k] === 'string' ? extra[k].slice(0, 160) : extra[k];
      }
    }
    run.events.push(ev);
    if (run.events.length > 24) run.events.splice(0, run.events.length - 24);
    if (ev.ms !== undefined) run.ms = ev.ms;
    if (ev.cached !== undefined) run.cached = ev.cached;
    if (ev.media !== undefined) run.mediaCount = ev.media;
    if (ev.mode) run.mode = ev.mode;
    if (!ok && ev.err) run.err = ev.err;
    runTraceSave(run, important || !ok);
  } catch {}
}
async function runTraceLoad(id) {
  try {
    let raw = null;
    if (USE_REDIS && redisReady) raw = await redisCmd(['GET', 'lu-xhs-saver:run:' + id]);
    else raw = runTraceMem.get(id) || null;
    if (!raw) return null;
    const run = JSON.parse(raw);
    return run && Array.isArray(run.events) ? run : null;
  } catch { return null; }
}

// ---------- v4126 瘦版指令（纯附加：旧端点/旧指令响应逐字不变） ----------
// 两段式：POST /api/slim 解析一次并下发菜单文本+计划令牌；买家选完菜单后
// POST /api/slim-plan 带令牌+所选菜单文字，服务器按令牌取已解析结果下发执行计划，
// 不重复解析、不新增付费调用（仅「实况照片」模式按原规则按需升级原声，与旧指令一致）。
// 菜单/文件名/备忘录排版/署名/提示文案全部服务器下发，瘦版指令只做本地执行。
const SLIM_MENU = [
['🌸 一键全存 · 全部保存', 'all'],
['💾 存到文件 · 文件归档', 'files'],
['📸 保存图片 · 原图超清', 'images'],
['🎬 保存视频 · 原画画质', 'video'],
['🖼️ 保存封面 · 原图超清', 'cover'],
['🎧 提取音频 · 原声提取', 'audio'],
['📋 复制文案 · 标题正文', 'copy'],
['◎ 实况照片 · 动态 Live 图', 'live'],
['📥 备份到备忘录 · 全部保存', 'memo'],
['🎞️ 视频预览拼图 · 分镜网格', 'collage'],
['💬 热门评论 · 点赞最高', 'comments'],
['📋 使用须知 · 随时查看', 'notice'],
['💌 反馈给卖家', 'feedback'],
];
const SLIM_MENU_PROMPT = '📕 LU小红书保存助手为你：';
// 使用须知（Jn 2026-12-19 确认文案，原样下发）：首次运行弹窗 + 菜单常驻项共用。
const SLIM_NOTICE_TEXT = '支持小红书最高 4K 原画、实况live照片、图片、封面、文案、热门评论保存。\n功能：一键全存、存到文件、提取音频、复制文案、备份到备忘录、反馈给卖家\n\n🌐 官网 lumoment.cn\n\n— 📕 LU红书助手 @Yelan516_';
const slimPlans = new Map(); // token -> {result, url, text, cardKey, at}
function slimCleanTitle(text) {
return String((text && (text.title || String(text.body || '').split(/\r?\n/)[0] || text.author)) || '')
.replace(/[\/\\:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function slimMemoText(result, url) {
const t = (result && result.text) || {};
const title = slimCleanTitle(t);
const lines = ['【小红书】' + (title || '未命名')];
if (t.author) lines.push('作者：' + t.author);
const m = (result && result.meta) || null;
if (m) {
const bits = [];
if (m.publishedAt) bits.push('发布时间：' + m.publishedAt);
if (m.likes!= null) bits.push('点赞：' + m.likes);
if (m.collects!= null) bits.push('收藏：' + m.collects);
if (m.comments!= null) bits.push('评论：' + m.comments);
if (m.shares!= null) bits.push('分享：' + m.shares);
if (bits.length) lines.push(bits.join(' · '));
}
if (t.body) lines.push('', String(t.body).trim());
if (url) lines.push('', '原文链接：' + url);
lines.push('', '#小红书 #LU红书助手', '— LU红书助手 @Yelan516_');
return lines.join('\n');
}

// ---------- v4126-thin4 服务器转 PNG（小图转、大图保持原图） ----------
// 阈值：像素数 w*h <= 600 万转 PNG；>600 万保持原图直存（真机样本 1080x9720
// 3.3MB JPEG 转 PNG 会变几十 MB，Jn 定大图保持原图）。w/h 缺失的图（评论图）
// 也走代理，代理端按字节判断：>2MB 原字节下发，<=2MB 转。实况配对静图不转、
// 视频不转。PNG/GIF 原文件代理端原字节下发；JPEG/WebP/HEIC/AVIF 转 PNG
// （像素不变、文件变大，不声称提高画质，与 LU 同口径）。
const IMG_PNG_MAX_PIXELS = 6000000;
const IMG_PNG_MAX_BYTES_UNKNOWN = 2 * 1024 * 1024;
const IMG_PNG_DOWNLOAD_CAP = 30 * 1024 * 1024;
function imgMagicFormat(buf) {
  if (!buf || buf.length < 12) return '';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (buf.toString('latin1', 0, 6) === 'GIF87a' || buf.toString('latin1', 0, 6) === 'GIF89a') return 'gif';
  const brand = buf.toString('latin1', 4, 12);
  if (/^ftyp(heic|heix|hevc|heim|heis|hevm|hevs|mif1|mif2|msf1)/.test(brand)) return 'heic';
  if (/^ftyp(avif|avis)/.test(brand)) return 'avif';
  return '';
}
let lastImgPng = null;
let imgPngChain = Promise.resolve();
const imgPngInflight = new Map();
function transcodeImageToPngFile(buf, fmt) {
  if (!FFMPEG_BIN || !buf || !buf.length) return Promise.resolve(null);
  const key = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32);
  const flying = imgPngInflight.get(key);
  if (flying) return flying;
  const dst = '/tmp/lu-xhs-png-' + key + '.png';
  const job = imgPngChain.then(async () => {
    const t0 = Date.now();
    try { const st = fs.statSync(dst); if (st.size > 512 && Date.now() - st.mtimeMs < 6 * 3600 * 1000) { lastImgPng = { at: new Date().toISOString(), fmt: fmt || '', inBytes: buf.length, outBytes: st.size, ms: Date.now() - t0, cache: 1 }; return { file: dst, size: st.size }; } } catch {}
    const src = '/tmp/lu-xhs-png-in-' + key + '-' + process.pid;
    const tmpOut = dst + '.tmp' + process.pid;
    try {
      fs.writeFileSync(src, buf);
      await new Promise((resolve, reject) => {
        let ff;
        try { ff = spawn(FFMPEG_BIN, ['-v', 'error', '-y', '-threads', '1', '-i', src, '-frames:v', '1', '-compression_level', '1', '-pred', 'up', '-pix_fmt', 'rgb24', '-f', 'image2', '-vcodec', 'png', tmpOut]); }
        catch (e) { return reject(e); }
        const to = setTimeout(() => { try { ff.kill('SIGKILL'); } catch {} reject(new Error('png timeout')); }, 60000);
        ff.stderr.on('data', () => {});
        ff.on('error', e => { clearTimeout(to); reject(e); });
        ff.on('close', code => { clearTimeout(to); code === 0 ? resolve() : reject(new Error('png exit ' + code)); });
      });
      const fd = fs.openSync(tmpOut, 'r'); const head = Buffer.alloc(12); fs.readSync(fd, head, 0, 12, 0); fs.closeSync(fd);
      if (imgMagicFormat(head) !== 'png') throw new Error('png magic mismatch');
      fs.renameSync(tmpOut, dst);
      const st = fs.statSync(dst);
      lastImgPng = { at: new Date().toISOString(), fmt: fmt || '', inBytes: buf.length, outBytes: st.size, ms: Date.now() - t0, cache: 0 };
      return { file: dst, size: st.size };
    } catch (e) {
      try { fs.unlinkSync(tmpOut); } catch {}
      console.log('[img-png] transcode FAIL fmt=' + fmt + ' ' + String((e && e.message) || e).slice(0, 80));
      return null;
    } finally { try { fs.unlinkSync(src); } catch {} }
  });
  imgPngChain = job.catch(() => {});
  imgPngInflight.set(key, job);
  job.then(() => imgPngInflight.delete(key), () => imgPngInflight.delete(key));
  return job;
}
// 上游白名单：只允许小红书图床（原图 ci.xiaohongshu.com、评论图/封面 *.xhscdn.com）。
// XHS_IMG_PNG_ALLOW_LOCAL=1 仅供本地测试放行 localhost，正式部署不要设。
function imgPngHostAllowed(urlStr) {
  let u;
  try { u = new URL(urlStr); } catch { return false; }
  const host = u.hostname.toLowerCase();
  if (process.env.XHS_IMG_PNG_ALLOW_LOCAL === '1' && (host === 'localhost' || host === '127.0.0.1')) return u.protocol === 'http:' || u.protocol === 'https:';
  if (u.protocol !== 'https:') return false;
  return host === 'ci.xiaohongshu.com' || host.endsWith('.xhscdn.com') || host.endsWith('.xiaohongshu.com');
}
// 签名 token：绑定上游 url + 字节判断标记 + 1 小时过期，密钥复用 updateTokenSecret
// （环境变量或 data 持久化密钥，不新增环境变量要求）。
function signImgPngToken(url, byteJudge) {
  if (!updateTokenSecret()) { try { normalizeData(); } catch {} }
  const payload = Buffer.from(JSON.stringify({ u: url, b: byteJudge ? 1 : 0, exp: Math.floor(Date.now() / 1000) + 3600 }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', updateTokenSecret()).update('imgpng:' + payload).digest('base64url');
  return payload + '.' + sig;
}
function verifyImgPngToken(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    if (!updateTokenSecret()) { try { normalizeData(); } catch {} }
    const expect = crypto.createHmac('sha256', updateTokenSecret()).update('imgpng:' + parts[0]).digest('base64url');
    const a = Buffer.from(expect), b = Buffer.from(parts[1]);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const p = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (!p || typeof p.u !== 'string' || typeof p.exp !== 'number' || p.exp <= Math.floor(Date.now() / 1000)) return null;
    return p;
  } catch { return null; }
}
// 计划层改写：小图（或尺寸未知）改本站签名代理，大图/非白名单/无 origin 保持原地址。
function imgPngPlanUrl(origin, url, w, h) {
  if (!origin || !url || !imgPngHostAllowed(url)) return url;
  const px = (Number(w) > 0 && Number(h) > 0) ? Number(w) * Number(h) : 0;
  if (px > IMG_PNG_MAX_PIXELS) return url;
  return origin + '/api/img-png?t=' + signImgPngToken(url, !px);
}
// ---------- v4126-thin9 视频预览拼图（Jn 2026-12-19：和 LU 那边一样） ----------
// 图文笔记图片拼格、视频笔记抽帧拼格，服务器 ffmpeg 生成 PNG，指令只存
// albumItems 一项不用改。格 360x360 正方形裁切；2 张 2x1、3-4 张 2x2、
// 5-6 张 3x2、7-9 张 3x3，不足格黑底补齐（不重复图片冒充内容）；单图不拼，
// 计划层直接走 thin3 转 PNG 规则。视频 ffmpeg 直接读 https 流抽帧不整文件
// 下载，失败降级封面；无 ffmpeg 降级第一张/封面原图，保存不失败。成品磁盘
// 缓存 6h + 与转 PNG 共用串行队列 + 同内容合并，模式同 img-png。
let lastCollage = null;
let lastCollagePlan = null; // thin7 起拼图计划诊断（不含完整地址/卡密）
const collageInflight = new Map();
function ffmpegQueue(fn) {
  const job = imgPngChain.then(fn);
  imgPngChain = job.catch(() => {});
  return job;
}
const collageTokenStore = new Map(); // thin10 短 id 存储：9 图 URL 全塞 token 会超长被截断致 403
function signCollageToken(payloadObj) {
  if (!updateTokenSecret()) { try { normalizeData(); } catch {} }
  const id = crypto.randomBytes(9).toString('base64url');
  collageTokenStore.set(id, { payload: payloadObj, exp: Date.now() + 15 * 60 * 1000 });
  for (const [k, v] of collageTokenStore) if (v.exp < Date.now()) collageTokenStore.delete(k);
  const sig = crypto.createHmac('sha256', updateTokenSecret()).update('collage:' + id).digest('base64url');
  return id + '.' + sig;
}
function verifyCollageToken(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    if (!updateTokenSecret()) { try { normalizeData(); } catch {} }
    const expect = crypto.createHmac('sha256', updateTokenSecret()).update('collage:' + parts[0]).digest('base64url');
    const a = Buffer.from(expect), b = Buffer.from(parts[1]);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    let p = null;
    const stored = collageTokenStore.get(parts[0]);
    if (stored) {
      if (stored.exp < Date.now()) { collageTokenStore.delete(parts[0]); return null; }
      p = Object.assign({}, stored.payload);
    } else {
      // 兼容旧长 token（部署切换瞬间在途请求）
      p = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      if (!p || typeof p.exp !== 'number' || p.exp <= Math.floor(Date.now() / 1000)) return null;
    }
    if (p.k === 'img') {
      if (!Array.isArray(p.imgs) || !p.imgs.length) return null;
      p.imgs = p.imgs.filter((x) => typeof x === 'string' && imgPngHostAllowed(x)).slice(0, 9);
      if (!p.imgs.length) return null;
    } else if (p.k === 'vid') {
      if (typeof p.v !== 'string' || !imgPngHostAllowed(p.v)) return null;
      if (p.cover != null && (typeof p.cover !== 'string' || !imgPngHostAllowed(p.cover))) p.cover = null;
    } else return null;
    return p;
  } catch { return null; }
}
function collageGrid(n) {
  if (n <= 2) return { cols: 2, rows: 1 };
  if (n <= 4) return { cols: 2, rows: 2 };
  if (n <= 6) return { cols: 3, rows: 2 };
  return { cols: 3, rows: 3 };
}
async function fetchCapped(url, cap, opts) {
  // thin10：总超时 + 无进展超时（默认 20 秒无数据中止），慢上游不许挂住指令
  const totalMs = (opts && opts.timeoutMs) || 60000;
  const idleMs = (opts && opts.idleMs) || 20000;
  const minSpeed = (opts && opts.minSpeedBps) || 0;
  const fetchT0 = Date.now();
  const ctl = new AbortController();
  const totalTo = setTimeout(() => ctl.abort(new Error('download total timeout')), totalMs);
  let idleTo = setTimeout(() => ctl.abort(new Error('download idle timeout')), idleMs);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Referer': 'https://www.xiaohongshu.com/', 'Accept': '*/*' }, signal: ctl.signal });
    if (!r.ok || !r.body) throw new Error('upstream HTTP ' + r.status);
    if (r.url && r.url !== url && !imgPngHostAllowed(r.url)) throw new Error('redirect host not allowed');
    const chunks = [];
    let size = 0;
    for await (const chunk of r.body) {
      clearTimeout(idleTo);
      idleTo = setTimeout(() => ctl.abort(new Error('download idle timeout')), idleMs);
      size += chunk.length;
      if (size > cap) throw new Error('too large');
      if (minSpeed && Date.now() - fetchT0 > 5000 && size / ((Date.now() - fetchT0) / 1000) < minSpeed) throw new Error('download too slow');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } finally { clearTimeout(totalTo); clearTimeout(idleTo); }
}
function runFfmpeg(args, timeoutMs) {
  return new Promise((resolve, reject) => {
    let ff, timedOut = false, settled = false;
    const done = (fn, v) => { if (!settled) { settled = true; fn(v); } };
    try { ff = spawn(FFMPEG_BIN, args); } catch (e) { return reject(new Error('ffmpeg spawn fail ' + (e && e.message))); }
    let err = '';
    const to = setTimeout(() => { timedOut = true; try { ff.kill('SIGKILL'); } catch {} }, timeoutMs);
    ff.stderr.on('data', (d) => { if (err.length < 65536) err += d; });
    ff.on('error', (e) => { clearTimeout(to); done(reject, new Error('ffmpeg spawn error ' + (e && e.code || '') + ' ' + (e && e.message) + ' ' + sanitizeFfmpegErr(err))); });
    ff.on('close', (code, signal) => {
      clearTimeout(to);
      if (code === 0 && !timedOut) return done(resolve, err);
      done(reject, new Error('ffmpeg exit=' + code + ' signal=' + (signal || 'none')
        + ' timeout=' + (timedOut ? timeoutMs + 'ms' : 'no') + ' ' + sanitizeFfmpegErr(err)));
    });
  });
}
// thin8：sns-video CDN 可能校验请求头，ffmpeg 直读必须带浏览器 UA + Referer，
// 否则 403/断流（thin7 真机抽帧失败降级封面）。重定向由 ffmpeg http 层跟随。
const FFMPEG_HTTP_HEADERS = 'User-Agent: ' + UA + '\r\nReferer: https://www.xiaohongshu.com/\r\nAccept: */*\r\n';
function ffmpegHttpInputArgs(url) {
  return ['-headers', FFMPEG_HTTP_HEADERS, '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5', '-i', url];
}
function sanitizeFfmpegErr(err) {
  return String(err || '').replace(/https?:\/\/\S+/g, '[url]').replace(/\s+/g, ' ').trim().slice(-120);
}
let lastCollageFail = null; // thin8 最近一次拼图失败阶段（脱敏，不含地址）
// 视频时长：无 ffprobe，用 ffmpeg -i 的 stderr Duration 行；拿不到返回 0
async function probeDurationSec(url) {
  try {
    const err = await new Promise((resolve) => {
      let ff;
      try { ff = spawn(FFMPEG_BIN, ['-v', 'info'].concat(ffmpegHttpInputArgs(url))); } catch { return resolve(''); }
      let out = '';
      const to = setTimeout(() => { try { ff.kill('SIGKILL'); } catch {} resolve(out); }, 6000);
      ff.stderr.on('data', (d) => { if (out.length < 65536) out += d; });
      ff.on('error', () => { clearTimeout(to); resolve(out); });
      ff.on('close', () => { clearTimeout(to); resolve(out); });
    });
    const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err);
    if (!m) return { dur: 0, err: sanitizeFfmpegErr(err) };
    return { dur: Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]), err: '' };
  } catch (e) { return { dur: 0, err: sanitizeFfmpegErr(e && e.message) }; }
}
async function buildCollageFile(p, dst, deadline) {
  const stageT0 = Date.now();
  let downloadMs = 0, frameMs = 0;
  const remainMs = () => deadline ? Math.max(0, deadline - Date.now()) : 150000;
  const tmpOut = dst + '.tmp' + process.pid;
  const tmpIns = [];
  try {
    let tiles = 9, inBytes = 0;
    if (p.k === 'img') {
      const bufs = [];
      for (const u of p.imgs) {
        try { const dlT0 = Date.now(); const buf = await fetchCapped(u, IMG_PNG_DOWNLOAD_CAP, { timeoutMs: Math.max(5000, remainMs() - 10000) }); downloadMs += Date.now() - dlT0; inBytes += buf.length; bufs.push(buf); }
        catch (e) { /* thin10 单张失败跳过，不整单失败 */ }
      }
      if (!bufs.length) { const e = new Error('all images download failed'); e.failStage = 'download'; throw e; }
      const { cols, rows } = collageGrid(bufs.length);
      tiles = bufs.length;
      const args = ['-v', 'error', '-y', '-threads', '1'];
      bufs.forEach((buf, i) => {
        const f = '/tmp/lu-xhs-collage-in-' + process.pid + '-' + i;
        fs.writeFileSync(f, buf);
        tmpIns.push(f);
        args.push('-i', f);
      });
      const pads = cols * rows - bufs.length;
      for (let i = 0; i < pads; i++) args.push('-f', 'lavfi', '-i', 'color=c=black:size=360x360');
      const filters = [];
      for (let i = 0; i < cols * rows; i++) {
        filters.push(i < bufs.length
          ? '[' + i + ':v]scale=360:360:force_original_aspect_ratio=increase,crop=360:360,setsar=1[t' + i + ']'
          : '[' + i + ':v]setsar=1[t' + i + ']');
      }
      const layout = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) layout.push((c * 360) + '_' + (r * 360));
      filters.push(Array.from({ length: cols * rows }, (_, i) => '[t' + i + ']').join('')
        + 'xstack=inputs=' + (cols * rows) + ':layout=' + layout.join('|') + '[out]');
      args.push('-filter_complex', filters.join(';'), '-map', '[out]', '-frames:v', '1',
        '-compression_level', '1', '-pred', 'up', '-pix_fmt', 'rgb24', '-f', 'image2', '-vcodec', 'png', tmpOut);
      const frT0 = Date.now(); await runFfmpeg(args, Math.max(5000, Math.min(90000, remainMs() - 2000))); frameMs = Date.now() - frT0;
    } else {
      // thin9 逐帧抽取：thin8 真机 0/9、1.6 秒放弃、exit null（信号杀死），
      // 3 路并行 ffmpeg 在 Render Free 512MB 上疑似 OOM。改顺序抽帧（同时
      // 只跑 1 个 ffmpeg），先把视频下载到 /tmp 本地抽（上限 100MB、带
      // UA/Referer），下载失败/超限再 http 直读逐帧。固定时间点优先，
      // 时长探测只作长视频 spread 优化，探测失败绝不降级。
      let localVideo = '';
      const dlT0 = Date.now();
      try {
        const buf = await fetchCapped(p.v, 30 * 1024 * 1024, { timeoutMs: Math.max(5000, Math.min(20000, remainMs() - 20000)), idleMs: 15000, minSpeedBps: 200 * 1024 });
        localVideo = '/tmp/lu-xhs-collage-video-' + process.pid;
        fs.writeFileSync(localVideo, buf);
        tmpIns.push(localVideo);
        inBytes = buf.length;
      } catch (e) { localVideo = ''; }
      downloadMs = Date.now() - dlT0;
      const probe = remainMs() > 15000 ? await probeDurationSec(localVideo || p.v) : { dur: 0, err: 'probe skipped (deadline)' };
      const dur = probe.dur;
      const times = dur > 0
        ? Array.from({ length: 9 }, (_, i) => Math.max(0.1, dur * (i + 0.5) / 9))
        : [0.3, 0.8, 1.3, 1.8, 2.4, 3.2, 5, 8, 12];
      const frameFiles = [];
      const frameErrs = [];
      const frT0 = Date.now();
      for (let i = 0; i < times.length; i++) {
        const gotSoFar = frameFiles.filter(Boolean).length;
        if (remainMs() < 8000) { frameErrs.push('t=' + times[i] + ' deadline'); break; }
        if (gotSoFar >= 4 && remainMs() < 20000) break;
        const f = '/tmp/lu-xhs-collage-frame-' + process.pid + '-' + i + '.png';
        tmpIns.push(f);
        const inputArgs = localVideo ? ['-i', localVideo] : ffmpegHttpInputArgs(p.v);
        try {
          await runFfmpeg(['-v', 'error', '-y', '-threads', '1', '-ss', times[i].toFixed(2)]
            .concat(inputArgs)
            .concat(['-an', '-frames:v', '1', '-vf', 'scale=360:360:force_original_aspect_ratio=increase,crop=360:360,setsar=1',
              '-compression_level', '1', '-pred', 'up', '-pix_fmt', 'rgb24', '-f', 'image2', '-vcodec', 'png', f]),
            Math.max(3000, Math.min(15000, remainMs() - 6000)));
          let st = null;
          try { st = fs.statSync(f); } catch {}
          if (st && st.size > 512) frameFiles[i] = f;
          else frameErrs.push('t=' + times[i].toFixed(2) + ' no frame (past end?)');
        } catch (e) { frameErrs.push('t=' + times[i] + ' ' + sanitizeFfmpegErr(e && e.message)); }
      }
      frameMs = Date.now() - frT0;
      const got = frameFiles.filter(Boolean);
      if (got.length < 4) {
        const e = new Error('frames ' + got.length + '/9 dl=' + (localVideo ? 'local' : 'http')
          + ' dur=' + (dur || 0) + ' first: ' + (frameErrs[0] || probe.err || '')
          + ' last: ' + (frameErrs[frameErrs.length - 1] || ''));
        e.failStage = 'frame';
        throw e;
      }
      tiles = got.length;
      const { cols, rows } = collageGrid(got.length);
      const args = ['-v', 'error', '-y', '-threads', '1'];
      got.forEach((f) => args.push('-i', f));
      const pads = cols * rows - got.length;
      for (let i = 0; i < pads; i++) args.push('-f', 'lavfi', '-i', 'color=c=black:size=360x360');
      const filters = [];
      for (let i = 0; i < cols * rows; i++) filters.push('[' + i + ':v]setsar=1[t' + i + ']');
      const layout = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) layout.push((c * 360) + '_' + (r * 360));
      filters.push(Array.from({ length: cols * rows }, (_, i) => '[t' + i + ']').join('')
        + 'xstack=inputs=' + (cols * rows) + ':layout=' + layout.join('|') + '[out]');
      args.push('-filter_complex', filters.join(';'), '-map', '[out]', '-frames:v', '1',
        '-compression_level', '1', '-pred', 'up', '-pix_fmt', 'rgb24', '-f', 'image2', '-vcodec', 'png', tmpOut);
      try { await runFfmpeg(args, Math.max(3000, Math.min(20000, remainMs() - 1000))); }
      catch (e) { e.failStage = 'tile'; throw e; }
    }
    const fd = fs.openSync(tmpOut, 'r'); const head = Buffer.alloc(12); fs.readSync(fd, head, 0, 12, 0); fs.closeSync(fd);
    if (imgMagicFormat(head) !== 'png') throw new Error('collage magic mismatch');
    fs.renameSync(tmpOut, dst);
    const st = fs.statSync(dst);
    return { file: dst, size: st.size, tiles, inBytes, downloadMs, frameMs };
  } catch (e) {
    try { fs.unlinkSync(tmpOut); } catch {}
    lastCollageFail = { at: new Date().toISOString(), kind: p.k, downloadMs, frameMs,
      failStage: (e && e.failStage) || 'tile',
      failMsg: String((e && e.message) || '').replace(/https?:\/\/\S+/g, '[url]').replace(/\s+/g, ' ').trim().slice(-300) };
    console.log('[collage] build FAIL kind=' + p.k + ' stage=' + lastCollageFail.failStage + ' ' + lastCollageFail.failMsg.slice(0, 80));
    return null;
  } finally {
    tmpIns.forEach((f) => { try { fs.unlinkSync(f); } catch {} });
  }
}
const collagePrewarmKeys = new Set();
function collageKeyOf(p) {
  return crypto.createHash('sha256')
    .update(JSON.stringify(p.k === 'img' ? { k: p.k, imgs: p.imgs } : { k: p.k, v: p.v }))
    .digest('hex').slice(0, 32);
}
function collageFile(p, opts) {
  if (!FFMPEG_BIN) return Promise.resolve(null);
  const prewarm = !!(opts && opts.prewarm);
  const waitMs = (opts && opts.waitMs) || 45000;
  const key = collageKeyOf(p);
  let job = collageInflight.get(key);
  const hitPrewarm = !!job && collagePrewarmKeys.has(key);
  if (!job) {
    if (prewarm) collagePrewarmKeys.add(key);
    const dst = '/tmp/lu-xhs-collage-' + key + '.png';
    // thin10 硬截止：后台任务最多跑 150 秒（预热可先跑），指令端只等 45 秒
    const deadline = Date.now() + (prewarm ? 120000 : 50000);
    job = ffmpegQueue(async () => {
      const t0 = Date.now();
      try {
        const st = fs.statSync(dst);
        if (st.size > 512 && Date.now() - st.mtimeMs < 6 * 3600 * 1000) {
          lastCollage = { at: new Date().toISOString(), kind: p.k, tiles: p.k === 'img' ? p.imgs.length : 9, inBytes: 0, outBytes: st.size, ms: Date.now() - t0, cache: 1, prewarm: hitPrewarm || prewarm ? 1 : 0 };
          return { file: dst, size: st.size, cache: 1 };
        }
      } catch {}
      const out = await buildCollageFile(p, dst, deadline);
      if (out) lastCollage = { at: new Date().toISOString(), kind: p.k, tiles: out.tiles, inBytes: out.inBytes, outBytes: out.size, ms: Date.now() - t0, cache: 0, downloadMs: out.downloadMs || 0, frameMs: out.frameMs || 0, prewarm: prewarm ? 1 : 0 };
      else if (lastCollageFail) lastCollage = { at: new Date().toISOString(), kind: p.k, tiles: 1, inBytes: 0, outBytes: 0, ms: Date.now() - t0, cache: 0, fallback: 1, downloadMs: lastCollageFail.downloadMs || 0, frameMs: lastCollageFail.frameMs || 0, failStage: lastCollageFail.failStage, failMsg: lastCollageFail.failMsg, prewarm: prewarm ? 1 : 0 };
      return out;
    });
    collageInflight.set(key, job);
    job.then(() => { collageInflight.delete(key); collagePrewarmKeys.delete(key); },
      () => { collageInflight.delete(key); collagePrewarmKeys.delete(key); });
  }
  if (prewarm) return job; // 后台预热不阻塞
  // 指令端硬等上限：超时返回 null 走降级，任务继续后台跑完入缓存
  return Promise.race([job, new Promise((r) => setTimeout(() => r(null), waitMs))])
    .then((out) => { if (out && hitPrewarm) out.prewarm = 1; return out; });
}
// thin10 预热：解析成功有视频就后台先生成拼图，买家选菜单时已在跑
function collagePayloadOf(result) {
  const g = buildGroups((result && result.media) || []);
  const norm = (u) => String(u || '').replace(/^http:\/\/([^/]+\.(?:xhscdn|xiaohongshu)\.com)/i, 'https://$1');
  const cands = [g.video, g.videoOrigin,
    ...(((result && result.media) || []).filter((m) => m && m.type === 'video' && m.role !== 'live_video').map((m) => m.url))]
    .filter((u) => typeof u === 'string' && u).map(norm);
  const v = cands.find((u) => imgPngHostAllowed(u)) || '';
  if (!v) return null;
  const cover = coverFieldsOf(result);
  return { k: 'vid', v, cover: cover.coverUrl || null };
}
function prewarmCollage(result) {
  try {
    const payload = collagePayloadOf(result);
    if (payload) setImmediate(() => { try { collageFile(payload, { prewarm: true }); } catch {} });
  } catch {}
}

function slimPlanOf(result, url, mode, origin) {
// 菜单常驻「使用须知」：借指令既有提示弹窗显示全文，无副作用，不动执行器。
if (mode === 'notice') return { ok: 'false', mode, error: SLIM_NOTICE_TEXT };
const g = buildGroups((result && result.media) || []);
const cover = coverFieldsOf(result);
const names = imageFilenamesOf(result).imageFilenames;
const base = cover.coverFilename || xhsCoverFileName(result && result.text);
const mediaImages = ((result && result.media) || []).filter((m) => m && m.type === 'image' && typeof m.url === 'string');
const imageItems = g.images.map((u, i) => {
const m = (mediaImages[i] && mediaImages[i].url === u) ? mediaImages[i] : (mediaImages.find((x) => x.url === u) || {});
// 实况配对静图不转（保持配对原样）；其余小图走服务器转 PNG 代理
return { url: m.live ? u : imgPngPlanUrl(origin, u, m.w, m.h), name: names[i] || (base + '_' + (i + 1))};
});
const videoUrl = g.videoOrigin || g.video || '';
const viaApp =!!g.videoOrigin;
const livePairs = (g.live || []).filter((x) => x && x.image && x.video)
.map((x) => ({ image: x.image, video: x.video}));
const comments = Array.isArray(result && result.comments)? result.comments: [];
const commentImageItems = [];
comments.forEach((c) => (c.images || []).forEach((u) => {
commentImageItems.push({ url: imgPngPlanUrl(origin, u, 0, 0), name: base + '_评论图' + (commentImageItems.length + 1)});
}));
const commentLines = comments.map((c, i) =>
(i + 1) + '. ' + (c.author || '网友') + (c.ip? '（' + c.ip + '）': '') + '：' + (c.content || '[图片]')
+ (c.likes? ' ♥ ' + c.likes: ''));
const title = slimCleanTitle(result && result.text) || '未命名';
const fileItems = imageItems.slice();
if (videoUrl) fileItems.push({ url: videoUrl, name: base + '_视频'});
const plan = {
ok: 'true', mode,
doneText: '✅ 已完成',
emptyText: '这篇没有可保存的内容，换一条链接试试',
albumItems: [], videoUrl: '', videoName: base + '_视频', videoViaAppText: 'false',
videoPlatform: '小红书', livePairs: [],
noteText: '', noteTitle: title, copyText: '',
fileItems: [], fileFolder: '📕小红书保存/' + Array.from(title).slice(0, 40).join(''),
fileText: '', fileTextName: base + '.txt', audioName: base + '.m4a',
feedbackText: '', feedbackUrl: '', audioOnlyText: 'false', hasWorkText: 'true',
};
const t = (result && result.text) || {};
const copyText = [t.title, t.body].filter(Boolean).join('\n\n').trim();
if (mode === 'all') {
plan.albumItems = imageItems; plan.videoUrl = videoUrl;
plan.videoViaAppText = viaApp? 'true': 'false';
plan.livePairs = livePairs; plan.copyText = copyText;
plan.doneText = '✅ 一键全存完成：图片' + imageItems.length + '张'
+ (videoUrl? ' · 视频': '') + (livePairs.length? ' · 实况' + livePairs.length + '张': '') + ' · 文案已复制';
} else if (mode === 'files') {
plan.fileItems = fileItems; plan.fileText = slimMemoText(result, url);
plan.doneText = '✅ 已存到文件：' + plan.fileFolder;
} else if (mode === 'images') {
plan.mode = 'images'; plan.albumItems = imageItems;
plan.doneText = '✅ 图片已保存：' + imageItems.length + '张';
if (!imageItems.length) plan.emptyText = '这篇没有图片';
} else if (mode === 'cover') {
plan.mode = 'images';
plan.albumItems = cover.coverUrl? [{ url: imgPngPlanUrl(origin, cover.coverUrl, cover.coverW, cover.coverH), name: cover.coverFilename || base}]: [];
plan.doneText = '✅ 封面已保存';
if (!plan.albumItems.length) plan.emptyText = '这篇没有封面';
} else if (mode === 'video') {
plan.videoUrl = videoUrl; plan.videoViaAppText = viaApp? 'true': 'false';
plan.doneText = viaApp? '🎬 原画下载中，完成后会通知你': '✅ 视频已保存';
if (!videoUrl) plan.emptyText = '这篇没有视频';
} else if (mode === 'audio') {
plan.videoUrl = videoUrl; plan.audioOnlyText = 'true'; plan.doneText = '✅ 音频已保存到文件';
if (!videoUrl) plan.emptyText = '这篇没有视频，提取不了音频';
} else if (mode === 'copy') {
plan.copyText = copyText; plan.doneText = '✅ 文案已复制';
} else if (mode === 'memo') {
plan.noteText = slimMemoText(result, url); plan.doneText = '✅ 已备份到备忘录';
} else if (mode === 'comments') {
plan.noteText = '【小红书】热门评论 · ' + title + '\n\n'
+ (commentLines.length? commentLines.join('\n'): '暂无热门评论')
+ '\n\n— LU红书助手 @Yelan516_';
plan.albumItems = commentImageItems;
plan.doneText = '✅ 热门评论已备份' + (commentImageItems.length? '，评论图' + commentImageItems.length + '张已保存': '');
} else if (mode === 'live') {
plan.livePairs = livePairs;
plan.doneText = '✅ 实况照片已保存：' + livePairs.length + '张';
if (!livePairs.length) plan.emptyText = '这篇没有实况照片';
 } else if (mode === 'collage') {
plan.mode = 'images';
const collageNorm = (u) => String(u || '').replace(/^http:\/\/([^/]+\.(?:xhscdn|xiaohongshu)\.com)/i, 'https://$1');
const collageCands = [g.video, g.videoOrigin,
  ...(((result && result.media) || []).filter((m) => m && m.type === 'video' && m.role !== 'live_video').map((m) => m.url)),
  result && result.groups && result.groups.video, result && result.groups && result.groups.videoOrigin]
  .filter((u) => typeof u === 'string' && u).map(collageNorm);
const collageVideo = collageCands.find((u) => imgPngHostAllowed(u)) || collageCands[0] || '';
const collageImgs = [...new Set(g.images.filter((u) => typeof u === 'string' && u))].slice(0, 9);
lastCollagePlan = { at: new Date().toISOString(), hasVideo: !!collageVideo,
  videoHost: (() => { try { return collageVideo ? new URL(collageVideo).hostname : ''; } catch { return 'invalid'; } })(),
  videoAllowed: !!collageVideo && imgPngHostAllowed(collageVideo), imgs: collageImgs.length, mode: 'collage' };
if (collageVideo && origin) {
plan.albumItems = [{ url: origin + '/api/collage?t=' + signCollageToken({ k: 'vid', v: collageVideo, cover: cover.coverUrl || null }), name: base }];
} else if (collageImgs.length === 1) {
const m0 = mediaImages.find((x) => x.url === collageImgs[0]) || {};
plan.albumItems = [{ url: imgPngPlanUrl(origin, collageImgs[0], m0.w, m0.h), name: base }];
} else if (collageImgs.filter((u) => imgPngHostAllowed(u)).length > 1 && origin) {
plan.albumItems = [{ url: origin + '/api/collage?t=' + signCollageToken({ k: 'img', imgs: collageImgs.filter((u) => imgPngHostAllowed(u)) }), name: base }];
} else if (collageImgs.length) {
plan.albumItems = [{ url: collageImgs[0], name: base }];
}
plan.doneText = collageImgs.length === 1 && !collageVideo ? '✅ 这篇只有1张图，已保存原图' : '✅ 视频预览拼图已保存';
if (!plan.albumItems.length) { plan.emptyText = '这篇没有可拼图的内容，换一条链接试试'; plan.errorText = plan.emptyText; }
} else if (mode === 'feedback') {
plan.feedbackText = 'Yelan516_'; plan.feedbackUrl = 'https://vlink.cc/yelan';
plan.doneText = '微信已复制，正在打开联系页';
}
const hasWork = plan.albumItems.length || plan.videoUrl || plan.livePairs.length
|| plan.noteText || plan.copyText || plan.fileItems.length || plan.feedbackUrl;
plan.hasWorkText = hasWork ? 'true' : 'false';
if (!hasWork) plan.doneText = plan.emptyText;
// v4126-thin2 真机修复（2026-12-19）：计划里空字符串字段在快捷指令里
// 「有任何值」判断为真（空文本也算有值），保存图片会误入视频分支报
// 「未指定 URL」。空字段直接不下发，指令取不到值就跳过对应分支。
for (const k of ['videoUrl','noteText','copyText','fileText','feedbackText','feedbackUrl']) {
if (!plan[k]) delete plan[k];
}
return plan;
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    await refreshDataIfStale();
    // 瘦版分线：购买/取卡/后台只走旧线。页面跳回旧域名，对应 API 在瘦版关闭。
    if (req.method === 'GET' && (u.pathname === '/buy' || u.pathname === '/claim' || u.pathname === '/admin')) {
      res.writeHead(302, { Location: OLD_ORIGIN + u.pathname, 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
    if (u.pathname.startsWith('/api/buy/') || u.pathname.startsWith('/api/claim/') || u.pathname.startsWith('/api/admin/')) {
      return json(res, 403, { ok: false, error: '此入口不在本服务，请使用正式服务' });
    }
    if (req.method === 'GET' && u.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('LU小红书保存助手 server ok');
      return;
    }
    if (req.method === 'GET' && u.pathname === '/healthz') {
      return json(res, 200, { ok: true, build: BUILD, service: 'lu-xhs-thin', ffmpeg: !!FFMPEG_BIN, lastImgPng, lastCollage, lastCollagePlan, lastRequestAt, lastRequestStage, platformHealth, lastTraces: traceRing.slice(-10), counts: healthCounts, lastRuns: lastRuns.slice(-10), runTraceWritesToday });
    }

    // v4126-thin4 图片转 PNG 代理：验签 + 图床白名单 + 30MB 上限 + 串行转码 +
    // 成品磁盘缓存 6h 流式下发；PNG/GIF 原样、尺寸未知且 >2MB 原样、转码失败
    // 或无 ffmpeg 降级原字节，保存不失败。
    if (req.method === 'GET' && u.pathname === '/api/img-png') {
      const p = verifyImgPngToken(u.searchParams.get('t'));
      if (!p || !imgPngHostAllowed(p.u)) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('forbidden'); }
      const t0 = Date.now();
      let buf;
      try {
        const r = await fetch(p.u, { headers: { 'User-Agent': UA, 'Accept': 'image/*' } });
        if (!r.ok || !r.body) throw new Error('upstream HTTP ' + r.status);
        if (r.url && r.url !== p.u && !imgPngHostAllowed(r.url)) throw new Error('redirect host not allowed');
        const chunks = [];
        let size = 0;
        for await (const chunk of r.body) {
          size += chunk.length;
          if (size > IMG_PNG_DOWNLOAD_CAP) throw new Error('image too large');
          chunks.push(chunk);
        }
        buf = Buffer.concat(chunks);
      } catch (e) {
        console.log('[img-png] fetch FAIL ' + String((e && e.message) || e).slice(0, 80));
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('image fetch failed');
      }
      const fmt = imgMagicFormat(buf);
      const serveOriginal = () => {
        lastImgPng = { at: new Date().toISOString(), fmt: fmt || '', inBytes: buf.length, outBytes: buf.length, ms: Date.now() - t0, cache: 0 };
        res.writeHead(200, { 'Content-Type': fmt ? 'image/' + (fmt === 'jpeg' ? 'jpeg' : fmt) : 'application/octet-stream', 'Content-Length': buf.length, 'Cache-Control': 'private, max-age=3600' });
        return res.end(buf);
      };
      if (fmt === 'png' || fmt === 'gif' || !fmt) return serveOriginal();
      if (p.b && buf.length > IMG_PNG_MAX_BYTES_UNKNOWN) return serveOriginal();
      const out = await transcodeImageToPngFile(buf, fmt);
      if (!out) return serveOriginal();
      res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': out.size, 'Cache-Control': 'private, max-age=3600' });
      const rs = fs.createReadStream(out.file);
      rs.on('error', () => { try { res.end(); } catch {} });
      return rs.pipe(res);
    }

    // v4126-thin9 视频预览拼图：验签 + 白名单 + 串行生成 + 成品缓存 6h 流式
    // 下发；生成失败/无 ffmpeg 降级第一张或封面原图，保存不失败。
    if (req.method === 'GET' && u.pathname === '/api/collage') {
      const p = verifyCollageToken(u.searchParams.get('t'));
      if (!p) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('forbidden'); }
      const collageUrlsOk = (p.k === 'img' ? p.imgs : [p.v]).every((x) => imgPngHostAllowed(x));
      const out = collageUrlsOk ? await collageFile(p, { waitMs: 35000 }) : null;
      if (out) {
        res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': out.size, 'Cache-Control': 'private, max-age=3600' });
        const rs = fs.createReadStream(out.file);
        rs.on('error', () => { try { res.end(); } catch {} });
        return rs.pipe(res);
      }
      const fallbackUrl = p.k === 'img' ? p.imgs[0] : p.cover;
      if (fallbackUrl) {
        const fbT0 = Date.now();
        try {
          const buf = await fetchCapped(fallbackUrl, IMG_PNG_DOWNLOAD_CAP, { timeoutMs: 15000, idleMs: 10000 });
          const fmt = imgMagicFormat(buf);
          const fail = lastCollageFail || { failStage: collageUrlsOk ? 'tile' : 'download', failMsg: collageUrlsOk ? '' : 'host not allowed' };
          // thin8 降级封面也转 PNG（thin3 规则），不下发 JPEG 原字节
          if (fmt && fmt !== 'png' && fmt !== 'gif') {
            const outPng = await (async () => {
              try {
                const srcF = '/tmp/lu-xhs-fb-in-' + process.pid, dstF = '/tmp/lu-xhs-fb-' + process.pid + '.png';
                fs.writeFileSync(srcF, buf);
                await runFfmpeg(['-v', 'error', '-y', '-threads', '1', '-i', srcF, '-frames:v', '1', '-compression_level', '1', '-pred', 'up', '-pix_fmt', 'rgb24', '-f', 'image2', '-vcodec', 'png', dstF], 10000);
                try { fs.unlinkSync(srcF); } catch {}
                const st = fs.statSync(dstF);
                return st.size > 512 ? { file: dstF, size: st.size } : null;
              } catch { return null; }
            })();
            if (outPng) {
              lastCollage = { at: new Date().toISOString(), kind: p.k, tiles: 1, inBytes: buf.length, outBytes: outPng.size, ms: Date.now() - fbT0, cache: 0, fallback: 1, failStage: fail.failStage, failMsg: fail.failMsg };
              res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': outPng.size, 'Cache-Control': 'private, max-age=3600' });
              const rs = fs.createReadStream(outPng.file);
              rs.on('error', () => { try { res.end(); } catch {} });
              return rs.pipe(res);
            }
          }
          lastCollage = { at: new Date().toISOString(), kind: p.k, tiles: 1, inBytes: buf.length, outBytes: buf.length, ms: Date.now() - fbT0, cache: 0, fallback: 1, failStage: fail.failStage, failMsg: fail.failMsg };
          res.writeHead(200, { 'Content-Type': fmt ? 'image/' + fmt : 'application/octet-stream', 'Content-Length': buf.length, 'Cache-Control': 'private, max-age=3600' });
          return res.end(buf);
        } catch (e) {
          console.log('[collage] fallback FAIL ' + String((e && e.message) || e).slice(0, 80));
        }
      }
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('collage failed');
    }
    if (req.method === 'GET' && u.pathname === '/privacy') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(PRIVACY_HTML);
      return;
    }
    if (req.method === 'GET' && u.pathname === '/update') {
      // v4.10.16 签名更新页：验签通过才露出后台 iCloud 更新链接（安装按钮）；无效/过期不露任何安装入口。
      normalizeData();
      const verified = verifyUpdateToken(u.searchParams.get('t'));
      let inner;
      if (!verified) {
        inner = '<p>链接已过期，请重新打开指令获取更新。</p>';
      } else {
        const latestVer = (data.appConfig && data.appConfig.latestVer) || verified.payload.v || 0;
        const installUrl = String((data.appConfig && data.appConfig.updateUrl) || '').trim();
        inner = '<h1>发现新版本：v' + escHtml(latestVer) + '</h1>'
          + '<p>更新教程：先删除旧版指令，再安装新版；名称保持「📕LU红书助手」不要改名。</p>'
          + (installUrl
            ? '<a class="btn" href="' + escHtml(installUrl) + '">安装新版</a>'
            : '<p>系统繁忙，请稍后再试</p>');
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(updatePageHtml(inner));
      return;
    }
    if (req.method === 'GET' && u.pathname === '/claim') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(CLAIM_HTML);
      return;
    }
    if (req.method === 'POST' && u.pathname === '/api/claim/check') {
      let cb = {};
      try { cb = JSON.parse((await readBody(req)) || '{}'); } catch {}
      const orderNo = String(cb.orderNo || '').trim();
      const contact = String(cb.contact || '').trim();
      if (!/^[A-Za-z0-9-]{8,40}$/.test(orderNo) || contact.length < 3 || contact.length > 64) return json(res, 400, { ok: false, error: '订单号或联系方式格式不对，请核对后重试' });
      const cip = clientIpOf(req);
      if (!claimRate(cip + ':q', 60, 3600000)) return json(res, 429, { ok: false, error: '查询太频繁了，请稍后再试' });
      normalizeData();
      const found = data.claims.find((c) => c.orderNo === orderNo);
      if (found) {
        if (found.contact !== contact) return json(res, 403, { ok: false, error: '订单号或联系方式不正确，请核对后重试' });
        if (found.status === 'issued') return json(res, 200, { ok: true, status: 'issued', card: found.cardKey, shortcutUrl: data.appConfig.shortcutUrl || '' });
        if (found.status === 'rejected') return json(res, 200, { ok: true, status: 'rejected' });
        return json(res, 200, { ok: true, status: 'pending' });
      }
      if (!claimRate(cip + ':c', 8, 3600000)) return json(res, 429, { ok: false, error: '提交太频繁了，请稍后再试' });
      data.claims.push({ id: crypto.randomBytes(6).toString('hex'), orderNo, contact, status: 'pending', cardKey: null, createdAt: new Date().toISOString(), decidedAt: null });
      saveData(data);
      pushNotify('LU小红书保存助手 · 新的取卡申请', '订单号：' + orderNo + '\n联系方式：' + contact + '\n请到千帆核对付款后，在后台「小红书取卡」里一键发卡。');
      return json(res, 200, { ok: true, status: 'pending', created: true });
    }
    if (req.method === 'GET' && u.pathname === '/buy') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(BUY_HTML);
      return;
    }
    if (req.method === 'GET' && u.pathname === '/api/buy/info') {
      normalizeData();
      return json(res, 200, { ok: true, price: (data.appConfig && data.appConfig.priceRmb) || 25.9, payable: buyPayable() });
    }
    if (req.method === 'POST' && u.pathname === '/api/buy/order') {
      let bb = {};
      try { bb = JSON.parse((await readBody(req)) || '{}'); } catch {}
      const contact = String(bb.contact || '').trim();
      if (contact.length < 3 || contact.length > 64) return json(res, 400, { ok: false, error: '联系方式格式不对，请核对后重试' });
      const bip = clientIpOf(req);
      if (!claimRate(bip + ':buyq', 60, 3600000)) return json(res, 429, { ok: false, error: '操作太频繁了，请稍后再试' });
      normalizeData();
      if (!buyPayable()) return json(res, 503, { ok: false, error: '支付通道维护中，请稍后再来，或联系卖家购买' });
      if (!claimRate(bip + ':buyc', 8, 3600000)) return json(res, 429, { ok: false, error: '下单太频繁了，请稍后再试' });
      const orderNo = genOrderNo();
      data.orders.push({ id: crypto.randomBytes(6).toString('hex'), orderNo, contact, status: 'pending', cardKey: null, createdAt: new Date().toISOString(), paidAt: null, decidedAt: null });
      saveData(data);
      return json(res, 200, { ok: true, orderNo });
    }
    if (req.method === 'POST' && (u.pathname === '/api/buy/check' || u.pathname === '/api/buy/paid')) {
      let bb = {};
      try { bb = JSON.parse((await readBody(req)) || '{}'); } catch {}
      const orderNo = String(bb.orderNo || '').trim();
      const contact = String(bb.contact || '').trim();
      const bip = clientIpOf(req);
      if (!claimRate(bip + ':buyq', 60, 3600000)) return json(res, 429, { ok: false, error: '查询太频繁了，请稍后再试' });
      normalizeData();
      const o = data.orders.find((x) => x.orderNo === orderNo);
      if (!o || o.contact !== contact) return json(res, 403, { ok: false, error: '订单号或联系方式不正确，请核对后重试' });
      if (u.pathname === '/api/buy/paid') {
        if (o.status === 'pending' && !o.paidAt) {
          o.paidAt = new Date().toISOString();
          saveData(data);
          pushNotify('LU小红书保存助手 · 买家已付款待发卡', '订单号：' + o.orderNo + '\n联系方式：' + o.contact + '\n金额：¥' + ((data.appConfig && data.appConfig.priceRmb) || 25.9) + '\n请核对收款后，在后台「购买订单」里一键发卡。');
        }
        return json(res, 200, { ok: true });
      }
      if (o.status === 'issued') return json(res, 200, { ok: true, status: 'issued', card: o.cardKey, shortcutUrl: data.appConfig.shortcutUrl || '' });
      if (o.status === 'rejected') return json(res, 200, { ok: true, status: 'rejected' });
      const bc = data.buyConfig || {};
      return json(res, 200, { ok: true, status: 'pending', paid: !!o.paidAt, price: (data.appConfig && data.appConfig.priceRmb) || 25.9, wechatQr: bc.wechatQr || '', alipayQr: bc.alipayQr || '', paypalLink: bc.paypalLink || '' });
    }
    if (req.method === 'GET' && u.pathname === '/admin') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(ADMIN_HTML);
    }

    // ---------- 卡密：激活（镜像 LU /api/activate 语义） ----------
    if (req.method === 'POST' && u.pathname === '/api/activate') {
      const b = JSON.parse(await readBody(req) || '{}');
      normalizeData();
      const card = findCard(b.card);
      const cIp = clientIpOf(req), cModel = typeof b.model === 'string' ? b.model : '', cOs = typeof b.os === 'string' ? b.os : '';
      if (!card) { traceRecord('shortcut', 'activate', false, 'card-not-found'); return json(res, 200, { ok: 'false', error: '卡密不存在，请检查后重试' }); }
      if (card.status === 'revoked') { traceRecord('shortcut', 'activate', false, 'revoked'); return json(res, 200, { ok: 'false', error: '该卡密已被作废，请联系卖家' }); }
      if (!card.activatedAt) {
        card.activatedAt = new Date().toISOString();
        card.expiresAt = new Date(Date.now() + 365 * 86400000).toISOString();
        // 绑定 App 上报的稳定 deviceId（存钥匙串）；未上报则服务器生成并回传，App 存下
        card.deviceId = b.deviceId || genDeviceId();
        card.prevDeviceId = null; card.deviceRotatedAt = Date.now(); card.shareSuspect = false; card.lastCurrentIp = null;
        const ab = dayBucket(dayKeyOf(Date.now())); ab.activations++;
        const rev = Math.round(((data.appConfig && data.appConfig.priceRmb) || 25.9) * 100) / 100;
        ab.revenue = Math.round((ab.revenue + rev) * 100) / 100;
        data.totals.activations++; data.totals.revenue = Math.round((data.totals.revenue + rev) * 100) / 100;
      } else if (!card.deviceId) {
        // 卖家在后台解绑后重新绑定新设备：只换设备码，激活时间/到期日保持不变
        card.deviceId = b.deviceId || genDeviceId();
        card.prevDeviceId = null; card.deviceRotatedAt = Date.now(); card.shareSuspect = false; card.lastCurrentIp = null;
      } else if (b.deviceId && card.deviceId !== b.deviceId) {
        traceRecord('shortcut', 'activate', false, 'bound-other'); return json(res, 200, { ok: 'false', error: DEVICE_ERR });
      } else if (!b.deviceId) {
        // 已绑定且未带 deviceId：只凭卡号不能取回绑定，换设备须客服后台解绑后在新设备激活
        return json(res, 200, { ok: 'false', error: DEVICE_ERR });
      }
      b.deviceId = card.deviceId;
      touchCardMeta(card, { ip: cIp, model: cModel, os: cOs });
      const v = validateCard(b, cIp);
      if (v.error) { traceRecord('shortcut', 'activate', false, 'validate-fail'); return json(res, 200, { ok: 'false', error: v.error, expiresAt: v.expiresAt, expireDate: v.expiresAt, daysLeft: v.daysLeft }); }
      saveData(data);
      traceRecord('shortcut', 'activate', true, '');
      return json(res, 200, { ok: 'true', deviceId: card.deviceId, activatedAt: card.activatedAt, expiresAt: card.expiresAt, expireDate: card.expiresAt, daysLeft: daysLeftOf(card), message: `激活成功，年卡剩余 ${daysLeftOf(card)} 天` });
    }

    // ---------- 卡密：校验 + 版本硬门（镜像 LU /api/check 语义） ----------
    if (req.method === 'POST' && u.pathname === '/api/check') {
      const b = JSON.parse(await readBody(req) || '{}');
      normalizeData();
      const cIp = clientIpOf(req), cModel = typeof b.model === 'string' ? b.model : '', cOs = typeof b.os === 'string' ? b.os : '';
      const v = validateCard(b, cIp);
      if (v.error) { traceRecord('shortcut', 'check', false, 'validate-fail'); return json(res, 200, { ok: 'false', error: v.error, daysLeft: v.daysLeft ?? null, expiresAt: v.expiresAt ?? null, expireDate: v.expiresAt ?? null }); }
      if (!v.card.activatedAt) { traceRecord('shortcut', 'check', false, 'not-activated'); return json(res, 200, { ok: 'false', error: '卡密尚未激活，请先激活' }); }
      if (!v.card.deviceId && b.deviceId) { v.card.deviceId = b.deviceId; saveData(data); }
      // expireDate 是规格书 §1.3 的字段名，LU 代码用 expiresAt —— 两个都回，值相同（差异已记录）
      const out = { ok: 'true', expiresAt: v.card.expiresAt, expireDate: v.card.expiresAt, daysLeft: daysLeftOf(v.card), latestVer: (data.appConfig && data.appConfig.latestVer) || 0, updateNote: '', updateUrl: signedUpdateUrl(req, v.card) };
      // v4.10.13：deviceId 由 App 钥匙串稳定持有，不再轮换；check 只验绑定一致（validateCard 已拦不一致/缺失）。
      out.deviceId = v.card.deviceId || null;
      touchCardMeta(v.card, { ip: cIp, model: cModel, os: cOs });
      traceRecord('shortcut', 'check', true, '');
      return json(res, 200, out);
    }

    // ---------- v4.9 诊断：App 通道实况流结构（凭有效卡调用；供 Muse 排查实况声音/配对问题） ----------
    if (req.method === 'POST' && u.pathname === '/api/diag/live') {
      const body = JSON.parse(await readBody(req) || '{}');
      let card = null;
      if (!FREE_TEST) {
        normalizeData();
        const v = validateCard(body, clientIpOf(req));
        if (v.error) return json(res, v.code, { ok: false, error: v.error });
        if (!v.card.activatedAt) return json(res, 403, { ok: false, error: '卡密尚未激活' });
        card = v.card;
      }
      const url = extractLink(body.url || body.text || '');
      if (!url) return json(res, 400, { ok: false, error: '没有找到链接' });
      if (!XHS_HOSTS.test(url)) return json(res, 422, { ok: false, error: '只支持小红书链接' });
      if (!TIKHUB_KEY) return json(res, 503, { ok: false, error: 'no tikhub key' });
      const ctx = { calls: [], card };
      const budgetInfo = card ? { paidSpent: card.paidSpent || 0, paidMonth: card.paidMonth || '', budgetRmb: Number((data.appConfig && data.appConfig.paidBudgetRmb) || 1.5), note: card.note || '' } : null;
      try {
        const d = await tikhub('/api/v1/xiaohongshu/app_v2/get_image_note_detail?share_text=' + encodeURIComponent(body.rawText ? String(body.rawText) : url), ctx);
        const note = xhsNote(d);
        if (!note) return json(res, 200, { ok: false, error: 'tikhub returned no note', calls: ctx.calls, budget: budgetInfo, budgetBlocked: !!ctx.budgetBlocked });
        const items = Array.isArray(note.images_list) ? note.images_list : (Array.isArray(note.imageList) ? note.imageList : []);
        const pick = (s) => ({ desc: s.streamDesc || s.stream_desc || null, type: s.streamType || s.stream_type || null, w: s.width || null, h: s.height || null, vol: (s.volume !== undefined ? s.volume : null), aBit: (s.audioBitrate !== undefined ? s.audioBitrate : (s.audio_bitrate !== undefined ? s.audio_bitrate : null)), aDur: (s.audioDuration !== undefined ? s.audioDuration : (s.audio_duration !== undefined ? s.audio_duration : null)), aCh: (s.audioChannels !== undefined ? s.audioChannels : (s.audio_channels !== undefined ? s.audio_channels : null)), hasUrl: !!(s.masterUrl || s.master_url || (Array.isArray(s.backupUrls) && s.backupUrls[0]) || (Array.isArray(s.backup_urls) && s.backup_urls[0])) });
        const itemSumm = [];
        for (const im of items.slice(0, 3)) {
          if (!im) continue;
          const e = { keys: Object.keys(im), liveFlag: !!(im.livePhoto || im.live_photo || im.live), stream: null, extra: {} };
          if (im.stream && typeof im.stream === 'object') {
            e.stream = {};
            for (const [b, arr] of Object.entries(im.stream)) {
              if (Array.isArray(arr) && arr.length) e.stream[b] = arr.slice(0, 2).map(pick);
            }
          }
          for (const k of Object.keys(im)) {
            if (k === 'stream' || k === 'images_list') continue;
            if (/video|live|stream|audio|sound|music/i.test(k)) {
              const val = im[k];
              e.extra[k] = (val && typeof val === 'object') ? { subkeys: Object.keys(val).slice(0, 20) } : val;
            }
          }
          itemSumm.push(e);
        }
        // 全响应深搜：所有 streamDesc / 最大 audioBitrate / stream 对象计数
        const deep = { descs: {}, maxAudioBitrate: 0, streamObjects: 0, audioKeys: 0 };
        (function walk(o, depth) {
          if (!o || typeof o !== 'object' || depth > 14) return;
          if (o.stream && typeof o.stream === 'object' && !Array.isArray(o.stream)) deep.streamObjects++;
          for (const [k, val] of Object.entries(o)) {
            if ((k === 'streamDesc' || k === 'stream_desc') && typeof val === 'string') deep.descs[val] = (deep.descs[val] || 0) + 1;
            if ((k === 'audioBitrate' || k === 'audio_bitrate') && typeof val === 'number' && val > deep.maxAudioBitrate) deep.maxAudioBitrate = val;
            if (/audio/i.test(k)) deep.audioKeys++;
            walk(val, depth + 1);
          }
        })(d, 0);
        let livePhotoSample = null;
        const firstLive49 = items.find((im) => im && (im.live_photo || im.livePhoto));
        if (firstLive49) { try { livePhotoSample = JSON.stringify(firstLive49.live_photo || firstLive49.livePhoto).slice(0, 6000); } catch {} }
        return json(res, 200, { ok: true, noteType: String(note.type || ''), itemCount: items.length, items: itemSumm, deep, livePhotoSample, calls: ctx.calls, budget: budgetInfo, budgetBlocked: !!ctx.budgetBlocked });
      } catch (e) {
        return json(res, 200, { ok: false, error: String((e && e.message) || e), calls: ctx.calls, budget: budgetInfo, budgetBlocked: !!ctx.budgetBlocked });
      }
    }

    // ---------- 解析（v2 双通道；v4 起先验卡，XHS_FREE_TEST=1 时跳过） ----------
    if (req.method === 'POST' && u.pathname === '/api/parse') {
      const body = JSON.parse(await readBody(req) || '{}');
      if (!FREE_TEST) {
        normalizeData();
        const v = validateCard(body, clientIpOf(req));
        if (v.error) { traceRecord('xiaohongshu', 'parse', false, 'validate-fail'); return json(res, v.code, { ok: 'false', error: v.error, daysLeft: v.daysLeft ?? null }); }
        if (!v.card.activatedAt) { traceRecord('xiaohongshu', 'parse', false, 'not-activated'); return json(res, 200, { ok: 'false', error: '卡密尚未激活，请先激活' }); }
        if (!v.card.deviceId && body.deviceId) { v.card.deviceId = body.deviceId; saveData(data); }
        touchCardMeta(v.card, { ip: clientIpOf(req), model: typeof body.model === 'string' ? body.model : '', os: typeof body.os === 'string' ? body.os : '' });
        body.__card = v.card;
      }
      // v4.2 服务器端版本硬验：后台 latestVer>1 后，低版本/无版本客户端在解析层直接拒绝（本地删弹窗也没用）
      const latestVer42 = (data.appConfig && data.appConfig.latestVer) || 0;
      if (!FREE_TEST && latestVer42 > 1) {
        const ver42 = parseFloat(body.ver);
        if (!(ver42 >= latestVer42)) {
          return json(res, 426, { ok: 'false', error: '发现新版本：v' + (isFinite(ver42) ? ver42 : 0) + ' → v' + latestVer42 + '\n更新教程：先删除旧版指令，再安装新版；名称保持「📕LU红书助手」不要改名。', latestVer: latestVer42, updateNote: '', updateUrl: signedUpdateUrl(req, body.__card) });
        }
      }
      // v4.10.10 App 门禁验签（后台开启 + 环境变量有密钥时强制）
      if (!FREE_TEST && data.appConfig && data.appConfig.appGate && process.env.APP_GATE_SECRET) {
        const gateUrl = extractLink(body.url || body.text || '');
        const parts = String(body.appSig || '').split('.');
        const ts = parseInt(parts[0], 10);
        let gateOk = false;
        if (gateUrl && ts && Math.abs(Date.now() / 1000 - ts) < 600 && parts[1]) {
          const expect = crypto.createHmac('sha256', process.env.APP_GATE_SECRET)
            .update(`${body.card}|${body.deviceId}|${gateUrl}|${ts}`).digest('hex');
          gateOk = expect.length === parts[1].length && crypto.timingSafeEqual(Buffer.from(expect), Buffer.from(parts[1]));
        }
        if (!gateOk) return json(res, 403, { ok: 'false', error: '请先安装 LU Moment 后再使用' });
      }
      // v4.6 每卡每日总解析上限（免费+付费都算，防搬运与服务器 IP 被封；后台 dailyCap 可改）
      if (body.__card) {
        rollCardDay(body.__card);
        const cap = Number((data.appConfig && data.appConfig.dailyCap) || 200);
        if (cap > 0 && body.__card.dayCount >= cap) { saveData(data); return json(res, 429, { ok: 'false', error: '⚠️ 触发小红书风控了：使用太频繁，平台把当前网络 IP 临时限制了，换个网络或晚点再试试' }); }
        body.__card.dayCount++;
      }
      const url = extractLink(body.url || body.text || '');
      if (!url) { traceRecord('xiaohongshu', 'parse', false, 'no-link'); return json(res, 400, { ok: 'false', error: '没有找到链接' }); }
      if (!XHS_HOSTS.test(url)) { traceRecord('xiaohongshu', 'parse', false, 'not-xhs-link'); return json(res, 422, { ok: 'false', error: '只支持小红书链接' }); }
      const t0 = Date.now();
      const ctx = { calls: [], card: body.__card || null };
      try {
        const result = await parseNote(url, ctx, String(body.text || body.url || ''));
        // v4.8：空结果断言——任何路径漏出空结果都在这里落成失败（净化文案 + 后台失败记录），不再静默空成功
        if (!result || !Array.isArray(result.media) || !result.media.length) throw new Error('没有解析到任何媒体');
        for (const m of result.media) if (m && typeof m.url === 'string' && m.url.startsWith('http://')) m.url = 'https://' + m.url.slice(7); // v4.10.9 http→https
        // v4.2 分组返回：指令销售版可直接取 groups，省掉本地分类循环（逻辑藏服务器）
        const groups42 = buildGroups(result.media);
        const cover42 = coverFieldsOf(result); // v4124 纯附加封面字段
        const resp = { ok: 'true', platform: 'xiaohongshu', media: result.media, groups: groups42, text: result.text, stats: result.stats, meta: result.meta || null, comments: result.comments || [], cached: !!result.cached, liveSoundPending: liveSoundPendingOf(result), liveSoundPendingText: liveSoundPendingOf(result) ? 'true' : 'false', ...cover42, ...imageFilenamesOf(result) };
        if (body.__card) {
          body.__card.useCount++;
          body.__card.lastUsedAt = new Date().toISOString();
          saveData(data);
          resp.daysLeft = daysLeftOf(body.__card);
          resp.expiresAt = body.__card.expiresAt;
          resp.expireDate = body.__card.expiresAt;
        }
        traceRecord('xiaohongshu', 'parse', true, 'cached=' + (result.cached ? '1' : '0') + ' cover=' + (cover42.coverUrl ? '1' : '0') + (cover42.coverW && cover42.coverH ? ' ' + cover42.coverW + 'x' + cover42.coverH : '')); // v4124 trace 带封面有无/尺寸，healthz 可核
        recordParse({ ok: true, card: body.__card || null, cardKey: body.__card ? body.__card.key : '', tikhubCalls: ctx.calls.length, cost: callCost(ctx.calls), cached: !!result.cached, saved: result.cached ? (result.media.some(m => m.role === 'video' || m.role === 'video_origin') ? COST_IMAGE_CALL + COST_VIDEO_CALL : COST_IMAGE_CALL) : 0, ms: Date.now() - t0, noteId: result.noteId || null, title: result.text ? result.text.title : '', url });
        saveData(data);
        return json(res, 200, resp);
      } catch (e) {
        traceRecord('xiaohongshu', 'parse', false, 'parse-fail');
        recordParse({ ok: false, card: body.__card || null, cardKey: body.__card ? body.__card.key : '', tikhubCalls: ctx.calls.length, cost: callCost(ctx.calls), ms: Date.now() - t0, error: e && e.message, url });
        saveData(data);
        // 买家侧只给净化文案（Jn 话术纪律：上游原始报错/内部细节绝不外露）；原始报错已记进上方 recordParse 的后台失败列表
        return json(res, 422, { ok: 'false', error: '这个链接暂时没解析成功，可能是平台拦截或系统繁忙，请稍后重试，或换一条分享链接' });
      }
    }


    // ---------- v4.10.14 实况原声按需付费 ----------
    // 买家选实况照片/一键全存时指令才调；缓存有声版免费，预算拦住/上游失败照常交付无声版（ok:'true'，买家无感）
    if (req.method === 'POST' && u.pathname === '/api/live-sound') {
      const body = JSON.parse(await readBody(req) || '{}');
      if (!FREE_TEST) {
        normalizeData();
        const v = validateCard(body, clientIpOf(req));
        if (v.error) return json(res, v.code, { ok: 'false', error: v.error, daysLeft: v.daysLeft ?? null });
        if (!v.card.activatedAt) return json(res, 200, { ok: 'false', error: '卡密尚未激活，请先激活' });
        if (!v.card.deviceId && body.deviceId) { v.card.deviceId = body.deviceId; saveData(data); }
        touchCardMeta(v.card, { ip: clientIpOf(req), model: typeof body.model === 'string' ? body.model : '', os: typeof body.os === 'string' ? body.os : '' });
        body.__card = v.card;
      }
      if (!FREE_TEST && data.appConfig && data.appConfig.appGate && process.env.APP_GATE_SECRET) {
        const gateUrl = extractLink(body.url || body.text || '');
        const parts = String(body.appSig || '').split('.');
        const ts = parseInt(parts[0], 10);
        let gateOk = false;
        if (gateUrl && ts && Math.abs(Date.now() / 1000 - ts) < 600 && parts[1]) {
          const expect = crypto.createHmac('sha256', process.env.APP_GATE_SECRET)
            .update(`${body.card}|${body.deviceId}|${gateUrl}|${ts}`).digest('hex');
          gateOk = expect.length === parts[1].length && crypto.timingSafeEqual(Buffer.from(expect), Buffer.from(parts[1]));
        }
        if (!gateOk) return json(res, 403, { ok: 'false', error: '请先安装 LU Moment 后再使用' });
      }
      const url = extractLink(body.url || body.text || '');
      if (!url) return json(res, 400, { ok: 'false', error: '没有找到链接' });
      if (!XHS_HOSTS.test(url)) return json(res, 422, { ok: 'false', error: '只支持小红书链接' });
      const t0 = Date.now();
      const ctx = { calls: [], card: body.__card || null };
      const shareText = (body.text && String(body.text).includes(url)) ? String(body.text) : url;
      try {
        // 1) 先拿基础结果（缓存优先；无缓存走 parseNote，页面完整时零付费）
        let base = null;
        const nid0 = noteIdFromUrl(url);
        if (nid0) base = await cacheGet(nid0);
        if (!base || !Array.isArray(base.media) || !base.media.length) base = await parseNote(url, ctx, shareText);
        if (!base || !Array.isArray(base.media) || !base.media.length) throw new Error('没有解析到任何媒体');
        let result = base;
        let upgraded = false;
        // 2) 无声才花钱：预算闸门在 tikhub() 内（¥0.10 计入每月封顶，TEST 卡免拦）；拦住/失败交付无声版
        if (liveSoundPendingOf(base) && TIKHUB_KEY) {
          try {
            const tik = await parseViaTikhub(shareText, ctx);
            if (tik) {
              const tikMerged = mergeResults(null, tik, url);
              const audioLive = tikMerged.media.filter((m) => m.role === 'live_video' && m.audio);
              if (audioLive.length) {
                let ai = 0;
                const media = base.media.map((m) => {
                  if (m.role !== 'live_video') return m;
                  const a = audioLive[Math.min(ai++, audioLive.length - 1)];
                  return { ...m, url: a.url, audio: true, ...(a.w ? { w: a.w } : {}), ...(a.h ? { h: a.h } : {}) };
                });
                result = { ...base, media };
                upgraded = true;
              }
            }
          } catch (e) { console.log('[xhs] live-sound tikhub failed: ' + (e && e.message)); }
        }
        result.liveSoundPending = liveSoundPendingOf(result);
        const noteId = result.noteId || nid0 || null;
        if (upgraded && noteId) cacheSet(noteId, result).catch(() => {});
        for (const m of result.media) if (m && typeof m.url === 'string' && m.url.startsWith('http://')) m.url = 'https://' + m.url.slice(7);
        const resp = { ok: 'true', platform: 'xiaohongshu', media: result.media, groups: buildGroups(result.media), text: result.text, stats: result.stats, meta: result.meta || null, comments: result.comments || [], cached: !!result.cached, liveSoundPending: result.liveSoundPending, liveSoundPendingText: result.liveSoundPending ? 'true' : 'false', soundUpgraded: upgraded, ...coverFieldsOf(result), ...imageFilenamesOf(result) }; // v4124 纯附加封面字段，与 parse 同形
        if (body.__card) { saveData(data); resp.daysLeft = daysLeftOf(body.__card); resp.expiresAt = body.__card.expiresAt; }
        recordParse({ ok: true, card: body.__card || null, cardKey: body.__card ? body.__card.key : '', tikhubCalls: ctx.calls.length, cost: callCost(ctx.calls), cached: !ctx.calls.length, saved: !ctx.calls.length ? COST_IMAGE_CALL : 0, ms: Date.now() - t0, noteId, title: result.text ? result.text.title : '', url });
        saveData(data);
        return json(res, 200, resp);
      } catch (e) {
        recordParse({ ok: false, card: body.__card || null, cardKey: body.__card ? body.__card.key : '', tikhubCalls: ctx.calls.length, cost: callCost(ctx.calls), ms: Date.now() - t0, error: e && e.message, url });
        saveData(data);
        return json(res, 422, { ok: 'false', error: '这个链接暂时没解析成功，可能是平台拦截或系统繁忙，请稍后重试，或换一条分享链接' });
      }
    }

   

// v4126-thin16：App 下载补报 + 完整记录查询（见上方全程记录说明）
if (req.method === 'POST' && u.pathname === '/api/run-report') {
const body = JSON.parse(await readBody(req) || '{}');
const id = String(body.runId || '').trim().toUpperCase();
if (!/^R[0-9A-Z]{6,20}$/.test(id)) return json(res, 400, { ok: 'false', error: '编号不对' });
const stage = ['download','save','live'].includes(body.stage) ? body.stage : 'download';
const num = (v, max) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), max) : undefined; };
let run = await runTraceLoad(id);
if (!run) run = { id, createdAt: new Date().toISOString(), events: [], orphan: true };
runEvent(run, 'app-' + stage, body.ok === true || body.ok === 'true', {
  ms: num(body.ms, 86400000), firstMs: num(body.firstMs, 86400000),
  slowSegMs: num(body.slowSegMs, 86400000), bytes: num(body.bytes, 1e12),
  errorCode: Number.isFinite(Number(body.errorCode)) ? Math.max(-1e9, Math.min(Math.round(Number(body.errorCode)), 1e9)) : undefined, w: num(body.w, 100000), h: num(body.h, 100000),
  err: typeof body.err === 'string' ? body.err : undefined,
}, true);
return json(res, 200, { ok: 'true', runId: id });
}
if (req.method === 'GET' && u.pathname === '/api/run-trace') {
if (!ADMIN_KEY) return json(res, 503, { ok: false, error: '查询口令未配置' });
const k = String(u.searchParams.get('k') || '');
const a = Buffer.from(k), b = Buffer.from(ADMIN_KEY);
if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return json(res, 401, { ok: false, error: '口令不对' });
const id = String(u.searchParams.get('id') || '').trim().toUpperCase();
const run = /^R[0-9A-Z]{6,20}$/.test(id) ? await runTraceLoad(id) : null;
if (!run) return json(res, 404, { ok: false, error: '没找到这条记录（可能已过期或编号不对）' });
return json(res, 200, { ok: true, run });
}

// ---------- v4126 瘦版：第一段 解析一次 + 下发菜单 ----------
if (req.method === 'POST' && u.pathname === '/api/slim') {
const body = JSON.parse(await readBody(req) || '{}');
const run = { id: newRunId(), createdAt: new Date().toISOString(), events: [], ip: clientIpOf(req),
  model: typeof body.model === 'string' ? body.model.slice(0, 60) : '', os: typeof body.os === 'string' ? body.os.slice(0, 60) : '' };
if (!FREE_TEST) {
normalizeData();
const v = validateCard(body, clientIpOf(req));
if (v.error) { traceRecord('xiaohongshu', 'parse', false, 'slim-validate-fail'); runEvent(run, 'validate', false, { err: v.error }); return json(res, v.code, { ok: 'false', error: v.error + '\n编号：' + run.id, runId: run.id, daysLeft: v.daysLeft?? null});}
if (!v.card.activatedAt) { traceRecord('xiaohongshu', 'parse', false, 'slim-not-activated'); run.cardKey = v.card.key; runEvent(run, 'validate', false, { err: 'not-activated' }); return json(res, 200, { ok: 'false', error: '卡密尚未激活，请先激活\n编号：' + run.id, runId: run.id});}
if (!v.card.deviceId && body.deviceId) { v.card.deviceId = body.deviceId; saveData(data);}
touchCardMeta(v.card, { ip: clientIpOf(req), model: typeof body.model === 'string'? body.model: '', os: typeof body.os === 'string'? body.os: ''});
body.__card = v.card; run.cardKey = v.card.key;
}
const latestVerSlim = (data.appConfig && data.appConfig.latestVer) || 0;
if (!FREE_TEST && latestVerSlim > 1) {
const verSlim = parseFloat(body.ver);
if (!(verSlim >= latestVerSlim)) {
runEvent(run, 'version-gate', false, { err: 'old-version' }); return json(res, 426, { ok: 'false', error: '发现新版本，请重新打开指令获取更新。\n编号：' + run.id, runId: run.id, latestVer: latestVerSlim, updateUrl: signedUpdateUrl(req, body.__card)});
}
}
if (!FREE_TEST && data.appConfig && data.appConfig.appGate && process.env.APP_GATE_SECRET) {
const gateUrl = extractLink(body.url || body.text || '');
const parts = String(body.appSig || '').split('.');
const ts = parseInt(parts[0], 10);
let gateOk = false;
if (gateUrl && ts && Math.abs(Date.now() / 1000 - ts) < 600 && parts[1]) {
const expect = crypto.createHmac('sha256', process.env.APP_GATE_SECRET)
.update(`${body.card}|${body.deviceId}|${gateUrl}|${ts}`).digest('hex');
gateOk = expect.length === parts[1].length && crypto.timingSafeEqual(Buffer.from(expect), Buffer.from(parts[1]));
}
if (!gateOk) { runEvent(run, 'app-gate', false, { err: 'app-gate' }); return json(res, 403, { ok: 'false', error: '请先安装 LU Moment 后再使用\n编号：' + run.id, runId: run.id}); }
}
// 首次运行须知（Jn 2026-12-19）：按卡在共用数据里存已读标记，第一次只下发须知弹窗、
// 不下发菜单和计划令牌（删指令步骤也绕不过），不解析、不计次；买家点确定后重新运行即正常。
if (!FREE_TEST && body.__card && !body.__card.noticeReadAt) {
const noticeImportSeen = typeof body.noticeImport === 'string' && body.noticeImport.trim().length >= 10;
body.__card.noticeReadAt = new Date().toISOString();
saveData(data);
if (noticeImportSeen) {
traceRecord('xiaohongshu', 'parse', true, 'slim-notice-import-seen');
} else {
traceRecord('xiaohongshu', 'parse', true, 'slim-notice-first');
runEvent(run, 'notice-first', true, {}, true); return json(res, 200, { ok: 'false', error: SLIM_NOTICE_TEXT + '\n\n点「好」后重新运行一次即可继续使用。', runId: run.id});
}
}
if (body.__card) {
rollCardDay(body.__card);
const cap = Number((data.appConfig && data.appConfig.dailyCap) || 200);
if (cap > 0 && body.__card.dayCount >= cap) { saveData(data); runEvent(run, 'daily-cap', false, { err: 'daily-cap' }); return json(res, 429, { ok: 'false', error: '⚠️ 触发小红书风控了：使用太频繁，平台把当前网络 IP 临时限制了，换个网络或晚点再试试\n编号：' + run.id, runId: run.id});}
body.__card.dayCount++;
}
const url = extractLink(body.url || body.text || '');
if (!url) { traceRecord('xiaohongshu', 'parse', false, 'slim-no-link'); runEvent(run, 'link', false, { err: 'no-link' }); return json(res, 400, { ok: 'false', error: '没有找到链接\n编号：' + run.id, runId: run.id});}
if (!XHS_HOSTS.test(url)) { traceRecord('xiaohongshu', 'parse', false, 'slim-not-xhs-link'); runEvent(run, 'link', false, { err: 'not-xhs-link' }); return json(res, 422, { ok: 'false', error: '只支持小红书链接\n编号：' + run.id, runId: run.id});}
const t0 = Date.now();
const ctx = { calls: [], card: body.__card || null};
try {
const result = await parseNote(url, ctx, String(body.text || body.url || ''));
if (!result ||!Array.isArray(result.media) ||!result.media.length) throw new Error('没有解析到任何媒体');
for (const m of result.media) if (m && typeof m.url === 'string' && m.url.startsWith('http://')) m.url = 'https://' + m.url.slice(7);
const token = crypto.randomBytes(12).toString('hex');
run.url = url; run.noteId = result.noteId || null;
slimPlans.set(token, { result, url, text: String(body.text || body.url || ''), cardKey: body.__card? body.__card.key: '', at: Date.now(), run });
for (const [k, v] of slimPlans) if (Date.now() - v.at > 15 * 60 * 1000) slimPlans.delete(k);
if (body.__card) { body.__card.useCount++; body.__card.lastUsedAt = new Date().toISOString();}
traceRecord('xiaohongshu', 'parse', true, 'slim cached=' + (result.cached? '1': '0'));
runEvent(run, 'parse', true, { ms: Date.now() - t0, cached: result.cached ? 1 : 0, media: result.media.length }, Date.now() - t0 > 15000);
prewarmCollage(result);
recordParse({ ok: true, card: body.__card || null, cardKey: body.__card? body.__card.key: '', tikhubCalls: ctx.calls.length, cost: callCost(ctx.calls), cached:!!result.cached, saved: result.cached? COST_IMAGE_CALL: 0, ms: Date.now() - t0, noteId: result.noteId || null, title: result.text? result.text.title: '', url});
saveData(data);
return json(res, 200, {
ok: 'true', planToken: token, runId: run.id,
menuPrompt: '请选择保存方式',
menuText: SLIM_MENU.map((x) => x[0]).join('\n'), menuPrompt: SLIM_MENU_PROMPT,
daysLeft: body.__card? daysLeftOf(body.__card): null,
latestVer: latestVerSlim,
updateUrl: body.__card? signedUpdateUrl(req, body.__card): '',
});
} catch (e) {
traceRecord('xiaohongshu', 'parse', false, 'slim-parse-fail');
run.url = url; runEvent(run, 'parse', false, { ms: Date.now() - t0, err: String((e && e.message) || e).slice(0, 160) });
recordParse({ ok: false, card: body.__card || null, cardKey: body.__card? body.__card.key: '', tikhubCalls: ctx.calls.length, cost: callCost(ctx.calls), ms: Date.now() - t0, error: e && e.message, url});
saveData(data);
return json(res, 422, { ok: 'false', error: '这个链接暂时没解析成功，可能是平台拦截或系统繁忙，请稍后重试，或换一条分享链接\n编号：' + run.id, runId: run.id});
}
}

// ---------- v4126 瘦版：第二段 按所选菜单下发执行计划（不重复解析） ----------
if (req.method === 'POST' && u.pathname === '/api/slim-plan') {
const body = JSON.parse(await readBody(req) || '{}');
let card = null;
if (!FREE_TEST) {
normalizeData();
const v = validateCard(body, clientIpOf(req));
if (v.error) return json(res, v.code, { ok: 'false', error: v.error, daysLeft: v.daysLeft?? null});
if (!v.card.activatedAt) return json(res, 200, { ok: 'false', error: '卡密尚未激活，请先激活'});
card = v.card;
}
const entry = slimPlans.get(String(body.planToken || ''));
if (!entry || Date.now() - entry.at > 15 * 60 * 1000 || (card && entry.cardKey && entry.cardKey!== card.key)) {
const orphanRun = (entry && entry.run) || { id: newRunId(), createdAt: new Date().toISOString(), events: [], cardKey: card ? card.key : '' };
runEvent(orphanRun, 'plan', false, { err: entry ? 'plan-expired-or-card-mismatch' : 'plan-token-unknown' });
return json(res, 200, { ok: 'false', error: '这次保存已过期，请重新运行一次\n编号：' + orphanRun.id, runId: orphanRun.id});
}
const chosen = String(body.chosen || '').trim();
const found = SLIM_MENU.find((x) => x[0] === chosen);
if (!found) { if (entry.run) runEvent(entry.run, 'plan', false, { err: 'no-mode-chosen' }); return json(res, 200, { ok: 'false', error: '没有选保存方式，请重新运行一次' + (entry.run ? '\n编号：' + entry.run.id : ''), runId: entry.run ? entry.run.id : undefined}); }
const mode = found[1];
let result = entry.result;
// 实况原声按需升级：仅实况模式触发（与旧指令同一规则，一键全存永不触发）；
// 预算闸门在 tikhub() 内，拦住/失败照常交付无声版。
if (mode === 'live' && liveSoundPendingOf(result) && TIKHUB_KEY) {
const ctx = { calls: [], card};
try {
const shareText = entry.text && entry.text.includes(entry.url)? entry.text: entry.url;
const tik = await parseViaTikhub(shareText, ctx);
if (tik) {
const tikMerged = mergeResults(null, tik, entry.url);
const audioLive = tikMerged.media.filter((m) => m.role === 'live_video' && m.audio);
if (audioLive.length) {
let ai = 0;
const media = result.media.map((m) => {
if (m.role!== 'live_video') return m;
const a = audioLive[Math.min(ai++, audioLive.length - 1)];
return {...m, url: a.url, audio: true,...(a.w? { w: a.w}: {}),...(a.h? { h: a.h}: {})};
});
result = {...result, media};
entry.result = result;
const nid = result.noteId || noteIdFromUrl(entry.url);
if (nid) cacheSet(nid, result).catch(() => {});
}
}
} catch (e) { console.log('[xhs] slim live-sound failed: ' + (e && e.message));}
recordParse({ ok: true, card, cardKey: card? card.key: '', tikhubCalls: ctx.calls.length, cost: callCost(ctx.calls), cached:!ctx.calls.length, saved: 0, ms: 0, noteId: result.noteId || null, title: result.text? result.text.title: '', url: entry.url});
saveData(data);
}
traceRecord('xiaohongshu', 'parse', true, 'slim-plan mode=' + mode);
const slimPlan = slimPlanOf(result, entry.url, mode, requestOrigin(req));
if (entry.run) {
  slimPlan.runId = entry.run.id;
  runEvent(entry.run, 'plan', true, { mode, items: (slimPlan.albumItems || []).length + (slimPlan.fileItems || []).length + (slimPlan.livePairs || []).length + (slimPlan.videoUrl ? 1 : 0) });
}
return json(res, 200, slimPlan);
}

 // ---------- 管理后台（ADMIN_KEY 守卫） ----------
    if (req.method === 'POST' && u.pathname === '/api/admin/login') {
      const b = JSON.parse(await readBody(req) || '{}');
      if (!ADMIN_KEY) return json(res, 503, { ok: false, error: '后台未配置 ADMIN_KEY' });
      if (sha(b.key || b.password || '') !== sha(ADMIN_KEY)) return json(res, 401, { ok: false, error: '口令错误' });
      const t = crypto.randomBytes(16).toString('hex'); sessions.add(t);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': `xhs_admin=${t}; Path=/; HttpOnly` });
      return res.end(JSON.stringify({ ok: true }));
    }
    if (u.pathname.startsWith('/api/admin/')) {
      if (!ADMIN_KEY) return json(res, 503, { ok: false, error: '后台未配置 ADMIN_KEY' });
      const hdrKey = req.headers['x-admin-key'];
      if (!isAdmin(req) && hdrKey !== ADMIN_KEY) return json(res, 401, { ok: false, error: '未登录' });
      normalizeData();
      if (req.method === 'GET' && u.pathname === '/api/admin/cards') {
        const q = String(u.searchParams.get('q') || '').trim().toLowerCase();
        let cards = data.cards;
        if (q) cards = cards.filter(c => c.key.toLowerCase().includes(q) || String(c.note || '').toLowerCase().includes(q));
        return json(res, 200, { ok: true, cards: cards.map(c => ({ ...c, daysLeft: daysLeftOf(c) })) });
      }
      if (u.pathname === '/api/admin/app-config') {
        if (req.method === 'GET') return json(res, 200, { ok: true, config: data.appConfig });
        if (req.method === 'POST') {
          const b = JSON.parse(await readBody(req) || '{}');
          data.appConfig = { latestVer: Math.max(0, parseFloat(b.latestVer) || 0), updateNote: String(b.updateNote || '').slice(0, 1000), updateUrl: String(b.updateUrl || '').slice(0, 500), priceRmb: Math.max(0, parseFloat(b.priceRmb !== undefined ? b.priceRmb : data.appConfig.priceRmb) || 25.9), paidBudgetRmb: Math.max(0, parseFloat(b.paidBudgetRmb !== undefined ? b.paidBudgetRmb : data.appConfig.paidBudgetRmb) || 0), dailyCap: Math.max(0, parseInt(b.dailyCap !== undefined ? b.dailyCap : data.appConfig.dailyCap) || 0), shortcutUrl: String(b.shortcutUrl !== undefined ? b.shortcutUrl : (data.appConfig.shortcutUrl || '')).slice(0, 500), appGate: b.appGate !== undefined ? !!b.appGate : !!data.appConfig.appGate };
          saveData(data);
          return json(res, 200, { ok: true, config: data.appConfig });
        }
      }
      if (req.method === 'GET' && u.pathname === '/api/admin/stats') {
        const todayKey = dayKeyOf(Date.now());
        const tb = data.usage[todayKey] || { parses: 0, success: 0, fail: 0, users: {}, tikhubCalls: 0, cost: 0, cacheHits: 0, cacheSaved: 0, activations: 0, revenue: 0, generated: 0, msTotal: 0, failures: [], hot: {} };
        const series = [];
        for (let i = 6; i >= 0; i--) { const k = dayKeyOf(Date.now() - i * 86400000); const bb = data.usage[k] || {}; series.push({ date: k.slice(5), parses: bb.parses || 0, cost: bb.cost || 0, revenue: bb.revenue || 0, activations: bb.activations || 0 }); }
        const bal = await tikhubBalance();
        let cost7 = 0; for (const s of series) cost7 += s.cost || 0;
        const avgDailyCost = cost7 / 7;
        const runwayDays = bal.ok && avgDailyCost > 0 ? Math.floor(bal.rmb / avgDailyCost) : null;
        const expiring7 = data.cards.filter(c => c.activatedAt && c.status !== 'revoked' && daysLeftOf(c) !== null && daysLeftOf(c) <= 7).length;
        const topCost = data.cards.filter(c => (c.costTotal || 0) > 0).sort((a, b) => (b.costTotal || 0) - (a.costTotal || 0)).slice(0, 10).map(c => ({ key: c.key, note: c.note || '', cost: c.costTotal, monthSpent: c.paidMonth === monthKeyOf(Date.now()) ? (c.paidSpent || 0) : 0, dayCount: c.dayKey === todayKey ? (c.dayCount || 0) : 0, useCount: c.useCount || 0, lastUsedAt: c.lastUsedAt || null, shareSuspect: !!c.shareSuspect }));
        const hot = Object.entries(tb.hot || {}).map(([id, v]) => ({ id, n: v.n, title: v.title || '', url: v.url || ('https://www.xiaohongshu.com/explore/' + id) })).sort((a, b) => b.n - a.n).slice(0, 10);
        return json(res, 200, { ok: true, today: { date: todayKey, users: Object.keys(tb.users || {}).length, parses: tb.parses || 0, success: tb.success || 0, fail: tb.fail || 0, successRate: tb.parses ? Math.round(tb.success / tb.parses * 1000) / 10 : null, avgMs: tb.success ? Math.round(tb.msTotal / tb.success) : null, tikhubCalls: tb.tikhubCalls || 0, cost: tb.cost || 0, cacheHits: tb.cacheHits || 0, cacheSaved: tb.cacheSaved || 0, cacheRate: tb.parses ? Math.round(tb.cacheHits / tb.parses * 1000) / 10 : null, activations: tb.activations || 0, generated: tb.generated || 0, revenue: tb.revenue || 0, profit: Math.round(((tb.revenue || 0) - (tb.cost || 0)) * 100) / 100, failures: tb.failures || [] }, totals: data.totals, series7: series, balance: bal, runwayDays, cards: { total: data.cards.length, activated: data.cards.filter(c => c.activatedAt).length, expiring7, topCost }, hot, priceRmb: (data.appConfig && data.appConfig.priceRmb) || 25.9, paidBudgetRmb: (data.appConfig && data.appConfig.paidBudgetRmb) || 0, dailyCap: (data.appConfig && data.appConfig.dailyCap) || 0 });
      }
      const b = JSON.parse(await readBody(req) || '{}');
      if (u.pathname === '/api/admin/claims' && req.method === 'GET') {
        normalizeData();
        return json(res, 200, { ok: true, claims: data.claims.slice(-200).reverse(), pending: data.claims.filter((c) => c.status === 'pending').length });
      }
      if (u.pathname === '/api/admin/claims/issue') {
        normalizeData();
        const cl = data.claims.find((c) => c.id === String(b.id || ''));
        if (!cl) return json(res, 404, { ok: false, error: '申请不存在' });
        if (cl.status === 'issued') return json(res, 200, { ok: true, card: cl.cardKey });
        const key = genKey();
        data.cards.push({ key, note: '小红书订单 ' + cl.orderNo, createdAt: new Date().toISOString(), activatedAt: null, expiresAt: null, deviceId: null, prevDeviceId: null, deviceRotatedAt: 0, shareSuspect: false, lastCurrentIp: null, status: 'active', useCount: 0, lastUsedAt: null });
        { const gb = dayBucket(dayKeyOf(Date.now())); gb.generated += 1; data.totals.generated += 1; }
        cl.status = 'issued'; cl.cardKey = key; cl.decidedAt = new Date().toISOString();
        saveData(data);
        return json(res, 200, { ok: true, card: key });
      }
      if (u.pathname === '/api/admin/claims/reject') {
        normalizeData();
        const cl = data.claims.find((c) => c.id === String(b.id || ''));
        if (cl && cl.status === 'pending') { cl.status = 'rejected'; cl.decidedAt = new Date().toISOString(); saveData(data); }
        return json(res, 200, { ok: true });
      }
      if (u.pathname === '/api/admin/orders' && req.method === 'GET') {
        normalizeData();
        return json(res, 200, { ok: true, orders: data.orders.slice(-200).reverse(), pending: data.orders.filter((o) => o.status === 'pending').length });
      }
      if (u.pathname === '/api/admin/orders/issue') {
        normalizeData();
        const o = data.orders.find((x) => x.id === String(b.id || ''));
        if (!o) return json(res, 404, { ok: false, error: '订单不存在' });
        if (o.status === 'issued') return json(res, 200, { ok: true, card: o.cardKey });
        const key = genKey();
        data.cards.push({ key, note: '购买页订单 ' + o.orderNo, createdAt: new Date().toISOString(), activatedAt: null, expiresAt: null, deviceId: null, prevDeviceId: null, deviceRotatedAt: 0, shareSuspect: false, lastCurrentIp: null, status: 'active', useCount: 0, lastUsedAt: null });
        { const gb = dayBucket(dayKeyOf(Date.now())); gb.generated += 1; data.totals.generated += 1; }
        o.status = 'issued'; o.cardKey = key; o.decidedAt = new Date().toISOString();
        saveData(data);
        return json(res, 200, { ok: true, card: key });
      }
      if (u.pathname === '/api/admin/orders/reject') {
        normalizeData();
        const o = data.orders.find((x) => x.id === String(b.id || ''));
        if (o && o.status === 'pending') { o.status = 'rejected'; o.decidedAt = new Date().toISOString(); saveData(data); }
        return json(res, 200, { ok: true });
      }
      if (u.pathname === '/api/admin/buy-config' && req.method === 'GET') {
        normalizeData();
        const bc = data.buyConfig || {};
        return json(res, 200, { ok: true, wechatQr: bc.wechatQr || '', alipayQr: bc.alipayQr || '', paypalLink: bc.paypalLink || '' });
      }
      if (u.pathname === '/api/admin/buy-config' && req.method === 'POST') {
        normalizeData();
        const bc = data.buyConfig;
        const qrOk = (v) => typeof v === 'string' && (v === '' || (v.startsWith('data:image/') && v.length <= 2800000));
        if (b.wechatQr !== undefined) { if (!qrOk(b.wechatQr)) return json(res, 400, { ok: false, error: '微信收款码图片不对或太大（请用 2MB 以内的图片）' }); bc.wechatQr = b.wechatQr; }
        if (b.alipayQr !== undefined) { if (!qrOk(b.alipayQr)) return json(res, 400, { ok: false, error: '支付宝收款码图片不对或太大（请用 2MB 以内的图片）' }); bc.alipayQr = b.alipayQr; }
        if (b.paypalLink !== undefined) { const p = String(b.paypalLink || '').trim(); if (p && !/^https:\/\//i.test(p)) return json(res, 400, { ok: false, error: 'PayPal 链接要以 https:// 开头' }); bc.paypalLink = p.slice(0, 500); }
        saveData(data);
        return json(res, 200, { ok: true });
      }
      if (u.pathname === '/api/admin/generate') {
        const keys = []; const n = Math.min(200, Math.max(1, +b.count || 1));
        for (let i = 0; i < n; i++) { const key = genKey(); data.cards.push({ key, note: String(b.note || '').slice(0, 200), createdAt: new Date().toISOString(), activatedAt: null, expiresAt: null, deviceId: null, prevDeviceId: null, deviceRotatedAt: 0, shareSuspect: false, lastCurrentIp: null, status: 'active', useCount: 0, lastUsedAt: null }); keys.push(key); }
        { const gb = dayBucket(dayKeyOf(Date.now())); gb.generated += keys.length; data.totals.generated += keys.length; }
        saveData(data); return json(res, 200, { ok: true, keys });
      }
      if (u.pathname === '/api/admin/revoke') { const c = findCard(b.key); if (c) { c.status = c.status === 'revoked' ? 'active' : 'revoked'; saveData(data); } return json(res, 200, { ok: true }); }
      if (u.pathname === '/api/admin/unbind') { const c = findCard(b.key); if (c) { c.deviceId = null; c.prevDeviceId = null; c.shareSuspect = false; c.deviceRotatedAt = 0; c.lastCurrentIp = null; saveData(data); } return json(res, 200, { ok: true }); }
      if (u.pathname === '/api/admin/delete') { const k = String(b.key || '').trim().toUpperCase(); const i = data.cards.findIndex(c => c.key === k); if (i >= 0) { data.cards.splice(i, 1); saveData(data); } return json(res, 200, { ok: true }); }
      return json(res, 404, { ok: false, error: 'not found' });
    }
    return json(res, 404, { ok: false, error: 'not found' });
  } catch (e) {
    return json(res, 500, { ok: false, error: String((e && e.message) || e) });
  }
});

if (require.main === module) {
  initData().finally(() => server.listen(PORT, () => console.log('LU小红书保存助手 listening on ' + PORT + ', tikhub=' + (TIKHUB_KEY ? 'on' : 'off') + ', store=' + (USE_REDIS && redisReady ? 'redis' : 'file') + ', freeTest=' + FREE_TEST)));
}

module.exports = { newRunId, runEvent, runTraceLoad, runTraceMem, lastRuns, imgMagicFormat, signImgPngToken, verifyImgPngToken, imgPngHostAllowed, signCollageToken, verifyCollageToken, collageGrid, parseViaPage, parseViaTikhub, parseNote, resolveShortLink, mergeResults, toOriginalImage, extractLink, liveSoundPendingOf, buildGroups, coverFieldsOf, xhsCoverFileName, slimPlanOf, SLIM_MENU, collageFile, prewarmCollage, collagePayloadOf, server, cacheGet, cacheSet, initData };
