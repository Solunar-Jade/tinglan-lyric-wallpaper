/**
 * 听澜 · 模拟节奏引擎
 *
 * 洛雪音乐的开放 API 只提供播放状态、歌词与进度（不含音频波形），
 * 所以这里不再假装“能听到鼓点”，而是把真实可得的时间信号画出来：
 *   1. 换句（每条歌词的时间戳是真实的）→ 一次缓慢的呼吸式涌动；
 *   2. 逐字歌词 lxlyric 的每个字真正开唱时 → 一次短促的“吐字”点亮中高频；
 *   3. 歌曲进度 + 歌名指纹 → 稳定的声部游走与段落起伏，同一首歌每次听形状一致；
 *   4. 一条经过平滑、带强弱留白的“软律动”，只给画面一点心跳，绝不做机械的节拍器。
 *
 * 所有输出（levels / energy / pulse / kick 等）都是平滑包络，不会在某一帧突然跳变。
 */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const BAND_COUNT = 64;
  const BASS_SHAPE = new Float32Array(BAND_COUNT);
  const LOWMID_SHAPE = new Float32Array(BAND_COUNT);
  const MID_SHAPE = new Float32Array(BAND_COUNT);
  const AIR_SHAPE = new Float32Array(BAND_COUNT);
  for (let i = 0; i < BAND_COUNT; i += 1) {
    const x = i / (BAND_COUNT - 1);
    BASS_SHAPE[i] = Math.exp(-Math.pow(x / 0.2, 2));
    LOWMID_SHAPE[i] = Math.exp(-Math.pow((x - 0.24) / 0.18, 2));
    MID_SHAPE[i] = Math.exp(-Math.pow((x - 0.45) / 0.26, 2));
    AIR_SHAPE[i] = Math.pow(x, 1.7);
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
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

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  class RhythmEngine {
    constructor() {
      this.n = BAND_COUNT;
      this.levels = new Float32Array(BAND_COUNT);
      this.time = 0;
      this.drive = 0.4;
      this.energy = 0.2;
      this.low = 0.08;
      this.mid = 0.08;
      this.high = 0.08;
      this.kick = 0;
      this.snare = 0;
      this.hat = 0;
      this.linePulse = 0;
      this.lineEnv = 0;
      this.syllable = 0;
      this.syllableEnv = 0;
      this.pulse = 0.3;
      this.bpm = 104;
      this.beatPhase = 0;
      this.beatNumber = 0;
      this.barNumber = 0;
      this.groove = 0;
      this.sensitivity = 1;
      this.seed = 1;
      this.trackHash = 0;
      this._setup(104, 1);
    }

    _setup(bpm, seed) {
      this.bpm = clamp(Number(bpm) || 104, 56, 168);
      this.seed = seed || 1;
      const rnd = mulberry32((seed || 1) ^ 0x9e3779b9);

      // 8 个“声部”：每个声部像一件乐器或一段旋律，占据一段频带并缓慢游走，
      // 相邻频段因此彼此相关，看起来像真实频谱而不是 64 条各自乱跳的正弦波。
      const homes = [0.075, 0.16, 0.27, 0.4, 0.54, 0.67, 0.8, 0.91];
      this.voices = homes.map((home, idx) => ({
        home: clamp(home + (rnd() - 0.5) * 0.05, 0.02, 0.98),
        drift: 0.012 + rnd() * 0.036,
        rateA: 0.09 + rnd() * 0.2,
        phA: rnd() * TAU,
        rateB: 0.23 + rnd() * 0.42,
        phB: rnd() * TAU,
        width: (0.032 + rnd() * 0.046) * (0.82 + idx * 0.07),
        lfoA: 0.11 + rnd() * 0.2,
        lphA: rnd() * TAU,
        lfoB: 0.29 + rnd() * 0.48,
        lphB: rnd() * TAU,
        gateRate: 0.15 + rnd() * 0.23,
        gatePh: rnd() * TAU,
        weight: 0.62 + rnd() * 0.7,
        overtone: 1.62 + rnd() * 0.5,
      }));

      // 频段细颤：相位沿频段平滑偏移（相邻频段相关），只用来打破过于齐整的轮廓
      this.bandPhase = new Float32Array(BAND_COUNT);
      this.bandRate = new Float32Array(BAND_COUNT);
      for (let i = 0; i < BAND_COUNT; i += 1) {
        this.bandPhase[i] = rnd() * TAU;
        this.bandRate[i] = 0.7 + rnd() * 1.9;
      }

      // 每首歌一种“软律动”重音型（8 个八分音符），有强有弱、有留白，避免机械感
      const patterns = [
        [1.0, 0.18, 0.56, 0.26, 0.82, 0.14, 0.5, 0.3],
        [0.9, 0.2, 0.7, 0.16, 0.62, 0.3, 0.84, 0.22],
        [0.95, 0.16, 0.48, 0.34, 0.76, 0.22, 0.6, 0.18],
        [0.86, 0.24, 0.62, 0.18, 0.9, 0.16, 0.44, 0.32],
      ];
      this.groovePattern = patterns[Math.floor(rnd() * patterns.length)];
      this.swing = 0.5 + rnd() * 0.1;

      this.levels.fill(0.05);
      this.time = 0;
      this.groove = 0;
      this.low = 0.05;
      this.mid = 0.05;
      this.high = 0.05;
    }

    /** 换歌：用歌名/歌手/时长生成稳定指纹，bpmHint 可覆盖（演示曲目） */
    setTrack(name, singer, duration, bpmHint) {
      const h = hashString(`${name || ''}|${singer || ''}|${duration || 0}`) || 1;
      let bpm = Number(bpmHint) || 84 + (h % 35);
      if (!bpmHint && bpm < 78) bpm += 14;
      this.trackHash = h;
      this._setup(bpm, h);
      this.linePulse = 0.5;
      this.lineEnv = 0.28;
      this.syllable = 0;
      this.syllableEnv = 0;
      this.pulse = 0.3;
      this.drive = Math.max(this.drive, 0.22);
    }

    setSensitivity(v) {
      this.sensitivity = clamp(Number(v) || 1, 0.4, 1.8);
    }

    /** 新的一句歌词开始（真实时间戳）→ 呼吸式涌动 */
    onLine(strength) {
      const s = strength == null ? 0.85 : clamp(Number(strength) || 0, 0.1, 1);
      this.linePulse = Math.max(this.linePulse, s);
    }

    /** 逐字歌词中某个字真正开唱（真实时间戳）→ 短促的“吐字”脉冲 */
    onSyllable(strength) {
      const s = strength == null ? 0.8 : clamp(Number(strength) || 0, 0.15, 1);
      this.syllable = Math.max(this.syllable, s);
    }

    /**
     * @param {number} dt 秒（已限幅）
     * @param {{playing:boolean, progress:number, progressNorm?:number, sensitivity?:number}} opts
     */
    update(dt, opts) {
      const step = clamp(Number(dt) || 0.016, 0, 0.05);
      const o = opts || {};
      const playing = !!o.playing;
      const progress = Math.max(0, Number(o.progress) || 0);
      const progressNorm = clamp(Number(o.progressNorm) || 0, 0, 1);
      const sens = clamp(o.sensitivity == null ? this.sensitivity : Number(o.sensitivity), 0.4, 1.8);
      const t = (this.time += step * (playing ? 1 : 0.22));

      this.drive += ((playing ? 1 : 0.04) - this.drive) * (1 - Math.exp(-step * (playing ? 2.4 : 2.6)));

      // 真实事件包络：换句 ~1.3s 的呼吸；逐字 ~0.18s 的吐字
      this.linePulse *= Math.exp(-step * 1.05);
      if (this.linePulse < 0.003) this.linePulse = 0;
      this.lineEnv += (this.linePulse - this.lineEnv) * (1 - Math.exp(-step * 5.5));

      this.syllable *= Math.exp(-step * 6.2);
      if (this.syllable < 0.003) this.syllable = 0;
      this.syllableEnv += (this.syllable - this.syllableEnv) * (1 - Math.exp(-step * 16));

      // 软律动：八分音符网格 + 每首歌自己的重音型；轮廓是圆滑的小丘，再经低通抹平，
      // 所以任何一帧都不会出现“突然弹一下”的台阶。
      const eighths = progress * (this.bpm / 60) * 2;
      const eIndex = Math.floor(eighths);
      const ef = eighths - eIndex;
      const inBar = ((eIndex % 8) + 8) % 8;
      const accent = this.groovePattern[inBar];
      const hump = ef < 0.24 ? Math.sin((ef / 0.24) * Math.PI * 0.5) : Math.pow(1 - (ef - 0.24) / 0.76, 2.1);
      const grooveRaw = playing ? accent * hump * this.drive : 0;
      this.groove += (grooveRaw - this.groove) * (1 - Math.exp(-step * 9));

      const beats = progress * (this.bpm / 60);
      const beatIndex = Math.floor(beats);
      const f = beats - beatIndex;
      this.beatPhase = f;
      this.beatNumber = beatIndex;
      this.barNumber = Math.floor(beatIndex / 4);

      // 保留 kick / snare / hat 三个旧字段给既有场景使用，但都变成平滑、轻微的软脉冲
      this.kick = this.groove * 0.55;
      this.snare = playing ? 0.09 * (0.5 + 0.5 * Math.sin(t * 1.7 + 1.3)) * this.drive : 0;
      this.hat = playing ? clamp(this.syllableEnv * 0.7 + this.groove * 0.2, 0, 1) : 0;

      // 段落能量：整首歌的起伏 + 真实事件的临时抬升
      const section = clamp(
        0.72 +
          0.16 * Math.sin(progressNorm * TAU * 1.15 + (this.seed % 97) * 0.11) +
          0.08 * Math.sin(progressNorm * TAU * 2.7 + 1.4) +
          0.1 * this.lineEnv +
          0.12 * this.syllableEnv,
        0.42,
        1.18,
      );

      const voices = this.voices;
      const vCount = voices.length;
      const levels = this.levels;
      const drive = this.drive;
      const lineEnv = this.lineEnv;
      const syl = this.syllableEnv;
      const groove = this.groove;
      const flowGain = drive * section;
      const phraseGain = drive * lineEnv;
      const sylGain = drive * syl;
      const grooveGain = drive * groove;
      let sum = 0;
      let lowSum = 0;
      let midSum = 0;
      let highSum = 0;

      for (let i = 0; i < BAND_COUNT; i += 1) {
        const x = i / (BAND_COUNT - 1);

        // 声部流动：钟形主峰 + 一处泛音，全部是平滑的正弦漂移
        let flow = 0;
        for (let v = 0; v < vCount; v += 1) {
          const vo = voices[v];
          const center = clamp(
            vo.home + vo.drift * (Math.sin(t * vo.rateA + vo.phA) + 0.45 * Math.sin(t * vo.rateB + vo.phB)),
            0.02,
            0.98,
          );
          const d = (x - center) / vo.width;
          if (d > 3.2 || d < -3.2) continue;
          const loud =
            0.34 +
            0.66 *
              (0.5 + 0.5 * Math.sin(t * vo.lfoA + vo.lphA)) *
              (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * vo.lfoB + vo.lphB)));
          const gate = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(t * vo.gateRate + vo.gatePh), 1.25);
          let shape = Math.exp(-d * d);
          const c2 = center * vo.overtone + 0.05;
          if (c2 < 1) {
            const d2 = (x - c2) / (vo.width * 1.3);
            if (d2 < 3) shape += 0.34 * Math.exp(-d2 * d2);
          }
          flow += vo.weight * loud * gate * shape;
        }
        // 轻压：声部叠加通常落在 0.25~0.8，避免长期顶格
        flow = 1 - Math.exp(-flow * 0.95);
        const flutter = 0.5 + 0.5 * Math.sin(t * this.bandRate[i] + this.bandPhase[i] + x * 4.2);

        const bassShape = BASS_SHAPE[i];
        const lowMidShape = LOWMID_SHAPE[i];
        const midShape = MID_SHAPE[i];
        const airShape = AIR_SHAPE[i];

        const flowLevel = flowGain * (0.1 + 0.46 * flow * (0.72 + 0.28 * flutter));
        const phrase = phraseGain * (0.3 * bassShape + 0.16 * midShape + 0.1 * airShape);
        const articul = sylGain * (0.26 * midShape + (0.34 + 0.2 * x) * airShape + 0.07 * lowMidShape);
        const thump = grooveGain * (0.2 * bassShape + 0.05 * lowMidShape);
        const shimmer = grooveGain * 0.045 * airShape;

        let target = 0.036 + flowLevel + phrase + articul + thump + shimmer;
        target = target * (0.66 + 0.34 * sens) + (sens - 1) * 0.07;
        target = clamp(target, 0.022, 1.05);

        // 快起慢落，像真实的电平表；但起音也足够柔和，不会呈现锯齿状的“硬鼓点”
        const attack = target > levels[i] ? 10.5 : 4.4;
        levels[i] += (target - levels[i]) * (1 - Math.exp(-step * attack));
        sum += levels[i];
        if (i < 16) lowSum += levels[i];
        else if (i < 40) midSum += levels[i];
        else highSum += levels[i];
      }

      this.energy = sum / BAND_COUNT;
      this.low = lowSum / 16;
      this.mid = midSum / 24;
      this.high = highSum / 24;
      this.pulse = clamp(0.16 + 0.34 * groove + 0.32 * lineEnv + 0.34 * syl, 0, 1);
    }

    /** 取第 k 个频段（自动按 0..63 映射） */
    levelAt(k) {
      const i = clamp(Math.round(k), 0, BAND_COUNT - 1);
      return this.levels[i];
    }

    /** 在 0..1 上平滑采样频谱（用于丝带 / 山峦），返回 0..1.1 */
    levelAt01(t) {
      const x = clamp(t, 0, 1) * (BAND_COUNT - 1);
      const i = Math.floor(x);
      const frac = x - i;
      const a = this.levels[i];
      const b = this.levels[Math.min(BAND_COUNT - 1, i + 1)];
      return a + (b - a) * frac;
    }
  }

  root.TLRhythm = { RhythmEngine, hashString, mulberry32 };
})(typeof window !== 'undefined' ? window : globalThis);
