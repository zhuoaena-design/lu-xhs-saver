// LU小红书保存助手 · 解析服务器 v2（零依赖 Node.js）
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
const http = require('http');

const PORT = process.env.PORT || 10000;
const TIKHUB_KEY = process.env.TIKHUB_KEY || '';
const TIKHUB_BASE = process.env.TIKHUB_BASE || 'https://api.tikhub.io';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15';
const XHS_HOSTS = /(xiaohongshu\.com|xhslink\.com|xhslink\.cn|rednote\.com)/i;
const CI_BASE = 'https://ci.xiaohongshu.com/';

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
    req.on('data', (c) => { size += c.length; if (size > 1024 * 1024) { reject(new Error('body too large')); req.destroy(); return; } chunks.push(c); });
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

// 路线内部统一形状：{ images:[{fileId,url,w,h,cover,live,liveStream:{url,w,h,size}|null}], video:{url,w,h,size}|null, text }
function normImage(orig, src) {
  const item = { fileId: orig.fileId, url: orig.url, cover: !!orig.cover, live: false, liveStream: null };
  if (src) {
    if (src.width) item.w = Number(src.width) || undefined;
    if (src.height) item.h = Number(src.height) || undefined;
    const st = src.stream && (Array.isArray(src.stream.h264) ? src.stream.h264 : null);
    const best = st ? bestStream(st) : null;
    if (best) item.liveStream = streamDims(best);
    if (src.livePhoto || src.live_photo || item.liveStream) item.live = true;
  }
  return item;
}

// ---------- TikHub 路线 ----------
async function tikhub(p) {
  const r = await fetch(TIKHUB_BASE + p, { headers: { 'Authorization': 'Bearer ' + TIKHUB_KEY, 'Accept': 'application/json' } });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d || (d.code !== undefined && d.code !== 200)) throw new Error('TikHub HTTP ' + r.status + (d && d.message ? '：' + d.message : ''));
  return d.data;
}

function xhsNote(data) {
  const arr = data && data.data;
  return (Array.isArray(arr) && arr[0] && Array.isArray(arr[0].note_list)) ? arr[0].note_list[0] : null;
}

async function parseViaTikhub(url) {
  const q = 'share_text=' + encodeURIComponent(url);
  const d1 = await tikhub('/api/v1/xiaohongshu/app_v2/get_image_note_detail?' + q);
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
      const d2 = await tikhub('/api/v1/xiaohongshu/app_v2/get_video_note_detail?' + q);
      const vn = xhsNote(d2) || note;
      streams = collectStreams(vn);
      console.log('[xhs] videoDetail streams=' + streams.length);
      const best = bestStream(streams);
      if (best) video = streamDims(best);
    } catch (e) {
      console.log('[xhs] videoDetail error=' + (e && e.message));
    }
  }

  return {
    images,
    video,
    text: makeText({
      title: typeof note.title === 'string' ? note.title : '',
      body: typeof note.desc === 'string' ? note.desc : '',
      author: (note.user && (note.user.nickname || note.user.nick_name)) || '',
    }, url),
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
    if (!Array.isArray(node) && Array.isArray(node.imageList) && ('desc' in node || 'title' in node)) { found = node; return; }
    for (const v of Object.values(node)) walk(v, depth + 1);
  })(state, 0);
  return found;
}

async function parseViaPage(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html' } });
  if (!r.ok) throw new Error('笔记页 HTTP ' + r.status);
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
  console.log('[xhs] route=page type=' + String(note.type || '') + ' images=' + images.length + ' live=' + images.filter((i) => i.liveStream).length + ' hasVideo=' + !!video);

  const user = note.user || {};
  return {
    images,
    video,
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
  const addImage = (img, fromTik) => {
    const prev = byId.get(img.fileId);
    if (!prev) {
      byId.set(img.fileId, img);
      order.push(img.fileId);
      return;
    }
    // 同一张图两条路线都有：以先到的（页面路线先入）为准，互相补缺
    if (!prev.liveStream && img.liveStream) prev.liveStream = img.liveStream;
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

  const media = [];
  if (video) {
    const v = { url: video.url, type: 'video', role: 'video' };
    if (video.w) v.w = video.w;
    if (video.h) v.h = video.h;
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
      const v = { url: img.liveStream.url, type: 'video', role: 'live_video', livePair: idx };
      if (img.liveStream.w) v.w = img.liveStream.w;
      if (img.liveStream.h) v.h = img.liveStream.h;
      media.push(v);
      livePairs++;
    }
  });

  return {
    media,
    text,
    stats: {
      images: images.length,
      videos: media.filter((m) => m.type === 'video' && m.role !== 'live_video').length,
      livePairs,
    },
  };
}

async function parseNote(url) {
  let page = null, tik = null, lastErr = null;
  try { page = await parseViaPage(url); } catch (e) { lastErr = e; console.log('[xhs] route=page failed: ' + (e && e.message)); }
  if (TIKHUB_KEY) {
    try { tik = await parseViaTikhub(url); } catch (e) { lastErr = e; console.log('[xhs] route=tikhub failed: ' + (e && e.message)); }
  }
  if (!page && !tik) throw lastErr || new Error('解析失败');
  const merged = mergeResults(page, tik, url);
  if (!merged.media.length) throw new Error('没有解析到任何媒体');
  console.log('[xhs] merged images=' + merged.stats.images + ' videos=' + merged.stats.videos + ' livePairs=' + merged.stats.livePairs);
  return merged;
}

// ---------- HTTP 服务 ----------
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && u.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('LU小红书保存助手 server ok');
      return;
    }
    if (req.method === 'POST' && u.pathname === '/api/parse') {
      const body = JSON.parse(await readBody(req) || '{}');
      const url = extractLink(body.url || body.text || '');
      if (!url) return json(res, 400, { ok: false, error: '没有找到链接' });
      if (!XHS_HOSTS.test(url)) return json(res, 422, { ok: false, error: '只支持小红书链接' });
      try {
        const result = await parseNote(url);
        return json(res, 200, { ok: true, platform: 'xiaohongshu', media: result.media, text: result.text, stats: result.stats });
      } catch (e) {
        return json(res, 422, { ok: false, error: '解析失败：' + (e && e.message) });
      }
    }
    return json(res, 404, { ok: false, error: 'not found' });
  } catch (e) {
    return json(res, 500, { ok: false, error: String((e && e.message) || e) });
  }
});

if (require.main === module) {
  server.listen(PORT, () => console.log('LU小红书保存助手 listening on ' + PORT + ', tikhub=' + (TIKHUB_KEY ? 'on' : 'off')));
}

module.exports = { parseViaPage, parseViaTikhub, parseNote, mergeResults, toOriginalImage, extractLink };
