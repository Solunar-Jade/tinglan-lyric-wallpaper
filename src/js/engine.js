/**
 * 听澜 · 模拟节奏引擎
 *
 * 洛雪音乐的开放 API 只提供播放状态与歌词（不含音频波形），
 * 因此这里用「歌曲指纹 → 节拍/BPM + 分段能量 + 歌词触发」合成一套
 * 稳定、有呼吸感的频谱，保证同一首歌每次听都有一致的“旋律形状”，
 * 并且低频鼓点、副歌起伏、逐句歌词重音都与播放状态大致同步。
 */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const BAND_COUNT = 64;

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
      this.kick = 0;
      this.snare = 0;
      this.hat = 0;
      this.linePulse = 0;
      this.pulse = 0.4;
      this.bpm = 108;
      this.beatPhase = 0;
      this.beatNumber = 0;
      this.sensitivity = 1;
      this.seed = 1;
      this.trackHash = 0;
      this._setup(108, 1);
    }

    _setup(bpm, seed) {
      this.bpm = bpm;
      this.seed = seed || 1;
      const rnd = mulberry32((seed || 1) ^ 0x9e3779b9);
      this.phaseA = new Float32Array(BAND_COUNT);
      this.phaseB = new Float32Array(BAND_COUNT);
      this.phaseC = new Float32Array(BAND_COUNT);
      this.rateA = new Float32Array(BAND_COUNT);
      this.rateB = new Float32Array(BAND_COUNT);
      this.rateC = new Float32Array(BAND_COUNT);
      for (let i = 0; i < BAND_COUNT; i += 1) {
        this.phaseA[i] = rnd() * TAU;
        this.phaseB[i] = rnd() * TAU;
        this.phaseC[i] = rnd() * TAU;
        this.rateA[i] = 1.1 + rnd() * 3.8;
        this.rateB[i] = 0.5 + rnd() * 1.7;
        this.rateC[i] = 0.28 + rnd() * 0.9;
        this.levels[i] = 0.08 + rnd() * 0.03;
      }
      this.time = 0;
    }

    /**
     * 换歌：用歌名/歌手/时长生成稳定指纹，bpmHint 可覆盖（演示曲目）
     */
    setTrack(name, singer, duration, bpmHint) {
      const h = hashString(`${name || ''}|${singer || ''}|${duration || 0}`) || 1;
      let bpm = Number(bpmHint) || 86 + (h % 37);
      if (!bpmHint && bpm < 78) bpm += 16;
      this.trackHash = h;
      this._setup(bpm, h);
      this.linePulse = 0.55;
      this.drive = Math.max(this.drive, 0.25);
    }

    setSensitivity(v) {
      this.sensitivity = clamp(Number(v) || 1, 0.4, 1.8);
    }

    onLine(strength) {
      const s = strength == null ? 1 : strength;
      this.linePulse = Math.max(this.linePulse, s);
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
      const sens = clamp(o.sensitivity == null ? this.sensitivity : Number(o.sensitivity), 0.4, 1.8);

      this.time += step * (playing ? 1 : 0.24);
      this.drive += ((playing ? 1 : 0.045) - this.drive) * (1 - Math.exp(-step * (playing ? 3.2 : 2.8)));
      this.linePulse *= Math.exp(-step * 2.1);
      if (this.linePulse < 0.002) this.linePulse = 0;

      const beats = progress * (this.bpm / 60);
      const beatIndex = Math.floor(beats);
      const f = beats - beatIndex;
      const drive = this.drive;

      const kick = playing ? Math.pow(1 - f, 3.4) : 0;
      const snare = playing && beatIndex % 2 === 1 ? Math.exp(-f * 6.2) : 0;
      const half = beats * 2;
      const halfIndex = Math.floor(half);
      const hf = half - halfIndex;
      const hat = playing ? Math.exp(-hf * 8.5) * (halfIndex % 2 === 1 ? 0.95 : 0.36) : 0;

      this.kick = kick * Math.min(1, drive * 1.2);
      this.snare = snare * Math.min(1, drive * 1.2);
      this.hat = hat * Math.min(1, drive * 1.2);
      this.beatPhase = f;
      this.beatNumber = beatIndex;

      const section =
        0.72 +
        0.17 * Math.sin((o.progressNorm || 0) * TAU * 1.35 + (this.seed % 97) * 0.11) +
        0.09 * Math.sin((o.progressNorm || 0) * TAU * 3.2 + 1.4);

      let sum = 0;
      const levels = this.levels;
      for (let i = 0; i < BAND_COUNT; i += 1) {
        const x = i / (BAND_COUNT - 1);
        const wave =
          (0.5 + 0.5 * Math.sin(this.time * this.rateA[i] + this.phaseA[i])) *
          (0.56 + 0.44 * (0.5 + 0.5 * Math.sin(this.time * this.rateB[i] + this.phaseB[i])));
        // 缓慢开合，制造“断奏 / 连奏”的频段起落
        const gate = 0.52 + 0.48 * Math.sin(this.time * this.rateC[i] + this.phaseC[i] * 1.6);
        const gateOpen = Math.pow(clamp(gate, 0, 1), 1.25);

        const bassShape = Math.exp(-Math.pow(x / 0.29, 2));
        const midShape = Math.exp(-Math.pow((x - 0.46) / 0.3, 2));
        const trebleShape = Math.pow(x, 1.9);

        let target =
          0.038 +
          drive * section * (0.07 + 0.52 * wave * gateOpen) * (0.56 + 0.44 * (0.3 + 0.7 * wave));

        target += drive * (this.kick * 0.62 * bassShape + 0.085 * bassShape * (0.35 + 0.65 * wave));
        target += drive * ((this.snare * 0.34 + this.linePulse * 0.24) * midShape);
        target += drive * ((this.hat * 0.3 + 0.11 * wave * wave) * trebleShape);

        target = target * (0.68 + 0.32 * sens) + (sens - 1) * 0.085;
        target = clamp(target, 0.024, 1.15);

        // 快起慢落，像真实的电平表
        const attack = target > levels[i] ? 15 : 5.2;
        levels[i] += (target - levels[i]) * (1 - Math.exp(-step * attack));
        sum += levels[i];
      }

      this.energy = sum / BAND_COUNT;
      this.pulse = clamp(0.26 + this.kick * 0.55 + this.linePulse * 0.32, 0, 1);
    }

    /** 取第 k 个频段（自动按 0..63 映射） */
    levelAt(k) {
      const i = clamp(Math.round(k), 0, BAND_COUNT - 1);
      return this.levels[i];
    }

    /** 在 0..1 上平滑采样频谱（用于丝带 / 山峦），返回 0..1.15 */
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
