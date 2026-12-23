/**
 * LRC 歌词解析器（渲染进程 + Node 测试共用）
 *
 * 支持：
 *  - 标准 LRC（多时间标签、[offset:] 偏移、翻译合并）
 *  - 洛雪 / Any Listen 逐字歌词（lxlyric）：[mm:ss.xxx]<起始毫秒,持续毫秒>字...
 *  - 只有普通 LRC 时，按行时长自动均分生成逐字进度（卡拉 OK 扫光）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TLLrc = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const META_RE = /^\[([a-zA-Z#]+):([^\]]*)\]\s*$/;
  const TIME_HEAD_RE = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/;

  function fractionToMs(frac) {
    if (!frac) return 0;
    return parseInt((String(frac) + '000').slice(0, 3), 10) || 0;
  }

  function tagToSeconds(min, sec, frac) {
    return parseInt(min, 10) * 60 + parseInt(sec, 10) + fractionToMs(frac) / 1000;
  }

  function formatTime(seconds) {
    const n = Number(seconds);
    if (!Number.isFinite(n) || n < 0) return '00:00';
    const total = Math.floor(n);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  /** 估算文本在版面上的宽度单位（一个汉字约 1） */
  function visualLength(text) {
    let len = 0;
    for (const ch of String(text || '')) {
      const code = ch.codePointAt(0);
      if (code === 32) len += 0.32;
      else if (code < 128) len += /[A-Z0-9]/.test(ch) ? 0.62 : 0.48;
      else len += 1;
    }
    return len;
  }

  /** 解析 LRC 元数据与时间标签行，返回按时间排序的歌词行 */
  function parseLrc(raw) {
    const out = { lines: [], meta: {}, offsetMs: 0 };
    if (typeof raw !== 'string' || !raw.trim()) return out;

    let offsetMs = 0;
    const rows = [];
    let order = 0;
    const rawLines = raw.split(/\r?\n/);

    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (!line) continue;

      const metaMatch = META_RE.exec(line);
      if (metaMatch) {
        const key = metaMatch[1].toLowerCase();
        const value = metaMatch[2].trim();
        if (key !== 'offset') out.meta[key] = value;
        if (key === 'offset') {
          const parsed = parseInt(value, 10);
          if (Number.isFinite(parsed)) {
            offsetMs = parsed;
            out.offsetMs = parsed;
          }
        }
        continue;
      }

      let rest = line;
      const times = [];
      let m;
      while ((m = TIME_HEAD_RE.exec(rest))) {
        times.push(tagToSeconds(m[1], m[2], m[3]));
        rest = rest.slice(m[0].length);
      }
      if (!times.length) continue;

      // 去掉行内残留的增强型时间标签与 Any Listen 标签
      const text = rest.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
      if (!text) continue;

      for (const t of times) {
        rows.push({ time: Math.max(0, t), text, order: order++ });
      }
    }

    // 应用 [offset:]：正数表示歌词应提前出现
    for (const row of rows) {
      row.time = Math.max(0, Math.round((row.time - offsetMs / 1000) * 1000) / 1000);
    }

    rows.sort((a, b) => a.time - b.time || a.order - b.order);

    // 同一时间、同一文本只保留一条
    const seen = new Set();
    for (const row of rows) {
      const key = row.time.toFixed(2) + '|' + row.text;
      if (seen.has(key)) continue;
      seen.add(key);
      out.lines.push({ time: row.time, text: row.text, trans: '' });
    }
    return out;
  }

  /**
   * 解析洛雪 lxlyric（Any Listen 格式）
   * 行格式：[mm:ss.xxx]<0,300>你<300,420>好
   * 每个词组的时间相对该行起始时间（毫秒）
   */
  function parseAnyListen(raw) {
    const out = { lines: [], meta: {}, offsetMs: 0, hasWordLevel: false };
    if (typeof raw !== 'string' || !raw.trim()) return out;

    let offsetMs = 0;
    const rows = [];
    let order = 0;

    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;

      const metaMatch = META_RE.exec(line);
      if (metaMatch) {
        const key = metaMatch[1].toLowerCase();
        const value = metaMatch[2].trim();
        if (key !== 'offset') out.meta[key] = value;
        if (key === 'offset') {
          const parsed = parseInt(value, 10);
          if (Number.isFinite(parsed)) {
            offsetMs = parsed;
            out.offsetMs = parsed;
          }
        }
        continue;
      }

      let rest = line;
      const times = [];
      let m;
      while ((m = TIME_HEAD_RE.exec(rest))) {
        times.push(tagToSeconds(m[1], m[2], m[3]));
        rest = rest.slice(m[0].length);
      }
      if (!times.length) continue;
      if (rest.indexOf('<') === -1) continue; // 这一行没有逐字标签

      const segments = [];
      let textAll = '';
      const tagRe = /<(\d+),(\d+)>([^<]*)/g;
      let tm;
      let cursor = 0;
      while ((tm = tagRe.exec(rest))) {
        // 首个标签之前若有无标签文字，作为从 0 开始的一段
        if (tm.index > cursor) {
          const loose = rest.slice(cursor, tm.index);
          if (loose) {
            segments.push({ start: 0, end: 0.2, dur: 0.2, text: loose });
            textAll += loose;
          }
        }
        const startMs = parseInt(tm[1], 10) || 0;
        const durMs = Math.max(0, parseInt(tm[2], 10) || 0);
        const segText = tm[3];
        cursor = tm.index + tm[0].length;
        if (!segText) continue;
        segments.push({
          start: startMs / 1000,
          end: (startMs + durMs) / 1000,
          dur: durMs / 1000,
          text: segText,
        });
        textAll += segText;
      }

      if (!segments.length) continue;
      // 丢掉只有空白的行
      const display = textAll.replace(/\s+/g, ' ').trim();
      if (!display) continue;

      // 清理首尾空白：保证文字与显示一致
      segments[0].text = segments[0].text.replace(/^\s+/, '');
      segments[segments.length - 1].text = segments[segments.length - 1].text.replace(/\s+$/, '');
      const cleaned = segments.filter((s) => s.text.length > 0);
      if (!cleaned.length) continue;

      out.hasWordLevel = true;
      for (const t of times) {
        rows.push({
          time: Math.max(0, Math.round((t - offsetMs / 1000) * 1000) / 1000),
          text: display,
          segments: cleaned.map((s) => ({ ...s })),
          order: order++,
        });
      }
    }

    rows.sort((a, b) => a.time - b.time || a.order - b.order);
    const seen = new Set();
    for (const row of rows) {
      const key = row.time.toFixed(2) + '|' + row.text;
      if (seen.has(key)) continue;
      seen.add(key);
      out.lines.push({ time: row.time, text: row.text, trans: '', segments: row.segments, wordLevel: true });
    }
    return out;
  }

  function evenSegments(text, availableSeconds) {
    const chars = Array.from(String(text || ''));
    if (!chars.length) return [];
    const span = Math.min(Math.max(availableSeconds * 0.92, 0.35), 10);
    const per = span / chars.length;
    return chars.map((ch, i) => ({
      start: Math.round(i * per * 1000) / 1000,
      end: Math.round((i + 1) * per * 1000) / 1000,
      dur: Math.round(per * 1000) / 1000,
      text: ch,
    }));
  }

  function attachEvenSegments(lines, duration) {
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      let hasValid = Array.isArray(line.segments) && line.segments.length > 0;
      if (hasValid) {
        const joined = line.segments.map((s) => s.text).join('');
        if (!joined.replace(/\s+/g, '').length) hasValid = false;
      }
      if (hasValid) {
        // 保证 end 单调且不为负
        let last = 0;
        line.segments = line.segments.map((s) => {
          const start = Math.max(last, Number(s.start) || 0);
          const end = Math.max(start + 0.04, Number(s.end) || start + 0.04);
          last = start;
          return { start, end, dur: Math.max(0.04, end - start), text: String(s.text || '') };
        });
        continue;
      }
      const next = i + 1 < lines.length ? lines[i + 1].time : 0;
      let available;
      if (next > line.time) available = next - line.time;
      else if (i === lines.length - 1 && duration && duration > line.time) available = Math.max(0.8, duration - line.time);
      else available = 4;
      line.segments = evenSegments(line.text, available);
      line.wordLevel = false;
    }
  }

  function attachTranslations(lines, transLines) {
    if (!transLines || !transLines.length) return;
    for (const tr of transLines) {
      if (!tr.text) continue;
      // 找到时间最近的正文行
      let best = -1;
      let bestDiff = Infinity;
      for (let i = 0; i < lines.length; i += 1) {
        const diff = Math.abs(lines[i].time - tr.time);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = i;
        }
      }
      if (best >= 0 && bestDiff <= 0.45) {
        lines[best].trans = lines[best].trans ? lines[best].trans + ' / ' + tr.text : tr.text;
      }
    }
  }

  /**
   * 组合完整歌词数据
   * @param {{lyric?:string, lxlyric?:string, tlyric?:string, rlyric?:string}} payload
   * @param {{duration?:number}} [options]
   */
  function buildLyrics(payload, options) {
    const p = payload || {};
    const opts = options || {};
    const plain = parseLrc(p.lyric || '');
    const words = parseAnyListen(p.lxlyric || '');
    const trans = parseLrc(p.tlyric || '');
    const roma = parseLrc(p.rlyric || '');

    let base = plain.lines;
    let wordLevel = false;

    // 逐字歌词行数正常时优先采用；否则用普通 LRC 等分扫光
    if (words.lines.length > 0 && words.lines.length >= Math.max(1, Math.floor(plain.lines.length * 0.55))) {
      base = words.lines;
      wordLevel = true;
    } else if (words.lines.length > 0 && plain.lines.length === 0) {
      base = words.lines;
      wordLevel = true;
    }

    const lines = base.map((l) => ({
      time: l.time,
      text: l.text,
      trans: '',
      segments: Array.isArray(l.segments) ? l.segments.map((s) => ({ ...s })) : null,
      wordLevel: !!l.segments,
    }));

    attachTranslations(lines, trans.lines);
    // 没有翻译时，若存在罗马音则作为第二行显示
    if (roma.lines.length && !trans.lines.length) attachTranslations(lines, roma.lines);

    attachEvenSegments(lines, Number(opts.duration) || 0);

    return {
      lines,
      wordLevel,
      meta: { ...plain.meta, ...words.meta },
      hasTranslation: lines.some((l) => !!l.trans),
    };
  }

  /** 找到 t 时刻正在演唱的行索引；没有则返回 -1 */
  function findActiveLine(lines, seconds) {
    if (!lines || !lines.length) return -1;
    let lo = 0;
    let hi = lines.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].time <= seconds) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return ans;
  }

  return {
    parseLrc,
    parseAnyListen,
    buildLyrics,
    findActiveLine,
    formatTime,
    visualLength,
    evenSegments,
  };
});
