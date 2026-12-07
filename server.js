// LU小红书保存助手 · 解析服务器 v1（零依赖 Node.js）
// 只做小红书：POST /api/parse {url} -> {ok, platform:'xiaohongshu', media, text}
// 解析路线：TikHub app 接口优先（需环境变量 TIKHUB_KEY），失败/无 key 时回落页面数据路线（免费）。
// 图片铁律：交付作者原文件 https://ci.xiaohongshu.com/<fileId>，不用页面里的 CDN 压缩 jpg；
// 唯一的例外是视频笔记封面（fileId 以 spectrum/ 开头），那种保留页面 url。
const http = require('http');

const PORT = process.env.PORT || 10000;
const TIKHUB_KEY = process.env.TIKHUB_KEY || '';
const TIKHUB_BASE = process.env.TIKHUB_BASE || 'https://api.tikhub.io';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15';
const XHS_HOSTS = /(xiaohongshu\.com|xhslink\.com|xhslink\.cn|rednote\.com)/i;

// ---------- 通用小工具 ----------
function json(res, code, obj) {
const body = JSON.stringify(obj);
res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body)});
res.end(body);
}

function readBody(req) {
return new Promise((resolve, reject) => {
const chunks = [];
let size = 0;
req.on('data', (c) => { size += c.length; if (size > 1024 * 1024) { reject(new Error('body too large')); req.destroy(); return;} chunks.push(c);});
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
const title = typeof parts.title === 'string'? parts.title.slice(0, 500): '';
const body = typeof parts.body === 'string'? parts.body.slice(0, 50000): '';
const author = typeof parts.author === 'string'? parts.author.slice(0, 200): '';
return { title, body, author, url: String(url || '')};
}

function bestStream(streams) {
// 画质优先：面积最大者胜，面积相同取体积大者
return streams
.filter((s) => s && (s.masterUrl || s.master_url || (Array.isArray(s.backupUrls) && s.backupUrls[0])))
.sort((a, b) => {
const area = (s) => (Number(s.width) || 0) * (Number(s.height) || 0);
return (area(b) - area(a)) || ((Number(b.size) || 0) - (Number(a.size) || 0));
})[0] || null;
}

function streamUrl(s) {
return s.masterUrl || s.master_url || (Array.isArray(s.backupUrls)? s.backupUrls[0]: '') || '';
}

// ---------- TikHub 路线（沿用 LU mediasaver 里已验证的 parseXiaohongshu 逻辑，简化） ----------
async function tikhub(p) {
const r = await fetch(TIKHUB_BASE + p, { headers: { 'Authorization': 'Bearer ' + TIKHUB_KEY, 'Accept': 'application/json'}});
const d = await r.json().catch(() => null);
if (!r.ok ||!d || (d.code!== undefined && d.code!== 200)) throw new Error('TikHub HTTP ' + r.status + (d && d.message? '：' + d.message: ''));
return d.data;
}

function xhsNote(data) {
const arr = data && data.data;
return (Array.isArray(arr) && arr[0] && Array.isArray(arr[0].note_list))? arr[0].note_list[0]: null;
}

async function parseViaTikhub(url) {
const q = 'share_text=' + encodeURIComponent(url);
const d1 = await tikhub('/api/v1/xiaohongshu/app_v2/get_image_note_detail?' + q);
const note = xhsNote(d1);
if (!note) throw new Error('小红书没有返回笔记内容');
const media = [];
if (Array.isArray(note.images_list)) {
for (const im of note.images_list) {
if (!im) continue;
const fid = im.fileId || im.file_id || '';
let u;
if (fid &&!String(fid).startsWith('spectrum/')) u = 'https://ci.xiaohongshu.com/' + fid; // 原图铁律（有 fileId 时优先于接口给的图）
else u = im.url_size_large || im.url;
if (u) {
const item = { url: u, type: 'image'};
if (im.width) item.w = Number(im.width) || undefined;
if (im.height) item.h = Number(im.height) || undefined;
if (String(fid).startsWith('spectrum/')) item.role = 'cover';
media.push(item);
}
}
}
let hasVideo = false;
if (String(note.type || '').toLowerCase() === 'video') {
// 图文接口对视频笔记只给封面，再调视频接口取播放地址（多花一次调用费）
const d2 = await tikhub('/api/v1/xiaohongshu/app_v2/get_video_note_detail?' + q);
const vn = xhsNote(d2) || note;
const streams = vn && vn.video_info_v2 && vn.video_info_v2.media && vn.video_info_v2.media.stream;
if (streams) {
const all = [...(streams.h264 || []),...(streams.h265 || []),...(streams.h266 || []),...(streams.av1 || [])]
.map((s) => s && {...s, masterUrl: s.master_url});
const best = bestStream(all);
if (best) {
const item = { url: streamUrl(best), type: 'video'};
if (best.width) item.w = Number(best.width) || undefined;
if (best.height) item.h = Number(best.height) || undefined;
media.unshift(item);
hasVideo = true;
}
}
}
if (!media.length) throw new Error('TikHub 没有返回任何媒体');
const images = media.filter((m) => m.type === 'image').length;
console.log('[xhs-tikhub] images=' + images + ' hasVideo=' + hasVideo);
return {
media,
text: makeText({
title: typeof note.title === 'string'? note.title: '',
body: typeof note.desc === 'string'? note.desc: '',
author: (note.user && (note.user.nickname || note.user.nick_name)) || '',
}, url),
};
}

// ---------- 页面数据路线（免费兜底）：解析笔记页 window.__INITIAL_STATE__ ----------
// 原型验证见 xhs_proto.py；页面结构：note = 状态树里带 imageList 且带 desc/title 的那个对象。
function extractState(html) {
const marker = 'window.__INITIAL_STATE__=';
const i = html.indexOf(marker);
if (i < 0) return null;
const j = html.indexOf('</script>', i);
if (j < 0) return null;
const raw = html.slice(i + marker.length, j).trim().replace(/;$/, '').replace(/undefined/g, 'null');
try { return JSON.parse(raw);} catch { return null;}
}

function findNote(state) {
let found = null;
(function walk(node, depth) {
if (found || depth > 14 ||!node || typeof node!== 'object') return;
if (!Array.isArray(node) && Array.isArray(node.imageList) && ('desc' in node || 'title' in node)) { found = node; return;}
for (const v of Object.values(node)) walk(v, depth + 1);
})(state, 0);
return found;
}

async function parseViaPage(url) {
const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/html'}});
if (!r.ok) throw new Error('笔记页 HTTP ' + r.status);
const html = await r.text();
const state = extractState(html);
if (!state) throw new Error('页面数据解析失败');
const note = findNote(state);
if (!note) throw new Error('页面里没有找到笔记内容');

const media = [];
let imageCount = 0;
let liveCount = 0;
const images = Array.isArray(note.imageList)? note.imageList: [];
images.forEach((im, idx) => {
if (!im) return;
const fid = typeof im.fileId === 'string'? im.fileId: '';
const isCover = fid.startsWith('spectrum/');
const u = isCover? (im.url || ''): (fid? 'https://ci.xiaohongshu.com/' + fid: (im.url || ''));
if (!u) return;
const item = { url: u, type: 'image'};
if (im.width) item.w = Number(im.width) || undefined;
if (im.height) item.h = Number(im.height) || undefined;
if (isCover) item.role = 'cover';
const h264 = (im.stream && Array.isArray(im.stream.h264))? im.stream.h264: [];
const best = h264.length? bestStream(h264): null;
if (im.livePhoto || best) item.live = true;
media.push(item);
imageCount++;
if (best) {
const v = { url: streamUrl(best), type: 'video', role: 'live_video', livePair: idx};
if (best.width) v.w = Number(best.width) || undefined;
if (best.height) v.h = Number(best.height) || undefined;
media.push(v);
liveCount++;
}
});

let hasVideo = false;
if (String(note.type || '').toLowerCase() === 'video') {
const streams = (note.video && note.video.media && note.video.media.stream) || {};
const all = [...(streams.h264 || []),...(streams.h265 || []),...(streams.h266 || []),...(streams.av1 || [])];
const best = bestStream(all);
if (best) {
const item = { url: streamUrl(best), type: 'video'};
if (best.width) item.w = Number(best.width) || undefined;
if (best.height) item.h = Number(best.height) || undefined;
media.unshift(item);
hasVideo = true;
}
}
if (!media.length) throw new Error('页面里没有找到任何媒体');
console.log('[xhs-page] images=' + imageCount + ' hasVideo=' + hasVideo + ' live=' + liveCount);
const user = note.user || {};
return {
media,
text: makeText({
title: typeof note.title === 'string'? note.title: '',
body: typeof note.desc === 'string'? note.desc: '',
author: user.nickname || user.nickName || '',
}, url),
};
}

// ---------- HTTP 服务 ----------
const server = http.createServer(async (req, res) => {
try {
const u = new URL(req.url, 'http://localhost');
if (req.method === 'GET' && u.pathname === '/') {
res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8'});
res.end('LU小红书保存助手 server ok');
return;
}
if (req.method === 'POST' && u.pathname === '/api/parse') {
const body = JSON.parse(await readBody(req) || '{}');
const url = extractLink(body.url || body.text || '');
if (!url) return json(res, 400, { ok: false, error: '没有找到链接'});
if (!XHS_HOSTS.test(url)) return json(res, 422, { ok: false, error: '只支持小红书链接'});

let result = null;
let lastErr = null;
if (TIKHUB_KEY) {
try { result = await parseViaTikhub(url);} catch (e) { lastErr = e; console.log('[xhs-tikhub] failed, fallback to page: ' + (e && e.message));}
}
if (!result) {
try { result = await parseViaPage(url);} catch (e) { lastErr = e;}
}
if (!result) return json(res, 422, { ok: false, error: '解析失败：' + (lastErr? lastErr.message: '未知错误')});
return json(res, 200, { ok: true, platform: 'xiaohongshu', media: result.media, text: result.text});
}
return json(res, 404, { ok: false, error: 'not found'});
} catch (e) {
return json(res, 500, { ok: false, error: String((e && e.message) || e)});
}
});

if (require.main === module) {
  server.listen(PORT, () => console.log('LU小红书保存助手 listening on ' + PORT + ', tikhub=' + (TIKHUB_KEY ? 'on' : 'off')));
}

module.exports = { parseViaPage, parseViaTikhub, extractLink};
