'use strict';

const {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  globalShortcut,
  Tray,
  Menu,
  nativeImage,
  session,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { LxBridge } = require('./lib/lx-bridge');
const desktopLyric = require('./lib/desktop-lyric');

/* ------------------------------------------------------------------ */
/* 常量与运行模式                                                      */
/* ------------------------------------------------------------------ */

if (process.env.TL_USER_DATA) {
  app.setPath('userData', path.resolve(process.env.TL_USER_DATA));
}

const CAPTURE_DIR = process.env.TL_CAPTURE_DIR ? path.resolve(process.env.TL_CAPTURE_DIR) : '';
const IS_CAPTURE = !!CAPTURE_DIR;
// TL_LIVE_TEST=1：隐藏窗口连真实（或模拟）洛雪接口跑一遍直播流程并截图，不弹演示
const LIVE_TEST = IS_CAPTURE && process.env.TL_LIVE_TEST === '1';
// TL_LYRIC_TEST=1：隐藏窗口走一遍"洛雪桌面歌词开关"的真实切换（显示↔隐藏后恢复原状）
const LYRIC_TEST = IS_CAPTURE && process.env.TL_LYRIC_TEST === '1';
const FORCE_DEMO =
  (IS_CAPTURE && !LIVE_TEST) ||
  process.env.TL_FORCE_DEMO === '1' ||
  process.argv.includes('--demo');

const APP_TITLE = '听澜 · 洛雪歌词壁纸';
const ROOT = __dirname;
const INDEX_HTML = path.join(ROOT, 'src', 'index.html');
const PRELOAD_JS = path.join(ROOT, 'preload.js');
const ICON_PNG = path.join(ROOT, 'src', 'assets', 'icon.png');
const TRAY_PNG = path.join(ROOT, 'src', 'assets', 'tray.png');

const STYLES = [
  { id: 'starlight', name: '星河流光', hint: '深空星环 · 声纹随节拍呼吸' },
  { id: 'cyber', name: '赛博霓虹', hint: '午夜网格 · 全息声波核心' },
  { id: 'cozy', name: '温馨小屋', hint: '雪夜窗景 · 暖灯与猫' },
  { id: 'rainbow', name: '雨后彩虹', hint: '晴空流光 · 彩虹丝绸' },
  { id: 'ink', name: '墨色极简', hint: '水墨远山 · 朱印落款' },
];
const STYLE_IDS = STYLES.map((s) => s.id);

const DEFAULT_CONFIG = {
  style: 'starlight',
  apiPort: 23330,
  autoLaunch: false,
  sensitivity: 1,
  showTranslation: true,
  clickThrough: false,
  version: 1,
};

// fallbacks：首选组合被其它程序占用时依次尝试的备用组合（实际生效的组合会显示在设置面板里）
const SHORTCUTS = [
  { id: 'toggle', accel: 'CommandOrControl+Alt+L', fallbacks: ['CommandOrControl+Alt+H', 'CommandOrControl+Shift+F10'], label: '显示 / 隐藏壁纸' },
  { id: 'lock', accel: 'CommandOrControl+Alt+T', fallbacks: ['CommandOrControl+Alt+U', 'CommandOrControl+Shift+F9'], label: '开启 / 解除点击穿透' },
  { id: 'play', accel: 'CommandOrControl+Alt+Space', fallbacks: ['CommandOrControl+Alt+P'], label: '播放 / 暂停' },
  { id: 'next', accel: 'CommandOrControl+Alt+Right', fallbacks: ['CommandOrControl+Alt+Period'], label: '下一首' },
  { id: 'prev', accel: 'CommandOrControl+Alt+Left', fallbacks: ['CommandOrControl+Alt+Comma'], label: '上一首' },
  { id: 'style', accel: 'CommandOrControl+Alt+S', fallbacks: ['CommandOrControl+Alt+D'], label: '切换下一套样式' },
];

/* ------------------------------------------------------------------ */
/* 全局状态                                                            */
/* ------------------------------------------------------------------ */

let config = { ...DEFAULT_CONFIG };
let win = null;
let tray = null;
let bridge = null;
let isQuitting = false;
let shortcutState = {};
let captureRunning = false;
let configPath = '';
let stopDesktopLyricWatch = null;

/* ------------------------------------------------------------------ */
/* 配置                                                                */
/* ------------------------------------------------------------------ */

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = { ...DEFAULT_CONFIG };
  out.style = STYLE_IDS.includes(src.style) ? src.style : DEFAULT_CONFIG.style;
  out.apiPort = Math.round(clampNumber(src.apiPort, 1024, 65535, DEFAULT_CONFIG.apiPort));
  out.autoLaunch = !!src.autoLaunch;
  out.sensitivity = Math.round(clampNumber(src.sensitivity, 0.4, 1.8, DEFAULT_CONFIG.sensitivity) * 100) / 100;
  out.showTranslation = src.showTranslation !== false;
  out.clickThrough = !!src.clickThrough;
  out.version = 1;
  return out;
}

function loadConfig() {
  configPath = path.join(app.getPath('userData'), 'config.json');
  let raw = {};
  try {
    raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (_) {
    raw = {};
  }
  config = sanitizeConfig(raw);
}

function persistConfig() {
  try {
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
  } catch (err) {
    console.warn('[听澜] 保存配置失败：', err.message);
  }
}

function saveConfig(patch) {
  config = sanitizeConfig({ ...config, ...(patch || {}) });
  persistConfig();
  return config;
}

function applyAutoLaunch(enabled) {
  if (IS_CAPTURE) return;
  try {
    const options = { openAtLogin: !!enabled, path: process.execPath };
    if (!app.isPackaged) options.args = [app.getAppPath()];
    app.setLoginItemSettings(options);
  } catch (err) {
    console.warn('[听澜] 设置开机自启失败：', err.message);
  }
}

/* ------------------------------------------------------------------ */
/* 窗口                                                                */
/* ------------------------------------------------------------------ */

function baseWindowOptions() {
  return {
    frame: false,
    backgroundColor: '#060712',
    show: false,
    title: APP_TITLE,
    icon: ICON_PNG,
    autoHideMenuBar: true,
    webPreferences: {
      preload: PRELOAD_JS,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
      devTools: !app.isPackaged || IS_CAPTURE,
    },
  };
}

function createMainWindow() {
  const display = screen.getPrimaryDisplay();
  const b = display.bounds;
  win = new BrowserWindow({
    ...baseWindowOptions(),
    x: b.x,
    y: b.y,
    width: b.width,
    height: b.height,
    useContentSize: false,
    fullscreen: true,
    fullscreenable: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    roundedCorners: false,
    thickFrame: false,
    titleBarStyle: 'hidden',
  });

  win.setMenu(null);
  hardenWebContents(win.webContents);

  win.once('ready-to-show', () => {
    if (!win || win.isDestroyed()) return;
    win.show();
    if (!IS_CAPTURE) {
      win.setBounds(screen.getPrimaryDisplay().bounds);
      win.setFullScreen(true);
      win.setAlwaysOnTop(true, 'screen-saver');
      if (process.platform === 'darwin') {
        win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      }
    }
    rebuildTray();
    pushWindowState();
  });

  win.on('show', () => {
    rebuildTray();
    pushWindowState();
  });
  win.on('hide', () => {
    rebuildTray();
    pushWindowState();
  });

  win.on('close', (e) => {
    if (!isQuitting && !IS_CAPTURE) {
      e.preventDefault();
      hideWindow();
    }
  });

  win.on('closed', () => {
    win = null;
  });

  win.on('blur', () => {
    if (IS_CAPTURE || !win || win.isDestroyed() || !win.isVisible() || isQuitting) return;
    // 保持壁纸位于顶层，但不抢焦点
    win.setAlwaysOnTop(true, 'screen-saver');
  });

  win.loadFile(INDEX_HTML, { query: { demo: FORCE_DEMO ? '1' : '0' } });
}

function createCaptureWindow() {
  const width = parseInt(process.env.TL_CAPTURE_W || '1920', 10) || 1920;
  const height = parseInt(process.env.TL_CAPTURE_H || '1080', 10) || 1080;
  win = new BrowserWindow({
    ...baseWindowOptions(),
    width,
    height,
    useContentSize: true,
    show: false,
    fullscreen: false,
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: false,
    hasShadow: false,
    paintWhenInitiallyHidden: true,
  });
  win.setMenu(null);
  hardenWebContents(win.webContents);

  win.webContents.once('did-finish-load', () => {
    if (LYRIC_TEST) runLyricTest();
    else if (LIVE_TEST) runLiveTest();
    else runCapture();
  });
  win.loadFile(INDEX_HTML, { query: { capture: '1' } });
}

function hardenWebContents(wc) {
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F5' || input.key === 'F11') event.preventDefault();
  });
}

function pushWindowState() {
  if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return;
  win.webContents.send('window:state', {
    visible: win.isVisible(),
    clickThrough: config.clickThrough,
    fullscreen: IS_CAPTURE ? false : win.isFullScreen(),
  });
}

function showWindow({ unlock = false } = {}) {
  if (!win || win.isDestroyed()) return;
  if (!win.isVisible()) win.show();
  if (!IS_CAPTURE) {
    if (!win.isFullScreen()) win.setFullScreen(true);
    win.setAlwaysOnTop(true, 'screen-saver');
  }
  win.focus();
  if (unlock && config.clickThrough) setClickThrough(false, 'unlock-show');
  rebuildTray();
  pushWindowState();
}

function hideWindow() {
  if (!win || win.isDestroyed()) return;
  if (IS_CAPTURE) return;
  win.hide();
  rebuildTray();
  pushWindowState();
}

function toggleVisible() {
  if (!win || win.isDestroyed()) return;
  if (win.isVisible()) hideWindow();
  else showWindow({ unlock: false });
}

function fitPrimaryDisplay() {
  if (IS_CAPTURE || !win || win.isDestroyed() || !win.isVisible()) return;
  const b = screen.getPrimaryDisplay().bounds;
  const wasFull = win.isFullScreen();
  if (wasFull) win.setFullScreen(false);
  win.setBounds(b);
  win.setFullScreen(true);
  win.setAlwaysOnTop(true, 'screen-saver');
}

function setClickThrough(enabled, origin = 'ui') {
  const next = !!enabled;
  if (config.clickThrough === next) {
    if (!next && win && !win.isDestroyed()) {
      win.setIgnoreMouseEvents(false);
      win.focus();
    }
    return config.clickThrough;
  }
  saveConfig({ clickThrough: next });
  if (win && !win.isDestroyed()) {
    if (next) {
      win.setIgnoreMouseEvents(true, { forward: true });
    } else {
      win.setIgnoreMouseEvents(false);
      if (!win.isVisible()) win.show();
      if (!IS_CAPTURE) win.setAlwaysOnTop(true, 'screen-saver');
      win.focus();
    }
    win.webContents.send('window:click-through', { enabled: next, origin });
  }
  rebuildTray();
  return config.clickThrough;
}

function toggleClickThrough() {
  if (!win || win.isDestroyed()) return false;
  if (!win.isVisible()) {
    showWindow({ unlock: true });
    return false;
  }
  return setClickThrough(!config.clickThrough, 'hotkey');
}

/* ------------------------------------------------------------------ */
/* 洛雪桌面歌词（系统窗口显示 / 隐藏）                                   */
/* ------------------------------------------------------------------ */

/** 截图 / 联调模式不触碰真实洛雪，返回稳定的占位状态 */
function desktopLyricState() {
  if (IS_CAPTURE && !LYRIC_TEST) return { supported: true, found: true, visible: false };
  return desktopLyric.status();
}

function publishDesktopLyricState(st) {
  if (!st) return;
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
    win.webContents.send('desktop-lyric:state', st);
  }
  if (tray) rebuildTray();
}

function startDesktopLyricWatch() {
  if (IS_CAPTURE || stopDesktopLyricWatch) return;
  stopDesktopLyricWatch = desktopLyric.watch((st) => {
    publishDesktopLyricState(st);
  });
}

/* ------------------------------------------------------------------ */
/* 托盘                                                                */
/* ------------------------------------------------------------------ */

function trayImage() {
  try {
    const img = nativeImage.createFromPath(TRAY_PNG);
    if (!img.isEmpty()) return img;
  } catch (_) {
    /* ignore */
  }
  return nativeImage.createEmpty();
}

function ensureTray() {
  if (tray || IS_CAPTURE) return;
  try {
    tray = new Tray(trayImage());
    tray.setToolTip(APP_TITLE);
    tray.on('click', () => toggleVisible());
    tray.on('double-click', () => toggleVisible());
    rebuildTray();
  } catch (err) {
    console.warn('[听澜] 创建托盘失败：', err.message);
  }
}

function rebuildTray() {
  if (!tray || !win) return;
  const visible = win.isVisible && win.isVisible();
  const dl = desktopLyricState();
  const styleItems = STYLES.map((s) => ({
    label: s.name,
    type: 'radio',
    checked: config.style === s.id,
    click: () => sendCommand('set-style', s.id),
  }));

  const template = [
    {
      label: visible ? `隐藏壁纸（${shortcutLabel('toggle')}）` : `显示壁纸（${shortcutLabel('toggle')}）`,
      click: () => toggleVisible(),
    },
    {
      label: '点击穿透，边听边做别的',
      type: 'checkbox',
      checked: !!config.clickThrough,
      click: (item) => setClickThrough(item.checked, 'tray'),
    },
    {
      label: dl.found
        ? `洛雪桌面歌词：${dl.visible ? '显示中（点击隐藏）' : '已隐藏（点击显示）'}`
        : '洛雪桌面歌词（未检测到悬浮窗）',
      type: 'checkbox',
      checked: !!dl.visible,
      enabled: !!(dl.supported && dl.found),
      click: async () => {
        if (IS_CAPTURE) return;
        const res = await desktopLyric.toggle();
        if (res && res.state) publishDesktopLyricState(res.state);
      },
    },
    { type: 'separator' },
    { label: '壁纸样式', submenu: styleItems },
    {
      label: `下一套样式（${shortcutLabel('style')}）`,
      click: () => sendCommand('cycle-style'),
    },
    { type: 'separator' },
    { label: `播放 / 暂停（${shortcutLabel('play')}）`, click: () => sendCommand('toggle-play') },
    { label: `上一首（${shortcutLabel('prev')}）`, click: () => sendCommand('prev-track') },
    { label: `下一首（${shortcutLabel('next')}）`, click: () => sendCommand('next-track') },
    { type: 'separator' },
    {
      label: '开机自动启动',
      type: 'checkbox',
      checked: !!config.autoLaunch,
      click: (item) => {
        saveConfig({ autoLaunch: item.checked });
        applyAutoLaunch(item.checked);
        rebuildTray();
        sendConfigToRenderer();
      },
    },
    { type: 'separator' },
    {
      label: '退出听澜',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ];
  tray.setContextMenu(Menu.buildFromTemplate(template));
  const tip = visible ? APP_TITLE : `${APP_TITLE}（已隐藏，单击托盘显示）`;
  tray.setToolTip(tip);
}

function sendConfigToRenderer() {
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
    win.webContents.send('config:changed', { ...config });
  }
}

/* ------------------------------------------------------------------ */
/* 指令与快捷键                                                        */
/* ------------------------------------------------------------------ */

function sendCommand(command, payload) {
  if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return;
  win.webContents.send('app:command', { command, payload });
}

function onShortcut(id) {
  switch (id) {
    case 'toggle':
      toggleVisible();
      break;
    case 'lock':
      toggleClickThrough();
      break;
    case 'play':
      sendCommand('toggle-play');
      break;
    case 'next':
      sendCommand('next-track');
      break;
    case 'prev':
      sendCommand('prev-track');
      break;
    case 'style':
      sendCommand('cycle-style');
      break;
    default:
      break;
  }
}

function accelForDisplay(accel) {
  return String(accel || '')
    .split('+')
    .map((part) => {
      const p = part.trim();
      if (p === 'CommandOrControl' || p === 'CmdOrCtrl' || p === 'Control') return 'Ctrl';
      if (p === 'Right') return '→';
      if (p === 'Left') return '←';
      if (p === 'Space') return '空格';
      return p;
    })
    .join('+');
}

function shortcutLabel(id, fallback) {
  const item = SHORTCUTS.find((s) => s.id === id);
  const actual = shortcutState[id] || (item && item.accel) || fallback || '';
  return accelForDisplay(actual);
}

function registerShortcuts() {
  shortcutState = {};
  if (IS_CAPTURE) {
    // 截图/联调模式不真正注册全局热键，用首选组合占位供界面展示
    for (const item of SHORTCUTS) shortcutState[item.id] = item.accel;
    return;
  }
  for (const item of SHORTCUTS) {
    let used = '';
    for (const accel of [item.accel, ...(item.fallbacks || [])]) {
      try {
        if (globalShortcut.register(accel, () => onShortcut(item.id))) {
          used = accel;
          break;
        }
      } catch (_) {
        /* 该组合不可用，继续尝试备用 */
      }
    }
    shortcutState[item.id] = used;
    if (!used) console.warn(`[听澜] 快捷键不可用（可能被其它程序占用）：${item.label}`);
    else if (used !== item.accel) console.warn(`[听澜] 快捷键 ${item.accel} 被占用，${item.label} 改用 ${used}`);
  }
}

/* ------------------------------------------------------------------ */
/* 洛雪桥接                                                            */
/* ------------------------------------------------------------------ */

function initBridge() {
  bridge = new LxBridge(config.apiPort);
  bridge.on('status', (st) => {
    if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send('lx:status', st);
    }
  });
  bridge.on('event', (ev) => {
    if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send('lx:event', ev);
    }
  });
  bridge.start();
}

const CONTROL_PATHS = {
  play: () => '/play',
  pause: () => '/pause',
  next: () => '/skip-next',
  prev: () => '/skip-prev',
  seek: (value) => `/seek?offset=${encodeURIComponent(Math.max(0, Number(value) || 0).toFixed(3))}`,
  volume: (value) => `/volume?volume=${Math.round(clampNumber(value, 0, 100, 50))}`,
};

async function handleControl(action, value) {
  const builder = CONTROL_PATHS[action];
  if (!builder) return { ok: false, error: 'unsupported-action' };
  try {
    await bridge.request(builder(value));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.code || err.message || 'request-failed' };
  }
}

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

function registerIpc() {
  ipcMain.handle('config:get', () => ({ ...config }));

  ipcMain.handle('config:set', (_event, patch) => {
    const prev = { ...config };
    const allowed = {};
    if (patch && typeof patch === 'object') {
      for (const key of ['style', 'apiPort', 'autoLaunch', 'sensitivity', 'showTranslation']) {
        if (Object.prototype.hasOwnProperty.call(patch, key)) allowed[key] = patch[key];
      }
    }
    saveConfig(allowed);
    if (config.apiPort !== prev.apiPort && bridge) bridge.setPort(config.apiPort);
    if (config.autoLaunch !== prev.autoLaunch) applyAutoLaunch(config.autoLaunch);
    rebuildTray();
    return { ...config };
  });

  ipcMain.handle('lx:snapshot', () => {
    if (!bridge) return { connected: false, port: config.apiPort, error: '', data: {} };
    return { ...bridge.status(), data: { ...bridge.snapshot } };
  });

  ipcMain.handle('lx:request', async (_event, reqPath) => {
    if (!bridge) return { ok: false, error: 'bridge-not-ready' };
    if (
      typeof reqPath !== 'string' ||
      !reqPath.startsWith('/') ||
      reqPath.startsWith('//') ||
      reqPath.length > 256
    ) {
      return { ok: false, error: 'invalid-path' };
    }
    try {
      const raw = await bridge.request(reqPath);
      const isJson = reqPath.startsWith('/status') || reqPath.startsWith('/lyric-all');
      if (isJson) {
        try {
          return { ok: true, data: JSON.parse(raw) };
        } catch (_) {
          return { ok: false, error: 'invalid-json' };
        }
      }
      return { ok: true, data: raw };
    } catch (err) {
      return { ok: false, error: err.code || err.message || 'request-failed' };
    }
  });

  ipcMain.handle('lx:control', (_event, action, value) => handleControl(action, value));

  ipcMain.handle('app:get-state', () => ({
    visible: win ? win.isVisible() : false,
    clickThrough: !!config.clickThrough,
    fullscreen: win && !IS_CAPTURE ? win.isFullScreen() : false,
    shortcuts: SN(shortcutState),
    style: config.style,
    version: app.getVersion(),
    packaged: app.isPackaged,
    capture: IS_CAPTURE,
    forceDemo: FORCE_DEMO,
    platform: process.platform,
  }));

  ipcMain.handle('app:hide', () => {
    hideWindow();
    return true;
  });

  ipcMain.handle('app:show', () => {
    showWindow({ unlock: false });
    return true;
  });

  ipcMain.handle('app:set-click-through', (_event, enabled) => setClickThrough(enabled, 'ui'));

  ipcMain.handle('app:toggle-click-through', () => toggleClickThrough());

  // 洛雪桌面歌词开关（显示 / 隐藏洛雪自带的桌面歌词悬浮窗）
  ipcMain.handle('desktop-lyric:get', () => desktopLyricState());

  ipcMain.handle('desktop-lyric:set', async (_event, visible) => {
    if (IS_CAPTURE && !LYRIC_TEST) {
      return { ok: true, changed: false, state: { supported: true, found: true, visible: !!visible } };
    }
    const res = await desktopLyric.setVisible(!!visible);
    if (res && res.state) publishDesktopLyricState(res.state);
    return res;
  });

  ipcMain.handle('desktop-lyric:toggle', async () => {
    if (IS_CAPTURE && !LYRIC_TEST) {
      return { ok: true, changed: false, state: { supported: true, found: true, visible: false } };
    }
    const res = await desktopLyric.toggle();
    if (res && res.state) publishDesktopLyricState(res.state);
    return res;
  });

  ipcMain.on('app:quit', () => {
    isQuitting = true;
    app.quit();
  });

  ipcMain.on('app:tray-tip', (_event, tip) => {
    if (!tray || typeof tip !== 'string' || !tip.trim()) return;
    const clean = tip.trim().slice(0, 120);
    tray.setToolTip(win && win.isVisible() ? clean : `${APP_TITLE}（已隐藏）`);
  });
}

function SN(state) {
  const out = {};
  for (const item of SHORTCUTS) {
    const used = state[item.id] || '';
    out[item.id] = {
      accel: used || item.accel,
      preferred: item.accel,
      label: item.label,
      registered: !!used,
    };
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 截图验收（仅在 TL_CAPTURE_DIR 下启用）                              */
/* ------------------------------------------------------------------ */

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cdpCall(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_resolve, reject) => setTimeout(() => reject(new Error(label + ' 超时')), ms)),
  ]);
}

/**
 * 隐藏窗口会被系统限制在显示器工作区内；用 DevTools 协议把渲染视口固定为
 * 目标尺寸（默认 1920x1080），保证截图与任意 16:9 屏幕上的真实布局一致。
 * 注意：必须先 Page.enable 再 setVisibleSize，否则隐藏窗口的截图不会出帧。
 */
async function setupCaptureViewport() {
  const width = parseInt(process.env.TL_CAPTURE_W || '1920', 10) || 1920;
  const height = parseInt(process.env.TL_CAPTURE_H || '1080', 10) || 1080;
  try {
    const dbg = win.webContents.debugger;
    if (!dbg.isAttached()) dbg.attach('1.3');
    await cdpCall(dbg.sendCommand('Page.enable'), 3000, 'Page.enable');
    await cdpCall(
      dbg.sendCommand('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
        screenWidth: width,
        screenHeight: height,
      }),
      3000,
      'setDeviceMetricsOverride',
    );
    await cdpCall(dbg.sendCommand('Emulation.setVisibleSize', { width, height }), 3000, 'setVisibleSize');
    await delay(420);
    console.log('[capture] 视口仿真就绪：' + width + 'x' + height);
  } catch (err) {
    console.warn('[capture] 视口仿真失败，使用窗口实际尺寸：', err.message);
  }
}

async function captureTo(file) {
  // 视口已由 setupCaptureViewport 固定，capturePage 会按仿真后的完整视口出图
  const image = await win.webContents.capturePage();
  fs.writeFileSync(file, image.toPNG());
  return image.getSize();
}

async function runCapture() {
  if (captureRunning) return;
  captureRunning = true;
  try {
    fs.mkdirSync(CAPTURE_DIR, { recursive: true });
    await setupCaptureViewport();
    const js = (code) => win.webContents.executeJavaScript(code, true);
    for (let i = 0; i < 80; i += 1) {
      const ready = await js('!!(window.__tlCapture && window.__tlCapture.ready())').catch(() => false);
      if (ready) break;
      await delay(100);
    }
    await delay(500);

    const liveSpecs = [
      { style: 'starlight', file: '01-starlight.png', progress: 35.2 },
      { style: 'cyber', file: '02-cyber.png', progress: 30.4 },
      { style: 'cozy', file: '03-cozy.png', progress: 27.6 },
      { style: 'rainbow', file: '04-rainbow.png', progress: 31.2 },
      { style: 'ink', file: '05-ink.png', progress: 34.4 },
    ];

    for (const spec of liveSpecs) {
      await js(
        `window.__tlCapture.prepare(${JSON.stringify(spec.style)}, { chrome: false, demo: true, progress: ${spec.progress} })`,
      );
      await delay(450);
      await js('window.__tlCapture.tick()');
      await delay(120);
      await captureTo(path.join(CAPTURE_DIR, spec.file));
    }

    // 带控制条的主视觉
    await js(`window.__tlCapture.prepare('starlight', { chrome: true, demo: true, progress: 35.2, panel: 'style', desktopLyric: true })`);
    await delay(450);
    await js('window.__tlCapture.tick()');
    await delay(120);
    await captureTo(path.join(CAPTURE_DIR, '00-controls.png'));

    // 样式选择浮层
    await js(`window.__tlCapture.prepare('cyber', { chrome: true, panel: 'style', demo: true, progress: 30.4 })`);
    await delay(350);
    await js('window.__tlCapture.tick()');
    await delay(100);
    await captureTo(path.join(CAPTURE_DIR, '06-style-panel.png'));

    // 连接引导
    await js(`window.__tlCapture.prepare('starlight', { chrome: false, demo: true, progress: 35.2, onboarding: true })`);
    await delay(350);
    await js('window.__tlCapture.tick()');
    await delay(100);
    await captureTo(path.join(CAPTURE_DIR, '07-onboarding.png'));

    // 设置面板示例：打开洛雪桌面歌词开关的显示状态
    await js(`window.__tlCapture.prepare('ink', { chrome: true, panel: 'settings', demo: true, progress: 34.4, desktopLyric: true })`);
    await delay(350);
    await js('window.__tlCapture.tick()');
    await delay(100);
    await captureTo(path.join(CAPTURE_DIR, '08-settings.png'));

    // 穿透提示
    await js(`window.__tlCapture.prepare('cozy', { chrome: false, demo: true, progress: 27.6, toast: '已开启点击穿透 · 按 Ctrl+Alt+T 解锁' })`);
    await delay(350);
    await js('window.__tlCapture.tick()');
    await delay(100);
    await captureTo(path.join(CAPTURE_DIR, '09-clickthrough-toast.png'));

    console.log('[capture] done:', CAPTURE_DIR);
    isQuitting = true;
    app.exit(0);
  } catch (err) {
    console.error('[capture] failed:', err);
    isQuitting = true;
    app.exit(1);
  }
}

/* ------------------------------------------------------------------ */
/* 洛雪桌面歌词开关联调（TL_LYRIC_TEST=1，隐藏窗口真实切换并恢复原状）    */
/* ------------------------------------------------------------------ */

async function runLyricTest() {
  if (captureRunning) return;
  captureRunning = true;
  const report = { ok: false, skipped: '', steps: [], error: '' };
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const initial = desktopLyric.status();
  try {
    fs.mkdirSync(CAPTURE_DIR, { recursive: true });
    for (let i = 0; i < 80; i += 1) {
      const ready = await js('!!(window.__tlCapture && window.__tlCapture.ready())').catch(() => false);
      if (ready) break;
      await delay(100);
    }
    await delay(300);
    report.steps.push({ step: 'initial', ...initial });

    if (!initial.supported || !initial.found) {
      report.ok = true;
      report.skipped = initial.supported ? 'lyric-window-not-found' : 'unsupported';
    } else {
      const waitStatus = async (visible, label) => {
        const end = Date.now() + 2500;
        let last = null;
        while (Date.now() < end) {
          last = desktopLyric.status();
          if (last.found && last.visible === visible) return last;
          await delay(60);
        }
        throw new Error(
          `桌面歌词窗口未按预期${visible ? '显示' : '隐藏'}（${label}）：` + JSON.stringify(last),
        );
      };
      const probe = () =>
        js(`(() => {
          const btn = document.getElementById('btnDesktopLyric');
          const sw = document.getElementById('swDesktopLyric');
          const st = document.getElementById('desktopLyricStatus');
          const pop = document.getElementById('settingsPopover');
          return {
            pressed: btn ? btn.getAttribute('aria-pressed') : '',
            on: btn ? btn.classList.contains('is-on') : false,
            title: btn ? btn.title : '',
            swChecked: sw ? !!sw.checked : null,
            swDisabled: sw ? !!sw.disabled : null,
            statusText: st ? st.textContent : '',
            panelOpen: pop ? !pop.hidden : false,
          };
        })()`);

      // 1) 点击顶部对话气泡按钮：真实显示 / 隐藏洛雪桌面歌词
      const target = !initial.visible;
      await js(`document.getElementById('btnDesktopLyric').click(); true`);
      await waitStatus(target, '按钮切换');
      await delay(280);
      let ui = await probe();
      report.steps.push({ step: 'button-toggle', targetVisible: target, ui });
      if (ui.pressed !== String(target) || ui.on !== target) {
        throw new Error('顶部按钮状态不同步：' + JSON.stringify(ui));
      }

      // 2) 打开设置面板：开关、状态文字应与真实窗口同步；再用开关切回原状
      await js(`document.getElementById('btnSettings').click(); true`);
      await delay(240);
      ui = await probe();
      report.steps.push({ step: 'settings-open', ui });
      if (!ui.panelOpen) throw new Error('设置面板没有打开');
      if (ui.swChecked !== target || ui.swDisabled) {
        throw new Error('设置开关状态不同步：' + JSON.stringify(ui));
      }
      const expectText = target ? '显示中' : '已隐藏';
      if (ui.statusText !== expectText) {
        throw new Error(`状态文字应为“${expectText}”，实际为“${ui.statusText}”`);
      }

      await js(`document.getElementById('swDesktopLyric').click(); true`);
      await waitStatus(initial.visible, '设置开关切回');
      await delay(280);
      ui = await probe();
      report.steps.push({ step: 'switch-restore', ui });
      if (ui.swChecked !== initial.visible || ui.pressed !== String(initial.visible)) {
        throw new Error('恢复后的开关状态不同步：' + JSON.stringify(ui));
      }
      await js(`document.getElementById('btnDoneSettings').click(); true`);
      await delay(140);
      report.ok = desktopLyric.status().visible === initial.visible;
      if (!report.ok) report.error = '桌面歌词窗口未恢复到测试前状态';
    }
  } catch (err) {
    report.error = String((err && err.message) || err);
  } finally {
    // 无论成功失败，都尽量把洛雪桌面歌词恢复成测试前的可见状态
    if (initial.supported && initial.found) {
      try {
        const cur = desktopLyric.status();
        if (cur.found && cur.visible !== initial.visible) {
          await desktopLyric.setVisible(initial.visible);
        }
      } catch (_) {
        /* ignore */
      }
    }
  }
  try {
    fs.writeFileSync(path.join(CAPTURE_DIR, 'lyric-report.json'), JSON.stringify(report, null, 2), 'utf8');
  } catch (_) {
    /* ignore */
  }
  console.log('[lyric-test] ' + JSON.stringify(report));
  isQuitting = true;
  app.exit(report.ok ? 0 : 1);
}

/* ------------------------------------------------------------------ */
/* 直播联调（TL_CAPTURE_DIR + TL_LIVE_TEST=1，隐藏窗口跑完整流程）          */
/* ------------------------------------------------------------------ */

async function runLiveTest() {
  if (captureRunning) return;
  captureRunning = true;
  const report = { ok: false, steps: [], error: '' };
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const probe = () =>
    js(
      `(() => {
        const app = document.getElementById('app');
        const scene = document.querySelector('.scene.is-active');
        const pick = (sel) => { const el = scene && scene.querySelector(sel); return el ? el.textContent.trim() : ''; };
        const c = scene ? getComputedStyle(scene).getPropertyValue('--p').trim() : '';
        return {
          source: app ? app.dataset.source : '',
          lyric: app ? app.dataset.lyric : '',
          playing: app ? app.dataset.playing : '',
          style: app ? app.dataset.style : '',
          scene: scene ? scene.dataset.scene : '',
          label: (document.getElementById('styleLabel') || {}).textContent || '',
          title: pick('.track-title'),
          artist: pick('[data-bind="artist"]'),
          slot0: pick('.slot-0'),
          trans: pick('.lyric-trans'),
          p: c,
        };
      })()`,
    ).catch(() => null);

  const waitFor = async (predicate, timeout, label) => {
    const end = Date.now() + timeout;
    let last = null;
    while (Date.now() < end) {
      last = await probe();
      if (last && predicate(last)) return last;
      await delay(220);
    }
    throw new Error('timeout waiting for ' + label + ': ' + JSON.stringify(last));
  };

  try {
    fs.mkdirSync(CAPTURE_DIR, { recursive: true });
    await setupCaptureViewport();
    const first = await waitFor(
      (p) => p.source === 'live' && p.lyric === 'ready' && !!p.slot0,
      20000,
      'live lyrics',
    );
    report.steps.push({ step: 'live-ready', ...first });
    await delay(1100);
    await captureTo(path.join(CAPTURE_DIR, '10-live.png'));

    if (process.env.TL_LIVE_READONLY === '1') {
      // 只读联调（连接真实的洛雪音乐时）：只确认画面与歌词，不发送任何控制指令
      await delay(1700);
      const again = await probe();
      report.steps.push({ step: 'readonly-recheck', ...again });
      if (!again || again.source !== 'live' || again.lyric !== 'ready' || !again.slot0) {
        throw new Error('readonly recheck failed');
      }
    } else {
    // 暂停
    await js(`document.querySelector('[data-action="toggle"]').click(); true`);
    const paused = await waitFor((p) => p.playing === 'false', 6000, 'paused');
    // 隐藏窗口在暂停后不会立即重新合成表面，这里不截图，以 DOM 的 data-playing 为准
    report.steps.push({ step: 'toggle-pause', playing: paused.playing });

    // 继续播放，并确认进度在推进
    await js(`document.querySelector('[data-action="toggle"]').click(); true`);
    const resumed = await waitFor((p) => p.playing === 'true', 6000, 'resumed');
    await delay(1400);
    const later = await probe();
    const dp = parseFloat(later.p) - parseFloat(paused.p);
    report.steps.push({ step: 'toggle-play', playing: resumed.playing, progressDelta: Number(dp.toFixed(4)) });
    if (!(dp > 0)) throw new Error('progress did not advance after resume: ' + dp);

    // 下一首
    await js(`document.querySelector('[data-action="next"]').click(); true`);
    const next = await waitFor(
      (p) => !!p.title && p.title !== first.title && p.lyric === 'ready' && !!p.slot0,
      9000,
      'next track',
    );
    await delay(400);
    await captureTo(path.join(CAPTURE_DIR, '12-live-next.png'));
    report.steps.push({ step: 'next-track', ...next });

    // 通过顶部样式按钮切换样式（直播模式下只换皮）
    await js(`document.getElementById('btnStyle').click(); true`);
    await delay(220);
    await js(
      `(() => { const b = document.querySelector('.style-item[data-style-id="cyber"]'); if (b) b.click(); return true; })()`,
    );
    const restyled = await waitFor(
      (p) => p.style === 'cyber' && p.scene === 'cyber' && p.label === '赛博霓虹' && p.title === next.title,
      5000,
      'style switch',
    );
    // 隐藏窗口不会为后续帧重新合成表面，换样式后的画面以 DOM 状态为准（scene / label / 歌词槽）
    report.steps.push({
      step: 'style-switch',
      style: restyled.style,
      scene: restyled.scene,
      label: restyled.label,
      title: restyled.title,
      slot0: restyled.slot0,
    });
    }

    report.ok = true;
  } catch (err) {
    report.error = String((err && err.message) || err);
  }
  try {
    fs.writeFileSync(path.join(CAPTURE_DIR, 'live-report.json'), JSON.stringify(report, null, 2), 'utf8');
  } catch (_) {
    /* ignore */
  }
  console.log('[live-test] ' + JSON.stringify(report));
  isQuitting = true;
  app.exit(report.ok ? 0 : 1);
}

/* ------------------------------------------------------------------ */
/* 启动与退出                                                          */
/* ------------------------------------------------------------------ */

const gotLock = IS_CAPTURE || app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    // 再次启动程序：把壁纸找回来并恢复为可点击状态
    showWindow({ unlock: true });
  });

  app.whenReady().then(() => {
    loadConfig();
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));

    registerIpc();
    initBridge();
    registerShortcuts();

    if (IS_CAPTURE) {
      console.log(
        `[capture] desktopLyric supported=${desktopLyric.isSupported()}${desktopLyric.error ? ` error=${desktopLyric.error}` : ''}`,
      );
      createCaptureWindow();
    } else {
      if (config.autoLaunch) applyAutoLaunch(true);
      createMainWindow();
      ensureTray();
      startDesktopLyricWatch();
    }

    screen.on('display-metrics-changed', () => {
      if (!IS_CAPTURE) {
        clearTimeout(fitPrimaryDisplay._timer);
        fitPrimaryDisplay._timer = setTimeout(fitPrimaryDisplay, 350);
      }
    });
    screen.on('display-removed', () => {
      if (!IS_CAPTURE) setTimeout(fitPrimaryDisplay, 350);
    });
  });

  app.on('window-all-closed', () => {
    if (IS_CAPTURE || isQuitting) app.quit();
  });

  app.on('activate', () => {
    showWindow({ unlock: false });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (bridge) bridge.stop();
    if (stopDesktopLyricWatch) {
      stopDesktopLyricWatch();
      stopDesktopLyricWatch = null;
    }
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });
}
