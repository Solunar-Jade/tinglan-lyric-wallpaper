/* 听澜 · 应用主逻辑 */
(function () {
  'use strict';

  const LRC = window.TLLrc;
  const RHYTHM = window.TLRhythm;
  const DEMO = window.TLDemo;
  const FX = window.TLFx;
  const tl = window.tl;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC_MAP[c]);

  const STYLES = [
    { id: 'starlight', name: '星河流光', hint: '深空星环 · 声纹随吐字呼吸', group: '星与夜' },
    { id: 'mirrorlake', name: '镜湖星河', hint: '银河垂落 · 湖面倒映整片星空', group: '星与夜' },
    { id: 'startrail', name: '星轨长夜', hint: '长曝光星轨 · 极星为轴缓缓旋转', group: '星与夜' },
    { id: 'firefly', name: '萤火之森', hint: '夏夜林间 · 流萤随吐字明灭', group: '星与夜' },
    { id: 'aurora', name: '极光冰原', hint: '极夜帘幕 · 冰原小木屋的暖窗', group: '星与夜' },
    { id: 'sunsetcity', name: '落日城市', hint: '橙粉晚霞 · 楼宇剪影与归家车灯', group: '星与夜' },
    { id: 'cyber', name: '赛博霓虹', hint: '午夜网格 · 全息声波核心', group: '光与声' },
    { id: 'sonar', name: '深海声呐', hint: '深海扫描 · 声呐回波随歌起伏', group: '光与声' },
    { id: 'jelly', name: '荧光水母', hint: '深蓝浮游 · 发光伞盖与长触须', group: '光与声' },
    { id: 'cozy', name: '温馨小屋', hint: '雪夜窗景 · 暖灯与猫', group: '小屋与窗' },
    { id: 'garden', name: '花房午后', hint: '玻璃花房 · 光束微尘、蝴蝶与橘猫', group: '小屋与窗' },
    { id: 'retro', name: '复古客厅', hint: '落日百叶窗 · 黑胶与熔岩灯的暖客厅', group: '小屋与窗' },
    { id: 'study', name: '雨夜书房', hint: '雨夜窗台 · 台灯热茶与睡猫', group: '小屋与窗' },
    { id: 'rainbow', name: '雨后彩虹', hint: '晴空流光 · 彩虹丝绸', group: '晴与墨' },
    { id: 'mist', name: '远山淡影', hint: '水墨远山 · 孤舟、飞鸟与流动雾带', group: '晴与墨' },
    { id: 'ink', name: '墨色极简', hint: '水墨远山 · 朱印落款', group: '晴与墨' },
  ];
  const STYLE_IDS = STYLES.map((s) => s.id);
  const STYLE_NAME = Object.fromEntries(STYLES.map((s) => [s.id, s.name]));

  // 洛雪音乐的 5 种播放方式（图标与顺序对齐洛雪自己的播放方式浮层）
  const PLAY_MODES = [
    {
      id: 'listLoop',
      label: '列表循环',
      hint: '列表播完后回到开头继续播放',
      vbox: 24,
      paths: ['M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z'],
    },
    {
      id: 'random',
      label: '随机播放',
      hint: '从播放列表里随机挑选下一首',
      vbox: 24,
      paths: [
        'M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z',
      ],
    },
    {
      id: 'list',
      label: '顺序播放',
      hint: '按列表顺序一首首往下播',
      vbox: 32,
      paths: [
        'M5.221 12.905h18.571v3.095h-18.571zM5.221 6.714h18.571v3.095h-18.571zM5.221 19.095h12.381v3.095h-12.381zM20.697 19.095v9.286l7.738-4.643z',
      ],
    },
    {
      id: 'singleLoop',
      label: '单曲循环',
      hint: '当前这一首循环播放',
      vbox: 24,
      paths: ['M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4zm-4-2V9h-1l-2 1v1h1.5v4H13z'],
    },
    {
      id: 'none',
      label: '播完即停',
      hint: '当前歌曲播完就停，不再自动切歌',
      vbox: 32,
      paths: [
        'M26.75 6.683v17.738h-3.762v-9.496c0-1.433 0-2.15 0-2.508s-0.179-0.537-0.538-0.717c-0.179-0.179-0.896-0.179-1.792-0.179h-0.358v-1.971c1.792-0.537 3.225-1.433 4.121-2.867h2.329z',
        'M5.25 26.75l15.229-10.75-15.229-10.75z',
      ],
    },
  ];
  const PLAY_MODE_IDS = PLAY_MODES.map((m) => m.id);
  const PLAY_MODE_MAP = Object.fromEntries(PLAY_MODES.map((m) => [m.id, m]));

  function playModeIcon(mode) {
    const m = PLAY_MODE_MAP[mode] || PLAY_MODES[0];
    const paths = m.paths.map((d) => `<path d="${d}"/>`).join('');
    return `<svg class="ico mode-svg" viewBox="0 0 ${m.vbox} ${m.vbox}" aria-hidden="true">${paths}</svg>`;
  }

  // 按视觉宽度（汉字=1）给每个样式预留的字号收缩上限
  const LYRIC_CFG = {
    starlight: { activeCap: 21, neighborCap: 36, transCap: 46 },
    mirrorlake: { activeCap: 20.5, neighborCap: 35, transCap: 44 },
    startrail: { activeCap: 15.4, neighborCap: 30.5, transCap: 36 },
    firefly: { activeCap: 15.6, neighborCap: 31, transCap: 37 },
    aurora: { activeCap: 15.4, neighborCap: 30.5, transCap: 36 },
    sunsetcity: { activeCap: 15.4, neighborCap: 30.5, transCap: 36 },
    cyber: { activeCap: 15, neighborCap: 31, transCap: 33 },
    sonar: { activeCap: 15, neighborCap: 30, transCap: 35 },
    jelly: { activeCap: 15.8, neighborCap: 31, transCap: 37 },
    cozy: { activeCap: 15.8, neighborCap: 31, transCap: 38 },
    garden: { activeCap: 15.4, neighborCap: 30.5, transCap: 36 },
    retro: { activeCap: 15.4, neighborCap: 30.5, transCap: 36 },
    study: { activeCap: 15.4, neighborCap: 30.5, transCap: 36 },
    rainbow: { activeCap: 20.5, neighborCap: 37, transCap: 44 },
    mist: { activeCap: 15.8, neighborCap: 31, transCap: 38 },
    ink: { activeCap: 15.2, neighborCap: 29, transCap: 34 },
  };

  const LYRIC_RETRY_DELAYS = [0, 380, 850, 1600];

  const dom = {
    app: null,
    scenes: null,
    onboarding: null,
    toast: null,
    styleList: null,
    sceneEls: {},
    lyricWins: {},
    progressCache: {},
  };

  const state = {
    style: 'starlight',
    source: 'demo', // demo | live
    demoChosen: false,
    mode: 'boot', // boot | preview | demo | live
    capture: false,
    lyricTest: false,
    playModeTest: false,
    forceDemo: false,
    onboardingOpen: false,
    onboardingBusy: false,
    onboardingFailed: false,
    panel: null,
    clickThrough: false,
    desktopLyric: { supported: true, found: false, visible: false },
    desktopLyricBusy: false,
    playMode: { supported: true, found: false, configOk: false, mode: '' },
    playModeBusy: false,
    visible: true,
    liveConnected: false,
    status: 'stoped',
    name: '',
    singer: '',
    albumName: '',
    duration: 0,
    rate: 1,
    clockBase: 0,
    clockAt: performance.now(),
    clockPlaying: false,
    clockRate: 1,
    progress: 0,
    lines: [],
    lyricState: 'empty', // loading | ready | empty
    activeIndex: -2,
    lyricLineText: '',
    loadedKey: '',
    demoIndex: 0,
    showTranslation: true,
    sensitivity: 1,
    apiPort: 23330,
    autoLaunch: false,
    keepAwake: true,
    shortcuts: {},
    captureFrozen: false,
    captureProgress: 0,
    lyricToken: 0,
    hydrateSeq: 0,
    hydrateTimer: null,
    retryTimer: null,
    ready: false,
  };

  let fx = null;
  let engine = null;
  let chromeTimer = 0;
  let toastTimer = 0;
  let activityAt = 0;
  let lastFrameTs = 0;
  let portSaveTimer = 0;

  /* ====================================================================== */
  /* DOM 缓存                                                               */
  /* ====================================================================== */

  function cacheDom() {
    dom.app = $('#app');
    dom.scenes = $('#scenes');
    dom.onboarding = $('#onboarding');
    dom.toast = $('#toast');
    dom.styleList = $('#styleList');
    dom.styleLabel = $('#styleLabel');
    dom.btnStyle = $('#btnStyle');
    dom.btnLock = $('#btnLock');
    dom.btnDesktopLyric = $('#btnDesktopLyric');
    dom.btnPlayMode = $('#btnPlayMode');
    dom.btnPlayModeIcon = $('#btnPlayModeIcon');
    dom.btnSettings = $('#btnSettings');
    dom.btnHide = $('#btnHide');
    dom.stylePopover = $('#stylePopover');
    dom.playModePopover = $('#playModePopover');
    dom.playModeList = $('#playModeList');
    dom.playModeStatus = $('#playModeStatus');
    dom.settingsPopover = $('#settingsPopover');
    dom.statusPill = $('#statusPill');
    dom.statusText = $('#statusText');
    dom.lockBadge = $('#lockBadge');

    dom.onboardStatus = $('#onboardStatus');
    dom.onboardStatusText = $('#onboardStatusText');
    dom.onboardHint = $('#onboardHint');
    dom.btnRetry = $('#btnRetry');
    dom.btnRetryLabel = $('#btnRetryLabel');
    dom.btnDemo = $('#btnDemo');

    dom.portInput = $('#portInput');
    dom.btnPortApply = $('#btnPortApply');
    dom.portError = $('#portError');
    dom.sensRange = $('#sensRange');
    dom.sensValue = $('#sensValue');
    dom.swTranslation = $('#swTranslation');
    dom.swAutoLaunch = $('#swAutoLaunch');
    dom.swKeepAwake = $('#swKeepAwake');
    dom.swDesktopLyric = $('#swDesktopLyric');
    dom.desktopLyricStatus = $('#desktopLyricStatus');
    dom.shortcutList = $('#shortcutList');
    dom.btnQuit = $('#btnQuit');
    dom.settingLxStatus = $('#settingLxStatus');

    for (const style of STYLE_IDS) {
      const scene = $(`.scene[data-scene="${style}"]`);
      dom.sceneEls[style] = scene;
      dom.lyricWins[style] = $('.lyric-window', scene);
      dom.progressCache[style] = {
        scene,
        elapsed: $('[data-bind="elapsed"]', scene),
        duration: $('[data-bind="duration"]', scene),
        lastP: '',
        lastE: '',
        lastD: '',
      };
    }
  }

  /* ====================================================================== */
  /* 通用工具                                                               */
  /* ====================================================================== */

  function trackKey() {
    return state.source === 'live' ? `live|${state.name}|${state.singer}` : `demo|${state.demoIndex}`;
  }

  function getProgress(nowMs) {
    if (state.captureFrozen) {
      const dur = state.duration > 0 ? state.duration : Infinity;
      return clamp(state.captureProgress, 0, dur);
    }
    const now = nowMs == null ? performance.now() : nowMs;
    let p = state.clockBase;
    if (state.clockPlaying) p += ((now - state.clockAt) / 1000) * (state.clockRate || 1);
    const max = state.duration > 0 ? state.duration : Infinity;
    return clamp(p, 0, max);
  }

  function fitFor(text, cap, floor) {
    if (!text) return 1;
    const len = LRC.visualLength(text);
    if (len <= cap) return 1;
    return clamp(cap / len, floor, 1);
  }

  /* ====================================================================== */
  /* 样式切换                                                               */
  /* ====================================================================== */

  function setStyleVisual(style) {
    if (!STYLE_IDS.includes(style)) style = 'starlight';
    state.style = style;
    dom.app.dataset.style = style;
    for (const id of STYLE_IDS) {
      const el = dom.sceneEls[id];
      if (!el) continue;
      const on = id === style;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-hidden', on ? 'false' : 'true');
    }
    if (dom.styleLabel) dom.styleLabel.textContent = STYLE_NAME[style];
    if (dom.styleList) {
      $$('.style-item', dom.styleList).forEach((btn) => {
        const current = btn.dataset.styleId === style;
        btn.classList.toggle('is-current', current);
        btn.setAttribute('aria-checked', current ? 'true' : 'false');
      });
    }
  }

  function buildStyleList() {
    const itemOf = (s) =>
      `<button class="style-item" type="button" role="menuitemradio" aria-checked="false" data-style-id="${s.id}">` +
      `<span class="swatch swatch-${s.id}" aria-hidden="true"></span>` +
      `<span class="sw-item-text"><b>${esc(s.name)}</b><small>${esc(s.hint)}</small></span>` +
      `<svg viewBox="0 0 24 24" class="ico sw-check" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 6.8"/></svg>` +
      `</button>`;
    let html = '';
    let group = '';
    for (const s of STYLES) {
      if (s.group && s.group !== group) {
        group = s.group;
        html += `<div class="style-group" role="presentation">${esc(group)}</div>`;
      }
      html += itemOf(s);
    }
    dom.styleList.innerHTML = html;
    $$('.style-item', dom.styleList).forEach((btn) => {
      btn.addEventListener('click', () => applyStyle(btn.dataset.styleId, { persist: true }));
    });
  }

  function applyStyle(style, opts) {
    const options = opts || {};
    if (!STYLE_IDS.includes(style)) return;
    if (style === state.style) {
      closePanels();
      return;
    }
    closePanels();
    setStyleVisual(style);
    if (state.source === 'demo') {
      enterDemoForStyle(style, { startAt: state.captureFrozen ? state.captureProgress : null });
    } else {
      // 直播模式只换皮：同步重建所有场景的歌词，再刷新当前样式
      state.activeIndex = LRC.findActiveLine(state.lines, getProgress() + 0.1);
      renderLyrics(false);
      updateAllProgress(state.progress, state.duration);
      updateKaraoke(true);
    }
    if (options.persist) {
      tl.setConfig({ style }).catch(() => {});
    }
    resetChromeIdle(4200);
    if (!state.capture && state.source === 'live') {
      showToast(`已切换为「${STYLE_NAME[style]}」`, 1500);
    }
  }

  function cycleStyle(direction) {
    const idx = STYLE_IDS.indexOf(state.style);
    const next = STYLE_IDS[(idx + (direction || 1) + STYLE_IDS.length) % STYLE_IDS.length];
    applyStyle(next, { persist: true });
  }

  /* ====================================================================== */
  /* 元信息、播放状态与进度 UI                                              */
  /* ====================================================================== */

  function displayTitle() {
    return state.name || '听澜';
  }

  function displayArtist() {
    if (state.name) {
      if (state.singer) return state.singer;
      return state.source === 'demo' ? '演示模式' : '洛雪音乐';
    }
    if (state.source === 'demo') return state.demoChosen || state.forceDemo ? '演示模式' : '正在寻找洛雪音乐';
    return state.liveConnected ? '在洛雪音乐里播放一首歌' : '等待洛雪音乐';
  }

  function updateMetaUI() {
    const title = displayTitle();
    const artist = displayArtist();
    const album = state.albumName || '';
    $$('[data-bind="title"]').forEach((el) => { el.textContent = title; });
    $$('.scene-cyber .track-title').forEach((el) => { el.dataset.text = title; });
    $$('[data-bind="artist"]').forEach((el) => { el.textContent = artist; });
    $$('[data-bind="album"]').forEach((el) => { el.textContent = album; });
    $$('[data-bind="album-sep"]').forEach((el) => { el.classList.toggle('is-empty', !album || !artist); });

    // 墨色极简的竖排歌名：字多时缩小
    const tFit = clamp(8.4 / Math.max(LRC.visualLength(title), 1), 0.5, 1);
    dom.app.style.setProperty('--ink-title-fit', tFit.toFixed(3));

    tl.setTrayTip(`听澜 · ${title}${artist ? ' — ' + artist : ''}`);
  }

  function updatePlayUI() {
    dom.app.dataset.playing = state.clockPlaying ? 'true' : 'false';
  }

  function updateProgressUI(p, duration, all) {
    const apply = (style) => {
      const pc = dom.progressCache[style];
      if (!pc) return;
      const dur = Math.max(0, Number(duration) || 0);
      const ratio = dur > 0 ? clamp(p / dur, 0, 1) : 0;
      const pKey = ratio.toFixed(4);
      if (pc.lastP !== pKey) {
        pc.scene.style.setProperty('--p', pKey);
        pc.lastP = pKey;
      }
      const e = LRC.formatTime(p);
      if (pc.lastE !== e) {
        pc.elapsed.textContent = e;
        pc.lastE = e;
      }
      const d = LRC.formatTime(dur);
      if (pc.lastD !== d) {
        pc.duration.textContent = d;
        pc.lastD = d;
      }
    };
    if (all) STYLE_IDS.forEach(apply);
    else apply(state.style);
  }

  function updateAllProgress(p, duration) {
    updateProgressUI(p, duration, true);
  }

  /* ====================================================================== */
  /* 歌词渲染                                                               */
  /* ====================================================================== */

  function slotLine(j) {
    if (j < 0 || j >= state.lines.length) return null;
    const l = state.lines[j];
    return { text: l.text || '' };
  }

  function getLyricView(idx) {
    const lines = state.lines;

    if (!lines.length) {
      if (state.source === 'demo') {
        return {
          active: { text: '♪ 前奏' },
          trans: state.name ? `${state.name}${state.singer ? ' · ' + state.singer : ''}` : '',
          m2: null, m1: null, p1: null, p2: null,
        };
      }
      if (state.lyricState === 'loading') {
        return {
          active: { text: state.lyricLineText || '歌词加载中…' },
          trans: '正在从洛雪音乐读取歌词',
          m2: null, m1: null, p1: null, p2: null,
        };
      }
      const stopped = state.status === 'stoped' || state.status === 'error';
      if (stopped && state.name) {
        return {
          active: { text: '♪ 间奏' },
          trans: `${state.name} · ${state.singer || '洛雪音乐'}`,
          m2: null, m1: null, p1: null, p2: null,
        };
      }
      if (state.name) {
        return {
          active: { text: '纯音乐 · 请闭上眼听' },
          trans: state.showTranslation ? (state.singer || '听澜为旋律留了一片空白') : '',
          m2: null, m1: null, p1: null, p2: null,
        };
      }
      return {
        active: { text: state.liveConnected ? '在洛雪音乐里播放一首歌吧' : '等待洛雪音乐' },
        trans: state.liveConnected ? '歌词与旋律会自动铺满整个屏幕' : '打开洛雪音乐「设置 → 开放 API」即可连接',
        m2: null, m1: null, p1: null, p2: null,
      };
    }

    let active;
    let trans = '';
    if (idx >= 0 && idx < lines.length) {
      const line = lines[idx];
      active = { text: line.text, segments: line.segments && line.segments.length ? line.segments : null };
      trans = state.showTranslation ? line.trans || '' : '';
    } else {
      // 第一句歌词之前的前奏
      active = { text: '♪ 前奏', segments: null };
      trans = state.name ? `${state.name}${state.singer ? ' · ' + state.singer : ''}` : '';
      if (!state.showTranslation) trans = '';
    }

    return {
      active,
      trans,
      m2: idx >= 0 ? slotLine(idx - 2) : null,
      m1: idx >= 0 ? slotLine(idx - 1) : null,
      p1: slotLine(idx + 1),
      p2: slotLine(idx + 2),
    };
  }

  function setNeighbor(el, text, cap) {
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-empty', !text);
    el.style.setProperty('--fit', text ? fitFor(text, cap, 0.34).toFixed(3) : '1');
  }

  function renderLyrics(animate) {
    dom.app.dataset.source = state.source;
    dom.app.dataset.lyric = state.lyricState || 'empty';
    const idx = state.activeIndex;
    const view = getLyricView(idx);

    for (const style of STYLE_IDS) {
      const win = dom.lyricWins[style];
      if (!win) continue;
      const cfg = LYRIC_CFG[style] || LYRIC_CFG.starlight;
      const activeSlot = $('.slot-0', win);
      const transEl = $('.lyric-trans', win);

      setNeighbor($('.slot-m2', win), view.m2 ? view.m2.text : '', cfg.neighborCap);
      setNeighbor($('.slot-m1', win), view.m1 ? view.m1.text : '', cfg.neighborCap);
      setNeighbor($('.slot-p1', win), view.p1 ? view.p1.text : '', cfg.neighborCap);
      setNeighbor($('.slot-p2', win), view.p2 ? view.p2.text : '', cfg.neighborCap);

      const activeText = (view.active && view.active.text) || '';
      const segments = view.active && view.active.segments;
      if (segments && segments.length) {
        const last = Math.max(1, segments.length - 1);
        let html = '';
        for (let i = 0; i < segments.length; i += 1) {
          const seg = segments[i];
          html += `<span class="k-char" style="--hue:${(i / last).toFixed(3)}">${esc(seg.text)}</span>`;
        }
        activeSlot.innerHTML = html;
        activeSlot.__spans = $$('.k-char', activeSlot);
        activeSlot.classList.remove('is-empty');
      } else {
        activeSlot.textContent = activeText;
        activeSlot.__spans = null;
        activeSlot.classList.toggle('is-empty', !activeText);
      }
      activeSlot.style.setProperty('--fit', activeText ? fitFor(activeText, cfg.activeCap, 0.36).toFixed(3) : '1');
      activeSlot.__on = -1;
      activeSlot.__sing = -2;

      transEl.textContent = view.trans || '';
      transEl.classList.toggle('is-empty', !view.trans);
      transEl.style.setProperty('--trans-fit', view.trans ? fitFor(view.trans, cfg.transCap, 0.55).toFixed(3) : '1');
      win.classList.toggle('no-trans', !view.trans);

      if (animate && activeText) {
        activeSlot.classList.remove('is-fresh');
        // 触发重排以重启动画
        void activeSlot.offsetWidth;
        activeSlot.classList.add('is-fresh');
        if (activeSlot.__freshTimer) clearTimeout(activeSlot.__freshTimer);
        activeSlot.__freshTimer = setTimeout(() => activeSlot.classList.remove('is-fresh'), 640);
      } else {
        activeSlot.classList.remove('is-fresh');
      }
    }
  }

  function karaokeInfo() {
    const line = state.lines[state.activeIndex];
    if (!line || !line.segments || !line.segments.length) return null;
    const local = state.progress - line.time;
    let on = 0;
    let sing = -1;
    const segs = line.segments;
    for (let i = 0; i < segs.length; i += 1) {
      const s = segs[i];
      if (local >= s.start - 0.015) on = i + 1;
      if (local >= s.start && local < s.end) sing = i;
    }
    return { on, sing };
  }

  function updateKaraoke(force) {
    const win = dom.lyricWins[state.style];
    if (!win) return;
    const slot = $('.slot-0', win);
    if (!slot || !slot.__spans || !slot.__spans.length) return;
    const info = karaokeInfo();
    if (!info) return;
    if (!force && slot.__on === info.on && slot.__sing === info.sing) return;
    const prevSing = slot.__sing;
    slot.__on = info.on;
    slot.__sing = info.sing;
    const spans = slot.__spans;
    for (let i = 0; i < spans.length; i += 1) {
      const c = spans[i];
      c.classList.toggle('on', i < info.on);
      c.classList.toggle('is-singing', i === info.sing);
    }
    // 逐字歌词（洛雪 lxlyric）里每个字真正开唱时，给节奏引擎一个真实的“吐字”脉冲；
    // 普通 LRC 的逐字时间是均分出来的假时间，不触发，避免又变成机械的打点。
    if (!force && engine && info.sing >= 0 && info.sing !== prevSing && prevSing !== -2) {
      const line = state.lines[state.activeIndex];
      const seg = line && line.wordLevel && line.segments ? line.segments[info.sing] : null;
      if (seg) {
        const txt = String(seg.text == null ? '' : seg.text);
        // 标点与空白不发声
        if (/[^\s，。！？、；：,.!?;:…—\-'"“”‘’()（）《》〈〉【】\[\]]/.test(txt)) {
          const dur = Number(seg.dur) || 0.2;
          engine.onSyllable(clamp(0.58 + 0.34 * Math.min(1.2, dur / 0.42), 0.45, 0.98));
        }
      }
    }
  }

  /* ====================================================================== */
  /* 演示模式                                                               */
  /* ====================================================================== */

  function demoCaptureAt(style) {
    const idx = DEMO.indexForStyle(style);
    const t = DEMO.tracks[idx] || DEMO.tracks[0];
    return t.captureAt;
  }

  function enterDemoForStyle(style, opts) {
    const options = opts || {};
    const idx = DEMO.indexForStyle(style);
    let startAt = options.startAt;
    if (startAt == null) {
      const t = DEMO.tracks[idx] || DEMO.tracks[0];
      startAt = state.captureFrozen ? t.captureAt : t.startAt;
    }
    enterDemoTrack(idx, { startAt });
  }

  function enterDemoTrack(index, opts) {
    const options = opts || {};
    const t = DEMO.tracks[((index % DEMO.tracks.length) + DEMO.tracks.length) % DEMO.tracks.length];
    if (!t) return;
    const now = performance.now();

    // 取消任何进行中的真实歌词请求
    state.lyricToken += 1;
    clearTimeout(state.retryTimer);
    state.retryTimer = null;

    state.source = 'demo';
    state.demoIndex = DEMO.tracks.indexOf(t);
    state.name = t.title;
    state.singer = t.artist;
    state.albumName = t.album;
    state.duration = t.duration;
    state.rate = 1;
    state.clockRate = 1;
    state.clockBase = options.startAt == null ? t.startAt : clamp(Number(options.startAt) || 0, 0, t.duration);
    state.captureProgress = state.clockBase;
    state.clockAt = now;
    state.clockPlaying = true;
    state.status = 'playing';
    state.lyricLineText = '';
    state.loadedKey = `demo|${state.demoIndex}`;

    const parsed = LRC.buildLyrics({ lyric: t.lyric, tlyric: t.tlyric }, { duration: t.duration });
    state.lines = parsed.lines;
    state.lyricState = 'ready';
    state.progress = state.clockBase;
    state.activeIndex = LRC.findActiveLine(state.lines, state.clockBase + 0.1);

    engine.setTrack(t.title, t.artist, t.duration, t.bpm);
    engine.onLine(0.7);

    updateMetaUI();
    updatePlayUI();
    updateStatusPill();
    renderLyrics(false);
    updateAllProgress(state.progress, state.duration);
    updateKaraoke(true);
    resetChromeIdle();
  }

  function advanceDemoAuto() {
    const next = (state.demoIndex + 1) % DEMO.tracks.length;
    enterDemoTrack(next, { startAt: 0 });
  }

  function demoControl(action, value) {
    if (action === 'toggle') {
      if (state.captureFrozen) return;
      const now = performance.now();
      const cur = getProgress(now);
      state.clockBase = cur;
      state.clockAt = now;
      state.clockPlaying = !state.clockPlaying;
      state.status = state.clockPlaying ? 'playing' : 'paused';
      updatePlayUI();
      resetChromeIdle();
      return;
    }
    if (action === 'next') {
      enterDemoTrack((state.demoIndex + 1) % DEMO.tracks.length, {});
      return;
    }
    if (action === 'prev') {
      enterDemoTrack((state.demoIndex - 1 + DEMO.tracks.length) % DEMO.tracks.length, {});
      return;
    }
    if (action === 'seek') {
      const total = state.duration || 0;
      const sec = clamp(Number(value) || 0, 0, total);
      if (state.captureFrozen) {
        state.captureProgress = sec;
        state.progress = sec;
        state.activeIndex = LRC.findActiveLine(state.lines, sec + 0.1);
        renderLyrics(false);
        updateAllProgress(sec, state.duration);
        return;
      }
      const now = performance.now();
      const wasPlaying = state.status !== 'paused';
      state.clockBase = sec;
      state.clockAt = now;
      state.clockPlaying = wasPlaying;
      state.progress = sec;
      state.activeIndex = LRC.findActiveLine(state.lines, sec + 0.1);
      renderLyrics(true);
      updateAllProgress(sec, state.duration);
      updatePlayUI();
      resetChromeIdle();
    }
  }

  /* ====================================================================== */
  /* 直播模式（洛雪音乐开放 API）                                            */
  /* ====================================================================== */

  function applyLiveData(raw, opts) {
    if (!raw || typeof raw !== 'object') return;
    const options = opts || {};
    const now = performance.now();
    const prevKey = state.loadedKey;
    const prevPlaying = state.clockPlaying;
    const curBefore = getProgress(now);

    if ('name' in raw) state.name = String(raw.name == null ? '' : raw.name);
    if ('singer' in raw) state.singer = String(raw.singer == null ? '' : raw.singer);
    if ('albumName' in raw) state.albumName = String(raw.albumName == null ? '' : raw.albumName);
    if ('duration' in raw) {
      const d = Number(raw.duration);
      if (Number.isFinite(d) && d > 0) state.duration = d;
    }
    if ('playbackRate' in raw) {
      const r = Number(raw.playbackRate);
      if (Number.isFinite(r) && r > 0) state.rate = clamp(r, 0.25, 4);
    }
    if ('status' in raw) {
      state.status = ['playing', 'paused', 'stoped', 'error'].includes(raw.status) ? raw.status : 'paused';
    }
    if ('lyricLineText' in raw) state.lyricLineText = String(raw.lyricLineText == null ? '' : raw.lyricLineText);

    const newKey = `live|${state.name}|${state.singer}`;
    const trackChanged = !!options.forceTrack || newKey !== prevKey;

    state.clockRate = state.rate;
    state.clockPlaying = state.liveConnected && state.status === 'playing';

    let p = null;
    if ('progress' in raw) {
      const parsed = Number(raw.progress);
      if (Number.isFinite(parsed)) p = parsed;
    }
    if (p != null) {
      // 同曲目下，服务端进度略滞后于本地外推时保留本地进度，避免进度条轻微回跳
      if (!trackChanged && prevPlaying && state.clockPlaying && curBefore > p && curBefore - p < 0.8) {
        p = curBefore;
      }
      state.clockBase = p;
    } else if (trackChanged) {
      state.clockBase = 0;
    }
    const maxDur = state.duration > 0 ? state.duration : Infinity;
    state.clockBase = clamp(state.clockBase, 0, maxDur);
    state.clockAt = now;

    if (trackChanged) {
      state.loadedKey = newKey;
      state.activeIndex = -1;
      state.lyricToken += 1;
      clearTimeout(state.retryTimer);
      state.retryTimer = null;
      state.lines = [];
      engine.setTrack(state.name, state.singer, state.duration, null);
      engine.onLine(0.55);
      if (state.name) {
        state.lyricState = 'loading';
        loadLyricsForLiveTrack();
      } else {
        state.lyricState = 'empty';
      }
      renderLyrics(false);
    }

    state.progress = getProgress(now);
    updateMetaUI();
    updatePlayUI();
    updateStatusPill();
    updateAllProgress(state.progress, state.duration);
  }

  async function enterLiveFromSnapshot(snap, opts) {
    const options = opts || {};
    if (!snap || !snap.connected) return false;
    state.source = 'live';
    state.mode = 'live';
    state.demoChosen = false;
    state.onboardingOpen = false;
    state.onboardingBusy = false;
    state.onboardingFailed = false;
    dom.onboarding.hidden = true;
    dom.app.classList.remove('is-onboarding');
    state.liveConnected = true;
    state.loadedKey = '';
    state.clockBase = 0;
    state.clockAt = performance.now();
    state.clockPlaying = false;

    applyLiveData(snap.data || {}, { forceTrack: true });

    closePanels();
    updateStatusPill();
    resetChromeIdle(4200);

    // 首帧快照可能略早于第一轮 SSE 字段，稍后补一次全量状态
    clearTimeout(state.retryTimer);
    state.retryTimer = setTimeout(() => {
      if (state.source === 'live' && state.liveConnected) hydrateLiveTrack({ quiet: true });
    }, 180);

    if (options.toast) showToast('已连接洛雪音乐 · 歌词与旋律已就绪', 2800);
    return true;
  }

  function scheduleHydrate(delay) {
    if (state.source !== 'live') return;
    clearTimeout(state.hydrateTimer);
    state.hydrateTimer = setTimeout(() => {
      state.hydrateTimer = null;
      hydrateLiveTrack({ quiet: true });
    }, delay == null ? 110 : delay);
  }

  async function hydrateLiveTrack(opts) {
    const options = opts || {};
    if (state.source !== 'live') return;
    const seq = (state.hydrateSeq += 1);
    let res = null;
    try {
      res = await tl.request(
        '/status?filter=status,name,singer,albumName,duration,progress,playbackRate,lyricLineText',
      );
    } catch (_) {
      res = null;
    }
    if (seq !== state.hydrateSeq || state.source !== 'live') return;
    if (res && res.ok && res.data && typeof res.data === 'object') {
      applyLiveData(res.data, { forceTrack: false });
      return;
    }
    if (!options.quiet && state.liveConnected) {
      // 一般由 lx:status 驱动重连，这里只做一次延迟兜底
      clearTimeout(state.retryTimer);
      state.retryTimer = setTimeout(() => {
        if (state.source === 'live' && state.liveConnected) hydrateLiveTrack({ quiet: true });
      }, 700);
    }
  }

  async function fetchLyricsOnce() {
    try {
      const res = await tl.request('/lyric-all');
      if (!res || !res.ok || !res.data || typeof res.data !== 'object') return null;
      const payload = res.data;
      if (!payload.lyric && !payload.lxlyric) return null;
      const parsed = LRC.buildLyrics(
        {
          lyric: payload.lyric || '',
          lxlyric: payload.lxlyric || '',
          tlyric: payload.tlyric || '',
          rlyric: payload.rlyric || '',
        },
        { duration: state.duration },
      );
      return parsed.lines && parsed.lines.length ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function linesLookDifferent(a, b) {
    if (!a.length || !b.length) return true;
    if (a.length !== b.length) return true;
    return a[0].text !== b[0].text || Math.abs(a[0].time - b[0].time) > 0.4;
  }

  async function loadLyricsForLiveTrack() {
    const token = (state.lyricToken += 1);
    let loaded = null;
    for (let attempt = 0; attempt < LYRIC_RETRY_DELAYS.length; attempt += 1) {
      const delay = LYRIC_RETRY_DELAYS[attempt];
      if (delay) await sleep(delay);
      if (token !== state.lyricToken || state.source !== 'live') return;
      const parsed = await fetchLyricsOnce();
      if (token !== state.lyricToken || state.source !== 'live') return;
      if (parsed) {
        loaded = parsed;
        break;
      }
    }
    if (token !== state.lyricToken || state.source !== 'live') return;

    if (loaded) {
      state.lines = loaded.lines;
      state.lyricState = 'ready';
      state.progress = getProgress();
      state.activeIndex = LRC.findActiveLine(state.lines, state.progress + 0.1);
      renderLyrics(false);
      updateKaraoke(true);
      // 歌曲刚切换时洛雪可能还在写入歌词，稍后再核对一次，避免显示上一首的缓存
      scheduleLyricVerify(token);
    } else {
      state.lines = [];
      state.lyricState = 'empty';
      state.activeIndex = -1;
      renderLyrics(false);
    }
  }

  function scheduleLyricVerify(token) {
    setTimeout(async () => {
      if (token !== state.lyricToken || state.source !== 'live' || state.lyricState !== 'ready') return;
      const fresh = await fetchLyricsOnce();
      if (!fresh || token !== state.lyricToken || state.source !== 'live') return;
      if (linesLookDifferent(fresh.lines, state.lines)) {
        state.lines = fresh.lines;
        state.lyricState = 'ready';
        state.progress = getProgress();
        const idx = LRC.findActiveLine(state.lines, state.progress + 0.1);
        state.activeIndex = idx;
        renderLyrics(false);
        updateKaraoke(true);
      }
    }, 1800);
  }

  /* ====================================================================== */
  /* 事件：洛雪状态 / 控制 / 点击穿透                                       */
  /* ====================================================================== */

  function handleLiveStatusEvent(rawStatus) {
    const status = ['playing', 'paused', 'stoped', 'error'].includes(rawStatus) ? rawStatus : 'paused';
    const now = performance.now();
    const cur = getProgress(now);
    state.status = status;
    state.clockBase = cur;
    state.clockAt = now;
    state.clockPlaying = state.liveConnected && status === 'playing';
    state.progress = cur;
    updatePlayUI();
    updateProgressUI(cur, state.duration, false);
  }

  function handleLxEvent(ev) {
    if (!ev || !ev.event) return;
    if (state.capture || state.source !== 'live') return;
    const { event, data } = ev;

    switch (event) {
      case 'status':
        handleLiveStatusEvent(data);
        break;
      case 'progress': {
        const p = Number(data);
        if (Number.isFinite(p)) {
          state.clockBase = clamp(p, 0, state.duration > 0 ? state.duration : Infinity);
          state.clockAt = performance.now();
        }
        break;
      }
      case 'duration': {
        const d = Number(data);
        if (Number.isFinite(d) && d > 0) {
          const now = performance.now();
          const cur = getProgress(now);
          const wasPlaying = state.clockPlaying;
          state.duration = d;
          state.clockBase = clamp(cur, 0, d);
          state.clockAt = now;
          state.clockPlaying = wasPlaying;
          updateAllProgress(state.clockBase, d);
        }
        break;
      }
      case 'playbackRate': {
        const r = Number(data);
        if (Number.isFinite(r) && r > 0) {
          const now = performance.now();
          const cur = getProgress(now);
          state.rate = clamp(r, 0.25, 4);
          state.clockRate = state.rate;
          state.clockBase = cur;
          state.clockAt = now;
        }
        break;
      }
      case 'lyricLineText': {
        const text = String(data == null ? '' : data);
        if (text !== state.lyricLineText) {
          state.lyricLineText = text;
          if (state.lines.length === 0 && state.lyricState === 'loading') renderLyrics(false);
        }
        break;
      }
      case 'name':
      case 'singer':
      case 'albumName': {
        // 元信息变化意味着切歌：作废旧歌词请求，稍后用 /status 一次取全字段
        const nextValue = String(data == null ? '' : data);
        if (nextValue !== state[event]) {
          if (event !== 'albumName') state.lyricToken += 1;
          scheduleHydrate(event === 'albumName' ? 100 : 80);
        }
        break;
      }
      default:
        break;
    }
  }

  async function handleLxStatus(st) {
    if (!st || state.capture) return;
    const wasConnected = state.liveConnected;
    state.liveConnected = !!st.connected;
    if (st.port) state.apiPort = Number(st.port) || state.apiPort;
    updateStatusPill();
    updateOnboardingUI();

    if (state.source === 'live') {
      if (state.liveConnected) {
        hydrateLiveTrack({ quiet: true });
      } else if (!wasConnected || state.clockPlaying) {
        // 断线期间冻结进度，保留最后的画面与歌词
        const now = performance.now();
        const cur = getProgress(now);
        state.clockBase = cur;
        state.clockAt = now;
        state.clockPlaying = false;
        updatePlayUI();
      }
      return;
    }

    // 当前是演示/预览：没有手动选择演示时，检测到洛雪就自动接入
    if (state.liveConnected && !state.demoChosen && !state.capture) {
      const snap = await tl.getSnapshot().catch(() => null);
      if (snap && snap.connected) {
        enterLiveFromSnapshot(snap, { toast: true });
      }
    }
  }

  async function doControl(action, value) {
    if (state.capture) return;
    if (state.source === 'demo') {
      demoControl(action, value);
      return;
    }
    if (!state.liveConnected) {
      showToast('还没有连上洛雪音乐 · 请确认「开放 API」已开启', 2600);
      return;
    }
    const now = performance.now();

    if (action === 'toggle') {
      const wasPlaying = state.status === 'playing';
      const cur = getProgress(now);
      state.clockBase = cur;
      state.clockAt = now;
      state.status = wasPlaying ? 'paused' : 'playing';
      state.clockPlaying = !wasPlaying;
      updatePlayUI();
      updateProgressUI(cur, state.duration, false);
      resetChromeIdle();
      const res = await tl.control(wasPlaying ? 'pause' : 'play').catch(() => null);
      if (!res || !res.ok) {
        // 回滚乐观更新，等下一次同步纠正
        state.status = wasPlaying ? 'playing' : 'paused';
        state.clockBase = getProgress(performance.now());
        state.clockAt = performance.now();
        state.clockPlaying = wasPlaying;
        updatePlayUI();
        showToast('操作没有送达洛雪音乐 · 正在重新同步', 2400);
        scheduleHydrate(160);
      } else {
        scheduleHydrate(180);
      }
      return;
    }

    if (action === 'next' || action === 'prev') {
      resetChromeIdle();
      const res = await tl.control(action).catch(() => null);
      if (!res || !res.ok) {
        showToast('切歌指令没有送达洛雪音乐', 2200);
      } else {
        scheduleHydrate(240);
      }
      return;
    }

    if (action === 'seek') {
      const total = state.duration || 0;
      const sec = clamp(Number(value) || 0, 0, total);
      state.clockBase = sec;
      state.clockAt = now;
      state.clockRate = state.rate;
      state.clockPlaying = state.liveConnected && state.status === 'playing';
      state.progress = sec;
      updateProgressUI(sec, state.duration, true);
      updateKaraoke(true);
      const res = await tl.control('seek', sec).catch(() => null);
      if (!res || !res.ok) {
        showToast('进度调整失败 · 正在重新同步', 2200);
        scheduleHydrate(200);
      } else {
        scheduleHydrate(260);
      }
    }
  }

  function handleCommand(payload) {
    if (!payload || !payload.command) return;
    switch (payload.command) {
      case 'set-style':
        applyStyle(payload.payload, { persist: true });
        break;
      case 'cycle-style':
        cycleStyle(1);
        break;
      case 'toggle-play':
        doControl('toggle');
        break;
      case 'next-track':
        doControl('next');
        break;
      case 'prev-track':
        doControl('prev');
        break;
      default:
        break;
    }
  }

  function applyClickThroughUI(enabled, opts) {
    const options = opts || {};
    state.clickThrough = !!enabled;
    dom.app.dataset.clickthrough = state.clickThrough ? '1' : '0';
    dom.btnLock.setAttribute('aria-pressed', state.clickThrough ? 'true' : 'false');
    if (state.clickThrough) {
      closePanels();
    } else if (!options.silent) {
      resetChromeIdle(4200);
    }
    if (!options.silent) {
      if (state.clickThrough) {
        showToast(`点击穿透已开启 · 鼠标可操作下方窗口，按 ${shortcutCombo('lock', 'CommandOrControl+Alt+T')} 解锁`, 3600);
      } else {
        showToast('点击穿透已关闭 · 可以操作壁纸了', 2200);
      }
    }
  }

  /* ====================================================================== */
  /* 洛雪桌面歌词开关（显示 / 隐藏洛雪自带的桌面歌词悬浮窗）                 */
  /* ====================================================================== */

  function applyDesktopLyricUI(info) {
    const src = info || {};
    const next = {
      supported: src.supported !== false,
      found: src.supported !== false && !!src.found,
      visible: src.supported !== false && !!src.found && !!src.visible,
    };
    state.desktopLyric = next;

    const text = !next.supported ? '当前系统不支持' : !next.found ? '未检测到' : next.visible ? '显示中' : '已隐藏';
    if (dom.btnDesktopLyric) {
      dom.btnDesktopLyric.classList.toggle('is-on', next.visible);
      dom.btnDesktopLyric.setAttribute('aria-pressed', next.visible ? 'true' : 'false');
      const tip = !next.supported
        ? '当前系统不支持控制洛雪桌面歌词'
        : !next.found
          ? '洛雪桌面歌词：未检测到（请先在洛雪音乐里开启桌面歌词）'
          : next.visible
            ? '洛雪桌面歌词：显示中（点击隐藏）'
            : '洛雪桌面歌词：已隐藏（点击显示）';
      dom.btnDesktopLyric.title = tip;
      dom.btnDesktopLyric.setAttribute('aria-label', tip);
    }
    if (dom.swDesktopLyric) {
      dom.swDesktopLyric.checked = next.visible;
      dom.swDesktopLyric.disabled = !next.supported;
    }
    if (dom.desktopLyricStatus) {
      dom.desktopLyricStatus.textContent = text;
      dom.desktopLyricStatus.classList.toggle('is-ok', next.visible);
      dom.desktopLyricStatus.classList.toggle('is-warn', !next.supported || !next.found);
    }
  }

  function refreshDesktopLyric() {
    if ((state.capture && !state.lyricTest) || typeof tl.getDesktopLyric !== 'function') {
      return Promise.resolve(state.desktopLyric);
    }
    return tl
      .getDesktopLyric()
      .then((st) => {
        if (st) applyDesktopLyricUI(st);
        return state.desktopLyric;
      })
      .catch(() => state.desktopLyric);
  }

  function desktopLyricErrorText(reason) {
    if (reason === 'not-found') return '未检测到洛雪的桌面歌词窗口 · 请先在洛雪音乐里开启桌面歌词';
    if (reason === 'unsupported') return '当前系统不支持控制洛雪桌面歌词';
    return '切换洛雪桌面歌词失败，请稍后重试';
  }

  async function runDesktopLyricAction(action) {
    if ((state.capture && !state.lyricTest) || state.desktopLyricBusy) {
      applyDesktopLyricUI(state.desktopLyric);
      return;
    }
    state.desktopLyricBusy = true;
    try {
      const res = await action();
      if (res && res.state) applyDesktopLyricUI(res.state);
      if (res && res.ok) {
        const nowVisible = !!(res.state && res.state.visible);
        showToast(nowVisible ? '洛雪桌面歌词 · 已显示' : '洛雪桌面歌词 · 已隐藏', 1900);
        resetChromeIdle(2800);
      } else {
        showToast(desktopLyricErrorText(res && res.reason), 3000);
        await refreshDesktopLyric();
      }
    } catch (_) {
      showToast('切换洛雪桌面歌词失败，请稍后重试', 2600);
      await refreshDesktopLyric();
    } finally {
      state.desktopLyricBusy = false;
    }
  }

  function toggleDesktopLyric() {
    if (typeof tl.toggleDesktopLyric !== 'function') return Promise.resolve();
    return runDesktopLyricAction(() => tl.toggleDesktopLyric());
  }

  function setDesktopLyricWanted(wanted) {
    if (typeof tl.setDesktopLyric !== 'function') return Promise.resolve();
    return runDesktopLyricAction(() => tl.setDesktopLyric(!!wanted));
  }

  /* ====================================================================== */
  /* 洛雪播放方式（列表循环 / 随机播放 / 顺序播放 / 单曲循环 / 播完即停）    */
  /* ====================================================================== */

  function buildPlayModeList() {
    if (!dom.playModeList) return;
    dom.playModeList.innerHTML = PLAY_MODES.map(
      (m) =>
        `<button class="style-item playmode-item" type="button" role="radio" aria-checked="false" data-playmode-option="${m.id}">` +
        `<span class="playmode-ico" aria-hidden="true">${playModeIcon(m.id)}</span>` +
        `<span class="sw-item-text"><b>${esc(m.label)}</b><small>${esc(m.hint)}</small></span>` +
        `<svg viewBox="0 0 24 24" class="ico sw-check" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>` +
        `</button>`,
    ).join('');
    $$('[data-playmode-option]', dom.playModeList).forEach((btn) => {
      btn.addEventListener('click', () => {
        setPlayModeWanted(btn.dataset.playmodeOption);
      });
    });
  }

  function applyPlayModeUI(info) {
    const src = info || {};
    const supported = src.supported !== false;
    const configOk = supported && src.configOk !== false;
    const next = {
      supported,
      configOk,
      found: configOk && !!src.found,
      mode: supported && PLAY_MODE_IDS.includes(src.mode) ? src.mode : '',
    };
    state.playMode = next;
    const mode = next.mode;
    const label = mode ? PLAY_MODE_MAP[mode].label : '';
    const iconMode = mode || 'listLoop';
    dom.app.dataset.playmode = iconMode;
    if (dom.btnPlayModeIcon && dom.btnPlayModeIcon.dataset.mode !== iconMode) {
      dom.btnPlayModeIcon.dataset.mode = iconMode;
      dom.btnPlayModeIcon.innerHTML = playModeIcon(iconMode);
    }
    if (dom.btnPlayMode) {
      const tip = !next.supported
        ? '当前系统不支持切换洛雪播放方式'
        : !next.configOk
          ? '未找到洛雪音乐的配置文件'
          : !next.found
            ? '未检测到洛雪音乐主窗口 · 请先打开洛雪'
            : `播放方式：${label}（点击切换）`;
      dom.btnPlayMode.title = tip;
      dom.btnPlayMode.setAttribute('aria-label', `播放方式：${label || '未知'}`);
    }
    const actionable = next.supported && next.configOk && next.found && !state.playModeBusy;
    if (dom.playModeList) {
      $$('[data-playmode-option]', dom.playModeList).forEach((btn) => {
        const current = btn.dataset.playmodeOption === mode;
        btn.classList.toggle('is-current', current);
        btn.setAttribute('aria-checked', current ? 'true' : 'false');
        btn.disabled = !actionable;
      });
    }
    if (dom.playModeStatus) {
      let text = '当前：读取中…';
      let warn = false;
      if (!next.supported) {
        text = '当前系统不支持切换洛雪播放方式';
        warn = true;
      } else if (!next.configOk) {
        text = '未找到洛雪音乐的配置文件 · 请确认已安装并运行过洛雪音乐';
        warn = true;
      } else if (!next.found) {
        text = `当前：${label || '未知'} · 未检测到洛雪音乐主窗口，请先打开洛雪`;
        warn = true;
      } else if (state.playModeBusy) {
        text = '正在切换播放方式…';
      } else {
        text = `当前：${label || '未知'} · 点击选项立即切换`;
      }
      dom.playModeStatus.textContent = text;
      dom.playModeStatus.classList.toggle('is-warn', warn);
    }
  }

  function refreshPlayMode() {
    if ((state.capture && !state.playModeTest) || typeof tl.getPlayMode !== 'function') {
      return Promise.resolve(state.playMode);
    }
    return tl
      .getPlayMode()
      .then((st) => {
        if (st) applyPlayModeUI(st);
        return state.playMode;
      })
      .catch(() => state.playMode);
  }

  function playModeErrorText(reason) {
    if (reason === 'not-found' || reason === 'window-not-found') return '未检测到洛雪音乐主窗口 · 请先打开洛雪音乐';
    if (reason === 'config-unreadable') return '读取洛雪配置失败 · 请确认洛雪音乐已安装并运行过';
    if (reason === 'unsupported') return '当前系统不支持切换洛雪播放方式';
    if (reason === 'window-too-small' || reason === 'window-not-ready') return '洛雪音乐窗口状态异常，暂时无法切换播放方式';
    if (reason === 'invalid-mode') return '不支持的播放方式';
    return '切换洛雪播放方式失败，请稍后重试';
  }

  async function runPlayModeAction(mode) {
    if (state.capture && !state.playModeTest) {
      applyPlayModeUI(state.playMode);
      return;
    }
    if (state.playModeBusy) return;
    const wanted = PLAY_MODE_IDS.includes(mode) ? mode : '';
    if (!wanted || typeof tl.setPlayMode !== 'function') return;
    if (state.playMode.mode === wanted) {
      closePanels();
      resetChromeIdle(2600);
      return;
    }
    state.playModeBusy = true;
    applyPlayModeUI(state.playMode);
    try {
      const res = await tl.setPlayMode(wanted);
      if (res && res.state) applyPlayModeUI(res.state);
      if (res && res.ok) {
        const nowMode = res.state && res.state.mode ? res.state.mode : wanted;
        showToast(`播放方式 · ${PLAY_MODE_MAP[nowMode] ? PLAY_MODE_MAP[nowMode].label : PLAY_MODE_MAP[wanted].label}`, 1900);
        closePanels();
        resetChromeIdle(2800);
      } else {
        showToast(playModeErrorText(res && res.reason), 3200);
        await refreshPlayMode();
      }
    } catch (_) {
      showToast('切换洛雪播放方式失败，请稍后重试', 2600);
      await refreshPlayMode();
    } finally {
      state.playModeBusy = false;
      applyPlayModeUI(state.playMode);
    }
  }

  function setPlayModeWanted(mode) {
    return runPlayModeAction(mode);
  }

  function handleLxStatusWrapper(st) {
    handleLxStatus(st).catch((err) => console.warn('[听澜] 状态处理失败', err));
  }

  /* ====================================================================== */
  /* 轻提示与顶部栏自动隐藏                                                 */
  /* ====================================================================== */

  function showToast(text, duration) {
    if (!dom.toast) return;
    const ms = duration == null ? 2400 : duration;
    clearTimeout(toastTimer);
    dom.toast.textContent = text;
    dom.toast.classList.add('is-show');
    toastTimer = setTimeout(() => dom.toast.classList.remove('is-show'), Math.max(600, ms));
  }

  function resetChromeIdle(ms) {
    if (state.capture) return;
    dom.app.classList.remove('chrome-idle');
    clearTimeout(chromeTimer);
    if (state.panel || state.onboardingOpen || state.clickThrough) return;
    chromeTimer = setTimeout(() => {
      if (!state.panel && !state.onboardingOpen && !state.clickThrough && !state.capture) {
        dom.app.classList.add('chrome-idle');
      }
    }, ms == null ? 3800 : ms);
  }

  function onUserActivity() {
    if (state.capture || state.clickThrough) return;
    const now = Date.now();
    if (now - activityAt < 180) return;
    activityAt = now;
    if (!dom.app.classList.contains('chrome-idle') && (state.panel || state.onboardingOpen)) return;
    resetChromeIdle();
  }

  /* ====================================================================== */
  /* 浮层                                                                   */
  /* ====================================================================== */

  function openPanel(name) {
    if (!['style', 'settings', 'playmode'].includes(name)) return;
    state.panel = name;
    dom.stylePopover.hidden = name !== 'style';
    dom.settingsPopover.hidden = name !== 'settings';
    if (dom.playModePopover) dom.playModePopover.hidden = name !== 'playmode';
    dom.btnStyle.classList.toggle('is-active', name === 'style');
    dom.btnSettings.classList.toggle('is-active', name === 'settings');
    if (dom.btnPlayMode) dom.btnPlayMode.classList.toggle('is-active', name === 'playmode');
    dom.btnStyle.setAttribute('aria-expanded', name === 'style' ? 'true' : 'false');
    dom.btnSettings.setAttribute('aria-expanded', name === 'settings' ? 'true' : 'false');
    if (dom.btnPlayMode) dom.btnPlayMode.setAttribute('aria-expanded', name === 'playmode' ? 'true' : 'false');
    if (name === 'settings') {
      populateSettings();
      refreshDesktopLyric();
    }
    if (name === 'playmode') {
      applyPlayModeUI(state.playMode);
      refreshPlayMode();
    }
    if (!state.capture) {
      dom.app.classList.remove('chrome-idle');
      clearTimeout(chromeTimer);
    }
  }

  function closePanels() {
    state.panel = null;
    if (dom.stylePopover) dom.stylePopover.hidden = true;
    if (dom.settingsPopover) dom.settingsPopover.hidden = true;
    if (dom.playModePopover) dom.playModePopover.hidden = true;
    if (dom.btnStyle) {
      dom.btnStyle.classList.remove('is-active');
      dom.btnStyle.setAttribute('aria-expanded', 'false');
    }
    if (dom.btnSettings) {
      dom.btnSettings.classList.remove('is-active');
      dom.btnSettings.setAttribute('aria-expanded', 'false');
    }
    if (dom.btnPlayMode) {
      dom.btnPlayMode.classList.remove('is-active');
      dom.btnPlayMode.setAttribute('aria-expanded', 'false');
    }
  }

  function togglePanel(name) {
    if (state.panel === name) {
      closePanels();
      resetChromeIdle();
    } else {
      openPanel(name);
    }
  }

  /* ====================================================================== */
  /* 连接引导                                                               */
  /* ====================================================================== */

  function showOnboarding() {
    if (state.capture) return;
    state.onboardingOpen = true;
    state.onboardingBusy = false;
    state.onboardingFailed = false;
    dom.onboarding.hidden = false;
    dom.app.classList.add('is-onboarding');
    dom.app.classList.remove('chrome-idle');
    clearTimeout(chromeTimer);
    closePanels();
    updateOnboardingUI();
  }

  function hideOnboarding() {
    state.onboardingOpen = false;
    state.onboardingBusy = false;
    dom.onboarding.hidden = true;
    dom.app.classList.remove('is-onboarding');
  }

  function updateOnboardingUI() {
    if (!dom.onboarding) return;
    dom.onboardStatus.classList.remove('is-busy', 'is-ok');
    let title = '';
    let hint = '';
    let label = '重新检测';
    if (state.liveConnected) {
      dom.onboardStatus.classList.add('is-ok');
      title = `已连接洛雪音乐 · 127.0.0.1:${state.apiPort}`;
      hint = '连接正常，听澜马上进入歌词壁纸。';
      label = '已连接';
    } else if (state.onboardingBusy) {
      dom.onboardStatus.classList.add('is-busy');
      title = `正在重新检测 · 127.0.0.1:${state.apiPort}`;
      hint = '请确认洛雪音乐的「开放 API」开关已经打开。';
      label = '检测中…';
    } else {
      title = `等待洛雪开放 API · 127.0.0.1:${state.apiPort}`;
      hint = state.onboardingFailed
        ? '还没有检测到。请确认开关已打开并应用，然后再点一次「重新检测」。'
        : '开关打开后通常几秒内就会自动连上；也可以点「重新检测」。';
      label = '重新检测';
    }
    dom.onboardStatusText.textContent = title;
    dom.onboardHint.textContent = hint;
    dom.btnRetryLabel.textContent = label;
    dom.btnRetry.classList.toggle('is-busy', state.onboardingBusy);
    dom.btnRetry.disabled = state.onboardingBusy;
    dom.btnDemo.disabled = state.onboardingBusy;
  }

  async function retryConnect() {
    if (state.onboardingBusy) return;
    state.onboardingBusy = true;
    state.onboardingFailed = false;
    updateOnboardingUI();

    let snap = null;
    const started = Date.now();
    while (Date.now() - started < 2800) {
      const s = await tl.getSnapshot().catch(() => null);
      if (s && s.connected) {
        snap = s;
        break;
      }
      await sleep(180);
    }
    state.onboardingBusy = false;
    if (snap) {
      state.liveConnected = true;
      if (state.source === 'live' && state.loadedKey) {
        hideOnboarding();
        resetChromeIdle(4200);
        return;
      }
      const ok = await enterLiveFromSnapshot(snap, { toast: true });
      if (ok) {
        showToast('已连接洛雪音乐 · 歌词与旋律已就绪', 2800);
        return;
      }
    }
    state.onboardingFailed = true;
    updateOnboardingUI();
  }

  function chooseDemo() {
    state.demoChosen = true;
    state.forceDemo = false;
    hideOnboarding();
    if (state.source !== 'demo') {
      enterDemoForStyle(state.style, { startAt: null });
      state.demoChosen = true;
    }
    updateMetaUI();
    updateStatusPill();
    resetChromeIdle(4200);
    showToast('演示模式 · 点击右上角状态可随时切回洛雪音乐', 3200);
  }

  async function switchToLive() {
    const snap = await tl.getSnapshot().catch(() => null);
    if (snap && snap.connected) {
      state.liveConnected = true;
      await enterLiveFromSnapshot(snap, { toast: true });
    } else {
      state.liveConnected = false;
      showOnboarding();
    }
  }

  function onStatusPillClick() {
    if (state.capture) return;
    if (state.source === 'demo') {
      if (state.liveConnected) switchToLive();
      else showOnboarding();
      return;
    }
    if (state.liveConnected) {
      hydrateLiveTrack({ quiet: true });
      showToast('已连接洛雪音乐 · 正在同步最新状态', 1800);
    } else {
      showOnboarding();
    }
  }

  function updateStatusPill() {
    if (!dom.statusPill) return;
    const pill = dom.statusPill;
    pill.classList.remove('is-live', 'is-demo', 'is-warn', 'is-ready');
    let text = '正在寻找洛雪音乐…';
    let cls = 'is-warn';
    let tip = '连接状态';

    if (state.source === 'demo') {
      if (state.liveConnected) {
        text = '演示模式 · 洛雪已就绪';
        cls = 'is-demo is-ready';
        tip = '点击切换到洛雪音乐';
      } else if (state.demoChosen || state.forceDemo) {
        text = '演示模式';
        cls = 'is-demo';
        tip = '点击连接洛雪音乐';
      } else {
        text = '正在寻找洛雪音乐…';
        cls = 'is-warn';
        tip = '点击查看连接方法';
      }
    } else if (state.liveConnected) {
      text = '洛雪已连接';
      cls = 'is-live';
      tip = '已连接 · 点击同步最新状态';
    } else {
      text = '洛雪连接中断 · 重连中';
      cls = 'is-warn';
      tip = '点击查看连接方法';
    }
    cls.split(' ').forEach((c) => pill.classList.add(c));
    dom.statusText.textContent = text;
    pill.title = tip;
    updateSettingsStatus();
  }

  function updateSettingsStatus() {
    if (!dom.settingLxStatus) return;
    dom.settingLxStatus.classList.remove('is-ok', 'is-warn');
    if (state.liveConnected) {
      dom.settingLxStatus.classList.add('is-ok');
      dom.settingLxStatus.textContent = `● 已连接 · 127.0.0.1:${state.apiPort}`;
    } else {
      dom.settingLxStatus.classList.add('is-warn');
      dom.settingLxStatus.textContent = `● 未连接 · 127.0.0.1:${state.apiPort}`;
    }
  }

  /* ====================================================================== */
  /* 设置面板                                                               */
  /* ====================================================================== */

  function formatAccel(accel) {
    return String(accel || '')
      .split('+')
      .map((part) => {
        const p = part.trim();
        if (p === 'CommandOrControl' || p === 'CmdOrCtrl' || p === 'Control') return 'Ctrl';
        if (p === 'Left') return '←';
        if (p === 'Right') return '→';
        if (p === 'Up') return '↑';
        if (p === 'Down') return '↓';
        if (p === 'Space') return '空格';
        if (p === 'Alt') return 'Alt';
        if (p === 'Shift') return 'Shift';
        return p;
      })
      .filter(Boolean);
  }

  /** 当前实际生效的快捷键组合（主进程注册失败时会回退到备用组合） */
  function shortcutParts(id, fallback) {
    const item = state.shortcuts && state.shortcuts[id];
    return formatAccel((item && item.accel) || fallback || '');
  }

  function shortcutCombo(id, fallback) {
    return shortcutParts(id, fallback).join('+');
  }

  function shortcutKeysHtml(id, fallback) {
    return shortcutParts(id, fallback)
      .map((k) => `<kbd>${esc(k)}</kbd>`)
      .join('');
  }

  function applyShortcutHints() {
    const setTitle = (sel, text) => {
      const el = $(sel);
      if (el) el.title = text;
    };
    setTitle('[data-action="prev"]', `上一首（${shortcutCombo('prev', 'CommandOrControl+Alt+Left')}）`);
    setTitle('[data-action="toggle"]', `播放 / 暂停（${shortcutCombo('play', 'CommandOrControl+Alt+Space')}）`);
    setTitle('[data-action="next"]', `下一首（${shortcutCombo('next', 'CommandOrControl+Alt+Right')}）`);
    setTitle('#btnLock', `点击穿透：鼠标直接落到下面的窗口，壁纸仍留在最上层（${shortcutCombo('lock', 'CommandOrControl+Alt+T')} 解锁）`);
    setTitle('#btnHide', `隐藏到托盘（Esc 或 ${shortcutCombo('toggle', 'CommandOrControl+Alt+L')} 重新显示）`);
    const lockKeys = $('#lockKeys');
    if (lockKeys) lockKeys.innerHTML = shortcutKeysHtml('lock', 'CommandOrControl+Alt+T');
    const styleKeys = $('#styleKeys');
    if (styleKeys) styleKeys.innerHTML = shortcutKeysHtml('style', 'CommandOrControl+Alt+S');
  }

  function renderShortcuts() {
    applyShortcutHints();
    const entries = Object.keys(state.shortcuts || {}).map((id) => state.shortcuts[id]);
    if (!entries.length) {
      dom.shortcutList.innerHTML = '<div class="shortcut-row"><span>快捷键正在注册…</span></div>';
      return;
    }
    dom.shortcutList.innerHTML = entries
      .map((item) => {
        const keys = formatAccel(item.accel);
        const keyHtml = item.registered
          ? keys.map((k) => `<kbd>${esc(k)}</kbd>`).join('')
          : '<span class="unset">被其他程序占用</span>';
        return `<div class="shortcut-row"><span>${esc(item.label)}</span><span class="shortcut-keys">${keyHtml}</span></div>`;
      })
      .join('');
  }

  function populateSettings() {
    if (!dom.portInput) return;
    dom.portInput.value = String(state.apiPort);
    dom.portError.classList.remove('is-error');
    dom.portError.textContent = '在洛雪音乐「设置 → 开放 API」开启开关，端口保持默认 23330。';
    dom.sensRange.value = String(state.sensitivity);
    dom.sensValue.textContent = `${Number(state.sensitivity).toFixed(2)}×`;
    dom.swTranslation.checked = !!state.showTranslation;
    dom.swAutoLaunch.checked = !!state.autoLaunch;
    if (dom.swKeepAwake) dom.swKeepAwake.checked = state.keepAwake !== false;
    renderShortcuts();
    updateSettingsStatus();
  }

  async function applyPortSetting() {
    const val = parseInt(dom.portInput.value, 10);
    if (!Number.isFinite(val) || val < 1024 || val > 65535) {
      dom.portError.classList.add('is-error');
      dom.portError.textContent = '端口需要是 1024–65535 之间的整数。';
      dom.portInput.focus();
      return;
    }
    dom.portError.classList.remove('is-error');
    dom.portError.textContent = '在洛雪音乐「设置 → 开放 API」开启开关，端口保持默认 23330。';
    if (val === state.apiPort && state.liveConnected) {
      showToast(`当前已连接端口 ${val}`, 1800);
      return;
    }
    dom.btnPortApply.disabled = true;
    state.apiPort = val;
    try {
      await tl.setConfig({ apiPort: val });
    } catch (_) {
      /* ignore */
    }
    dom.btnPortApply.disabled = false;
    state.onboardingFailed = false;
    if (state.source === 'live') {
      const now = performance.now();
      const cur = getProgress(now);
      state.clockBase = cur;
      state.clockAt = now;
      state.clockPlaying = false;
      state.liveConnected = false;
      updatePlayUI();
    }
    updateStatusPill();
    updateOnboardingUI();
    showToast(`已切换到端口 ${val} · 正在重连`, 2400);
  }

  function bindSettingsEvents() {
    dom.btnPortApply.addEventListener('click', applyPortSetting);
    dom.portInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyPortSetting();
      }
    });

    const onSens = () => {
      const v = clamp(Number(dom.sensRange.value) || 1, 0.4, 1.8);
      state.sensitivity = Math.round(v * 100) / 100;
      dom.sensValue.textContent = `${state.sensitivity.toFixed(2)}×`;
      engine.setSensitivity(state.sensitivity);
      clearTimeout(portSaveTimer);
      portSaveTimer = setTimeout(() => {
        tl.setConfig({ sensitivity: state.sensitivity }).catch(() => {});
      }, 180);
    };
    dom.sensRange.addEventListener('input', onSens);
    dom.sensRange.addEventListener('change', onSens);

    dom.swTranslation.addEventListener('change', () => {
      state.showTranslation = !!dom.swTranslation.checked;
      tl.setConfig({ showTranslation: state.showTranslation }).catch(() => {});
      if (state.source === 'live') {
        state.activeIndex = LRC.findActiveLine(state.lines, getProgress() + 0.1);
      }
      renderLyrics(false);
      updateKaraoke(true);
    });

    dom.swAutoLaunch.addEventListener('change', async () => {
      const next = !!dom.swAutoLaunch.checked;
      state.autoLaunch = next;
      try {
        const cfg = await tl.setConfig({ autoLaunch: next });
        if (cfg) state.autoLaunch = !!cfg.autoLaunch;
      } catch (_) {
        /* ignore */
      }
      showToast(state.autoLaunch ? '已开启开机自动启动' : '已关闭开机自动启动', 2000);
    });

    dom.swDesktopLyric.addEventListener('change', () => {
      setDesktopLyricWanted(dom.swDesktopLyric.checked);
    });

    dom.swKeepAwake.addEventListener('change', async () => {
      const next = !!dom.swKeepAwake.checked;
      state.keepAwake = next;
      try {
        const cfg = await tl.setConfig({ keepAwake: next });
        if (cfg) state.keepAwake = cfg.keepAwake !== false;
      } catch (_) {
        /* ignore */
      }
      dom.swKeepAwake.checked = state.keepAwake !== false;
      showToast(state.keepAwake ? '已开启屏幕常亮 · 运行期间不熄屏' : '已关闭屏幕常亮', 2200);
    });

    dom.btnQuit.addEventListener('click', () => {
      if (typeof tl.quit === 'function') tl.quit();
    });
  }

  /* ====================================================================== */
  /* 主循环                                                                 */
  /* ====================================================================== */

  function tickOnce(nowMs, dt) {
    if (!engine || !fx) return;

    // 演示模式自然播完自动下一首
    if (!state.captureFrozen && state.source === 'demo' && state.clockPlaying && state.duration > 0) {
      const pNow = getProgress(nowMs);
      if (pNow >= state.duration - 0.04) {
        advanceDemoAuto();
        return;
      }
    }

    const p = getProgress(nowMs);
    state.progress = p;

    let idx = state.activeIndex;
    if (state.lines.length) {
      idx = LRC.findActiveLine(state.lines, p + 0.1);
    } else {
      idx = -1;
    }
    if (idx !== state.activeIndex) {
      state.activeIndex = idx;
      renderLyrics(true);
      engine.onLine(idx >= 0 ? 0.85 : 0.4);
    }

    updateKaraoke(false);

    const duration = state.duration > 0 ? state.duration : 1;
    const progressNorm = clamp(p / duration, 0, 1);
    const playing = state.captureFrozen ? true : state.clockPlaying;

    engine.update(dt, {
      playing,
      progress: p,
      progressNorm,
      sensitivity: state.sensitivity,
    });

    if (!state.captureFrozen) {
      updateProgressUI(p, state.duration, false);
      // data-playing 以实际播放状态为准（直播断线时冻结）
      dom.app.dataset.playing = state.clockPlaying ? 'true' : 'false';
    }

    fx.draw(state.style, engine, nowMs / 1000, { playing, progressNorm });
  }

  function frame(ts) {
    if (state.captureFrozen) return;
    requestAnimationFrame(frame);
    if (!lastFrameTs) lastFrameTs = ts;
    const dt = clamp((ts - lastFrameTs) / 1000, 0.001, 0.05);
    lastFrameTs = ts;
    tickOnce(performance.now(), dt);
  }

  function periodicResync() {
    if (state.capture) return;
    if (state.source === 'live' && state.liveConnected) {
      hydrateLiveTrack({ quiet: true });
    }
  }

  /* ====================================================================== */
  /* 截图模式                                                               */
  /* ====================================================================== */

  function setCaptureChrome(chrome) {
    dom.app.classList.toggle('no-chrome', !chrome);
    dom.app.classList.remove('chrome-idle');
  }

  function primeEngine(p) {
    const dur = state.duration > 0 ? state.duration : 200;
    const steps = 168;
    for (let i = 0; i < steps; i += 1) {
      if (i === steps - 12) engine.onLine(0.85);
      const pp = Math.max(0, p - ((steps - i) / 60));
      engine.update(1 / 60, {
        playing: true,
        progress: pp,
        progressNorm: clamp(pp / dur, 0, 1),
        sensitivity: state.sensitivity,
      });
    }
  }

  function capturePrepare(style, opts) {
    if (!state.capture) return;
    const options = opts || {};
    state.captureFrozen = true;
    state.captureProgress = Number.isFinite(Number(options.progress)) ? Number(options.progress) : demoCaptureAt(style);
    // 截图模式下用固定状态展示洛雪桌面歌词开关与播放方式（不触碰真实洛雪）
    applyDesktopLyricUI({ supported: true, found: true, visible: !!options.desktopLyric });
    applyPlayModeUI({ supported: true, found: true, mode: options.playMode || 'listLoop', configOk: true });

    closePanels();
    dom.app.classList.remove('is-onboarding', 'chrome-idle');
    dom.onboarding.hidden = true;
    state.onboardingOpen = false;
    dom.toast.classList.remove('is-show');
    dom.app.dataset.clickthrough = '0';
    state.clickThrough = false;

    state.showTranslation = options.showTranslation !== false;
    setStyleVisual(style);
    state.source = 'demo';
    state.demoChosen = true;
    enterDemoForStyle(style, { startAt: state.captureProgress });
    state.captureFrozen = true;
    state.captureProgress = Number.isFinite(Number(options.progress)) ? Number(options.progress) : demoCaptureAt(style);

    const chrome = !!options.chrome;
    setCaptureChrome(chrome);
    if (options.panel === 'style' || options.panel === 'settings' || options.panel === 'playmode') {
      openPanel(options.panel);
    } else {
      dom.stylePopover.hidden = true;
      dom.settingsPopover.hidden = true;
      if (dom.playModePopover) dom.playModePopover.hidden = true;
    }

    if (options.onboarding) {
      dom.onboarding.hidden = false;
      dom.app.classList.add('is-onboarding');
      state.onboardingOpen = true;
      state.onboardingBusy = false;
      state.onboardingFailed = false;
      updateOnboardingUI();
    }
    if (options.toast) {
      clearTimeout(toastTimer);
      dom.toast.textContent = String(options.toast);
      dom.toast.classList.add('is-show');
    }

    // 以固定进度重建视图并渲染一帧（视口可能刚被截图仿真调整过）
    if (fx) fx.resizeAll();
    state.progress = state.captureProgress;
    state.activeIndex = LRC.findActiveLine(state.lines, state.captureProgress + 0.1);
    renderLyrics(false);
    updateAllProgress(state.captureProgress, state.duration);
    updateMetaUI();
    updateStatusPill();
    primeEngine(state.captureProgress);
    tickOnce(performance.now(), 1 / 60);
  }

  function exposeCaptureApi() {
    window.__tlCapture = {
      ready: () => state.ready,
      prepare: capturePrepare,
      tick: () => {
        if (!state.capture) return;
        tickOnce(performance.now(), 1 / 60);
      },
    };
  }

  /* ====================================================================== */
  /* 事件绑定                                                               */
  /* ====================================================================== */

  function bindStaticEvents() {
    // 播放控制按钮
    $$('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'toggle' || action === 'next' || action === 'prev') {
          doControl(action);
        }
      });
    });

    dom.btnStyle.addEventListener('click', () => togglePanel('style'));
    dom.btnSettings.addEventListener('click', () => togglePanel('settings'));
    if (dom.btnPlayMode) dom.btnPlayMode.addEventListener('click', () => togglePanel('playmode'));
    $('#btnCloseStyle').addEventListener('click', () => { closePanels(); resetChromeIdle(); });
    $('#btnCloseSettings').addEventListener('click', () => { closePanels(); resetChromeIdle(); });
    $('#btnDoneSettings').addEventListener('click', () => { closePanels(); resetChromeIdle(); });
    const btnClosePlayMode = $('#btnClosePlayMode');
    if (btnClosePlayMode) btnClosePlayMode.addEventListener('click', () => { closePanels(); resetChromeIdle(); });
    dom.btnLock.addEventListener('click', () => {
      if (state.capture) return;
      tl.setClickThrough(true).catch(() => {});
    });
    dom.btnDesktopLyric.addEventListener('click', () => {
      toggleDesktopLyric();
    });
    dom.btnHide.addEventListener('click', () => {
      if (state.capture) return;
      tl.hide().catch(() => {});
    });
    dom.statusPill.addEventListener('click', onStatusPillClick);

    // 连接引导
    dom.btnRetry.addEventListener('click', retryConnect);
    dom.btnDemo.addEventListener('click', chooseDemo);

    // 进度条点击跳转
    $$('.js-progress').forEach((track) => {
      track.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.duration <= 0) return;
        const rect = track.getBoundingClientRect();
        if (!rect.width) return;
        const ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
        doControl('seek', ratio * state.duration);
      });
    });

    bindSettingsEvents();

    // 点击空白处关闭浮层
    document.addEventListener('pointerdown', (e) => {
      if (!state.panel) return;
      const t = e.target;
      if (
        t.closest &&
        (t.closest('.popover') || t.closest('#btnStyle') || t.closest('#btnSettings') || t.closest('#btnPlayMode'))
      ) {
        return;
      }
      closePanels();
      resetChromeIdle();
    });

    // 用户活动 => 顶部栏保持可见
    window.addEventListener('mousemove', onUserActivity, { passive: true });
    window.addEventListener('pointermove', onUserActivity, { passive: true });

    window.addEventListener('resize', () => {
      if (fx) fx.resizeAll();
    });

    // 键盘
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.panel) {
          closePanels();
          resetChromeIdle();
          e.preventDefault();
        } else if (state.onboardingOpen) {
          chooseDemo();
          e.preventDefault();
        } else if (!state.capture) {
          tl.hide().catch(() => {});
          e.preventDefault();
        }
        return;
      }
      const t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, button, [contenteditable="true"]')) return;
      if (state.onboardingOpen) return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        doControl('toggle');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        doControl('next');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        doControl('prev');
      }
    });

    // 主进程事件
    tl.onLxEvent(handleLxEvent);
    tl.onLxStatus(handleLxStatusWrapper);
    tl.onCommand(handleCommand);
    tl.onClickThrough((payload) => {
      if (!payload) return;
      applyClickThroughUI(!!payload.enabled, { origin: payload.origin });
    });
    tl.onDesktopLyricState((st) => {
      if (st) applyDesktopLyricUI(st);
    });
    if (typeof tl.onPlayModeState === 'function') {
      tl.onPlayModeState((st) => {
        if (st) applyPlayModeUI(st);
      });
    }
    tl.onWindowState((ws) => {
      if (!ws) return;
      state.visible = !!ws.visible;
      if (state.visible) {
        lastFrameTs = 0;
        if (!state.clickThrough) resetChromeIdle();
        if (state.source === 'live' && state.liveConnected) scheduleHydrate(80);
      }
    });
    tl.onConfigChanged((cfg) => {
      if (!cfg) return;
      state.autoLaunch = !!cfg.autoLaunch;
      if (Number(cfg.apiPort) && Number(cfg.apiPort) !== state.apiPort) {
        state.apiPort = Number(cfg.apiPort);
        updateStatusPill();
        updateOnboardingUI();
      }
      if (dom.swAutoLaunch) dom.swAutoLaunch.checked = state.autoLaunch;
      if (typeof cfg.keepAwake === 'boolean') {
        state.keepAwake = cfg.keepAwake;
        if (dom.swKeepAwake) dom.swKeepAwake.checked = state.keepAwake;
      }
    });
  }

  /* ====================================================================== */
  /* 初始化                                                                 */
  /* ====================================================================== */

  async function init() {
    cacheDom();

    state.capture = !!(tl.flags && tl.flags.capture);
    state.lyricTest = !!(tl.flags && tl.flags.lyricTest);
    state.playModeTest = !!(tl.flags && tl.flags.playModeTest);
    state.forceDemo = !!(tl.flags && tl.flags.demo);
    if (state.capture) document.documentElement.classList.add('is-capture');

    let cfg = {};
    let appState = {};
    try {
      const results = await Promise.all([
        tl.getConfig().catch(() => ({})),
        tl.getAppState().catch(() => ({})),
      ]);
      cfg = results[0] || {};
      appState = results[1] || {};
    } catch (_) {
      /* ignore */
    }

    if (STYLE_IDS.includes(cfg.style)) state.style = cfg.style;
    state.showTranslation = cfg.showTranslation !== false;
    state.sensitivity = clamp(num(cfg.sensitivity, 1), 0.4, 1.8);
    state.apiPort = Math.round(clamp(num(cfg.apiPort, 23330), 1024, 65535));
    state.autoLaunch = !!cfg.autoLaunch;
    state.keepAwake = cfg.keepAwake !== false;
    state.shortcuts = appState.shortcuts || {};
    state.visible = appState.visible !== false;
    state.clickThrough = false;

    fx = new FX.FXRenderer(dom.scenes);
    engine = new RHYTHM.RhythmEngine();
    engine.setSensitivity(state.sensitivity);

    buildStyleList();
    buildPlayModeList();
    setStyleVisual(state.style);
    populateSettings();
    bindStaticEvents();
    refreshDesktopLyric();
    refreshPlayMode();

    const snap = await tl.getSnapshot().catch(() => null);
    state.liveConnected = !!(snap && snap.connected);
    if (snap && snap.port) state.apiPort = Number(snap.port) || state.apiPort;

    if (state.capture) {
      state.liveConnected = false;
      state.captureFrozen = true;
      state.demoChosen = true;
      state.source = 'demo';
      state.mode = 'demo';
      dom.app.dataset.clickthrough = '0';
      dom.onboarding.hidden = true;
      dom.app.classList.remove('is-onboarding');
      setCaptureChrome(false);
      if (!state.lyricTest) applyDesktopLyricUI({ supported: true, found: true, visible: false });
      if (!state.playModeTest) {
        applyPlayModeUI({ supported: true, found: true, mode: 'listLoop', configOk: true });
      }
      state.captureProgress = demoCaptureAt(state.style);
      enterDemoForStyle(state.style, { startAt: state.captureProgress });
      state.captureFrozen = true;
      state.captureProgress = demoCaptureAt(state.style);
      // 初始重绘
      state.progress = state.captureProgress;
      state.activeIndex = LRC.findActiveLine(state.lines, state.captureProgress + 0.1);
      renderLyrics(false);
      updateAllProgress(state.captureProgress, state.duration);
      updateMetaUI();
      updateStatusPill();
      primeEngine(state.captureProgress);
      tickOnce(performance.now(), 1 / 60);
      state.ready = true;
      exposeCaptureApi();
      return;
    }

    if (state.forceDemo) {
      state.demoChosen = true;
      state.source = 'demo';
      state.mode = 'demo';
      enterDemoForStyle(state.style, { startAt: null });
      updateStatusPill();
      resetChromeIdle(4200);
    } else if (state.liveConnected) {
      const ok = await enterLiveFromSnapshot(snap, { toast: false });
      if (ok) {
        state.mode = 'live';
        resetChromeIdle(4600);
        showToast(`已连接洛雪音乐 · 按 ${shortcutCombo('lock', 'CommandOrControl+Alt+T')} 可开启点击穿透`, 3600);
      }
    } else {
      // 先用演示画面垫底，短暂等待 SSE 是否连上，再决定是否弹出引导
      state.source = 'demo';
      state.mode = 'preview';
      state.demoChosen = false;
      enterDemoForStyle(state.style, { startAt: null });
      resetChromeIdle(4500);
      setTimeout(() => {
        if (!state.liveConnected && state.source === 'demo' && !state.demoChosen && !state.onboardingOpen) {
          showOnboarding();
        }
      }, 1000);
    }

    requestAnimationFrame(frame);
    setInterval(periodicResync, 5000);
    state.ready = true;
    updateStatusPill();
    updateOnboardingUI();
  }

  init().catch((err) => {
    console.error('[听澜] 初始化失败', err);
    const app = $('#app');
    if (app) {
      app.innerHTML =
        '<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#080a16;color:#e8edff;font-family:sans-serif;font-size:16px;letter-spacing:.05em">听澜启动遇到问题，请重新打开程序。</div>';
    }
  });
})();
