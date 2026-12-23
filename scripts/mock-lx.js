#!/usr/bin/env node
/**
 * 听澜 · 本地模拟洛雪音乐开放 API
 *
 * 仅用于开发联调与自动化测试，不依赖洛雪音乐本体：
 *   node scripts/mock-lx.js [port]      （默认端口 23330）
 *
 * 模拟的接口（与洛雪音乐 v2.7+ 开放 API 保持同形）：
 *   GET /status?filter=...
 *   GET /lyric-all
 *   GET /subscribe-player-status?filter=...   (SSE)
 *   GET/POST /play /pause /skip-next /skip-prev /seek?offset= /volume?volume= /mute?mute= /collect /uncollect
 *
 * 曲目与歌词来自内置演示曲库（src/js/demo.js），并自动生成逐字 lxlyric 以覆盖逐字歌词解析路径。
 */
'use strict';

const http = require('http');
const path = require('path');

require(path.join(__dirname, '..', 'src', 'js', 'demo.js'));
const demoTracks = (globalThis.TLDemo && globalThis.TLDemo.tracks) || [];

/* ------------------------------------------------------------------ */
/* 歌词格式转换（普通 LRC → 逐字 lxlyric，仅测试用）                         */
/* ------------------------------------------------------------------ */

function parseLrcRows(lrc) {
  const rows = [];
  for (const raw of String(lrc || '').split(/\r?\n/)) {
    const m = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\](.*)$/.exec(raw.trim());
    if (!m) continue;
    const frac = m[3] ? parseInt((m[3] + '000').slice(0, 3), 10) / 1000 : 0;
    const text = m[4].replace(/<[^>]*>/g, '').trim();
    if (!text) continue;
    rows.push({ t: parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac, text });
  }
  rows.sort((a, b) => a.t - b.t);
  return rows;
}

function fmtLxTime(sec) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `[${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(r).padStart(3, '0')}]`;
}

function toLxLyric(lrc, duration) {
  const rows = parseLrcRows(lrc);
  const out = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const next = i + 1 < rows.length ? rows[i + 1].t : Math.min(duration || row.t + 5, row.t + 5);
    const span = Math.max(1.2, Math.min(8, next - row.t));
    const chars = Array.from(row.text);
    const slot = Math.max(90, Math.min(420, Math.floor((span * 1000 * 0.82) / chars.length)));
    let cursor = 0;
    let line = fmtLxTime(row.t);
    for (const ch of chars) {
      line += `<${cursor},${slot}>${ch}`;
      cursor += slot;
    }
    out.push(line);
  }
  return out.join('\n');
}

function buildTracks() {
  return demoTracks.map((t) => ({
    id: t.id,
    name: t.title,
    singer: t.artist,
    albumName: t.album,
    duration: t.duration,
    lyric: t.lyric,
    tlyric: t.tlyric || '',
    rlyric: '',
    lxlyric: toLxLyric(t.lyric, t.duration),
    rows: parseLrcRows(t.lyric),
  }));
}

function lineTextAt(track, progress) {
  let text = '';
  for (const row of track.rows) {
    if (row.t <= progress + 0.05) text = row.text;
    else break;
  }
  return text;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* ------------------------------------------------------------------ */
/* 模拟服务                                                             */
/* ------------------------------------------------------------------ */

function createMockServer(options = {}) {
  const host = options.host || '127.0.0.1';
  const tracks = buildTracks();
  const state = {
    index: clamp(Number.isInteger(options.track) ? options.track : 0, 0, Math.max(0, tracks.length - 1)),
    status: 'playing',
    base: Number.isFinite(options.startAt) ? options.startAt : 12,
    baseAt: Date.now(),
    rate: 1,
    volume: 60,
    muted: false,
    controlLog: [],
  };
  const clients = new Set();
  let timer = null;

  const track = () => tracks[state.index];

  function progressNow() {
    const t = track();
    const elapsed = state.status === 'playing' ? ((Date.now() - state.baseAt) / 1000) * state.rate : 0;
    return clamp(state.base + elapsed, 0, t.duration);
  }

  function snapshot() {
    const t = track();
    const p = progressNow();
    return {
      status: state.status,
      name: t.name,
      singer: t.singer,
      albumName: t.albumName,
      duration: t.duration,
      progress: Number(p.toFixed(3)),
      playbackRate: state.rate,
      lyricLineText: lineTextAt(t, p),
      volume: state.volume,
      mute: state.muted,
      picUrl: '',
    };
  }

  function send(res, event, data) {
    try {
      res.write(`event: ${event}\ndata: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`);
    } catch (_) {
      /* 客户端已断开，稍后由 close 清理 */
    }
  }

  function broadcast(event, data, opts = {}) {
    for (const client of clients) {
      if (client.filter && !opts.force && !client.filter.has(event)) continue;
      send(client.res, event, data);
    }
  }

  function broadcastMeta() {
    const snap = snapshot();
    for (const key of ['name', 'singer', 'albumName', 'duration']) {
      broadcast(key, snap[key], { force: true });
    }
    broadcast('playbackRate', String(snap.playbackRate), { force: true });
    broadcast('status', snap.status, { force: true });
    broadcast('progress', snap.progress.toFixed(5), { force: true });
    lastLine = snap.lyricLineText;
  }

  function switchTrack(delta, absolute) {
    if (!tracks.length) return;
    const n = tracks.length;
    const nextIndex = Number.isInteger(absolute) ? ((absolute % n) + n) % n : (((state.index + delta) % n) + n) % n;
    const changed = nextIndex !== state.index;
    state.index = nextIndex;
    state.base = 0;
    state.baseAt = Date.now();
    if (changed) broadcastMeta();
  }

  let lastLine = '';

  function tick() {
    if (!tracks.length) return;
    const t = track();
    if (state.status === 'playing') {
      const p = progressNow();
      if (p >= t.duration - 0.05) {
        switchTrack(1);
        return;
      }
    }
    const snap = snapshot();
    broadcast('progress', snap.progress.toFixed(5));
    if (snap.lyricLineText !== lastLine) {
      lastLine = snap.lyricLineText;
      broadcast('lyricLineText', snap.lyricLineText);
    }
  }

  function handle(req, res, url) {
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const q = url.searchParams;

    const ok = (payload) => {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify(payload == null ? { code: 200, msg: 'success' } : payload));
    };
    const fail = (code, msg) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify({ code, msg }));
    };

    if (pathname === '/status') {
      const snap = snapshot();
      const filter = (q.get('filter') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!filter.length || filter.includes('all')) return ok(snap);
      const out = {};
      for (const key of filter) if (key in snap) out[key] = snap[key];
      return ok(out);
    }

    if (pathname === '/lyric-all') {
      const t = track();
      return ok({ lyric: t.lyric, tlyric: t.tlyric, rlyric: t.rlyric, lxlyric: t.lxlyric });
    }

    if (pathname === '/subscribe-player-status') {
      const filter = (q.get('filter') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });
      const client = { res, filter: filter.length ? new Set(filter) : null };
      clients.add(client);
      const snap = snapshot();
      for (const key of ['status', 'name', 'singer', 'albumName', 'duration', 'progress', 'playbackRate', 'lyricLineText']) {
        if (!client.filter || client.filter.has(key)) {
          send(res, key, key === 'progress' ? snap.progress.toFixed(5) : key === 'playbackRate' ? String(snap.playbackRate) : snap[key]);
        }
      }
      lastLine = snap.lyricLineText;
      req.on('close', () => clients.delete(client));
      return;
    }

    if (pathname === '/play' || pathname === '/pause') {
      state.controlLog.push(pathname);
      if (state.status === 'playing') state.base = progressNow();
      state.status = pathname === '/play' ? 'playing' : 'paused';
      state.baseAt = Date.now();
      broadcast('status', state.status, { force: true });
      broadcast('progress', progressNow().toFixed(5), { force: true });
      return ok();
    }

    if (pathname === '/skip-next' || pathname === '/skip-prev') {
      state.controlLog.push(pathname);
      switchTrack(pathname === '/skip-next' ? 1 : -1);
      return ok();
    }

    if (pathname === '/seek') {
      state.controlLog.push(pathname);
      const offset = Number(q.get('offset'));
      if (!Number.isFinite(offset)) return fail(400, 'offset required');
      state.base = clamp(offset, 0, track().duration);
      state.baseAt = Date.now();
      broadcast('progress', progressNow().toFixed(5), { force: true });
      lastLine = lineTextAt(track(), state.base);
      broadcast('lyricLineText', lastLine, { force: true });
      return ok();
    }

    if (pathname === '/volume') {
      state.controlLog.push(pathname);
      const v = Number(q.get('volume'));
      if (!Number.isFinite(v)) return fail(400, 'volume required');
      state.volume = clamp(Math.round(v), 0, 100);
      return ok();
    }

    if (pathname === '/mute') {
      state.controlLog.push(pathname);
      const m = String(q.get('mute'));
      state.muted = m === 'true' || m === '1';
      return ok();
    }

    if (pathname === '/collect' || pathname === '/uncollect') {
      state.controlLog.push(pathname);
      return ok();
    }

    return fail(404, 'not found');
  }

  const server = http.createServer((req, res) => {
    let url;
    try {
      url = new URL(req.url, `http://${host}`);
    } catch (_) {
      res.writeHead(400);
      res.end('bad request');
      return;
    }
    try {
      handle(req, res, url);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ code: 500, msg: String(err && err.message) }));
    }
  });

  return {
    server,
    state,
    tracks,
    get port() {
      const addr = server.address();
      return addr && typeof addr === 'object' ? addr.port : null;
    },
    listen(port = 23330) {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          state.baseAt = Date.now();
          timer = setInterval(tick, 200);
          resolve(server.address().port);
        });
      });
    },
    switchTrack(index) {
      switchTrack(0, index);
    },
    snapshot,
    close() {
      clearInterval(timer);
      timer = null;
      for (const c of clients) {
        try {
          c.res.end();
        } catch (_) {
          /* ignore */
        }
      }
      clients.clear();
      return new Promise((resolve) => {
        try {
          server.close(() => resolve());
        } catch (_) {
          resolve();
        }
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
      });
    },
  };
}

module.exports = { createMockServer, parseLrcRows, toLxLyric };

if (require.main === module) {
  const argPort = process.argv.slice(2).find((a) => /^\d+$/.test(a));
  const port = Number(argPort || process.env.MOCK_PORT || 23330);
  const startAt = process.env.MOCK_START ? Number(process.env.MOCK_START) : 12;
  const mock = createMockServer({ startAt });
  mock
    .listen(port)
    .then((p) => {
      console.log(`[mock-lx] 模拟洛雪音乐开放 API 已启动：http://127.0.0.1:${p}`);
      console.log(`[mock-lx] 当前曲目：${mock.tracks[mock.state.index].name}（共 ${mock.tracks.length} 首）`);
      const stop = () => mock.close().then(() => process.exit(0));
      process.on('SIGINT', stop);
      process.on('SIGTERM', stop);
    })
    .catch((err) => {
      console.error(`[mock-lx] 启动失败：${err.message}`);
      process.exit(1);
    });
}
