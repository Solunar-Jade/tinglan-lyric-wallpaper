/**
 * 听澜 · 十六套 Canvas 动态视觉
 * 每套风格只负责自己的背景动效；文字、歌词与进度由 DOM 负责。
 */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  // 画一团柔光：stops 形如 [0, 'rgba(..)', 0.5, 'rgba(..)', 1, 'rgba(..)']；squash 让光斑压扁成椭圆
  function radialFill(ctx, x, y, r, stops, squash) {
    if (r <= 0.01) return;
    ctx.save();
    ctx.translate(x, y);
    if (squash && squash !== 1) ctx.scale(1, squash);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    for (let i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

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

      /* ---------- 06 镜湖星河 ---------- */
      const mlTints = ['#e6efff', '#cfe0ff', '#ffffff', '#ffe9d2', '#c9d0ff', '#bfeaff'];
      c.mlStars = [];
      for (let i = 0; i < 230; i += 1) {
        const big = rnd() > 0.91;
        c.mlStars.push({
          x: rnd(),
          y: Math.pow(rnd(), 1.15) * 0.47,
          r: big ? 1.4 + rnd() * 1.1 : 0.45 + rnd() * 0.85,
          base: big ? 0.55 : 0.22 + rnd() * 0.3,
          amp: 0.14 + rnd() * 0.3,
          tw: 0.5 + rnd() * 2.2,
          ph: rnd() * TAU,
          tint: mlTints[Math.floor(rnd() * mlTints.length)],
          glint: big,
        });
      }
      c.mlBandStars = [];
      for (let i = 0; i < 300; i += 1) {
        c.mlBandStars.push({
          u: rnd(),
          off: (rnd() + rnd() + rnd() - 1.5) * 0.075,
          r: 0.35 + rnd() * 0.7,
          base: 0.2 + rnd() * 0.45,
          tw: 0.6 + rnd() * 2.4,
          ph: rnd() * TAU,
          tint: mlTints[Math.floor(rnd() * mlTints.length)],
        });
      }
      c.mlShooters = [
        { x: 0.62, y: 0.07, dx: 0.12, dy: 0.07, period: 11.3, phase: 3.1 },
        { x: 0.2, y: 0.1, dx: 0.1, dy: 0.05, period: 15.7, phase: 9.4 },
      ];
      c.mlRipples = [];
      for (let i = 0; i < 110; i += 1) {
        c.mlRipples.push({
          x: rnd(),
          y: 0.462 + Math.pow(rnd(), 0.85) * 0.53,
          len: 0.008 + rnd() * 0.055,
          ph: rnd() * TAU,
          sp: 0.35 + rnd() * 0.9,
          base: 0.05 + rnd() * 0.1,
          amp: 0.08 + rnd() * 0.2,
          w: 0.8 + rnd() * 1.3,
          warm: rnd() > 0.86,
        });
      }
      c.mlCuts = [];
      for (let i = 0; i < 70; i += 1) {
        c.mlCuts.push({
          x: rnd() * 1.06 - 0.03,
          y: 0.462 + rnd() * 0.06 + Math.pow(rnd(), 1.4) * 0.48,
          len: 0.03 + rnd() * 0.1,
          a: 0.25 + rnd() * 0.35,
        });
      }
      c.mlRidge = [];
      for (let x = -30; x <= w + 30; x += 14) {
        const u = x / w;
        const ridge =
          h * 0.455 -
          h *
            (0.014 +
              0.02 * Math.exp(-Math.pow((u - 0.2) / 0.11, 2)) +
              0.03 * Math.exp(-Math.pow((u - 0.42) / 0.09, 2)) +
              0.014 * Math.exp(-Math.pow((u - 0.74) / 0.16, 2)) +
              0.004 * Math.sin(u * 32) +
              0.003 * Math.sin(u * 71 + 1.1));
        c.mlRidge.push([x, ridge]);
      }
      c.mlLights = [
        { x: 0.235, ph: 0.4, sp: 1.1, warm: true },
        { x: 0.415, ph: 1.9, sp: 0.8, warm: false },
        { x: 0.445, ph: 3.2, sp: 1.4, warm: true },
        { x: 0.61, ph: 0.9, sp: 1.0, warm: true },
        { x: 0.73, ph: 2.6, sp: 0.7, warm: false },
        { x: 0.755, ph: 4.1, sp: 1.2, warm: true },
        { x: 0.88, ph: 5.0, sp: 0.9, warm: true },
      ];

      /* ---------- 07 星轨长夜 ---------- */
      c.trPole = { x: 0.735 * w, y: 0.405 * h };
      const trTints = ['#e9f1ff', '#c3d8ff', '#ffffff', '#ffe6cc', '#cfd4ff', '#a8e4ff'];
      c.trTrails = [];
      for (let i = 0; i < 150; i += 1) {
        c.trTrails.push({
          rf: 0.028 + Math.pow(rnd(), 1.45) * 0.6,
          off: rnd() * TAU,
          span: 0.3 + rnd() * 1.35,
          lw: 0.7 + rnd() * 1.5,
          a: 0.22 + rnd() * 0.5,
          tint: trTints[Math.floor(rnd() * trTints.length)],
          grain: rnd() > 0.78,
          speed: 0.85 + rnd() * 0.3,
        });
      }
      c.trPin = [];
      for (let i = 0; i < 70; i += 1) {
        c.trPin.push({
          x: rnd(),
          y: rnd() * 0.82,
          r: 0.4 + rnd() * 0.85,
          base: 0.16 + rnd() * 0.3,
          amp: 0.12 + rnd() * 0.3,
          tw: 0.6 + rnd() * 2.4,
          ph: rnd() * TAU,
          tint: trTints[Math.floor(rnd() * trTints.length)],
        });
      }
      c.trRidge = [];
      for (let x = w * 0.4; x <= w + 30; x += 16) {
        const u = x / w;
        const yy =
          h * 0.875 -
          h *
            (0.03 * Math.exp(-Math.pow((u - 0.78) / 0.08, 2)) +
              0.022 * Math.exp(-Math.pow((u - 0.93) / 0.07, 2)) +
              0.012 * Math.exp(-Math.pow((u - 0.6) / 0.08, 2)) +
              0.004 * Math.sin(u * 46));
        c.trRidge.push([x, yy]);
      }
      c.trLights = [
        { x: 0.775, ph: 0.3 },
        { x: 0.79, ph: 1.7 },
        { x: 0.868, ph: 2.9 },
        { x: 0.885, ph: 4.4 },
        { x: 0.905, ph: 5.1 },
      ];

      /* ---------- 08 萤火之森 ---------- */
      c.ffCanopy = [];
      const canopySpots = [
        [0.56, 0.0],
        [0.74, 0.02],
        [0.93, 0.06],
        [0.68, -0.03],
        [1.0, 0.2],
        [0.48, 0.05],
      ];
      for (const [ccx, ccy] of canopySpots) {
        for (let k = 0; k < 11; k += 1) {
          c.ffCanopy.push({
            x: (ccx + (rnd() - 0.5) * 0.2) * w,
            y: (ccy + (rnd() - 0.46) * 0.2) * h,
            r: h * (0.045 + rnd() * 0.06),
            a: 0.45 + rnd() * 0.4,
            tone: rnd() > 0.5 ? '#041411' : '#06201a',
            sway: rnd() * TAU,
          });
        }
      }
      c.ffTrunks = [
        { bx: 0.965, w: 0.036, top: 0.18, tx: 0.945, tw: 0.02, side: -1, nb: 6 },
        { bx: 0.885, w: 0.026, top: 0.34, tx: 0.9, tw: 0.015, side: 1, nb: 5 },
        { bx: 0.725, w: 0.022, top: 0.42, tx: 0.71, tw: 0.013, side: -1, nb: 4 },
        { bx: 0.645, w: 0.016, top: 0.52, tx: 0.652, tw: 0.01, side: 1, nb: 3 },
      ];
      for (const t of c.ffTrunks) {
        t.branches = [];
        for (let k = 0; k < t.nb; k += 1) {
          t.branches.push({
            f: 0.22 + (k / Math.max(1, t.nb)) * 0.52 + rnd() * 0.07,
            side: k % 2 === 0 ? t.side : -t.side,
            len: 0.085 + rnd() * 0.085,
            lift: 0.42 + rnd() * 0.34,
            w: 0.34 + rnd() * 0.16,
            twig: rnd(),
          });
        }
      }
      c.ffGrass = [];
      for (let i = 0; i < 96; i += 1) {
        c.ffGrass.push({
          x: (0.36 + rnd() * 0.68) * w,
          h: h * (0.02 + Math.pow(rnd(), 1.6) * 0.085),
          w: 2 + rnd() * 4,
          ph: rnd() * TAU,
          lean: (rnd() - 0.5) * 0.5,
        });
      }
      c.ffFlies = [];
      for (let i = 0; i < 48; i += 1) {
        const roll = rnd();
        c.ffFlies.push({
          x: 0.4 + Math.pow(rnd(), 0.8) * 0.64,
          y: 0.12 + rnd() * 0.84,
          r: 0.9 + Math.pow(rnd(), 1.7) * 2.6,
          ax: 0.008 + rnd() * 0.034,
          ay: 0.012 + rnd() * 0.04,
          sp: 0.18 + rnd() * 0.5,
          ph: rnd() * TAU,
          tw: 0.5 + rnd() * 2.1,
          base: 0.2 + rnd() * 0.3,
          amp: 0.25 + rnd() * 0.35,
          tone: roll > 0.72 ? 1 : roll > 0.34 ? 0 : 2,
          bokeh: rnd() > 0.82,
        });
      }
      c.ffMotes = [];
      for (let i = 0; i < 46; i += 1) {
        c.ffMotes.push({
          x: 0.42 + rnd() * 0.6,
          y: 0.1 + rnd() * 0.88,
          r: 0.5 + rnd() * 0.8,
          a: 0.06 + rnd() * 0.16,
          tw: 0.5 + rnd() * 1.8,
          ph: rnd() * TAU,
          dx: 0.004 + rnd() * 0.01,
          dy: 0.004 + rnd() * 0.012,
        });
      }

      /* ---------- 09 极光冰原 ---------- */
      c.auStars = [];
      for (let i = 0; i < 190; i += 1) {
        c.auStars.push({
          x: rnd(),
          y: rnd() * 0.64,
          r: 0.4 + rnd() * 1.05,
          base: 0.18 + rnd() * 0.34,
          amp: 0.15 + rnd() * 0.32,
          tw: 0.5 + rnd() * 2.3,
          ph: rnd() * TAU,
          big: rnd() > 0.9,
        });
      }
      c.auRidgeFar = [];
      c.auRidgeNear = [];
      // 尖锐山峰：[中心, 峰高(占屏高), 半宽]，用三角形幂函数叠加出雪峰棱线
      const farPeaks = [
        [0.37, 0.026, 0.07], [0.455, 0.058, 0.05], [0.525, 0.09, 0.05], [0.59, 0.046, 0.032],
        [0.655, 0.1, 0.052], [0.72, 0.052, 0.034], [0.785, 0.112, 0.058], [0.855, 0.06, 0.038],
        [0.92, 0.104, 0.052], [0.99, 0.068, 0.05],
      ];
      const nearPeaks = [
        [0.37, 0.032, 0.07], [0.45, 0.06, 0.055], [0.52, 0.04, 0.04], [0.6, 0.078, 0.058],
        [0.67, 0.044, 0.042], [0.745, 0.084, 0.055], [0.82, 0.04, 0.045], [0.9, 0.072, 0.058],
        [0.97, 0.05, 0.05],
      ];
      const ridgeAt = (u, peaks, base, seed) => {
        let peak = 0;
        for (const [c0, ph, wd] of peaks) {
          const d = Math.abs(u - c0) / wd;
          if (d < 1) {
            const tri = Math.pow(1 - d, 1.18);
            const rough = 0.84 + 0.16 * Math.abs(Math.sin(u * 137 + c0 * 173 + seed));
            peak = Math.max(peak, ph * tri * rough);
          }
        }
        const rock = (0.0052 * Math.abs(Math.sin(u * 171 + seed * 2.1)) + 0.0032 * Math.abs(Math.sin(u * 73 + seed))) * (peak > 0.006 ? 1 : 0.35);
        return base * h - (peak + rock) * h;
      };
      for (let x = w * 0.3; x <= w * 1.02; x += 7) {
        const u = x / w;
        c.auRidgeFar.push([x, ridgeAt(u, farPeaks, 0.692, 1.3)]);
        c.auRidgeNear.push([x, ridgeAt(u, nearPeaks, 0.728, 4.7)]);
      }
      c.auSnow = [];
      for (let i = 0; i < 80; i += 1) {
        c.auSnow.push({
          x: 0.3 + rnd() * 0.72,
          y: 0.72 + rnd() * 0.27,
          r: 0.6 + rnd() * 1.6,
          tw: 0.6 + rnd() * 2.2,
          ph: rnd() * TAU,
          base: 0.12 + rnd() * 0.28,
        });
      }
      c.auCurtains = [
        { x0: 0.33, x1: 0.95, base: 0.3, hMin: 0.05, hMax: 0.25, speed: 0.42, alpha: 0.62, seed: 0.3, tone: 0 },
        { x0: 0.45, x1: 1.03, base: 0.235, hMin: 0.04, hMax: 0.22, speed: 0.3, alpha: 0.5, seed: 2.1, tone: 1 },
        { x0: 0.56, x1: 1.0, base: 0.16, hMin: 0.03, hMax: 0.16, speed: 0.52, alpha: 0.34, seed: 4.4, tone: 1 },
        { x0: 0.3, x1: 0.72, base: 0.335, hMin: 0.03, hMax: 0.13, speed: 0.36, alpha: 0.36, seed: 1.2, tone: 0 },
      ];

      /* ---------- 10 深海声呐 ---------- */
      c.snTargets = [];
      for (let i = 0; i < 15; i += 1) {
        c.snTargets.push({
          rr: 0.16 + Math.pow(rnd(), 0.75) * 0.74,
          ang: rnd() * TAU,
          size: 2 + rnd() * 3.2,
          kind: rnd() > 0.62 ? 1 : 0,
          drift: (rnd() - 0.5) * 0.1,
          ph: rnd() * TAU,
          sp: 0.3 + rnd() * 0.6,
          echo: rnd() > 0.45,
        });
      }
      c.snSnow = [];
      for (let i = 0; i < 64; i += 1) {
        c.snSnow.push({
          x: 0.34 + rnd() * 0.68,
          y: rnd(),
          r: 0.5 + rnd() * 1.5,
          fall: 0.006 + rnd() * 0.02,
          sway: 0.004 + rnd() * 0.014,
          sp: 0.2 + rnd() * 0.5,
          ph: rnd() * TAU,
          a: 0.08 + rnd() * 0.22,
        });
      }
      c.snBubbles = [];
      for (let i = 0; i < 9; i += 1) {
        c.snBubbles.push({
          x: 0.62 + rnd() * 0.36,
          y: rnd(),
          rise: 0.018 + rnd() * 0.03,
          r: 1.4 + rnd() * 2.6,
          ph: rnd() * TAU,
          sway: 0.004 + rnd() * 0.01,
        });
      }

      /* ---------- 11 荧光水母 ---------- */
      c.jlJellies = [
        { x: 0.775, y: 0.36, s: 1.06, hue: 186, hue2: 268, ph: 0.4, rise: 0.009, swim: 0.95, alpha: 0.95 },
        { x: 0.93, y: 0.6, s: 0.66, hue: 272, hue2: 326, ph: 2.1, rise: 0.013, swim: 1.15, alpha: 0.82 },
        { x: 0.635, y: 0.62, s: 0.56, hue: 196, hue2: 252, ph: 4.3, rise: 0.016, swim: 1.3, alpha: 0.74 },
        { x: 0.875, y: 0.16, s: 0.34, hue: 158, hue2: 208, ph: 1.3, rise: 0.007, swim: 1.05, alpha: 0.5 },
        { x: 0.665, y: 0.88, s: 0.44, hue: 300, hue2: 340, ph: 5.2, rise: 0.011, swim: 1.4, alpha: 0.55 },
        { x: 0.975, y: 0.33, s: 0.27, hue: 178, hue2: 222, ph: 3.3, rise: 0.008, swim: 1.2, alpha: 0.4 },
      ];
      c.jlPlankton = [];
      for (let i = 0; i < 90; i += 1) {
        c.jlPlankton.push({
          x: 0.32 + rnd() * 0.7,
          y: rnd(),
          r: 0.5 + rnd() * 1.5,
          rise: 0.004 + rnd() * 0.012,
          tw: 0.5 + rnd() * 2,
          ph: rnd() * TAU,
          a: 0.12 + rnd() * 0.3,
          hue: rnd() > 0.5 ? 190 : 275,
          dx: (rnd() - 0.5) * 0.01,
        });
      }

      /* ---------- 12 花房午后 ---------- */
      c.gdMotes = [];
      for (let i = 0; i < 84; i += 1) {
        c.gdMotes.push({
          shaft: i % 5 < 3 ? 0 : 1,
          t0: rnd(),
          s: rnd(),
          r: 0.9 + Math.pow(rnd(), 1.6) * 2.6,
          base: 0.16 + rnd() * 0.26,
          amp: 0.16 + rnd() * 0.26,
          tw: 0.5 + rnd() * 1.8,
          ph: rnd() * TAU,
          fall: 0.004 + rnd() * 0.011,
          swayA: 0.003 + rnd() * 0.009,
          swayS: 0.25 + rnd() * 0.5,
          halo: rnd() > 0.82,
        });
      }
      c.gdSparkles = [];
      for (let i = 0; i < 16; i += 1) {
        c.gdSparkles.push({
          x: 1192 + rnd() * 516,
          y: 176 + rnd() * 436,
          r: 2 + rnd() * 4.2,
          tw: 0.6 + rnd() * 1.8,
          ph: rnd() * TAU,
        });
      }
      c.gdBflies = [
        { x: 1410, y: 640, ax: 70, ay: 46, sx: 0.21, sy: 0.33, ph: 0.4, flap: 11, size: 1, c1: '#e8a04a', c2: '#f7d9a0' },
        { x: 1772, y: 538, ax: 56, ay: 40, sx: 0.27, sy: 0.24, ph: 2.6, flap: 13, size: 0.84, c1: '#f0b45c', c2: '#fff0cc' },
        { x: 1330, y: 478, ax: 44, ay: 34, sx: 0.31, sy: 0.29, ph: 4.9, flap: 12, size: 0.72, c1: '#f5e3b8', c2: '#ffffff' },
      ];

      /* ---------- 13 远山淡影 ---------- */
      const msPeaks = [
        [[0.8, 0.17, 0.14], [0.56, 0.1, 0.07], [0.99, 0.08, 0.1]],
        [[0.68, 0.09, 0.13], [0.89, 0.11, 0.12], [0.4, 0.14, 0.06]],
        [[0.81, 0.12, 0.15], [0.59, 0.06, 0.06], [0.31, 0.12, 0.05]],
        [[0.92, 0.1, 0.11], [0.72, 0.08, 0.05], [0.52, 0.1, 0.035]],
      ];
      const msBase = [0.565, 0.645, 0.735, 0.845];
      const msCol = [[152, 172, 208], [110, 132, 172], [76, 96, 136], [48, 66, 100]];
      const msAlpha = [0.3, 0.34, 0.36, 0.34];
      const msSeed = [1.3, 3.4, 5.8, 8.1];
      const msWob = [0.006, 0.008, 0.009, 0.008];
      c.msRidges = msBase.map((base, li) => {
        const pts = [];
        const step = Math.max(12, Math.round(w / 130));
        for (let x = -40; x <= w + 40; x += step) {
          const u = x / w;
          let drop = 0;
          for (const [px, pw, pa] of msPeaks[li]) drop += pa * Math.exp(-Math.pow((u - px) / pw, 2));
          const rip = Math.sin(u * 17 + msSeed[li]) * msWob[li] + Math.sin(u * 37 + msSeed[li] * 2.1) * msWob[li] * 0.45;
          pts.push([x, h * (base - drop) - h * rip]);
        }
        return { pts, base, col: msCol[li], aTop: msAlpha[li] };
      });
      c.msMist = [];
      for (let i = 0; i < 8; i += 1) {
        c.msMist.push({
          y: 0.55 + i * 0.048 + rnd() * 0.02,
          w: 0.36 + rnd() * 0.34,
          h: 0.022 + rnd() * 0.03,
          speed: 0.012 + rnd() * 0.02,
          dir: i % 2 ? 1 : -1,
          ph: rnd() * TAU,
          a: 0.3 + rnd() * 0.3,
        });
      }
      c.msBirds = [
        { x: 0.63, y: 0.2, ph: 0.3, sp: 0.7, sz: 7 },
        { x: 0.66, y: 0.225, ph: 1.2, sp: 0.9, sz: 6 },
        { x: 0.69, y: 0.19, ph: 2.4, sp: 0.8, sz: 6.5 },
        { x: 0.6, y: 0.235, ph: 3.3, sp: 1.1, sz: 5.5 },
        { x: 0.87, y: 0.15, ph: 4.1, sp: 0.75, sz: 5 },
        { x: 0.9, y: 0.17, ph: 5.2, sp: 0.95, sz: 4.6 },
        { x: 0.83, y: 0.3, ph: 0.9, sp: 0.65, sz: 5.4 },
      ];
      c.msRipples = [];
      for (let i = 0; i < 30; i += 1) {
        c.msRipples.push({
          x: 0.48 + rnd() * 0.5,
          y: 0.885 + rnd() * 0.1,
          len: 0.02 + rnd() * 0.06,
          ph: rnd() * TAU,
          sp: 0.4 + rnd() * 0.8,
          a: 0.1 + rnd() * 0.16,
        });
      }
      c.msReeds = [];
      for (let i = 0; i < 16; i += 1) {
        c.msReeds.push({
          x: 0.9 + rnd() * 0.11,
          hgt: 0.1 + Math.pow(rnd(), 1.3) * 0.17,
          ph: rnd() * TAU,
          lean: 0.02 + rnd() * 0.05,
          w: 1.6 + rnd() * 2.2,
          seed: rnd() > 0.5,
        });
      }

      /* ---------- 14 落日城市 ---------- */
      c.scClouds = [];
      const scCloudCols = [
        [255, 170, 150],
        [255, 205, 150],
        [210, 120, 150],
        [150, 100, 170],
        [255, 140, 110],
      ];
      for (let i = 0; i < 11; i += 1) {
        c.scClouds.push({
          x: 0.34 + rnd() * 0.72,
          y: 0.08 + rnd() * 0.5,
          w: 0.1 + rnd() * 0.2,
          h: 0.012 + rnd() * 0.026,
          col: scCloudCols[Math.floor(rnd() * scCloudCols.length)],
          a: 0.2 + rnd() * 0.28,
          sp: 0.003 + rnd() * 0.008,
          ph: rnd() * TAU,
        });
      }
      c.scFar = [];
      c.scNear = [];
      c.scWindows = [];
      const winCols = ['#ffd27a', '#ffb35c', '#ffe7b0', '#ff9a6a', '#ffdca0'];
      const scHy = 0.732;
      const mkSkyline = (layer, xStart, xEnd, minH, maxH, minW, maxW, gapLo, gapHi, near) => {
        let x = xStart;
        while (x < xEnd) {
          const bw = w * (minW + rnd() * (maxW - minW));
          const tower = rnd() > 0.86;
          const bh = h * (minH + rnd() * (maxH - minH)) * (tower ? 1.18 : 1);
          const roof = rnd();
          layer.push({ x, w: bw, h: bh, roof, spire: roof > 0.72, antenna: rnd() > 0.7 });
          const cols = Math.floor(bw / (w * 0.0082));
          const rows = Math.floor(bh / (h * 0.0185));
          for (let r = 1; r < rows; r += 1) {
            for (let cc = 0; cc < cols; cc += 1) {
              if (rnd() > 0.58) {
                c.scWindows.push({
                  x: x + (cc + 0.34) * (bw / Math.max(1, cols)),
                  y: h * scHy - bh + r * (h * 0.0185) + 2,
                  w: Math.max(2.2, (bw / Math.max(1, cols)) * 0.36),
                  h: Math.max(3, h * 0.0082),
                  col: winCols[Math.floor(rnd() * winCols.length)],
                  ph: rnd() * TAU,
                  sp: 0.3 + rnd() * 1.6,
                  base: 0.35 + rnd() * 0.4,
                  near,
                });
              }
            }
          }
          x += bw + w * (gapLo + rnd() * (gapHi - gapLo));
        }
      };
      mkSkyline(c.scFar, w * 0.52, w * 1.02, 0.045, 0.135, 0.014, 0.034, 0.001, 0.006, false);
      mkSkyline(c.scNear, w * 0.52, w * 1.03, 0.06, 0.155, 0.02, 0.048, 0.002, 0.012, true);
      c.scCars = [];
      for (let i = 0; i < 20; i += 1) {
        const lane = i % 2;
        c.scCars.push({
          lane,
          x0: rnd(),
          sp: (lane ? -1 : 1) * (0.035 + rnd() * 0.05),
          len: 7 + rnd() * 11,
          h: 3 + rnd() * 1.4,
          col: lane ? '255,86,96' : '255,236,178',
        });
      }
      c.scBirds = [
        { x: 0.6, y: 0.22, sz: 7, ph: 0.2, sp: 0.8 },
        { x: 0.63, y: 0.245, sz: 6, ph: 1.4, sp: 1.0 },
        { x: 0.66, y: 0.205, sz: 6.5, ph: 2.7, sp: 0.9 },
        { x: 0.88, y: 0.3, sz: 5, ph: 3.6, sp: 0.85 },
        { x: 0.91, y: 0.322, sz: 4.6, ph: 4.9, sp: 1.05 },
      ];
      c.scShimmer = [];
      for (let i = 0; i < 34; i += 1) {
        c.scShimmer.push({
          x: 0.52 + rnd() * 0.48,
          y: 0.745 + Math.pow(rnd(), 1.2) * 0.25,
          len: 0.014 + rnd() * 0.05,
          ph: rnd() * TAU,
          sp: 0.4 + rnd() * 1.1,
          warm: rnd() > 0.35,
        });
      }

      /* ---------- 15 复古客厅 ---------- */
      c.rtMotes = [];
      for (let i = 0; i < 46; i += 1) {
        c.rtMotes.push({
          x: 1280 + rnd() * 540,
          y: 360 + rnd() * 600,
          r: 0.8 + Math.pow(rnd(), 1.6) * 2.2,
          base: 0.12 + rnd() * 0.24,
          amp: 0.14 + rnd() * 0.26,
          tw: 0.5 + rnd() * 1.8,
          ph: rnd() * TAU,
          sway: 0.006 + rnd() * 0.02,
          swayS: 0.25 + rnd() * 0.5,
          halo: rnd() > 0.84,
        });
      }

      /* ---------- 16 雨夜书房 ---------- */
      c.syRain = [];
      for (let i = 0; i < 110; i += 1) {
        c.syRain.push({
          x: 1176 + rnd() * 530,
          y0: rnd(),
          len: 16 + rnd() * 34,
          sp: 0.5 + rnd() * 0.55,
          a: 0.1 + rnd() * 0.24,
          lw: 0.9 + rnd() * 0.9,
        });
      }
      c.syDrops = [];
      for (let i = 0; i < 11; i += 1) {
        c.syDrops.push({
          x: 1190 + rnd() * 496,
          y0: rnd(),
          r: 1.8 + rnd() * 2.8,
          sp: 0.018 + rnd() * 0.032,
          wob: rnd() * TAU,
          trail: 6 + rnd() * 14,
        });
      }
      c.syMotes = [];
      for (let i = 0; i < 44; i += 1) {
        c.syMotes.push({
          x: 1300 + rnd() * 500,
          y: 520 + rnd() * 380,
          r: 0.8 + Math.pow(rnd(), 1.6) * 2.2,
          base: 0.12 + rnd() * 0.24,
          amp: 0.14 + rnd() * 0.26,
          tw: 0.5 + rnd() * 1.8,
          ph: rnd() * TAU,
          sway: 0.005 + rnd() * 0.018,
          swayS: 0.25 + rnd() * 0.5,
          halo: rnd() > 0.85,
        });
      }
      c.sySteam = [];
      for (let i = 0; i < 5; i += 1) {
        c.sySteam.push({
          x: 1596 + (rnd() - 0.5) * 22,
          ph: rnd(),
          sp: 0.14 + rnd() * 0.08,
          sway: 8 + rnd() * 12,
          r: 9 + rnd() * 7,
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
        else if (style === 'mirrorlake') this._drawMirrorlake(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'startrail') this._drawStartrail(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'firefly') this._drawFirefly(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'aurora') this._drawAurora(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'sonar') this._drawSonar(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'jelly') this._drawJelly(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'garden') this._drawGarden(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'mist') this._drawMist(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'sunsetcity') this._drawSunsetcity(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'retro') this._drawRetro(ctx, this.w, this.h, engine, nowSec, state || {});
        else if (style === 'study') this._drawStudy(ctx, this.w, this.h, engine, nowSec, state || {});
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

    /* ============================================================== */
    /* 6. 镜湖星河                                                     */
    /* ============================================================== */
    _drawMirrorlake(ctx, w, h, e, now) {
      const c = this.cache;
      const yh = h * 0.455;
      const energy = e.energy;
      const bandY = (u) => h * (0.3 - 0.2 * u + 0.04 * Math.sin(u * 3.4 + 0.6));
      const strokeBand = (yw, target) => {
        target.beginPath();
        for (let i = 0; i <= 44; i += 1) {
          const u = i / 44;
          if (i === 0) target.moveTo(0, yw(0));
          else target.lineTo(u * w, yw(u));
        }
        target.stroke();
      };

      // 银河光带
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const bandGrad = ctx.createLinearGradient(0, 0, w, 0);
      bandGrad.addColorStop(0, 'rgba(80,120,255,0)');
      bandGrad.addColorStop(0.18, 'rgba(95,135,255,0.85)');
      bandGrad.addColorStop(0.5, 'rgba(160,140,255,0.95)');
      bandGrad.addColorStop(0.8, 'rgba(110,175,255,0.85)');
      bandGrad.addColorStop(1, 'rgba(80,120,255,0)');
      ctx.strokeStyle = bandGrad;
      const bandPasses = [
        [0.17, 0.032],
        [0.105, 0.05],
        [0.058, 0.07],
        [0.026, 0.085],
      ];
      for (const [lw, a] of bandPasses) {
        ctx.lineWidth = h * lw;
        ctx.globalAlpha = a * (0.82 + 0.3 * energy);
        strokeBand(bandY, ctx);
      }
      ctx.globalAlpha = 1;
      // 银河里的细碎星子
      for (const s of c.mlBandStars) {
        const y = bandY(s.u) + s.off * h;
        if (y > yh) continue;
        ctx.globalAlpha = clamp(s.base + 0.3 * Math.sin(now * s.tw + s.ph), 0.05, 0.95);
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(s.u * w, y, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 漫天星子
      ctx.save();
      for (const s of c.mlStars) {
        const x = s.x * w + Math.sin(now * s.tw * 0.22 + s.ph) * 2.4;
        const y = s.y * h + Math.cos(now * s.tw * 0.16 + s.ph) * 1.2;
        if (y > yh - 3) continue;
        const a = clamp(s.base + s.amp * (0.5 + 0.5 * Math.sin(now * s.tw + s.ph)), 0.04, 0.96);
        ctx.fillStyle = s.tint;
        if (s.glint) {
          ctx.globalAlpha = a * 0.24;
          ctx.beginPath();
          ctx.arc(x, y, s.r * 3.1, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = a * 0.5;
          const g = s.r * 4.4;
          ctx.fillRect(x - g, y - 0.5, g * 2, 1);
          ctx.fillRect(x - 0.5, y - g * 0.72, 1, g * 1.44);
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
      for (const sh of c.mlShooters) {
        const dur = 1.05;
        const t = (((now + sh.phase) % sh.period) + sh.period) % sh.period;
        if (t > dur) continue;
        const k = t / dur;
        const fade = Math.sin(Math.PI * k);
        const hx = (sh.x + sh.dx * k) * w;
        const hy = (sh.y + sh.dy * k) * h;
        const tk = Math.max(0, k - 0.3);
        const tx = (sh.x + sh.dx * tk) * w;
        const ty = (sh.y + sh.dy * tk) * h;
        const g = ctx.createLinearGradient(tx, ty, hx, hy);
        g.addColorStop(0, 'rgba(160,200,255,0)');
        g.addColorStop(1, `rgba(236,244,255,${0.9 * fade})`);
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        radialFill(ctx, hx, hy, 7, [0, `rgba(255,255,255,${0.9 * fade})`, 0.4, `rgba(180,215,255,${0.5 * fade})`, 1, 'rgba(160,200,255,0)']);
      }
      ctx.restore();

      // 远岸剪影与山脊微光
      ctx.save();
      const rg = ctx.createLinearGradient(0, yh - h * 0.05, 0, yh + 4);
      rg.addColorStop(0, 'rgba(6,12,30,0.9)');
      rg.addColorStop(1, 'rgba(4,8,20,0.98)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      c.mlRidge.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.lineTo(w + 30, yh + 4);
      ctx.lineTo(-30, yh + 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = `rgba(150,200,255,${0.15 + 0.14 * e.pulse})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      c.mlRidge.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.restore();

      // 湖面底色
      const lake = ctx.createLinearGradient(0, yh, 0, h);
      lake.addColorStop(0, 'rgba(5,10,28,0.4)');
      lake.addColorStop(0.5, 'rgba(3,7,20,0.48)');
      lake.addColorStop(1, 'rgba(2,4,12,0.7)');
      ctx.fillStyle = lake;
      ctx.fillRect(0, yh, w, h - yh);

      // 湖中倒影
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, yh, w, h - yh);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      const wob = (u, k) => 2 * yh - bandY(u) + Math.sin(now * 0.55 + u * 26 + k) * h * 0.0045 + Math.sin(now * 0.31 + u * 51 + k * 1.7) * h * 0.0028;
      ctx.strokeStyle = bandGrad;
      const reflPasses = [
        [0.2, 0.03, 0],
        [0.12, 0.04, 2],
        [0.06, 0.048, 4],
        [0.028, 0.048, 6],
      ];
      for (const [lw, a, k] of reflPasses) {
        ctx.lineWidth = h * lw;
        ctx.globalAlpha = a * (0.72 + 0.3 * energy);
        strokeBand((u) => wob(u, k), ctx);
      }
      ctx.globalAlpha = 1;
      for (const s of c.mlStars) {
        const ry = yh + (yh - s.y * h) * 0.86;
        if (ry > h) continue;
        const rx = s.x * w + Math.sin(now * 0.7 + ry * 0.035 + s.ph) * (2 + 6 * ((ry - yh) / (h - yh)));
        const a = clamp((s.base + s.amp * (0.5 + 0.5 * Math.sin(now * s.tw * 0.8 + s.ph))) * 0.42, 0.02, 0.6);
        ctx.globalAlpha = a;
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(rx, ry, s.r * 0.9, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 水纹把倒影切成一段段
      ctx.save();
      ctx.fillStyle = 'rgba(3,7,19,0.52)';
      for (const cut of c.mlCuts) {
        const y = cut.y * h;
        const depth = (y - yh) / (h - yh);
        ctx.globalAlpha = cut.a;
        ctx.beginPath();
        ctx.ellipse((cut.x + Math.sin(now * 0.25 + cut.y * 40) * 0.006) * w, y, cut.len * w * 0.5, 1.2 + depth * 1.8, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 波光与远岸灯火
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const r of c.mlRipples) {
        const y = r.y * h;
        const depth = (y - yh) / (h - yh);
        const a = clamp(r.base + r.amp * (0.5 + 0.5 * Math.sin(now * r.sp + r.ph)), 0.01, 0.5) * (0.75 + 0.55 * energy);
        const x = (r.x + Math.sin(now * 0.18 + r.ph) * 0.01) * w;
        const len = r.len * w * (0.6 + depth * 0.9);
        ctx.globalAlpha = a;
        ctx.strokeStyle = r.warm ? '#ffe2b8' : '#cfe4ff';
        ctx.lineWidth = r.w * (0.8 + depth * 0.6);
        ctx.beginPath();
        ctx.moveTo(x - len * 0.5, y);
        ctx.lineTo(x + len * 0.5, y);
        ctx.stroke();
      }
      for (const L of c.mlLights) {
        const lx = L.x * w;
        const ly = yh - 1.5;
        const tw = 0.65 + 0.35 * Math.sin(now * L.sp + L.ph);
        radialFill(ctx, lx, ly, 16, [0, `rgba(255,214,150,${0.72 * tw})`, 0.4, `rgba(255,190,110,${0.25 * tw})`, 1, 'rgba(255,180,100,0)']);
        for (let k = 0; k < 5; k += 1) {
          const yy = yh + 6 + k * (h * 0.012) + Math.sin(now * 1.1 + k + L.ph) * 2;
          const ww = (15 - k * 2.2) * (0.8 + 0.3 * Math.sin(now * L.sp * 1.3 + k));
          ctx.globalAlpha = (0.34 - k * 0.055) * tw;
          ctx.fillStyle = L.warm ? '#ffd08c' : '#bfe2ff';
          ctx.beginPath();
          ctx.ellipse(lx + Math.sin(now * 0.9 + k * 1.3) * 2.5, yy, Math.max(1.5, ww), 1.3, 0, 0, TAU);
          ctx.fill();
        }
      }
      // 地平线微光
      const hg = ctx.createLinearGradient(0, 0, w, 0);
      hg.addColorStop(0, 'rgba(150,200,255,0)');
      hg.addColorStop(0.5, `rgba(170,215,255,${0.32 + 0.24 * e.pulse})`);
      hg.addColorStop(1, 'rgba(150,200,255,0)');
      ctx.globalAlpha = 1;
      ctx.strokeStyle = hg;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, yh);
      ctx.lineTo(w, yh);
      ctx.stroke();
      radialFill(ctx, w * 0.5, yh, w * 0.46, [0, `rgba(110,160,255,${0.1 + 0.12 * e.pulse})`, 0.5, 'rgba(90,130,255,0.04)', 1, 'rgba(80,120,255,0)'], 0.16);
      ctx.restore();
    }

    /* ============================================================== */
    /* 7. 星轨长夜                                                     */
    /* ============================================================== */
    _drawStartrail(ctx, w, h, e, now) {
      const c = this.cache;
      const px = c.trPole.x;
      const py = c.trPole.y;
      const energy = e.energy;

      // 细碎定位星
      ctx.save();
      for (const s of c.trPin) {
        const x = s.x * w + Math.sin(now * 0.05 + s.ph) * 2;
        const y = s.y * h + Math.cos(now * 0.04 + s.ph) * 1.5;
        ctx.globalAlpha = clamp(s.base + s.amp * (0.5 + 0.5 * Math.sin(now * s.tw + s.ph)), 0.03, 0.85);
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(x, y, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 长曝光星轨
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const baseRot = now * 0.05;
      const bright = 0.72 + 0.34 * energy + 0.16 * e.linePulse;
      const levels = [
        [1, 0.28],
        [0.62, 0.34],
        [0.3, 0.44],
      ];
      for (const t of c.trTrails) {
        const r = t.rf * h;
        const a0 = t.off + baseRot * t.speed;
        ctx.strokeStyle = t.tint;
        for (const [share, al] of levels) {
          ctx.globalAlpha = clamp(t.a * al * bright * (0.75 + 0.35 * share), 0, 1);
          ctx.lineWidth = t.lw * (0.7 + 0.34 * share);
          ctx.beginPath();
          ctx.arc(px, py, r, a0 + t.span * (1 - share), a0 + t.span);
          ctx.stroke();
        }
        if (t.grain) {
          ctx.globalAlpha = clamp(t.a * bright, 0, 1);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(px + Math.cos(a0 + t.span) * r, py + Math.sin(a0 + t.span) * r, Math.max(1, t.lw * 0.95), 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();

      // 极星与光晕
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = e.pulse;
      radialFill(ctx, px, py, h * 0.075, [0, `rgba(190,220,255,${0.3 + 0.2 * pulse})`, 0.4, 'rgba(130,170,255,0.09)', 1, 'rgba(100,140,255,0)']);
      radialFill(ctx, px, py, 26, [0, 'rgba(255,255,255,0.95)', 0.3, 'rgba(200,225,255,0.55)', 1, 'rgba(150,190,255,0)']);
      const fl = 46 + 16 * pulse + 10 * e.linePulse;
      ctx.strokeStyle = `rgba(230,242,255,${0.5 + 0.26 * pulse})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px - fl, py);
      ctx.lineTo(px + fl, py);
      ctx.moveTo(px, py - fl * 0.82);
      ctx.lineTo(px, py + fl * 0.82);
      ctx.stroke();
      ctx.restore();

      // 山脊与远处灯火
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      radialFill(ctx, w * 0.84, h * 0.875, w * 0.26, [0, 'rgba(255,170,110,0.1)', 0.5, 'rgba(200,120,90,0.04)', 1, 'rgba(120,80,60,0)'], 0.2);
      ctx.restore();

      ctx.save();
      const rg = ctx.createLinearGradient(0, h * 0.8, 0, h);
      rg.addColorStop(0, 'rgba(4,8,18,0.6)');
      rg.addColorStop(1, 'rgba(2,4,10,0.96)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      c.trRidge.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.lineTo(w + 30, h + 4);
      ctx.lineTo(w * 0.4, h + 4);
      ctx.closePath();
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      c.trLights.forEach((L, i) => {
        const lx = L.x * w;
        const ly = h * 0.866 + (i % 2) * 4;
        const tw = 0.6 + 0.4 * Math.sin(now * 0.8 + L.ph);
        radialFill(ctx, lx, ly, 12, [0, `rgba(255,206,140,${0.72 * tw})`, 0.45, `rgba(255,180,100,${0.2 * tw})`, 1, 'rgba(255,170,90,0)']);
        ctx.fillStyle = `rgba(255,236,200,${0.85 * tw})`;
        ctx.fillRect(lx - 1.2, ly - 1.2, 2.4, 2.4);
      });
      ctx.restore();
    }

    /* ============================================================== */
    /* 8. 萤火之森                                                     */
    /* ============================================================== */
    _drawFirefly(ctx, w, h, e, now) {
      const c = this.cache;
      const energy = e.energy;
      const syl = e.syllableEnv || 0;

      // 树冠
      ctx.save();
      for (const b of c.ffCanopy) {
        ctx.globalAlpha = b.a;
        ctx.fillStyle = b.tone;
        ctx.beginPath();
        ctx.arc(b.x + Math.sin(now * 0.12 + b.sway) * 4, b.y, b.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 树干与枝
      const frac = (v) => v - Math.floor(v);
      const drawTrunk = (t, col, alpha, leafCol) => {
        const bx = t.bx * w;
        const bw = t.w * w;
        const tx = t.tx * w;
        const tw = t.tw * w;
        const ty = t.top * h;
        const bottom = h * 1.03;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = col;
        const midY = bottom + (ty - bottom) * 0.5;
        ctx.beginPath();
        ctx.moveTo(bx - bw * 0.62, bottom);
        ctx.quadraticCurveTo(bx - bw * 0.42 + (tx - bx) * 0.45, midY, tx - tw * 0.5, ty);
        ctx.quadraticCurveTo(tx, ty - tw * 0.8, tx + tw * 0.5, ty);
        ctx.quadraticCurveTo(bx + bw * 0.42 + (tx - bx) * 0.5, midY, bx + bw * 0.62, bottom);
        ctx.closePath();
        ctx.fill();
        const tips = [];
        for (const br of t.branches) {
          const f = br.f;
          const cx = bx + (tx - bx) * f;
          const cy = bottom + (ty - bottom) * f;
          const halfW = (bw + (tw - bw) * f) * 0.5;
          const len = br.len * h;
          const lift = br.lift;
          const w0 = Math.max(1.2, halfW * br.w);
          const sd = br.side;
          // 主枝：向上弯起的锥形弧枝
          ctx.beginPath();
          ctx.moveTo(cx, cy - w0);
          ctx.quadraticCurveTo(cx + sd * len * 0.56, cy - w0 * 0.5 - len * lift * 0.16, cx + sd * len * 0.95, cy - len * lift);
          ctx.quadraticCurveTo(cx + sd * len * 0.52, cy + w0 * 0.5 - len * lift * 0.22, cx, cy + w0);
          ctx.closePath();
          ctx.fill();
          const tipX = cx + sd * len * 0.95;
          const tipY = cy - len * lift;
          // 细枝
          if (t.nb >= 3) {
            const twX = cx + sd * len * 0.54;
            const twY = cy - len * lift * 0.3;
            const tlen = len * (0.36 + br.twig * 0.2);
            const w1 = w0 * 0.44;
            ctx.beginPath();
            ctx.moveTo(twX, twY - w1);
            ctx.quadraticCurveTo(twX + sd * tlen * 0.4, twY - tlen * 0.28, twX + sd * tlen * 0.74, twY - tlen * 0.86);
            ctx.quadraticCurveTo(twX + sd * tlen * 0.32, twY - tlen * 0.24, twX, twY + w1);
            ctx.closePath();
            ctx.fill();
            tips.push([twX + sd * tlen * 0.74, twY - tlen * 0.86, 0.72, f + 0.2]);
          }
          tips.push([tipX, tipY, 1, f]);
        }
        tips.push([tx, ty, 0.86, 1]);
        // 枝头与树梢叶簇（深色剪影，随风轻晃）
        if (leafCol) {
          ctx.fillStyle = leafCol;
          for (let i = 0; i < tips.length; i += 1) {
            const [px, py, k, ff] = tips[i];
            const sway = Math.sin(now * 0.55 + i * 0.9 + t.bx * 37 + ff * 9) * h * 0.0032;
            for (let q = 0; q < 4; q += 1) {
              const r1 = frac(Math.sin((i * 4 + q + 1) * 12.9898 + t.bx * 91.7 + t.top * 53.3) * 43758.5453);
              const r2 = frac(Math.sin((i * 4 + q + 1) * 4.1414 + t.bx * 57.3 + t.top * 17.9) * 12345.678);
              const ox = (r1 - 0.5) * h * 0.058 * k + sway;
              const oy = (r2 - 0.5) * h * 0.032 * k - h * 0.012 * k;
              const rad = h * (0.015 + 0.016 * r1) * k;
              ctx.globalAlpha = alpha * (0.72 + 0.12 * q);
              ctx.beginPath();
              ctx.arc(px + ox, py + oy, rad, 0, TAU);
              ctx.fill();
            }
          }
        }
        ctx.restore();
      };
      // 远景细树
      const farTrees = [
        {
          bx: 0.52, w: 0.008, top: 0.46, tx: 0.515, tw: 0.004, side: 1, nb: 3,
          branches: [
            { f: 0.42, side: 1, len: 0.055, lift: 0.5, w: 0.5, twig: 0.2 },
            { f: 0.56, side: -1, len: 0.06, lift: 0.52, w: 0.5, twig: 0.6 },
            { f: 0.7, side: 1, len: 0.05, lift: 0.55, w: 0.5, twig: 0.8 },
          ],
        },
        {
          bx: 0.585, w: 0.01, top: 0.42, tx: 0.59, tw: 0.005, side: -1, nb: 3,
          branches: [
            { f: 0.4, side: -1, len: 0.065, lift: 0.48, w: 0.5, twig: 0.4 },
            { f: 0.55, side: 1, len: 0.055, lift: 0.52, w: 0.5, twig: 0.1 },
            { f: 0.72, side: -1, len: 0.048, lift: 0.56, w: 0.5, twig: 0.7 },
          ],
        },
        {
          bx: 0.8, w: 0.011, top: 0.4, tx: 0.795, tw: 0.006, side: 1, nb: 3,
          branches: [
            { f: 0.44, side: 1, len: 0.07, lift: 0.46, w: 0.5, twig: 0.3 },
            { f: 0.58, side: -1, len: 0.065, lift: 0.5, w: 0.5, twig: 0.9 },
            { f: 0.74, side: 1, len: 0.052, lift: 0.55, w: 0.5, twig: 0.5 },
          ],
        },
      ];
      for (const t of farTrees) drawTrunk(t, '#071e18', 0.6, '#08201a');
      for (const t of c.ffTrunks) drawTrunk(t, '#03100d', 0.95, '#051a13');

      // 草丛
      ctx.save();
      ctx.fillStyle = '#03100d';
      ctx.globalAlpha = 0.92;
      for (const g of c.ffGrass) {
        if (g.x < 0.42 * w) continue;
        const sway = Math.sin(now * 0.8 + g.ph) * g.h * 0.09 + g.lean * g.h * 0.3;
        ctx.beginPath();
        ctx.moveTo(g.x - g.w, h * 1.02);
        ctx.quadraticCurveTo(g.x - g.w * 0.3 + sway * 0.4, h * 1.02 - g.h * 0.55, g.x + sway, h * 1.02 - g.h);
        ctx.quadraticCurveTo(g.x + g.w * 0.5 + sway * 0.3, h * 1.02 - g.h * 0.5, g.x + g.w, h * 1.02);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 浮尘
      ctx.save();
      ctx.fillStyle = '#cfe8b0';
      for (const m of c.ffMotes) {
        const x = (((m.x + now * m.dx) % 1) + 1) % 1;
        const y = (((m.y - now * m.dy) % 1) + 1) % 1;
        ctx.globalAlpha = m.a * (0.6 + 0.4 * Math.sin(now * m.tw + m.ph));
        ctx.beginPath();
        ctx.arc(x * w, y * h, m.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 萤火虫
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const tones = [
        [226, 255, 140],
        [176, 250, 120],
        [255, 244, 170],
      ];
      const glowBoost = 0.72 + 0.5 * energy + 0.45 * syl;
      for (const f of c.ffFlies) {
        const x = (f.x + Math.sin(now * f.sp + f.ph) * f.ax + Math.sin(now * f.sp * 0.37 + f.ph * 2.1) * f.ax * 0.5) * w;
        const y = (f.y + Math.cos(now * f.sp * 0.83 + f.ph * 1.3) * f.ay + Math.sin(now * 0.21 + f.ph) * 0.012) * h;
        const tw = 0.5 + 0.5 * Math.sin(now * f.tw + f.ph);
        const a = clamp((f.base + f.amp * tw) * glowBoost, 0.02, 1);
        const [r, g, b] = tones[f.tone];
        const rr = f.r * (0.9 + 0.18 * tw);
        if (f.bokeh) {
          radialFill(ctx, x, y, rr * 7.5, [0, `rgba(${r},${g},${b},${a * 0.5})`, 0.45, `rgba(${r},${g},${b},${a * 0.18})`, 1, `rgba(${r},${g},${b},0)`]);
          ctx.fillStyle = `rgba(255,255,230,${a * 0.55})`;
          ctx.beginPath();
          ctx.arc(x, y, rr * 0.5, 0, TAU);
          ctx.fill();
        } else {
          radialFill(ctx, x, y, rr * 8.5, [0, `rgba(${r},${g},${b},${a * 0.82})`, 0.22, `rgba(${r},${g},${b},${a * 0.36})`, 0.55, `rgba(${r},${g},${b},${a * 0.09})`, 1, `rgba(${r},${g},${b},0)`]);
          ctx.fillStyle = `rgba(255,255,224,${clamp(a * 1.1, 0, 1)})`;
          ctx.beginPath();
          ctx.arc(x, y, rr, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();

      // 林间薄雾
      const mist = ctx.createLinearGradient(0, h * 0.78, 0, h);
      mist.addColorStop(0, 'rgba(40,110,96,0)');
      mist.addColorStop(1, `rgba(40,120,104,${0.1 + 0.05 * energy})`);
      ctx.fillStyle = mist;
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
    }

    /* ============================================================== */
    /* 9. 极光冰原                                                     */
    /* ============================================================== */
    _drawAurora(ctx, w, h, e, now) {
      const c = this.cache;
      const energy = e.energy;
      const pulse = e.pulse;

      // 星空
      ctx.save();
      for (const s of c.auStars) {
        const a =
          clamp(s.base + s.amp * (0.5 + 0.5 * Math.sin(now * s.tw + s.ph)), 0.04, 0.95) *
          (1 - clamp((s.y - 0.44) / 0.22, 0, 0.85));
        if (a <= 0.02) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = '#dff1ff';
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, TAU);
        ctx.fill();
        if (s.big) {
          ctx.globalAlpha = a * 0.25;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r * 3, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();

      // 极光帘幕
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const curGrads = c.auCurtains.map((cu) => {
        const top = h * (cu.base - cu.hMax) - 4;
        const bottom = h * (cu.base + 0.055);
        const g = ctx.createLinearGradient(0, bottom, 0, top);
        if (cu.tone === 0) {
          g.addColorStop(0, 'rgba(150,255,214,1)');
          g.addColorStop(0.1, 'rgba(96,242,190,0.95)');
          g.addColorStop(0.36, 'rgba(64,214,182,0.62)');
          g.addColorStop(0.68, 'rgba(90,150,255,0.34)');
          g.addColorStop(1, 'rgba(150,110,255,0)');
        } else {
          g.addColorStop(0, 'rgba(190,160,255,0.95)');
          g.addColorStop(0.14, 'rgba(130,140,255,0.8)');
          g.addColorStop(0.46, 'rgba(86,196,236,0.52)');
          g.addColorStop(0.76, 'rgba(84,236,190,0.28)');
          g.addColorStop(1, 'rgba(120,255,210,0)');
        }
        return g;
      });
      const stepX = Math.max(4, w / 380);
      for (let ci = 0; ci < c.auCurtains.length; ci += 1) {
        const cu = c.auCurtains[ci];
        ctx.strokeStyle = curGrads[ci];
        const x0 = cu.x0 * w;
        const x1 = cu.x1 * w;
        const t = now * cu.speed + cu.seed;
        for (let x = x0; x <= x1; x += stepX) {
          const u = (x - x0) / (x1 - x0);
          const env = Math.pow(Math.max(0, Math.sin(Math.PI * clamp(u, 0, 1))), 0.75);
          if (env < 0.02) continue;
          const baseY = h * cu.base + Math.sin(u * 5.4 + t) * h * 0.036 + Math.sin(u * 12.1 - t * 0.37 + 1.1) * h * 0.013;
          const patch = 0.58 + 0.42 * Math.sin(u * 8.6 - t * 0.45 + 1.3 + Math.sin(u * 3.1 + t * 0.2) * 1.4);
          const rays = 0.5 + 0.5 * Math.sin(u * 47 + t * 1.15 + Math.sin(u * 9.3 + t * 0.55) * 2.6);
          const hh = h * (cu.hMin + (cu.hMax - cu.hMin) * Math.max(0, patch)) * env * (0.86 + 0.26 * energy) * (1 + 0.16 * e.linePulse);
          ctx.globalAlpha = clamp(cu.alpha * env * (0.3 + 0.7 * rays) * (0.62 + 0.55 * energy + 0.12 * Math.sin(u * 4 + t * 0.6)), 0, 1);
          ctx.lineWidth = stepX * 1.15;
          ctx.beginPath();
          ctx.moveTo(x, baseY + 2);
          ctx.lineTo(x, baseY - Math.max(h * 0.004, hh));
          ctx.stroke();
        }
        // 帘幕底缘亮带
        const hem = ctx.createLinearGradient(x0, 0, x1, 0);
        hem.addColorStop(0, 'rgba(160,255,220,0)');
        hem.addColorStop(0.5, cu.tone === 0 ? 'rgba(180,255,226,0.7)' : 'rgba(206,190,255,0.6)');
        hem.addColorStop(1, 'rgba(160,255,220,0)');
        ctx.strokeStyle = hem;
        ctx.globalAlpha = 0.4 + 0.28 * energy;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const hemStep = Math.max(6, w / 220);
        for (let x = x0; x <= x1; x += hemStep) {
          const u = (x - x0) / (x1 - x0);
          const baseY = h * cu.base + Math.sin(u * 5.4 + t) * h * 0.036 + Math.sin(u * 12.1 - t * 0.37 + 1.1) * h * 0.013;
          if (x === x0) ctx.moveTo(x, baseY + 2);
          else ctx.lineTo(x, baseY + 2);
        }
        ctx.stroke();
      }
      ctx.restore();

      // 冰原反光
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      radialFill(ctx, w * 0.62, h * 0.82, w * 0.36, [0, `rgba(70,230,190,${0.13 + 0.07 * energy})`, 0.5, 'rgba(60,180,200,0.05)', 1, 'rgba(60,150,200,0)'], 0.16);
      radialFill(ctx, w * 0.88, h * 0.8, w * 0.24, [0, `rgba(140,120,255,${0.1 + 0.05 * energy})`, 0.5, 'rgba(110,100,240,0.04)', 1, 'rgba(90,90,240,0)'], 0.18);
      ctx.restore();

      // 雪山
      const drawRidge = (pts, topCol, botCol, aTop, aBot, snowCol, snowA, bottomY, snowBand) => {
        const g = ctx.createLinearGradient(0, h * 0.56, 0, bottomY);
        g.addColorStop(0, `rgba(${topCol},${aTop})`);
        g.addColorStop(0.6, `rgba(${botCol},${aBot})`);
        g.addColorStop(1, `rgba(${botCol},0)`);
        const trace = () => {
          ctx.beginPath();
          pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.lineTo(pts[pts.length - 1][0], bottomY);
          ctx.lineTo(pts[0][0] - w * 0.08, bottomY);
          ctx.closePath();
        };
        trace();
        ctx.fillStyle = g;
        ctx.fill();
        // 雪顶：贴近峰顶的冷白亮带
        ctx.save();
        trace();
        ctx.clip();
        let minY = Infinity;
        for (const [, y] of pts) if (y < minY) minY = y;
        const sg = ctx.createLinearGradient(0, minY, 0, minY + snowBand);
        sg.addColorStop(0, `rgba(224,242,255,${snowA})`);
        sg.addColorStop(0.55, `rgba(190,224,250,${snowA * 0.35})`);
        sg.addColorStop(1, 'rgba(170,210,245,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(pts[0][0], minY - 2, pts[pts.length - 1][0] - pts[0][0], snowBand + 4);
        ctx.restore();
        // 山脊雪线
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeStyle = snowCol;
        ctx.lineWidth = 2;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + 1.2) : ctx.moveTo(x, y + 1.2)));
        ctx.stroke();
        ctx.restore();
      };
      drawRidge(c.auRidgeFar, '122,160,208', '44,80,120', 0.62, 0.74, 'rgba(220,240,255,0.62)', 0.5, h * 0.752, h * 0.115);
      drawRidge(c.auRidgeNear, '26,54,86', '8,20,34', 0.94, 0.97, 'rgba(190,224,250,0.44)', 0.24, h * 0.77, h * 0.075);
      // 山脚夜雾：柔和椭圆雾团，避免矩形硬边
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      radialFill(ctx, w * 0.54, h * 0.772, w * 0.32, [0, `rgba(96,140,190,${0.14 + 0.04 * energy})`, 0.5, 'rgba(80,120,170,0.06)', 1, 'rgba(60,100,150,0)'], 0.085);
      radialFill(ctx, w * 0.86, h * 0.778, w * 0.28, [0, `rgba(100,130,190,${0.12 + 0.04 * energy})`, 0.5, 'rgba(80,110,170,0.05)', 1, 'rgba(60,90,150,0)'], 0.08);
      ctx.restore();

      // 雪面碎光
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of c.auSnow) {
        const a = clamp(s.base + 0.35 * Math.sin(now * s.tw + s.ph), 0.02, 0.7) * (0.8 + 0.5 * energy);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#dff4ff';
        const x = s.x * w;
        const y = s.y * h;
        if (s.r > 1.6) {
          ctx.fillRect(x - s.r * 1.6, y - 0.5, s.r * 3.2, 1);
          ctx.fillRect(x - 0.5, y - s.r * 1.6, 1, s.r * 3.2);
        }
        ctx.beginPath();
        ctx.arc(x, y, s.r * 0.75, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 雪原上的小木屋
      const cx = w * 0.86;
      const cy = h * 0.722;
      const cw = w * 0.03;
      const ch = cw * 0.62;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      radialFill(ctx, cx, cy - ch * 0.25, cw * 3.6, [0, `rgba(255,190,110,${0.16 + 0.06 * energy})`, 0.5, 'rgba(255,160,90,0.05)', 1, 'rgba(255,150,80,0)'], 0.42);
      ctx.restore();
      ctx.save();
      ctx.fillStyle = 'rgba(10,22,36,0.95)';
      ctx.fillRect(cx + cw * 0.2, cy - ch - 16, cw * 0.14, 20);
      ctx.fillStyle = 'rgba(10,22,36,0.96)';
      ctx.fillRect(cx - cw * 0.5, cy - ch, cw, ch + 2);
      ctx.beginPath();
      ctx.moveTo(cx - cw * 0.62, cy - ch + 1);
      ctx.lineTo(cx, cy - ch - ch * 0.55);
      ctx.lineTo(cx + cw * 0.62, cy - ch + 1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(214,238,255,0.55)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - cw * 0.62, cy - ch);
      ctx.lineTo(cx, cy - ch - ch * 0.55);
      ctx.lineTo(cx + cw * 0.62, cy - ch);
      ctx.stroke();
      const winW = cw * 0.22;
      const winH = ch * 0.34;
      const wx = cx - cw * 0.28;
      const wy = cy - ch * 0.66;
      ctx.globalCompositeOperation = 'lighter';
      const tw = 0.86 + 0.14 * Math.sin(now * 2.3 + Math.sin(now * 1.1));
      radialFill(ctx, wx + winW * 0.5, wy + winH * 0.5, cw * 1.3, [0, `rgba(255,200,120,${0.5 * tw})`, 0.4, `rgba(255,170,90,${0.18 * tw})`, 1, 'rgba(255,150,80,0)']);
      ctx.fillStyle = `rgba(255,214,140,${0.95 * tw})`;
      ctx.fillRect(wx, wy, winW, winH);
      ctx.fillStyle = 'rgba(120,64,36,0.85)';
      ctx.fillRect(wx + winW * 0.46, wy, winW * 0.08, winH);
      ctx.fillRect(wx, wy + winH * 0.46, winW, winH * 0.08);
      ctx.restore();
      // 炊烟
      ctx.save();
      for (let k = 0; k < 4; k += 1) {
        const ph = (now * 0.16 + k * 0.25) % 1;
        const sy = cy - ch - 16 - ph * ch * 1.5;
        const sx = cx + cw * 0.27 + Math.sin(now * 0.7 + k * 1.4) * cw * 0.22 + ph * cw * 0.5;
        radialFill(ctx, sx, sy, cw * (0.26 + ph * 0.5), [0, `rgba(170,200,225,${0.16 * (1 - ph)})`, 1, 'rgba(170,200,225,0)']);
      }
      ctx.restore();
    }

    /* ============================================================== */
    /* 10. 深海声呐                                                    */
    /* ============================================================== */
    _drawSonar(ctx, w, h, e, now) {
      const c = this.cache;
      const energy = e.energy;
      const R = Math.min(h * 0.37, w * 0.23);
      const cx = w * 0.735;
      const cy = h * 0.455;

      // 海雪
      ctx.save();
      for (const s of c.snSnow) {
        const y = ((s.y + now * s.fall) % 1) * h;
        const x = (s.x + Math.sin(now * s.sp + s.ph) * s.sway) * w;
        ctx.globalAlpha = s.a * (0.7 + 0.3 * Math.sin(now * s.sp * 1.7 + s.ph));
        ctx.fillStyle = '#bfe8ff';
        ctx.beginPath();
        ctx.arc(x, y, s.r, 0, TAU);
        ctx.fill();
      }
      // 气泡
      ctx.lineWidth = 1;
      for (const b of c.snBubbles) {
        const yy = 1 - ((b.y + now * b.rise) % 1);
        const x = (b.x + Math.sin(now * 0.8 + b.ph) * b.sway) * w;
        const y = (yy * 1.04 - 0.02) * h;
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = 'rgba(140,220,250,0.4)';
        ctx.beginPath();
        ctx.arc(x, y, b.r, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(190,240,255,0.5)';
        ctx.beginPath();
        ctx.arc(x - b.r * 0.3, y - b.r * 0.3, b.r * 0.28, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 声呐外晕
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      radialFill(ctx, cx, cy, R * 1.75, [0, `rgba(40,150,210,${0.14 + 0.06 * energy})`, 0.5, 'rgba(20,90,150,0.05)', 1, 'rgba(10,50,100,0)']);
      ctx.restore();

      // 声呐盘面
      ctx.save();
      const disc = ctx.createRadialGradient(cx, cy, R * 0.05, cx, cy, R);
      disc.addColorStop(0, 'rgba(22,96,136,0.34)');
      disc.addColorStop(0.6, 'rgba(8,46,74,0.34)');
      disc.addColorStop(1, 'rgba(2,14,26,0.62)');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.fill();

      // 同心圈与十字线
      ctx.strokeStyle = 'rgba(110,220,250,0.16)';
      ctx.lineWidth = 1;
      for (let k = 1; k <= 3; k += 1) {
        ctx.beginPath();
        ctx.arc(cx, cy, (R * k) / 4, 0, TAU);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(110,220,250,0.12)';
      ctx.beginPath();
      ctx.moveTo(cx - R, cy);
      ctx.lineTo(cx + R, cy);
      ctx.moveTo(cx, cy - R);
      ctx.lineTo(cx, cy + R);
      ctx.stroke();
      // 刻度
      ctx.save();
      ctx.translate(cx, cy);
      for (let d = 0; d < 360; d += 5) {
        const a = (d * Math.PI) / 180;
        const major = d % 30 === 0;
        const mid = d % 15 === 0;
        const r1 = R - (major ? 14 : mid ? 8 : 4);
        ctx.strokeStyle = major ? 'rgba(130,232,255,0.55)' : 'rgba(110,220,250,0.24)';
        ctx.lineWidth = major ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a) * (R - 1), Math.sin(a) * (R - 1));
        ctx.stroke();
      }
      ctx.restore();

      // 扩散的声波圈
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k += 1) {
        const ph = (now * 0.13 + k / 3) % 1;
        const rr = R * (0.08 + 0.92 * Math.pow(ph, 1.35));
        ctx.globalAlpha = Math.pow(1 - ph, 1.7) * (0.24 + 0.3 * e.groove + 0.1 * e.linePulse);
        ctx.strokeStyle = '#7fe6ff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      // 旋转扫描束
      const sweep = now * 0.62 - Math.PI / 2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const tail = 28;
      for (let k = tail; k >= 1; k -= 1) {
        const a = sweep - k * 0.032;
        const f = 1 - k / (tail + 1);
        ctx.strokeStyle = `rgba(96,226,255,${(0.2 * Math.pow(f, 1.9) * (0.7 + 0.6 * energy)).toFixed(3)})`;
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * R * 0.03, cy + Math.sin(a) * R * 0.03);
        ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(170,242,255,${0.7 + 0.2 * energy})`;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = 'rgba(90,230,255,0.9)';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(sweep) * R, cy + Math.sin(sweep) * R);
      ctx.stroke();
      ctx.restore();

      // 回波目标
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const tg of c.snTargets) {
        const ang = tg.ang + now * tg.drift;
        const rad = tg.rr * R * (1 + 0.012 * Math.sin(now * tg.sp + tg.ph));
        const x = cx + Math.cos(ang) * rad;
        const y = cy + Math.sin(ang) * rad;
        let d = (sweep - ang) % TAU;
        if (d < 0) d += TAU;
        const flash = Math.exp(-d * 1.55);
        const a = clamp(0.2 + 0.8 * flash + 0.1 * Math.sin(now * tg.sp + tg.ph), 0, 1);
        const s = tg.size;
        if (flash > 0.04) {
          radialFill(ctx, x, y, s * 7, [0, `rgba(120,236,255,${clamp(0.55 * flash + 0.08, 0, 1)})`, 0.4, `rgba(80,200,255,${clamp(0.22 * flash, 0, 1)})`, 1, 'rgba(60,180,255,0)']);
        }
        ctx.fillStyle = `rgba(196,246,255,${a})`;
        if (tg.kind === 0) {
          ctx.beginPath();
          ctx.arc(x, y, s, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = `rgba(120,226,255,${clamp(0.22 + 0.5 * flash, 0, 1)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(x, y, s * 2.6, 0, TAU);
          ctx.stroke();
        } else {
          // 小鱼群
          for (let k = -1; k <= 1; k += 1) {
            ctx.beginPath();
            ctx.arc(x + k * s * 1.7, y + k * s * 0.8, s * 0.72, 0, TAU);
            ctx.fill();
          }
        }
        if (tg.echo && flash > 0.12) {
          ctx.strokeStyle = `rgba(120,230,255,${clamp(0.5 * flash, 0, 1)})`;
          ctx.lineWidth = 1.2;
          for (let k = 1; k <= 2; k += 1) {
            ctx.beginPath();
            ctx.arc(x, y, s * 3 + k * (10 + 16 * (1 - flash)), ang - 2.4 - k * 0.25, ang + 2.4 + k * 0.25);
            ctx.stroke();
          }
        }
      }
      // 圆心
      radialFill(ctx, cx, cy, 14 + 6 * e.groove, [0, 'rgba(200,246,255,0.75)', 0.5, `rgba(90,220,255,${0.3 + 0.2 * e.groove})`, 1, 'rgba(60,190,255,0)']);
      ctx.restore();

      // 外圈发光边
      ctx.save();
      ctx.strokeStyle = `rgba(120,226,255,${0.5 + 0.2 * energy})`;
      ctx.lineWidth = 2;
      ctx.shadowColor = 'rgba(80,220,255,0.8)';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.stroke();
      ctx.restore();

      // 下方回波剖面
      const ex0 = cx - R * 0.86;
      const ex1 = cx + R * 0.86;
      const ey = h * 0.918;
      const ampMax = h * 0.03;
      const N = 110;
      ctx.save();
      ctx.strokeStyle = 'rgba(110,220,250,0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ex0, ey);
      ctx.lineTo(ex1, ey);
      ctx.stroke();
      for (let k = 0; k <= 8; k += 1) {
        const gx = ex0 + ((ex1 - ex0) * k) / 8;
        ctx.strokeStyle = 'rgba(110,220,250,0.1)';
        ctx.beginPath();
        ctx.moveTo(gx, ey - ampMax * 0.9);
        ctx.lineTo(gx, ey + ampMax * 0.9);
        ctx.stroke();
      }
      const ptsTop = [];
      for (let i = 0; i <= N; i += 1) {
        const t = i / N;
        const tt = (((t - now * 0.03) % 1) + 1) % 1;
        const lv = e.levelAt01(tt);
        const env = Math.pow(Math.sin(Math.PI * t), 0.7);
        const a = Math.min(1, Math.pow(lv, 1.05) * 1.55) * env;
        ptsTop.push([ex0 + (ex1 - ex0) * t, ey - ampMax * a * (0.86 + 0.3 * Math.sin(i * 0.9 + now * 2.2))]);
      }
      ctx.globalCompositeOperation = 'lighter';
      const fillG = ctx.createLinearGradient(0, ey - ampMax, 0, ey + ampMax);
      fillG.addColorStop(0, 'rgba(90,220,255,0.26)');
      fillG.addColorStop(0.5, 'rgba(60,180,255,0.06)');
      fillG.addColorStop(1, 'rgba(90,220,255,0.26)');
      ctx.fillStyle = fillG;
      ctx.beginPath();
      ptsTop.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      for (let i = ptsTop.length - 1; i >= 0; i -= 1) {
        const [x, y] = ptsTop[i];
        ctx.lineTo(x, ey + (ey - y) * 0.85);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = `rgba(130,232,255,${0.55 + 0.25 * energy})`;
      ctx.lineWidth = 1.4;
      ctx.shadowColor = 'rgba(80,220,255,0.7)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ptsTop.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.restore();
    }

    /* ============================================================== */
    /* 11. 荧光水母                                                    */
    /* ============================================================== */
    _drawJelly(ctx, w, h, e, now) {
      const c = this.cache;
      const energy = e.energy;
      const syl = e.syllableEnv || 0;

      // 水下体积光
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const beam = (x0, x1, a) => {
        const g = ctx.createLinearGradient(0, 0, 0, h * 0.86);
        g.addColorStop(0, `rgba(110,200,255,${a})`);
        g.addColorStop(0.6, `rgba(120,160,255,${a * 0.4})`);
        g.addColorStop(1, 'rgba(120,150,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x0 * w, 0);
        ctx.lineTo(x1 * w, 0);
        ctx.lineTo((x1 + 0.16) * w, h * 0.86);
        ctx.lineTo((x0 - 0.1) * w, h * 0.86);
        ctx.closePath();
        ctx.fill();
      };
      beam(0.56, 0.64, 0.055 + 0.02 * Math.sin(now * 0.3));
      beam(0.78, 0.84, 0.045 + 0.02 * Math.sin(now * 0.23 + 1.4));
      ctx.restore();

      // 浮游生物
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of c.jlPlankton) {
        const yy = (((p.y - now * p.rise) % 1) + 1) % 1;
        const x = (p.x + Math.sin(now * 0.25 + p.ph) * 0.008 + now * p.dx * 0.1) * w;
        const y = (0.04 + yy * 0.94) * h;
        const a = p.a * (0.45 + 0.55 * Math.sin(now * p.tw + p.ph)) * (0.8 + 0.5 * energy);
        ctx.fillStyle = `hsla(${p.hue},100%,80%,${clamp(a, 0, 1)})`;
        ctx.beginPath();
        ctx.arc(x, y, p.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 水母（由远到近）
      const order = [3, 5, 4, 2, 1, 0];
      for (const idx of order) {
        const j = c.jlJellies[idx];
        const yy = (((j.y - now * j.rise + 0.15) % 1.25) + 1.25) % 1.25 - 0.15;
        const py = yy * h + Math.sin(now * 0.45 + j.ph) * h * 0.012;
        const px = j.x * w + Math.sin(now * 0.3 + j.ph) * w * 0.012;
        this._paintJelly(ctx, px, py, h * 0.112 * j.s, j, now, energy, syl);
      }
    }

    _paintJelly(ctx, x, y, bw, j, now, energy, syl) {
      const bh = bw * 0.74;
      const c = 0.5 + 0.5 * Math.sin(now * j.swim * 1.5 + j.ph);
      const kx = 1 + 0.075 * c;
      const ky = 1 - 0.055 * c;
      const rot = Math.sin(now * 0.36 + j.ph) * 0.07;
      const hue = j.hue;
      const hue2 = j.hue2;
      const glow = (0.72 + 0.42 * energy + 0.3 * syl) * j.alpha;
      const top = -bh;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalCompositeOperation = 'lighter';

      // 光晕
      radialFill(ctx, 0, -bh * 0.42, bw * 2.5, [
        0, `hsla(${hue},100%,72%,${clamp(0.13 * glow + 0.05 * c, 0, 1)})`,
        0.42, `hsla(${hue2},95%,68%,${clamp(0.06 * glow, 0, 1)})`,
        1, `hsla(${hue2},95%,64%,0)`,
      ]);

      // 长触须
      const arms = 10;
      for (let i = 0; i < arms; i += 1) {
        const u = arms === 1 ? 0 : i / (arms - 1) - 0.5;
        const sx = u * bw * 1.72 * kx;
        const baseLen = bh * (2.1 + 2.9 * Math.pow(Math.abs(Math.sin(i * 1.7 + j.ph)), 1.25)) * (0.86 + 0.22 * c);
        const g = ctx.createLinearGradient(0, 0, 0, baseLen);
        g.addColorStop(0, `hsla(${hue},100%,84%,${clamp(0.5 * glow, 0, 1)})`);
        g.addColorStop(0.45, `hsla(${(hue + hue2) / 2},100%,78%,${clamp(0.3 * glow, 0, 1)})`);
        g.addColorStop(1, `hsla(${hue2},100%,74%,0)`);
        ctx.strokeStyle = g;
        ctx.lineWidth = Math.max(0.9, bw * (0.016 - Math.abs(u) * 0.008));
        ctx.lineCap = 'round';
        ctx.beginPath();
        const segs = 16;
        for (let k = 0; k <= segs; k += 1) {
          const t = k / segs;
          const px = sx * (1 - t * 0.22) + Math.sin(t * 4.2 + now * 1.25 + i * 0.85 + j.ph) * bw * 0.3 * t + Math.sin(t * 8.4 - now * 0.9 + i * 1.9) * bw * 0.06 * t;
          const py = t * baseLen;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      ctx.save();
      ctx.scale(kx, ky);

      // 口腕
      for (let k = 0; k < 4; k += 1) {
        const ox = (k - 1.5) * bw * 0.2;
        const len = bh * (1.7 + 0.35 * Math.sin(k * 1.9 + j.ph));
        const g = ctx.createLinearGradient(0, 0, 0, len);
        g.addColorStop(0, `hsla(${hue2},100%,88%,${clamp(0.3 * glow, 0, 1)})`);
        g.addColorStop(0.6, `hsla(${hue2},100%,80%,${clamp(0.12 * glow, 0, 1)})`);
        g.addColorStop(1, `hsla(${hue2},100%,78%,0)`);
        ctx.strokeStyle = g;
        ctx.lineCap = 'round';
        ctx.lineWidth = bw * 0.11;
        ctx.beginPath();
        ctx.moveTo(ox, bh * 0.04);
        ctx.bezierCurveTo(
          ox + Math.sin(now * 0.9 + k + j.ph) * bw * 0.22,
          len * 0.35,
          ox - Math.sin(now * 0.7 + k * 1.3 + j.ph) * bw * 0.26,
          len * 0.68,
          ox + Math.sin(now * 1.05 + k * 0.8 + j.ph) * bw * 0.16,
          len,
        );
        ctx.stroke();
      }

      // 伞盖
      ctx.beginPath();
      ctx.moveTo(-bw, 0);
      ctx.bezierCurveTo(-bw * 1.02, -bh * 0.72, -bw * 0.62, top, 0, top);
      ctx.bezierCurveTo(bw * 0.62, top, bw * 1.02, -bh * 0.72, bw, 0);
      const lobes = 7;
      for (let k = 0; k < lobes; k += 1) {
        const x1 = bw - ((k + 1) / lobes) * bw * 2;
        const xm = bw - ((k + 0.5) / lobes) * bw * 2;
        ctx.quadraticCurveTo(xm, bh * 0.13, x1, 0);
      }
      ctx.closePath();
      const bell = ctx.createRadialGradient(-bw * 0.18, top * 0.78, bw * 0.05, 0, -bh * 0.3, bw * 1.25);
      bell.addColorStop(0, `hsla(${hue},100%,94%,${clamp(0.8 * glow, 0, 1)})`);
      bell.addColorStop(0.32, `hsla(${hue},96%,80%,${clamp(0.5 * glow, 0, 1)})`);
      bell.addColorStop(0.68, `hsla(${hue2},92%,68%,${clamp(0.28 * glow, 0, 1)})`);
      bell.addColorStop(1, `hsla(${hue2},92%,62%,${clamp(0.08 * glow, 0, 1)})`);
      ctx.fillStyle = bell;
      ctx.fill();
      ctx.strokeStyle = `hsla(${hue},100%,88%,${clamp(0.55 * glow, 0, 1)})`;
      ctx.lineWidth = Math.max(1, bw * 0.012);
      ctx.stroke();

      // 伞盖内缘与生殖腺
      ctx.strokeStyle = `hsla(${hue2},100%,86%,${clamp(0.4 * glow, 0, 1)})`;
      ctx.lineWidth = Math.max(1, bw * 0.018);
      ctx.lineCap = 'round';
      for (let k = 0; k < 4; k += 1) {
        const gx = (k - 1.5) * bw * 0.34;
        ctx.beginPath();
        ctx.arc(gx, -bh * 0.46, bw * 0.13, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, -bh * 0.46, bw * 0.075, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
      // 顶部高光
      radialFill(ctx, -bw * 0.3, top * 0.82, bw * 0.34, [0, 'rgba(255,255,255,0.34)', 0.5, 'rgba(255,255,255,0.1)', 1, 'rgba(255,255,255,0)'], 0.62);
      ctx.restore();

      // 伞缘发光点
      for (let k = 0; k < 9; k += 1) {
        const fx = (-1 + (k / 8) * 2) * bw * 0.94 * kx;
        const fy = bh * 0.03 + Math.sin(k * 1.3 + now * 1.4 + j.ph) * bh * 0.03;
        const a = clamp((0.34 + 0.3 * Math.sin(now * 2.1 + k * 0.9 + j.ph)) * glow, 0, 1);
        ctx.fillStyle = `hsla(${hue},100%,88%,${a})`;
        ctx.beginPath();
        ctx.arc(fx, fy, Math.max(0.8, bw * 0.018), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    /* ============================================================== */
    /* 12. 花房午后                                                    */
    /* ============================================================== */
    _drawGarden(ctx, w, h, e, now) {
      const c = this.cache;
      const kx = w / 1920;
      const ky = h / 1080;
      const energy = e.energy;

      // 光束呼吸
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const beamA = 0.05 + 0.05 * energy + 0.025 * Math.sin(now * 0.55) + 0.03 * e.linePulse;
      const shaftFill = (pts) => {
        const g = ctx.createLinearGradient(1300 * kx, 176 * ky, 1120 * kx, 1080 * ky);
        g.addColorStop(0, `rgba(255,246,208,${beamA})`);
        g.addColorStop(0.6, `rgba(255,240,196,${beamA * 0.45})`);
        g.addColorStop(1, 'rgba(255,240,196,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * kx, y * ky) : ctx.moveTo(x * kx, y * ky)));
        ctx.closePath();
        ctx.fill();
      };
      shaftFill([[1250, 176], [1430, 176], [1180, 1080], [900, 1080]]);
      shaftFill([[1520, 176], [1640, 176], [1520, 1080], [1330, 1080]]);
      ctx.restore();

      // 光柱里漂浮的微尘
      ctx.save();
      const shaftEdges = (idx, f) => {
        if (idx === 0) return [1250 + (900 - 1250) * f, 1430 + (1180 - 1430) * f];
        return [1520 + (1330 - 1520) * f, 1640 + (1520 - 1640) * f];
      };
      for (const m of c.gdMotes) {
        const f = (m.t0 + now * m.fall) % 1;
        const [xl, xr] = shaftEdges(m.shaft, f);
        const x = (xl + (xr - xl) * m.s + Math.sin(now * m.swayS + m.ph) * 90 + Math.sin(now * 0.13 + m.ph) * 26) * kx;
        const y = (176 + f * 904) * ky;
        const a = clamp(m.base + m.amp * (0.5 + 0.5 * Math.sin(now * m.tw + m.ph)) + 0.12 * energy, 0, 1);
        ctx.fillStyle = `rgba(255,250,232,${a})`;
        if (m.halo) {
          radialFill(ctx, x, y, m.r * 5 * kx, [0, `rgba(255,244,206,${a * 0.5})`, 0.5, `rgba(255,240,196,${a * 0.16})`, 1, 'rgba(255,240,190,0)']);
        }
        ctx.beginPath();
        ctx.arc(x, y, m.r * kx, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 窗边细闪
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,248,0.95)';
      for (const s of c.gdSparkles) {
        const tw = 0.5 + 0.5 * Math.sin(now * s.tw + s.ph);
        const a = (0.14 + 0.46 * Math.pow(tw, 2)) * (0.75 + 0.35 * energy);
        const size = s.r * (0.85 + 0.5 * energy) * (0.75 + 0.25 * tw) * kx;
        const x = s.x * kx;
        const y = s.y * ky;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.moveTo(x, y - size);
        ctx.quadraticCurveTo(x, y, x + size, y);
        ctx.quadraticCurveTo(x, y, x, y + size);
        ctx.quadraticCurveTo(x, y, x - size, y);
        ctx.quadraticCurveTo(x, y, x, y - size);
        ctx.fill();
      }
      ctx.restore();

      // 蝴蝶
      ctx.save();
      for (const bf of c.gdBflies) {
        const bx = (bf.x + Math.sin(now * bf.sx + bf.ph) * bf.ax + Math.sin(now * bf.sx * 2.3 + bf.ph) * bf.ax * 0.25) * kx;
        const by = (bf.y + Math.cos(now * bf.sy + bf.ph * 1.4) * bf.ay + Math.sin(now * 0.9 + bf.ph) * 14) * ky;
        const flap = Math.abs(Math.sin(now * bf.flap + bf.ph));
        const open = 0.22 + 0.78 * flap;
        const tilt = Math.sin(now * bf.sx * 1.3 + bf.ph) * 0.35 - 0.2;
        const sz = 15 * bf.size * kx;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(tilt);
        ctx.fillStyle = 'rgba(80,70,40,0.1)';
        ctx.beginPath();
        ctx.ellipse(sz * 0.3, sz * 0.55, sz * 0.9, sz * 0.22, 0.2, 0, TAU);
        ctx.fill();
        for (const side of [-1, 1]) {
          const wing = ctx.createLinearGradient(0, 0, side * sz * open, -sz * 0.4);
          wing.addColorStop(0, bf.c1);
          wing.addColorStop(1, bf.c2);
          ctx.fillStyle = wing;
          ctx.globalAlpha = 0.88;
          ctx.beginPath();
          ctx.ellipse(side * sz * 0.42 * open, -sz * 0.22, sz * 0.56 * open + sz * 0.12, sz * 0.5, side * 0.5, 0, TAU);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(side * sz * 0.32 * open, sz * 0.16, sz * 0.36 * open + sz * 0.08, sz * 0.3, -side * 0.32, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(70,48,26,0.85)';
        ctx.lineWidth = Math.max(1.4, sz * 0.1);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -sz * 0.3);
        ctx.lineTo(0, sz * 0.36);
        ctx.stroke();
        ctx.lineWidth = Math.max(0.7, sz * 0.045);
        ctx.beginPath();
        ctx.moveTo(0, -sz * 0.3);
        ctx.quadraticCurveTo(-sz * 0.12, -sz * 0.52, -sz * 0.22, -sz * 0.56);
        ctx.moveTo(0, -sz * 0.3);
        ctx.quadraticCurveTo(sz * 0.12, -sz * 0.52, sz * 0.22, -sz * 0.56);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    /* ============================================================== */
    /* 13. 远山淡影                                                    */
    /* ============================================================== */
    _drawMist(ctx, w, h, e, now) {
      const c = this.cache;
      const energy = e.energy;

      // 淡日
      const sunX = w * 0.805;
      const sunY = h * 0.245;
      const sunR = h * 0.05;
      ctx.save();
      radialFill(ctx, sunX, sunY, sunR * 5.2, [0, `rgba(255,224,196,${0.5 + 0.14 * e.pulse})`, 0.28, 'rgba(250,214,190,0.24)', 0.6, 'rgba(246,220,206,0.08)', 1, 'rgba(244,226,214,0)']);
      radialFill(ctx, sunX, sunY, sunR, [0, 'rgba(255,236,214,0.92)', 0.6, 'rgba(250,196,166,0.78)', 1, 'rgba(244,170,140,0.4)']);
      ctx.restore();

      // 层叠远山
      for (let li = 0; li < c.msRidges.length; li += 1) {
        const L = c.msRidges[li];
        const g = ctx.createLinearGradient(0, h * (L.base - 0.2), 0, h * (L.base + 0.045));
        g.addColorStop(0, `rgba(${L.col[0]},${L.col[1]},${L.col[2]},${L.aTop})`);
        g.addColorStop(0.55, `rgba(${L.col[0]},${L.col[1]},${L.col[2]},${L.aTop * 0.55})`);
        g.addColorStop(1, `rgba(${L.col[0]},${L.col[1]},${L.col[2]},0.015)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        L.pts.forEach(([x, y], i) => {
          let yy = y;
          const t = clamp(x / w, 0, 1);
          if (li >= 1) yy += Math.sin(x * 0.004 + now * 0.12 + li * 1.3) * 1.6;
          if (li === 3) yy -= e.levelAt01(t) * h * 0.007 * Math.sin(t * Math.PI) * (0.7 + 0.5 * Math.sin(now * 0.4 + t * 5));
          if (i === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        });
        ctx.lineTo(w + 40, h * (L.base + 0.055));
        ctx.lineTo(-40, h * (L.base + 0.055));
        ctx.closePath();
        ctx.fill();

        // 山脚云雾
        const shift = (((now * 0.008 * (li % 2 ? -1 : 1) + li * 0.27) % 1.2) + 1.2) % 1.2 - 0.1;
        radialFill(ctx, shift * w, h * (L.base + 0.01), w * 0.42, [0, 'rgba(248,249,251,0.52)', 0.5, 'rgba(246,248,251,0.24)', 1, 'rgba(244,247,250,0)'], 0.09);
      }

      // 流动的雾带
      ctx.save();
      for (const m of c.msMist) {
        const shift = (((now * m.speed * m.dir + m.ph) % 1.5) + 1.5) % 1.5 - 0.25;
        const r = m.w * w * 0.5;
        radialFill(ctx, shift * w, m.y * h, r, [0, `rgba(250,251,253,${m.a})`, 0.5, `rgba(248,250,252,${m.a * 0.45})`, 1, 'rgba(246,249,252,0)'], clamp((m.h * h) / r, 0.02, 0.6));
      }
      ctx.restore();

      // 飞鸟
      ctx.save();
      ctx.strokeStyle = 'rgba(52,66,96,0.62)';
      ctx.lineCap = 'round';
      for (const b of c.msBirds) {
        const bx = (b.x + Math.sin(now * 0.07 + b.ph) * 0.035 + Math.sin(now * 0.21 + b.ph) * 0.006) * w;
        const by = (b.y + Math.sin(now * b.sp + b.ph) * 0.012) * h;
        const flap = Math.sin(now * b.sp * 3.4 + b.ph);
        const kid = 0.45 + 0.55 * Math.abs(flap);
        const sz = b.sz * (w / 1920) * 1.15;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(bx - sz, by - sz * 0.34 * kid);
        ctx.quadraticCurveTo(bx - sz * 0.45, by - sz * 0.62 * kid, bx, by);
        ctx.quadraticCurveTo(bx + sz * 0.45, by - sz * 0.62 * kid, bx + sz, by - sz * 0.34 * kid);
        ctx.stroke();
      }
      ctx.restore();

      // 水面涟漪、小舟与芦苇
      ctx.save();
      ctx.lineCap = 'round';
      for (const r of c.msRipples) {
        const y = r.y * h;
        const a = clamp(r.a * (0.55 + 0.45 * Math.sin(now * r.sp + r.ph)), 0, 1);
        const x = (r.x + Math.sin(now * 0.12 + r.ph) * 0.012) * w;
        const len = r.len * w;
        ctx.strokeStyle = `rgba(120,140,176,${a})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x - len * 0.5, y);
        ctx.quadraticCurveTo(x, y + 1.6, x + len * 0.5, y);
        ctx.stroke();
      }
      const bx = (0.705 + Math.sin(now * 0.05) * 0.012) * w;
      const by = h * 0.912 + Math.sin(now * 0.9) * 1.8;
      const bs = w * 0.026;
      ctx.fillStyle = 'rgba(44,56,84,0.82)';
      ctx.beginPath();
      ctx.moveTo(bx - bs, by - bs * 0.12);
      ctx.quadraticCurveTo(bx - bs * 0.55, by + bs * 0.3, bx + bs * 0.62, by + bs * 0.14);
      ctx.quadraticCurveTo(bx + bs * 0.9, by + bs * 0.04, bx + bs, by - bs * 0.16);
      ctx.lineTo(bx + bs * 0.82, by - bs * 0.1);
      ctx.quadraticCurveTo(bx, by + bs * 0.03, bx - bs * 0.9, by - bs * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(bx - bs * 0.12, by - bs * 0.22, bs * 0.1, bs * 0.19, 0.1, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(bx - bs * 0.12, by - bs * 0.43, bs * 0.24, bs * 0.07, -0.05, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(44,56,84,0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx - bs * 0.02, by - bs * 0.3);
      ctx.lineTo(bx + bs * 0.6, by - bs * 0.95);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(70,86,120,0.3)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bx - bs * 0.8, by + bs * 0.32);
      ctx.lineTo(bx + bs * 0.8, by + bs * 0.32);
      ctx.moveTo(bx - bs * 1.25, by + bs * 0.5);
      ctx.lineTo(bx - bs * 0.2, by + bs * 0.5);
      ctx.moveTo(bx + bs * 0.15, by + bs * 0.62);
      ctx.lineTo(bx + bs * 1.3, by + bs * 0.62);
      ctx.stroke();
      ctx.restore();

      // 前景芦苇
      ctx.save();
      ctx.lineCap = 'round';
      const baseY = h * 1.01;
      for (const rd of c.msReeds) {
        const rx = rd.x * w;
        const sway = Math.sin(now * 0.7 + rd.ph) * 8 + Math.sin(now * 0.33 + rd.ph * 1.7) * 5;
        const tipX = rx + sway + rd.lean * w * (rd.seed ? 1 : -0.4);
        const tipY = baseY - rd.hgt * h;
        const g = ctx.createLinearGradient(rx, baseY, tipX, tipY);
        g.addColorStop(0, 'rgba(44,60,92,0.5)');
        g.addColorStop(1, 'rgba(44,60,92,0.12)');
        ctx.strokeStyle = g;
        ctx.lineWidth = rd.w;
        ctx.beginPath();
        ctx.moveTo(rx, baseY);
        ctx.quadraticCurveTo(rx + sway * 0.3, baseY - rd.hgt * h * 0.55, tipX, tipY);
        ctx.stroke();
        if (rd.seed) {
          ctx.fillStyle = 'rgba(60,76,108,0.34)';
          ctx.beginPath();
          ctx.ellipse(tipX, tipY + 8, 2.4, 9, rd.lean * 2, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    /* ============================================================== */
    /* 14. 落日城市                                                    */
    /* ============================================================== */
    _drawSunsetcity(ctx, w, h, e, now) {
      const c = this.cache;
      const energy = e.energy;
      const hy = h * 0.732;
      const sunX = w * 0.77;
      const sunY = h * 0.615;
      const sunR = h * 0.092;

      // 流云
      ctx.save();
      for (const cl of c.scClouds) {
        const x = ((((cl.x + now * cl.sp) % 1.16) + 1.16) % 1.16) - 0.08;
        const a = cl.a * (0.75 + 0.25 * Math.sin(now * 0.2 + cl.ph));
        const r = cl.w * w * 0.5;
        radialFill(ctx, x * w, cl.y * h, r, [0, `rgba(${cl.col[0]},${cl.col[1]},${cl.col[2]},${a})`, 0.55, `rgba(${cl.col[0]},${cl.col[1]},${cl.col[2]},${a * 0.45})`, 1, `rgba(${cl.col[0]},${cl.col[1]},${cl.col[2]},0)`], clamp((cl.h * h) / r, 0.03, 0.5));
      }
      ctx.restore();

      // 落日
      ctx.save();
      radialFill(ctx, sunX, sunY, sunR * 3.4, [0, `rgba(255,214,140,${0.5 + 0.16 * e.pulse})`, 0.36, 'rgba(255,170,110,0.22)', 0.7, 'rgba(255,140,110,0.07)', 1, 'rgba(255,130,110,0)']);
      const disc = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
      disc.addColorStop(0, '#fff7d2');
      disc.addColorStop(0.45, '#ffd27c');
      disc.addColorStop(0.82, '#ff9c62');
      disc.addColorStop(1, '#ff7e62');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * (1 + 0.012 * e.pulse), 0, TAU);
      ctx.fill();
      ctx.restore();

      // 归鸟
      ctx.save();
      ctx.strokeStyle = 'rgba(46,20,44,0.78)';
      ctx.lineCap = 'round';
      for (const b of c.scBirds) {
        const bx = (b.x + Math.sin(now * 0.06 + b.ph) * 0.03 + now * 0.002) * w;
        const by = (b.y + Math.sin(now * b.sp + b.ph) * 0.012) * h;
        const flap = Math.sin(now * b.sp * 3.1 + b.ph);
        const kid = 0.42 + 0.58 * Math.abs(flap);
        const sz = b.sz * (w / 1920) * 1.2;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(bx - sz, by - sz * 0.36 * kid);
        ctx.quadraticCurveTo(bx - sz * 0.45, by - sz * 0.64 * kid, bx, by);
        ctx.quadraticCurveTo(bx + sz * 0.45, by - sz * 0.64 * kid, bx + sz, by - sz * 0.36 * kid);
        ctx.stroke();
      }
      ctx.restore();

      // 城市天际线
      const drawSky = (list, topCol, botCol, baseShift) => {
        const g = ctx.createLinearGradient(0, h * 0.5, 0, hy);
        g.addColorStop(0, topCol);
        g.addColorStop(1, botCol);
        ctx.fillStyle = g;
        for (const b of list) {
          const top = hy - b.h + baseShift;
          ctx.fillRect(b.x, top, b.w + 0.6, b.h + 2);
          if (b.spire) {
            const sw = Math.max(3, b.w * 0.12);
            ctx.fillRect(b.x + b.w * 0.5 - sw * 0.5, top - h * 0.02, sw, h * 0.02 + 1);
          }
          if (b.antenna) ctx.fillRect(b.x + b.w * 0.28, top - h * 0.026, 1.6, h * 0.026 + 1);
        }
      };
      drawSky(c.scFar, 'rgba(126,62,104,0.78)', 'rgba(104,52,96,0.86)', -h * 0.004);
      // 地平线暖雾
      const haze = ctx.createLinearGradient(0, hy - h * 0.07, 0, hy + 2);
      haze.addColorStop(0, 'rgba(255,170,110,0)');
      haze.addColorStop(0.7, `rgba(255,170,110,${0.2 + 0.08 * e.pulse})`);
      haze.addColorStop(1, 'rgba(255,150,100,0)');
      ctx.fillStyle = haze;
      ctx.fillRect(w * 0.45, hy - h * 0.07, w * 0.6, h * 0.072);
      drawSky(c.scNear, 'rgba(52,24,66,0.96)', 'rgba(24,11,34,0.98)', 0);

      // 楼窗灯火
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const wd of c.scWindows) {
        const tw = clamp(wd.base + 0.3 * Math.sin(now * wd.sp + wd.ph), 0.05, 1);
        ctx.globalAlpha = tw * (wd.near ? 1 : 0.42);
        ctx.fillStyle = wd.col;
        ctx.fillRect(wd.x, wd.y, wd.w, wd.h);
      }
      ctx.restore();

      // 水面暖光：落日余晖铺在水面上，柔化远处的水平线
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      radialFill(ctx, sunX, hy, w * 0.64, [0, `rgba(255,150,100,${0.32 + 0.06 * e.pulse})`, 0.38, 'rgba(214,96,116,0.13)', 1, 'rgba(110,56,130,0)'], 0.2);
      const gl = ctx.createLinearGradient(0, hy - h * 0.03, 0, hy + h * 0.1);
      gl.addColorStop(0, 'rgba(255,170,112,0)');
      gl.addColorStop(0.26, `rgba(255,158,110,${0.25 + 0.04 * e.pulse})`);
      gl.addColorStop(0.55, 'rgba(206,104,124,0.1)');
      gl.addColorStop(1, 'rgba(120,60,120,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(0, hy - h * 0.03, w, h * 0.13);
      ctx.restore();

      // 水面落日倒影
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 22; k += 1) {
        const f = k / 21;
        const y = hy + 4 + f * (h * 0.24);
        const wob = Math.sin(now * 1.25 + k * 0.85) * (3 + f * 12);
        const ww = sunR * (0.9 - f * 0.52) * (0.72 + 0.3 * Math.sin(now * 1.5 + k * 1.3)) * (0.85 + 0.25 * energy);
        ctx.globalAlpha = clamp((0.46 - f * 0.32) * (0.75 + 0.25 * Math.sin(now * 1.9 + k * 0.7)), 0, 1);
        ctx.fillStyle = k % 3 === 0 ? '#ffe2a0' : '#ffb772';
        ctx.beginPath();
        ctx.ellipse(sunX + wob, y, Math.max(2, ww), 1.6 + f * 1.4, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 高架路与车灯
      const rdTop = h * 0.782;
      const rdBot = h * 0.802;
      ctx.save();
      // 桥墩
      ctx.fillStyle = 'rgba(12,6,20,0.62)';
      for (let x = w * 0.045; x < w; x += w * 0.108) {
        ctx.fillRect(x, rdBot - 1, Math.max(6, w * 0.0052), h * 0.092);
        ctx.fillRect(x - w * 0.004, rdBot - 1, w * 0.0134, h * 0.01);
      }
      // 桥面
      ctx.fillStyle = 'rgba(14,7,22,0.8)';
      ctx.fillRect(-4, rdTop, w * 1.03, rdBot - rdTop);
      ctx.fillStyle = 'rgba(10,5,16,0.72)';
      ctx.fillRect(-4, rdBot - h * 0.004, w * 1.03, h * 0.006);
      ctx.strokeStyle = 'rgba(255,176,120,0.26)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-4, rdTop);
      ctx.lineTo(w * 1.026, rdTop);
      ctx.stroke();
      ctx.fillStyle = 'rgba(16,8,24,0.85)';
      for (let x = 0; x < w * 1.02; x += w * 0.016) ctx.fillRect(x, rdTop - h * 0.009, 2.2, h * 0.009);
      // 桥下暖色反光
      const under = ctx.createLinearGradient(0, rdBot, 0, rdBot + h * 0.07);
      under.addColorStop(0, `rgba(255,150,100,${0.16 + 0.04 * e.pulse})`);
      under.addColorStop(1, 'rgba(255,130,90,0)');
      ctx.fillStyle = under;
      ctx.fillRect(0, rdBot, w, h * 0.07);
      ctx.globalCompositeOperation = 'lighter';
      for (const car of c.scCars) {
        const dir = car.lane ? -1 : 1;
        const x = ((((car.x0 + now * car.sp * 0.55) % 1.06) + 1.06) % 1.06);
        const cx2 = (x - 0.015) * w;
        const cy2 = car.lane ? rdBot - h * 0.006 : rdTop + h * 0.007;
        const len = car.len * (w / 1920);
        const hh = car.h * (h / 1080);
        radialFill(ctx, cx2, cy2, len * 2.1, [0, `rgba(${car.col},0.42)`, 0.5, `rgba(${car.col},0.12)`, 1, `rgba(${car.col},0)`], 0.6);
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = `rgb(${car.col})`;
        roundRect(ctx, cx2 - len * 0.5, cy2 - hh * 0.5, len, hh, hh * 0.5);
        ctx.fill();
        const tx = cx2 - dir * len * 3.2;
        const tg = ctx.createLinearGradient(cx2 - dir * len * 0.5, 0, tx, 0);
        tg.addColorStop(0, `rgba(${car.col},0.5)`);
        tg.addColorStop(1, `rgba(${car.col},0)`);
        ctx.fillStyle = tg;
        ctx.fillRect(Math.min(cx2 - dir * len * 0.5, tx), cy2 - hh * 0.36, len * 2.7, hh * 0.72);
      }
      ctx.restore();

      // 水波细闪
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const s of c.scShimmer) {
        const y = s.y * h;
        const a = clamp(0.06 + 0.22 * (0.5 + 0.5 * Math.sin(now * s.sp + s.ph)) * (0.6 + 0.6 * energy), 0, 0.5);
        const x = (s.x + Math.sin(now * 0.22 + s.ph) * 0.01) * w;
        const len = s.len * w;
        ctx.globalAlpha = a;
        ctx.strokeStyle = s.warm ? '#ffc27a' : '#c88ad0';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x - len * 0.5, y);
        ctx.lineTo(x + len * 0.5, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ============================================================== */
    /* 15. 复古客厅                                                    */
    /* ============================================================== */
    _drawRetro(ctx, w, h, e, now) {
      const c = this.cache;
      const kx = w / 1920;
      const ky = h / 1080;
      const energy = e.energy;
      const lineP = e.linePulse;
      const lampX = 1571 * kx;
      const lampY = 388 * ky;

      // 落地灯呼吸暖光与光锥
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const flick = 0.86 + 0.14 * Math.sin(now * 2.1 + Math.sin(now * 0.9) * 1.4);
      const a1 = (0.1 + 0.07 * energy + 0.05 * lineP) * flick;
      radialFill(ctx, lampX, lampY, 330 * kx, [0, `rgba(255,214,140,${a1})`, 0.42, `rgba(255,168,92,${a1 * 0.42})`, 1, 'rgba(255,150,80,0)']);
      const cone = ctx.createLinearGradient(0, 372 * ky, 0, 930 * ky);
      cone.addColorStop(0, `rgba(255,204,132,${0.12 + 0.05 * energy + 0.04 * lineP})`);
      cone.addColorStop(0.55, `rgba(255,180,104,${0.05 + 0.025 * energy})`);
      cone.addColorStop(1, 'rgba(255,170,96,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(1512 * kx, 376 * ky);
      ctx.lineTo(1642 * kx, 372 * ky);
      ctx.lineTo(1820 * kx, 930 * ky);
      ctx.lineTo(1310 * kx, 930 * ky);
      ctx.closePath();
      ctx.fill();
      // 熔岩灯
      const lava = 0.1 + 0.05 * Math.sin(now * 1.4) + 0.08 * e.low;
      radialFill(ctx, 1806 * kx, 806 * ky, 96 * kx, [0, `rgba(255,150,130,${lava})`, 0.5, `rgba(240,110,150,${lava * 0.4})`, 1, 'rgba(220,90,150,0)']);
      ctx.restore();

      // 灯光里漂浮的微尘
      ctx.save();
      for (const m of c.rtMotes) {
        const x = (m.x + Math.sin(now * m.swayS + m.ph) * m.sway * 150) * kx;
        const y = (m.y + Math.sin(now * m.swayS * 0.8 + m.ph * 1.6) * 34 + Math.cos(now * 0.21 + m.ph) * 16) * ky;
        const a = clamp(m.base + m.amp * (0.5 + 0.5 * Math.sin(now * m.tw + m.ph)) + 0.06 * energy, 0, 1);
        if (m.halo) radialFill(ctx, x, y, m.r * 5.5 * kx, [0, `rgba(255,222,160,${a * 0.45})`, 0.5, `rgba(255,200,130,${a * 0.14})`, 1, 'rgba(255,190,120,0)']);
        ctx.fillStyle = `rgba(255,230,186,${a})`;
        ctx.beginPath();
        ctx.arc(x, y, m.r * kx, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 黑胶唱片旋转反光
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const vx = 1574 * kx;
      const vy = 830 * ky;
      const vrx = 62 * kx;
      const vry = 15.5 * ky;
      for (let j = 0; j < 2; j += 1) {
        const a = now * 1.15 + j * Math.PI;
        const hx = vx + Math.cos(a) * vrx * 0.62;
        const hy = vy + Math.sin(a) * vry * 0.62;
        radialFill(ctx, hx, hy, 26 * kx, [0, `rgba(255,240,214,${0.26 + 0.1 * e.mid})`, 0.5, 'rgba(255,220,180,0.08)', 1, 'rgba(255,210,170,0)'], 0.42);
        ctx.strokeStyle = `rgba(255,238,210,${0.15 + 0.08 * Math.sin(a)})`;
        ctx.lineWidth = 2.2 * ky;
        ctx.beginPath();
        ctx.ellipse(vx, vy, vrx * 0.8, vry * 0.8, 0, a - 0.42, a + 0.42);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(255,214,150,${0.12 + 0.14 * e.groove})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(vx, vy, vrx, vry, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    /* ============================================================== */
    /* 16. 雨夜书房                                                    */
    /* ============================================================== */
    _drawStudy(ctx, w, h, e, now) {
      const c = this.cache;
      const kx = w / 1920;
      const ky = h / 1080;
      const energy = e.energy;
      const lineP = e.linePulse;
      const gx0 = 1176 * kx;
      const gy0 = 128 * ky;
      const gw = 524 * kx;
      const gh = 424 * ky;

      // 窗外雨丝
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx0, gy0, gw, gh);
      ctx.clip();
      ctx.lineCap = 'round';
      for (const r of c.syRain) {
        const yy = 128 + ((r.y0 + now * r.sp) % 1) * 430;
        const x = r.x * kx;
        const y = yy * ky;
        const len = r.len * ky;
        ctx.strokeStyle = `rgba(200,226,255,${r.a})`;
        ctx.lineWidth = r.lw * 0.9;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.19, y + len);
        ctx.stroke();
      }
      // 玻璃上滑落的水珠
      for (const d of c.syDrops) {
        const yy = 128 + ((d.y0 + now * d.sp) % 1) * 430;
        const wob = Math.sin(now * 1.3 + d.wob + yy * 0.05) * 3;
        const x = (d.x + wob) * kx;
        const y = yy * ky;
        const rr = d.r * kx;
        const tg = ctx.createLinearGradient(0, y - d.trail * ky, 0, y);
        tg.addColorStop(0, 'rgba(200,228,255,0)');
        tg.addColorStop(1, 'rgba(200,228,255,0.22)');
        ctx.strokeStyle = tg;
        ctx.lineWidth = rr * 0.9;
        ctx.beginPath();
        ctx.moveTo(x, y - d.trail * ky);
        ctx.lineTo(x, y - rr);
        ctx.stroke();
        radialFill(ctx, x, y, rr * 1.5, [0, 'rgba(230,244,255,0.5)', 0.55, 'rgba(170,205,245,0.22)', 1, 'rgba(140,180,230,0)']);
        ctx.fillStyle = 'rgba(240,248,255,0.8)';
        ctx.beginPath();
        ctx.arc(x - rr * 0.28, y - rr * 0.3, Math.max(0.6, rr * 0.32), 0, TAU);
        ctx.fill();
      }
      // 玻璃下缘的雾
      const fog = ctx.createLinearGradient(0, gy0 + gh * 0.55, 0, gy0 + gh);
      fog.addColorStop(0, 'rgba(190,216,242,0)');
      fog.addColorStop(1, `rgba(190,216,242,${0.07 + 0.03 * energy})`);
      ctx.fillStyle = fog;
      ctx.fillRect(gx0, gy0 + gh * 0.55, gw, gh * 0.45);
      ctx.restore();

      // 台灯暖光与光锥
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const flick = 0.88 + 0.12 * Math.sin(now * 1.7 + Math.sin(now * 0.8) * 1.2);
      const a1 = (0.09 + 0.065 * energy + 0.05 * lineP) * flick;
      radialFill(ctx, 1566 * kx, 676 * ky, 330 * kx, [0, `rgba(255,214,142,${a1})`, 0.42, `rgba(255,170,96,${a1 * 0.4})`, 1, 'rgba(255,150,84,0)']);
      const cone = ctx.createLinearGradient(0, 650 * ky, 0, 900 * ky);
      cone.addColorStop(0, `rgba(255,206,138,${0.11 + 0.05 * energy + 0.04 * lineP})`);
      cone.addColorStop(0.6, `rgba(255,184,110,${0.045 + 0.02 * energy})`);
      cone.addColorStop(1, 'rgba(255,170,100,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(1506 * kx, 652 * ky);
      ctx.lineTo(1644 * kx, 650 * ky);
      ctx.lineTo(1790 * kx, 900 * ky);
      ctx.lineTo(1372 * kx, 900 * ky);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 热茶的白气
      ctx.save();
      for (const s of c.sySteam) {
        const f = (now * s.sp + s.ph) % 1;
        const y = (716 - f * 92) * ky;
        const x = (s.x + Math.sin(now * 0.8 + s.ph * 6.3 + f * 3) * s.sway * f) * kx;
        const r = s.r * (0.7 + f * 1.3) * kx;
        const sa = 0.13 * Math.sin(Math.PI * f);
        radialFill(ctx, x, y, r, [0, `rgba(255,236,214,${sa})`, 0.55, `rgba(255,226,200,${sa * 0.4})`, 1, 'rgba(255,220,190,0)']);
      }
      ctx.restore();

      // 光里的微尘
      ctx.save();
      for (const m of c.syMotes) {
        const x = (m.x + Math.sin(now * m.swayS + m.ph) * m.sway * 170) * kx;
        const y = (m.y + Math.cos(now * m.swayS * 0.72 + m.ph * 1.5) * 30 + Math.sin(now * 0.23 + m.ph) * 14) * ky;
        const a = clamp(m.base + m.amp * (0.5 + 0.5 * Math.sin(now * m.tw + m.ph)) + 0.07 * energy, 0, 1);
        if (m.halo) radialFill(ctx, x, y, m.r * 5.5 * kx, [0, `rgba(255,224,164,${a * 0.46})`, 0.5, `rgba(255,204,136,${a * 0.14})`, 1, 'rgba(255,196,124,0)']);
        ctx.fillStyle = `rgba(255,232,190,${a})`;
        ctx.beginPath();
        ctx.arc(x, y, m.r * kx, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  root.TLFx = { FXRenderer };
})(typeof window !== 'undefined' ? window : globalThis);
