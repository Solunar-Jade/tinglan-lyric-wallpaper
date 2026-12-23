/**
 * 听澜 · 五套 Canvas 动态视觉
 * 每套风格只负责自己的背景动效；文字、歌词与进度由 DOM 负责。
 */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  class FXRenderer {
    constructor(rootEl) {
      this.rootEl = rootEl;
      this.canvases = new Map();
      rootEl.querySelectorAll('canvas[data-fx]').forEach((c) => {
        this.canvases.set(c.dataset.fx, c);
      });
      this.w = 0;
      this.h = 0;
      this.dpr = 1;
      this.cache = {};
      this.ready = false;
      this.resizeAll();
    }

    resizeAll() {
      const w = Math.max(320, window.innerWidth);
      const h = Math.max(240, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (this.ready && w === this.w && h === this.h && dpr === this.dpr) return;
      this.w = w;
      this.h = h;
      this.dpr = dpr;
      for (const canvas of this.canvases.values()) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        canvas.__ctx = ctx;
      }
      this._buildCaches();
      this.ready = true;
    }

    _buildCaches() {
      const w = this.w;
      const h = this.h;
      const c = this.cache;
      const rnd = mulberry32(20261223);

      /* ---------- 星河流光 ---------- */
      const starTints = ['#dfe9ff', '#c4d8ff', '#ffffff', '#ffe8d2', '#cdd2ff', '#bfefff'];
      c.stars = [];
      for (let i = 0; i < 190; i += 1) {
        const big = rnd() > 0.9;
        c.stars.push({
          x: rnd() * w,
          y: rnd() * h * 0.9,
          r: big ? 1.5 + rnd() * 1.1 : 0.45 + rnd() * 0.85,
          base: big ? 0.5 : 0.22 + rnd() * 0.3,
          amp: 0.16 + rnd() * 0.3,
          tw: 0.5 + rnd() * 2.2,
          ph: rnd() * TAU,
          drift: 2 + rnd() * 9,
          tint: starTints[Math.floor(rnd() * starTints.length)],
        });
      }
      c.shooters = [
        { x: w * 0.16, y: h * 0.13, dx: w * 0.17, dy: h * 0.09, period: 9.6, phase: 2.4 },
        { x: w * 0.72, y: h * 0.08, dx: w * 0.14, dy: h * 0.075, period: 13.7, phase: 8.1 },
        { x: w * 0.04, y: h * 0.3, dx: w * 0.12, dy: h * 0.06, period: 17.3, phase: 5.2 },
      ];

      /* ---------- 赛博霓虹 ---------- */
      c.cyStars = [];
      for (let i = 0; i < 46; i += 1) {
        c.cyStars.push({
          x: rnd() * w,
          y: rnd() * h * 0.56,
          r: 1 + Math.floor(rnd() * 2),
          tw: 0.8 + rnd() * 2.4,
          ph: rnd() * TAU,
        });
      }
      c.buildings = [];
      c.windows = [];
      let bx = -20;
      while (bx < w + 30) {
        const bw = 18 + rnd() * 48;
        const bh = 16 + rnd() * 58 + (rnd() > 0.82 ? rnd() * 42 : 0);
        c.buildings.push({ x: bx, h: bh, w: bw });
        const cols = Math.max(1, Math.floor(bw / 13));
        for (let k = 0; k < cols; k += 1) {
          if (rnd() > 0.55) {
            c.windows.push({
              x: bx + 5 + k * 12,
              y: h * 0.655 - bh + 7 + rnd() * Math.max(4, bh - 14),
              s: 2,
              c: rnd() > 0.5 ? '#2ae6ff' : '#ff58d8',
              sp: 0.6 + rnd() * 2.4,
              ph: rnd() * TAU,
            });
          }
        }
        bx += bw + 4 + rnd() * 14;
      }
      c.cyParticles = [];
      for (let i = 0; i < 42; i += 1) {
        c.cyParticles.push({
          a: rnd() * TAU,
          r: h * (0.18 + rnd() * 0.25),
          sp: (rnd() - 0.5) * 0.16,
          ph: rnd() * TAU,
          s: 1.5 + rnd() * 2.8,
          tw: 0.7 + rnd() * 2.2,
          shape: rnd() > 0.45 ? 0 : 1,
          c: rnd() > 0.5 ? '#2ae6ff' : '#ff58d8',
        });
      }

      /* ---------- 温馨小屋 ---------- */
      c.cozyEmbers = [];
      for (let i = 0; i < 40; i += 1) {
        const rightBias = rnd() > 0.28;
        c.cozyEmbers.push({
          x: rightBias ? 0.52 + rnd() * 0.46 : 0.04 + rnd() * 0.4,
          y: rnd(),
          rise: 0.018 + rnd() * 0.05,
          sway: 0.25 + rnd() * 0.8,
          drift: 0.006 + rnd() * 0.022,
          tw: 0.6 + rnd() * 2,
          ph: rnd() * TAU,
          r: 0.9 + rnd() * 2.3,
          base: 0.12 + rnd() * 0.2,
          amp: 0.15 + rnd() * 0.28,
          color: rnd() > 0.35 ? '#ffd18f' : '#ffad63',
        });
      }

      /* ---------- 雨后彩虹 ---------- */
      c.rbBubbles = [];
      for (let i = 0; i < 26; i += 1) {
        c.rbBubbles.push({
          x: rnd(),
          y: rnd(),
          r: 4 + rnd() * 15,
          rise: 0.018 + rnd() * 0.038,
          sway: 0.25 + rnd() * 0.7,
          ph: rnd() * TAU,
          tw: 0.6 + rnd() * 1.4,
          hue: Math.floor(rnd() * 360),
        });
      }
      c.rbSparkles = [];
      for (let i = 0; i < 26; i += 1) {
        c.rbSparkles.push({
          x: rnd() * w,
          y: rnd() * h * 0.82,
          r: 2.2 + rnd() * 4.2,
          tw: 0.6 + rnd() * 1.8,
          ph: rnd() * TAU,
        });
      }

      /* ---------- 墨色极简 ---------- */
      const makeRidge = (base, peaks, seed, wobble) => {
        const pts = [];
        const step = Math.max(10, Math.round(w / 120));
        for (let x = -40; x <= w + 40; x += step) {
          const u = x / w;
          let drop = 0;
          for (const pk of peaks) {
            const d = (u - pk.x) / pk.w;
            drop += pk.a * Math.exp(-d * d);
          }
          const ripple =
            Math.sin(u * 19 + seed) * wobble + Math.sin(u * 41 + seed * 2.3) * wobble * 0.45 + Math.sin(u * 9 + seed * 0.7) * wobble * 0.6;
          pts.push([x, h * (base - drop) - h * ripple]);
        }
        return pts;
      };
      c.inkMountains = [
        {
          pts: makeRidge(0.79, [{ x: 0.76, w: 0.1, a: 0.165 }, { x: 0.59, w: 0.052, a: 0.062 }, { x: 0.94, w: 0.055, a: 0.08 }], 1.2, 0.009),
          top: [86, 102, 104],
          aTop: 0.3,
          aMid: 0.19,
          aBot: 0.02,
          gradTop: 0.52,
          gradBot: 0.86,
          mistY: 0.775,
          mistA: 0.26,
        },
        {
          pts: makeRidge(0.875, [{ x: 0.68, w: 0.07, a: 0.165 }, { x: 0.855, w: 0.055, a: 0.11 }, { x: 0.36, w: 0.085, a: 0.055 }], 3.9, 0.01),
          top: [52, 66, 66],
          aTop: 0.36,
          aMid: 0.25,
          aBot: 0.05,
          gradTop: 0.62,
          gradBot: 0.93,
          mistY: 0.875,
          mistA: 0.24,
        },
        {
          pts: makeRidge(0.955, [{ x: 0.8, w: 0.09, a: 0.135 }, { x: 0.56, w: 0.07, a: 0.06 }, { x: 0.24, w: 0.11, a: 0.05 }], 7.1, 0.008),
          top: [30, 37, 36],
          aTop: 0.4,
          aMid: 0.29,
          aBot: 0.11,
          gradTop: 0.7,
          gradBot: 1.0,
          mistY: 0.985,
          mistA: 0.16,
        },
      ];
      c.inkDots = [];
      for (let i = 0; i < 20; i += 1) {
        c.inkDots.push({
          x: w * (0.55 + rnd() * 0.42),
          y: h * (0.62 + rnd() * 0.3),
          r: 1 + rnd() * 3.2,
          ph: rnd() * TAU,
          amp: 0.3 + rnd() * 0.5,
        });
      }
    }

    draw(style, engine, nowSec, state) {
      const canvas = this.canvases.get(style);
      if (!canvas || !canvas.__ctx) return;
      const ctx = canvas.__ctx;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);
      try {
        if (style === 'starlight') this._drawStarlight(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'cyber') this._drawCyber(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'cozy') this._drawCozy(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'rainbow') this._drawRainbow(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'ink') this._drawInk(ctx, this.w, this.h, engine, nowSec, state || {});
      } catch (err) {
        // 绘制失败不应让整个界面停摆
        console.error('[fx] draw error', err);
      }
      ctx.restore();
    }

    /* ============================================================== */
    /* 1. 星河流光                                                     */
    /* ============================================================== */
    _drawStarlight(ctx, w, h, e, now) {
      const c = this.cache;

      // 星空
      ctx.save();
      for (const s of c.stars) {
        const x = s.x + Math.sin(now * s.tw * 0.24 + s.ph) * s.drift;
        const y = s.y + Math.cos(now * s.tw * 0.17 + s.ph) * s.drift * 0.55;
        const a = clamp(s.base + s.amp * (0.5 + 0.5 * Math.sin(now * s.tw + s.ph)), 0.04, 0.95);
        ctx.fillStyle = s.tint;
        if (s.r > 1.45) {
          ctx.globalAlpha = a * 0.28;
          ctx.beginPath();
          ctx.arc(x, y, s.r * 3.2, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(x, y, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 流星
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const sh of c.shooters) {
        const dur = 1.05;
        const t = (((now + sh.phase) % sh.period) + sh.period) % sh.period;
        if (t > dur) continue;
        const k = t / dur;
        const fade = Math.sin(Math.PI * k);
        const hx = sh.x + sh.dx * k;
        const hy = sh.y + sh.dy * k;
        const tk = Math.max(0, k - 0.3);
        const tx = sh.x + sh.dx * tk;
        const ty = sh.y + sh.dy * tk;
        const g = ctx.createLinearGradient(tx, ty, hx, hy);
        g.addColorStop(0, 'rgba(160,200,255,0)');
        g.addColorStop(1, `rgba(232,242,255,${0.88 * fade})`);
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, 6);
        hg.addColorStop(0, `rgba(255,255,255,${0.9 * fade})`);
        hg.addColorStop(1, 'rgba(180,210,255,0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(hx, hy, 6, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 极光丝带
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const auroraCols = [
        ['rgba(84,148,255,0)', 'rgba(84,148,255,0.15)', 'rgba(155,116,255,0.12)', 'rgba(255,125,205,0.09)', 'rgba(255,125,205,0)'],
        ['rgba(80,210,255,0)', 'rgba(84,190,255,0.12)', 'rgba(140,130,255,0.11)', 'rgba(255,150,210,0.07)', 'rgba(255,150,210,0)'],
        ['rgba(120,100,255,0)', 'rgba(130,110,255,0.09)', 'rgba(90,210,255,0.10)', 'rgba(160,140,255,0.06)', 'rgba(160,140,255,0)'],
      ];
      for (let k = 0; k < 3; k += 1) {
        const baseY = h * (0.245 + k * 0.05);
        const cols = auroraCols[k];
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, cols[0]);
        g.addColorStop(0.22, cols[1]);
        g.addColorStop(0.52, cols[2]);
        g.addColorStop(0.8, cols[3]);
        g.addColorStop(1, cols[4]);
        ctx.strokeStyle = g;
        ctx.lineWidth = h * (0.042 + k * 0.014);
        ctx.beginPath();
        for (let x = -80; x <= w + 80; x += 32) {
          const u = x / w;
          const y =
            baseY +
            Math.sin(u * 5.2 + now * 0.16 * (k + 1) * 0.55 + k * 1.4) * h * 0.036 +
            Math.sin(u * 9.7 - now * 0.1 + k * 0.8) * h * 0.017 -
            Math.sin(u * 2.6 + k) * h * 0.018;
          if (x === -80) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();

      // 歌词区压暗，保证可读
      const fade = ctx.createLinearGradient(0, h * 0.47, 0, h * 0.9);
      fade.addColorStop(0, 'rgba(4,6,17,0)');
      fade.addColorStop(0.55, 'rgba(4,6,17,0.44)');
      fade.addColorStop(1, 'rgba(4,6,17,0.62)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, h * 0.47, w, h * 0.53);

      const cx = w * 0.5;
      const cy = h * 0.36;
      const baseR = h * 0.108;
      const maxR = h * 0.156;
      const pulse = e.pulse;
      const kick = e.kick;
      const lineP = e.linePulse;

      // 声纹星环：外层光晕
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const halo = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, maxR * 1.55);
      halo.addColorStop(0, `rgba(130,165,255,${0.26 + 0.2 * pulse})`);
      halo.addColorStop(0.45, 'rgba(110,100,255,0.11)');
      halo.addColorStop(1, 'rgba(90,80,255,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * 1.55, 0, TAU);
      ctx.fill();

      // 倾斜轨道
      for (let k = 0; k < 2; k += 1) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.32 + k * 0.72 + Math.sin(now * 0.08 + k) * 0.04);
        ctx.strokeStyle = 'rgba(180,205,255,0.22)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(0, 0, baseR * 1.42, baseR * (0.33 + 0.08 * k), 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      // 轨道上的光点
      for (let k = 0; k < 2; k += 1) {
        const ang = now * (0.32 - k * 0.11) + k * 2.1;
        const rx = baseR * 1.42;
        const ry = baseR * (0.33 + 0.08 * k);
        const rot = -0.32 + k * 0.72;
        const ex = Math.cos(ang) * rx;
        const ey = Math.sin(ang) * ry;
        const ox = cx + ex * Math.cos(rot) - ey * Math.sin(rot);
        const oy = cy + ex * Math.sin(rot) + ey * Math.cos(rot);
        const gg = ctx.createRadialGradient(ox, oy, 0, ox, oy, 8);
        gg.addColorStop(0, 'rgba(255,255,255,0.95)');
        gg.addColorStop(0.35, 'rgba(170,210,255,0.6)');
        gg.addColorStop(1, 'rgba(140,170,255,0)');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(ox, oy, 8, 0, TAU);
        ctx.fill();
      }
      // 虚线外轨
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(now * 0.05);
      ctx.setLineDash([2, 12]);
      ctx.strokeStyle = 'rgba(170,198,255,0.34)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, maxR + 11, 0, TAU);
      ctx.stroke();
      ctx.restore();

      // 径向声纹柱
      const n = 84;
      const barGrad = ctx.createLinearGradient(cx - maxR, cy - maxR, cx + maxR, cy + maxR);
      barGrad.addColorStop(0, '#7fd9ff');
      barGrad.addColorStop(0.46, '#b29cff');
      barGrad.addColorStop(1, '#ff9dd3');
      ctx.strokeStyle = barGrad;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2.2, h * 0.0027);
      ctx.shadowColor = 'rgba(120,155,255,0.78)';
      ctx.shadowBlur = 10;
      ctx.globalAlpha = 0.94;
      ctx.beginPath();
      for (let i = 0; i < n; i += 1) {
        const a = -Math.PI / 2 + (i / n) * TAU;
        const lv = e.levelAt((i / n) * (e.n - 1));
        const len = (maxR - baseR) * (0.07 + 0.93 * Math.pow(lv, 1.12));
        const r0 = baseR + 9;
        const r1 = r0 + len;
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      }
      ctx.stroke();
      ctx.restore();

      // 星核
      ctx.save();
      const coreR = baseR * (1 + 0.035 * kick + 0.03 * lineP + 0.012 * pulse);
      const disc = ctx.createRadialGradient(cx - coreR * 0.3, cy - coreR * 0.35, coreR * 0.05, cx, cy, coreR);
      disc.addColorStop(0, 'rgba(240,247,255,0.96)');
      disc.addColorStop(0.22, 'rgba(158,188,255,0.7)');
      disc.addColorStop(0.55, 'rgba(70,74,178,0.36)');
      disc.addColorStop(1, 'rgba(14,18,58,0.56)');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(198,220,255,0.58)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, TAU);
      ctx.stroke();

      // 核心内部的极坐标声波
      ctx.beginPath();
      const wn = 64;
      for (let i = 0; i <= wn; i += 1) {
        const a = (i / wn) * TAU - Math.PI / 2;
        const lv = e.levelAt((i / wn) * (e.n - 1));
        const rr = coreR * 0.64 + lv * coreR * 0.16 * (0.8 + 0.2 * Math.sin(a * 5 + now * 0.7));
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(220,235,255,0.4)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      const star = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 0.58);
      star.addColorStop(0, `rgba(255,255,255,${0.75 + 0.22 * pulse})`);
      star.addColorStop(0.28, 'rgba(185,212,255,0.4)');
      star.addColorStop(1, 'rgba(120,150,255,0)');
      ctx.fillStyle = star;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 0.58, 0, TAU);
      ctx.fill();
      const streak = ctx.createLinearGradient(cx - coreR * 1.85, cy, cx + coreR * 1.85, cy);
      streak.addColorStop(0, 'rgba(160,200,255,0)');
      streak.addColorStop(0.5, `rgba(222,236,255,${0.2 + 0.32 * pulse})`);
      streak.addColorStop(1, 'rgba(160,200,255,0)');
      ctx.strokeStyle = streak;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - coreR * 1.85, cy);
      ctx.lineTo(cx + coreR * 1.85, cy);
      ctx.stroke();
      ctx.restore();
    }

    /* ============================================================== */
    /* 2. 赛博霓虹                                                     */
    /* ============================================================== */
    _drawCyber(ctx, w, h, e, now) {
      const c = this.cache;
      const hy = h * 0.655;
      const vx = w * 0.5;

      // 天空星点
      ctx.save();
      for (const s of c.cyStars) {
        ctx.globalAlpha = 0.16 + 0.34 * (0.5 + 0.5 * Math.sin(now * s.tw + s.ph));
        ctx.fillStyle = '#cbd7ff';
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
      ctx.restore();

      // 合成波落日
      const sx = w * 0.798;
      const sy = h * 0.262;
      const sr = h * 0.142;
      const glow = ctx.createRadialGradient(sx, sy, sr * 0.3, sx, sy, sr * 2.4);
      glow.addColorStop(0, 'rgba(255,76,208,0.34)');
      glow.addColorStop(0.42, 'rgba(255,60,180,0.15)');
      glow.addColorStop(1, 'rgba(255,60,180,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - sr * 2.5, sy - sr * 2.5, sr * 5, sr * 5);

      ctx.save();
      const sun = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
      sun.addColorStop(0, '#fff27a');
      sun.addColorStop(0.4, '#ffa05c');
      sun.addColorStop(0.76, '#ff48a9');
      sun.addColorStop(1, '#b32dff');
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 8; k += 1) {
        const yy = sy + sr * (0.06 + k * 0.115);
        const th = Math.max(2, sr * (0.02 + k * 0.013));
        ctx.fillRect(sx - sr - 4, yy, sr * 2 + 8, th);
      }
      ctx.restore();

      // 地面底色
      const floor = ctx.createLinearGradient(0, hy, 0, h);
      floor.addColorStop(0, 'rgba(18,6,48,0.16)');
      floor.addColorStop(1, 'rgba(7,3,22,0.88)');
      ctx.fillStyle = floor;
      ctx.fillRect(0, hy, w, h - hy);

      // 地平线城市剪影
      ctx.fillStyle = 'rgba(10,4,30,0.93)';
      for (const b of c.buildings) ctx.fillRect(b.x, hy - b.h, b.w, b.h + 2);

      // 建筑窗灯
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const wd of c.windows) {
        ctx.globalAlpha = Math.max(0, 0.3 + 0.4 * Math.sin(now * wd.sp + wd.ph));
        ctx.fillStyle = wd.c;
        ctx.fillRect(wd.x, wd.y, wd.s, wd.s);
      }
      ctx.restore();

      // 地平线频谱（远景均衡器）
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const barCount = 64;
      const bw = w / barCount;
      for (let i = 0; i < barCount; i += 1) {
        const lv = e.levelAt((i * 7 + 13) % e.n);
        const hgt = h * 0.058 * (0.14 + 0.86 * lv);
        const x = i * bw + bw * 0.5;
        ctx.strokeStyle = i < 32 ? 'rgba(38,230,255,0.28)' : 'rgba(255,58,206,0.26)';
        ctx.lineWidth = Math.max(2, bw * 0.3);
        ctx.beginPath();
        ctx.moveTo(x, hy - 2);
        ctx.lineTo(x, hy - 2 - hgt);
        ctx.stroke();
      }
      ctx.restore();

      // 透视网格
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = -14; i <= 14; i += 1) {
        const bx = w / 2 + i * (w * 0.088);
        const g = ctx.createLinearGradient(0, hy, 0, h);
        g.addColorStop(0, 'rgba(255,60,210,0)');
        g.addColorStop(0.22, 'rgba(255,60,210,0.15)');
        g.addColorStop(0.72, 'rgba(34,226,255,0.32)');
        g.addColorStop(1, 'rgba(34,226,255,0.5)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(vx, hy);
        ctx.lineTo(bx, h + 30);
        ctx.stroke();
      }
      for (let k = 0; k < 16; k += 1) {
        const t = (((k + now * 0.21) % 16) + 16) % 16 / 16;
        const y = hy + (h * 1.03 - hy) * Math.pow(t, 2.35) + 1;
        if (y > h + 2) continue;
        ctx.strokeStyle = k % 4 === 0 ? `rgba(255,63,208,${0.1 + 0.34 * t})` : `rgba(42,226,255,${0.08 + 0.38 * t})`;
        ctx.lineWidth = 0.8 + t * 1.6;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.shadowColor = 'rgba(255,60,210,0.8)';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(255,100,220,0.6)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, hy);
      ctx.lineTo(w, hy);
      ctx.stroke();
      ctx.restore();

      // 全息声波核心
      const hx = w * 0.785;
      const hyc = h * 0.45;
      const baseR = h * 0.102;
      const maxR = h * 0.158;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of c.cyParticles) {
        const ang = p.a + now * p.sp;
        const rad = p.r + Math.sin(now * 0.6 + p.ph) * 8;
        const px = hx + Math.cos(ang) * rad;
        const py = hyc + Math.sin(ang) * rad * 0.74;
        ctx.globalAlpha = 0.18 + 0.55 * (0.5 + 0.5 * Math.sin(now * p.tw + p.ph));
        ctx.fillStyle = p.c;
        if (p.shape === 0) {
          ctx.fillRect(px, py, p.s, p.s);
        } else {
          ctx.beginPath();
          ctx.arc(px, py, p.s * 0.62, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();

      const hg = ctx.createRadialGradient(hx, hyc, baseR * 0.2, hx, hyc, maxR * 1.7);
      hg.addColorStop(0, `rgba(35,220,255,${0.18 + 0.2 * e.pulse})`);
      hg.addColorStop(0.55, 'rgba(140,70,255,0.1)');
      hg.addColorStop(1, 'rgba(100,50,255,0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hx, hyc, maxR * 1.7, 0, TAU);
      ctx.fill();

      // HUD 圆弧
      ctx.save();
      ctx.translate(hx, hyc);
      ctx.rotate(now * 0.12);
      ctx.strokeStyle = 'rgba(35,230,255,0.58)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, maxR + 22, -0.5, 0.42);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, maxR + 22, Math.PI - 0.5, Math.PI + 0.42);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,55,208,0.58)';
      ctx.beginPath();
      ctx.arc(0, 0, maxR + 22, 1.05, 1.62);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, maxR + 22, Math.PI + 1.05, Math.PI + 1.62);
      ctx.stroke();
      ctx.rotate(-now * 0.24);
      ctx.setLineDash([3, 9]);
      ctx.strokeStyle = 'rgba(200,220,255,0.32)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, maxR + 13, 0, TAU);
      ctx.stroke();
      ctx.restore();

      // 径向频谱柱
      const n = 64;
      const bg = ctx.createLinearGradient(hx - maxR, hyc - maxR, hx + maxR, hyc + maxR);
      bg.addColorStop(0, '#25e7ff');
      bg.addColorStop(0.5, '#8f8aff');
      bg.addColorStop(1, '#ff35d2');
      ctx.save();
      ctx.strokeStyle = bg;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2.4, h * 0.003);
      ctx.shadowColor = 'rgba(50,225,255,0.8)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      for (let i = 0; i < n; i += 1) {
        const a = -Math.PI / 2 + (i / n) * TAU;
        const lv = e.levelAt((i / n) * (e.n - 1));
        const len = (maxR - baseR) * (0.06 + 0.94 * Math.pow(lv, 1.12));
        const r0 = baseR + 9;
        const r1 = r0 + len;
        ctx.moveTo(hx + Math.cos(a) * r0, hyc + Math.sin(a) * r0);
        ctx.lineTo(hx + Math.cos(a) * r1, hyc + Math.sin(a) * r1);
      }
      ctx.stroke();
      ctx.restore();

      // 核心圆盘与线框
      ctx.save();
      const cr = baseR * (0.98 + 0.04 * e.kick + 0.03 * e.linePulse);
      const dg = ctx.createRadialGradient(hx, hyc, cr * 0.1, hx, hyc, cr);
      dg.addColorStop(0, 'rgba(22,32,74,0.94)');
      dg.addColorStop(0.65, 'rgba(20,10,62,0.9)');
      dg.addColorStop(1, 'rgba(40,12,76,0.86)');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(hx, hyc, cr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(42,230,255,0.85)';
      ctx.lineWidth = 1.8;
      ctx.shadowColor = 'rgba(42,230,255,0.85)';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(hx, hyc, cr, 0, TAU);
      ctx.stroke();
      ctx.shadowBlur = 0;

      const drawDiamond = (radius, angle, color, lw) => {
        ctx.save();
        ctx.translate(hx, hyc);
        ctx.rotate(angle);
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(0, -radius);
        ctx.lineTo(radius, 0);
        ctx.lineTo(0, radius);
        ctx.lineTo(-radius, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      };
      const rot = now * 0.22;
      drawDiamond(cr * 0.78, rot, 'rgba(37,231,255,0.72)', 1.6);
      drawDiamond(cr * 0.56, -rot * 0.8 + Math.PI / 4, 'rgba(255,60,210,0.66)', 1.5);
      drawDiamond(cr * 0.34, rot * 1.4, 'rgba(180,200,255,0.5)', 1.3);

      const cg = ctx.createRadialGradient(hx, hyc, 0, hx, hyc, cr * 0.4);
      cg.addColorStop(0, 'rgba(255,255,255,1)');
      cg.addColorStop(0.28, 'rgba(120,235,255,0.85)');
      cg.addColorStop(1, 'rgba(120,100,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(hx, hyc, cr * 0.4, 0, TAU);
      ctx.fill();

      // 圆盘扫描线
      ctx.save();
      ctx.beginPath();
      ctx.arc(hx, hyc, cr - 2, 0, TAU);
      ctx.clip();
      ctx.fillStyle = 'rgba(5,8,30,0.16)';
      for (let yy = hyc - cr; yy < hyc + cr; yy += 5) ctx.fillRect(hx - cr, yy, cr * 2, 1.6);
      ctx.restore();

      // 四个刻度
      ctx.strokeStyle = 'rgba(210,230,255,0.36)';
      ctx.lineWidth = 1.2;
      for (let k = 0; k < 4; k += 1) {
        const a = (k * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(hx + Math.cos(a) * (maxR + 30), hyc + Math.sin(a) * (maxR + 30));
        ctx.lineTo(hx + Math.cos(a) * (maxR + 41), hyc + Math.sin(a) * (maxR + 41));
        ctx.stroke();
      }
      ctx.restore();

      // 左侧压暗，让歌词更清晰
      const shade = ctx.createLinearGradient(0, 0, w * 0.68, 0);
      shade.addColorStop(0, 'rgba(7,3,24,0.64)');
      shade.addColorStop(0.56, 'rgba(7,3,24,0.36)');
      shade.addColorStop(1, 'rgba(7,3,24,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w * 0.68, h);
    }

    /* ============================================================== */
    /* 3. 温馨小屋                                                     */
    /* ============================================================== */
    _drawCozy(ctx, w, h, e, now) {
      const c = this.cache;

      // 壁炉般的暖光呼吸
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gx = w * 0.8;
      const gy = h * 0.47;
      const flicker = 0.82 + 0.18 * Math.sin(now * 7.3 + Math.sin(now * 2.1));
      const gl = ctx.createRadialGradient(gx, gy, 0, gx, gy, w * 0.33);
      gl.addColorStop(0, `rgba(255,150,75,${0.055 + 0.075 * e.energy * flicker})`);
      gl.addColorStop(0.5, 'rgba(255,120,60,0.03)');
      gl.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(gx - w * 0.33, gy - w * 0.33, w * 0.66, w * 0.66);

      // 漂浮的暖尘与火星
      for (const p of c.cozyEmbers) {
        let y = p.y - ((now * p.rise) % 1);
        if (y < 0) y += 1;
        const x = p.x + Math.sin(now * p.sway + p.ph) * p.drift;
        const px = w * x;
        const py = h * (0.1 + 0.86 * y);
        const a = p.base + p.amp * (0.5 + 0.5 * Math.sin(now * p.tw + p.ph));
        if (a <= 0.015) continue;
        ctx.globalAlpha = clamp(a * (0.55 + 0.55 * e.drive), 0, 1);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, TAU);
        ctx.fill();
        if (p.r > 2.2) {
          ctx.globalAlpha *= 0.26;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 2.8, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();

      // 底部暖色声波（像炉火与呼吸）
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const layers = [
        { base: 0.948, amp: 0.05, alpha: 0.16, line: 0.36, rx: 0.92, phase: 0.0 },
        { base: 0.972, amp: 0.036, alpha: 0.13, line: 0.3, rx: 0.86, phase: 1.8 },
        { base: 0.992, amp: 0.024, alpha: 0.12, line: 0.24, rx: 0.8, phase: 3.4 },
      ];
      layers.forEach((L, li) => {
        const N = 110;
        const pts = [];
        for (let i = 0; i <= N; i += 1) {
          const t = i / N;
          const lv = e.levelAt01(Math.min(1, t * 0.92 + li * 0.025));
          const wobble =
            Math.sin(t * Math.PI * 3.2 + now * 0.35 + L.phase) * 0.28 +
            Math.sin(t * Math.PI * 7.4 - now * 0.22 + L.phase * 1.3) * 0.12;
          const y =
            h * L.base -
            (h * L.amp * lv * (0.35 + 0.65 * lv) +
              h * 0.006 * (1 + Math.sin(t * Math.PI * 5 + L.phase + now * 0.4))) *
              (0.86 + wobble);
          pts.push([t * w, y]);
        }
        const fillGrad = ctx.createLinearGradient(0, h * (L.base - L.amp * 1.6), 0, h);
        fillGrad.addColorStop(0, `rgba(255,164,92,${L.alpha})`);
        fillGrad.addColorStop(0.55, `rgba(255,120,62,${L.alpha * 0.42})`);
        fillGrad.addColorStop(1, 'rgba(255,100,50,0)');
        ctx.fillStyle = fillGrad;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (const [x, y] of pts) ctx.lineTo(x, y);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        const lineGrad = ctx.createLinearGradient(0, 0, w, 0);
        lineGrad.addColorStop(0, 'rgba(255,186,120,0)');
        lineGrad.addColorStop(0.16, `rgba(255,196,128,${L.line})`);
        lineGrad.addColorStop(0.84, `rgba(255,186,120,${L.line})`);
        lineGrad.addColorStop(1, 'rgba(255,186,120,0)');
        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = 1.5;
        ctx.shadowColor = 'rgba(255,150,80,0.5)';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      });
      ctx.restore();
    }

    /* ============================================================== */
    /* 4. 雨后彩虹                                                     */
    /* ============================================================== */
    _drawRainbow(ctx, w, h, e, now) {
      const c = this.cache;

      // 巨大的柔和彩虹弧
      ctx.save();
      ctx.lineCap = 'round';
      const cx = w * 0.8;
      const cy = h * 1.17;
      const colors = ['#ff8fa8', '#ffb07d', '#ffe07d', '#9be8b6', '#84d5ff', '#9aa0ff', '#c79cff'];
      const baseR = h * 1.0;
      const dr = h * 0.031;
      const a0 = -2.82;
      const a1 = -1.08;
      ctx.globalAlpha = 0.22;
      colors.forEach((col, i) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = h * 0.026;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR - i * dr, a0, a1);
        ctx.stroke();
      });
      ctx.globalAlpha = 0.07;
      colors.forEach((col, i) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = h * 0.052;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR - i * dr, a0, a1);
        ctx.stroke();
      });
      ctx.restore();

      // 上升的彩色光泡
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const b of c.rbBubbles) {
        let y = b.y - ((now * b.rise) % 1.25);
        y = ((((y % 1.25) + 1.25) % 1.25) - 0.12);
        const x = b.x + Math.sin(now * b.sway + b.ph) * 0.02;
        const px = x * w;
        const py = y * h;
        const a = 0.16 + 0.24 * (0.5 + 0.5 * Math.sin(now * b.tw + b.ph));
        const rr = b.r * (0.9 + 0.12 * Math.sin(now * 0.8 + b.ph));
        const g = ctx.createRadialGradient(px - rr * 0.3, py - rr * 0.3, rr * 0.1, px, py, rr);
        g.addColorStop(0, `hsla(${b.hue},100%,92%,${a + 0.2})`);
        g.addColorStop(0.65, `hsla(${b.hue},95%,78%,${a * 0.5})`);
        g.addColorStop(1, `hsla(${b.hue},95%,78%,0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, rr, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = `hsla(${b.hue},95%,72%,${a * 0.8})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, rr * 0.88, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      // 四角星芒
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (const s of c.rbSparkles) {
        const tw = 0.5 + 0.5 * Math.sin(now * s.tw + s.ph);
        const a = 0.2 + 0.62 * Math.pow(tw, 2);
        const size = s.r * (0.8 + 0.5 * e.energy) * (0.8 + 0.2 * tw);
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - size);
        ctx.quadraticCurveTo(s.x, s.y, s.x + size, s.y);
        ctx.quadraticCurveTo(s.x, s.y, s.x, s.y + size);
        ctx.quadraticCurveTo(s.x, s.y, s.x - size, s.y);
        ctx.quadraticCurveTo(s.x, s.y, s.x, s.y - size);
        ctx.fill();
      }
      ctx.restore();

      // 底部三条彩虹丝绸（随频谱起伏）
      ctx.save();
      const yBase = h * 0.868;
      const N = 96;
      for (let L = 0; L < 3; L += 1) {
        const top = [];
        const bot = [];
        for (let i = 0; i <= N; i += 1) {
          const t = i / N;
          const lv = e.levelAt01(clamp(t * 0.96 + 0.02, 0, 1));
          const phase = now * (0.22 + L * 0.08) + L * 1.5;
          const amp = h * (0.014 + L * 0.006) * (0.55 + 0.9 * e.energy);
          const topY =
            yBase +
            L * h * 0.022 +
            Math.sin(t * 5.4 + phase) * amp +
            Math.sin(t * 11.6 - phase * 0.7) * amp * 0.34 -
            (lv - 0.25) * h * (0.04 - L * 0.006) * (0.9 + 0.3 * e.energy);
          const thickness = h * (0.03 - L * 0.006) * (0.5 + 0.8 * Math.pow(lv, 1.2)) * (0.85 + 0.25 * Math.sin(t * 7 + phase * 0.6));
          top.push([t * w, topY]);
          bot.push([t * w, topY + Math.max(6, thickness)]);
        }
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, 'rgba(255,143,194,0)');
        g.addColorStop(0.12, `rgba(255,143,194,${0.46 - L * 0.09})`);
        g.addColorStop(0.3, `rgba(255,191,128,${0.44 - L * 0.09})`);
        g.addColorStop(0.48, `rgba(255,228,129,${0.4 - L * 0.09})`);
        g.addColorStop(0.64, `rgba(143,232,188,${0.42 - L * 0.09})`);
        g.addColorStop(0.8, `rgba(126,211,255,${0.44 - L * 0.09})`);
        g.addColorStop(0.93, `rgba(169,158,255,${0.42 - L * 0.09})`);
        g.addColorStop(1, 'rgba(169,158,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        top.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        for (let i = bot.length - 1; i >= 0; i -= 1) ctx.lineTo(bot[i][0], bot[i][1]);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = `rgba(255,255,255,${0.5 - L * 0.12})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        top.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ============================================================== */
    /* 5. 墨色极简                                                     */
    /* ============================================================== */
    _drawInk(ctx, w, h, e, now) {
      const c = this.cache;
      const layers = c.inkMountains;

      for (let li = 0; li < layers.length; li += 1) {
        const layer = layers[li];
        const grad = ctx.createLinearGradient(0, h * layer.gradTop, 0, h * layer.gradBot);
        grad.addColorStop(0, `rgba(${layer.top[0]},${layer.top[1]},${layer.top[2]},${layer.aTop})`);
        grad.addColorStop(0.58, `rgba(${layer.top[0]},${layer.top[1]},${layer.top[2]},${layer.aMid})`);
        grad.addColorStop(1, `rgba(${layer.top[0]},${layer.top[1]},${layer.top[2]},${layer.aBot})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        const bottom = h + 4;
        layer.pts.forEach(([x, y], i) => {
          let yy = y;
          if (li === 2) {
            // 近山随低频轻轻呼吸
            const t = clamp(x / w, 0, 1);
            yy += Math.sin(t * 8 + now * 0.35) * 2.2 - e.levelAt01(t) * h * 0.012 * Math.sin(t * Math.PI);
          } else if (li === 1) {
            yy += Math.sin(x * 0.01 + now * 0.16) * 1.4;
          }
          if (i === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        });
        ctx.lineTo(w + 40, bottom);
        ctx.lineTo(-40, bottom);
        ctx.closePath();
        ctx.fill();

        // 山脚云雾
        const mistTop = h * (layer.mistY - 0.035);
        const mistBottom = h * (layer.mistY + 0.055);
        const mg = ctx.createLinearGradient(0, mistTop, 0, mistBottom);
        mg.addColorStop(0, 'rgba(240,232,218,0)');
        mg.addColorStop(0.5, `rgba(240,232,218,${layer.mistA})`);
        mg.addColorStop(1, 'rgba(240,232,218,0)');
        ctx.fillStyle = mg;
        ctx.fillRect(0, mistTop, w, mistBottom - mistTop);
      }

      // 横向流动的薄雾
      for (let k = 0; k < 2; k += 1) {
        const cy = h * (0.8 + k * 0.075);
        const shift = ((now * (0.022 + k * 0.009) + k * 0.31) % 1.3) - 0.15;
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, 'rgba(243,236,224,0)');
        g.addColorStop(clamp(shift - 0.18, 0.01, 0.98), 'rgba(243,236,224,0)');
        g.addColorStop(clamp(shift, 0.02, 0.97), `rgba(243,236,224,${0.36 - k * 0.1})`);
        g.addColorStop(clamp(shift + 0.18, 0.02, 0.99), 'rgba(243,236,224,0)');
        g.addColorStop(1, 'rgba(243,236,224,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, cy - h * 0.04, w, h * 0.08);
      }

      // 右下角的「声纹墨竹 / 芦草」
      const count = 28;
      const startX = w * 0.6;
      const endX = w * 0.962;
      const step = (endX - startX) / count;
      const baseY = h * 0.988;
      for (let i = 0; i < count; i += 1) {
        const lv = e.levelAt01(clamp(0.16 + 0.84 * (i / (count - 1)), 0, 1));
        const lengthH = h * (0.014 + 0.094 * Math.pow(lv, 1.22)) * (0.76 + 0.34 * Math.sin(i * 2.7 + now * 0.35 + 0.6));
        const bx = startX + (i + 0.5) * step + Math.sin(i * 12.3) * 5;
        const sway = Math.sin(now * 0.78 + i * 0.62) * (4 + 9 * lv) + Math.sin(i * 3.1) * 5;
        const tipX = bx + sway;
        const tipY = baseY - lengthH;
        const weight = 2.4 + (i % 3) * 0.95;
        const alpha = 0.075 + lv * 0.2;
        const sg = ctx.createLinearGradient(bx, baseY, tipX, tipY);
        sg.addColorStop(0, `rgba(27,32,29,${alpha})`);
        sg.addColorStop(0.64, `rgba(27,32,29,${alpha * 0.82})`);
        sg.addColorStop(1, `rgba(27,32,29,${alpha * 0.34})`);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(bx - weight, baseY);
        ctx.quadraticCurveTo(bx - weight * 0.55 + sway * 0.34, baseY - lengthH * 0.56, tipX, tipY);
        ctx.quadraticCurveTo(bx + weight * 0.92 + sway * 0.26, baseY - lengthH * 0.5, bx + weight, baseY);
        ctx.closePath();
        ctx.fill();

        // 苇穗
        if (i % 3 === 1) {
          ctx.save();
          ctx.translate(tipX, tipY);
          ctx.rotate(0.38 + Math.sin(now * 0.62 + i) * 0.1);
          ctx.fillStyle = `rgba(27,32,29,${Math.min(0.34, alpha * 1.45)})`;
          ctx.beginPath();
          ctx.ellipse(0, -5, 2.3, 9 + lv * 5, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      }

      // 飘散的墨点
      ctx.save();
      for (const d of c.inkDots) {
        const a = 0.06 + 0.22 * e.energy * (0.5 + 0.5 * Math.sin(now * 0.5 + d.ph));
        const x = d.x + Math.sin(now * 0.22 + d.ph) * 12;
        const y = d.y - ((now * 0.012 + d.ph * 0.05) % 0.08) * h;
        ctx.fillStyle = `rgba(35,38,34,${a})`;
        ctx.beginPath();
        ctx.arc(x, y, d.r * (0.6 + d.amp * 0.5), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  root.TLFx = { FXRenderer };
})(typeof window !== 'undefined' ? window : globalThis);
