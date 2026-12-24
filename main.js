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
  powerSaveBlocker,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { LxBridge } = require('./lib/lx-bridge');
const desktopLyric = require('./lib/desktop-lyric');
const playMode = require('./lib/lx-play-mode');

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
// TL_KEEP_AWAKE_TEST=1：隐藏窗口走一遍"屏幕常亮"开关（确认系统阻止器随开关启停）
const KEEP_AWAKE_TEST = IS_CAPTURE && process.env.TL_KEEP_AWAKE_TEST === '1';
// TL_LYRIC_AUTO_TEST=1：隐藏窗口走一遍"桌面歌词跟随壁纸显示/隐藏"的自动切换
const LYRIC_AUTO_TEST = IS_CAPTURE && process.env.TL_LYRIC_AUTO_TEST === '1';
// TL_PLAY_MODE_TEST=1：隐藏窗口走一遍"切换洛雪播放方式"的真实操作（切换后恢复原方式）
const PLAY_MODE_TEST = IS_CAPTURE && process.env.TL_PLAY_MODE_TEST === '1';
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

const DEFAULT_CONFIG = {
  style: 'starlight',
  apiPort: 23330,
  autoLaunch: false,
  sensitivity: 1,
  showTranslation: true,
  clickThrough: false,
  keepAwake: true,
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
let stopPlayModeWatch = null;
let powerBlockerId = null;
let desktopLyricSync = Promise.resolve();
let desktopLyricRestoredOnQuit = false;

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
  // 旧配置里没有这个字段时默认开启：运行期间保持屏幕不熄灭
  out.keepAwake = src.keepAwake !== false;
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
/* 屏幕常亮（运行期间阻止显示器自动熄屏 / 空闲休眠）                       */
/* ------------------------------------------------------------------ */

function keepAwakeActive() {
  return powerBlockerId != null && powerSaveBlocker.isStarted(powerBlockerId);
}

function syncKeepAwake() {
  const shouldKeep = (!IS_CAPTURE || KEEP_AWAKE_TEST) && !isQuitting && config.keepAwake !== false;
  if (shouldKeep) {
    if (keepAwakeActive()) return;
    try {
      powerBlockerId = powerSaveBlocker.start('prevent-display-sleep');
      console.log('[听澜] 已开启屏幕常亮（阻止显示器休眠）');
    } catch (err) {
      powerBlockerId = null;
      console.warn('[听澜] 开启屏幕常亮失败：', err.message);
    }
    return;
  }
  if (powerBlockerId != null) {
    try {
      if (powerSaveBlocker.isStarted(powerBlockerId)) powerSaveBlocker.stop(powerBlockerId);
    } catch (_) {
      /* ignore */
    }
    powerBlockerId = null;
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
  attachDesktopLyricAutoSync(win);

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
  // 自动跟随联调时也挂上真实窗口的显示 / 隐藏监听，确保测试走的是同一条链路
  if (LYRIC_AUTO_TEST) attachDesktopLyricAutoSync(win);

  win.webContents.once('did-finish-load', () => {
    if (PLAY_MODE_TEST) runPlayModeTest();
    else if (KEEP_AWAKE_TEST) runKeepAwakeTest();
    else if (LYRIC_AUTO_TEST) runLyricAutoTest();
    else if (LYRIC_TEST) runLyricTest();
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

/** 截图 / 联调模式不触碰真实洛雪，返回稳定的占位状态（桌面歌词相关联调除外） */
function desktopLyricState() {
  if (IS_CAPTURE && !LYRIC_TEST && !LYRIC_AUTO_TEST) return { supported: true, found: true, visible: false };
  return desktopLyric.status();
}

function publishDesktopLyricState(st) {
  if (!st) return;
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
    win.webContents.send('desktop-lyric:state', st);
  }
  if (tray) rebuildTray();
}

/**
 * 自动策略：听澜壁纸显示时隐藏洛雪桌面歌词；隐藏到托盘或退出时恢复显示。
 * 所有自动切换串行执行，避免显示/隐藏事件与退出恢复互相覆盖。
 */
function applyDesktopLyricVisible(wanted, reason = 'auto') {
  if (IS_CAPTURE && !LYRIC_AUTO_TEST) return Promise.resolve(null);
  if (!desktopLyric.isSupported()) return Promise.resolve(null);
  const target = !!wanted;
  desktopLyricSync = desktopLyricSync
    .then(async () => {
      const res = await desktopLyric.setVisible(target);
      if (res && res.state) publishDesktopLyricState(res.state);
      if (res && res.ok && res.changed) {
        console.log(`[听澜] 洛雪桌面歌词已${target ? '显示' : '隐藏'}（${reason}）`);
      }
      return res;
    })
    .catch((err) => {
      console.warn('[听澜] 同步洛雪桌面歌词失败：', (err && err.message) || err);
      return null;
    });
  return desktopLyricSync;
}

/**
 * 窗口显示 / 隐藏时自动切换洛雪桌面歌词。
 * 以事件本身为准（show → 隐藏洛雪桌面歌词；hide → 恢复显示），
 * 不依赖事件触发瞬间 win.isVisible() 是否已更新。
 */
function attachDesktopLyricAutoSync(target) {
  target.on('show', () => applyDesktopLyricVisible(false, 'wallpaper-shown'));
  target.on('hide', () => applyDesktopLyricVisible(true, 'wallpaper-hidden'));
}

function startDesktopLyricWatch() {
  if (IS_CAPTURE || stopDesktopLyricWatch) return;
  stopDesktopLyricWatch = desktopLyric.watch((st) => {
    publishDesktopLyricState(st);
  });
}

/* ------------------------------------------------------------------ */
/* 洛雪播放方式（读取 / 切换洛雪音乐自己的切歌方式）                     */
/* ------------------------------------------------------------------ */

/** 截图 / 联调模式不触碰真实洛雪，返回稳定的占位状态（播放方式联调除外） */
function playModeState() {
  if (IS_CAPTURE && !PLAY_MODE_TEST) {
    return { supported: true, found: true, mode: 'listLoop', configOk: true };
  }
  return playMode.status();
}

function publishPlayModeState(st) {
  if (!st) return;
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
    win.webContents.send('play-mode:state', st);
  }
  if (tray) rebuildTray();
}

function startPlayModeWatch() {
  if (IS_CAPTURE || stopPlayModeWatch) return;
  stopPlayModeWatch = playMode.watch((st) => publishPlayModeState(st), 1500);
}

async function setPlayModeFromTray(mode) {
  if (IS_CAPTURE) return;
  const res = await playMode.setMode(mode);
  if (res && res.state) publishPlayModeState(res.state);
  if (res && res.ok && res.changed) {
    console.log(`[听澜] 洛雪播放方式已切换为 ${playMode.MODE_LABELS[mode] || mode}`);
  } else if (res && !res.ok) {
    console.warn(`[听澜] 切换洛雪播放方式失败：${res.reason}`);
  }
  if (res && res.state) rebuildTray();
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
  const pm = playModeState();
  const pmLabel = pm.mode ? playMode.MODE_LABELS[pm.mode] || pm.mode : '';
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
    {
      label: pmLabel ? `播放方式：${pmLabel}` : '歌曲播放方式',
      submenu: playMode.MODES.map((m) => ({
        label: playMode.MODE_LABELS[m] || m,
        type: 'radio',
        checked: pm.mode === m,
        enabled: !!(pm.supported && pm.found && pm.configOk),
        click: () => {
          setPlayModeFromTray(m);
        },
      })),
    },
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
      for (const key of ['style', 'apiPort', 'autoLaunch', 'sensitivity', 'showTranslation', 'keepAwake']) {
        if (Object.prototype.hasOwnProperty.call(patch, key)) allowed[key] = patch[key];
      }
    }
    saveConfig(allowed);
    if (config.apiPort !== prev.apiPort && bridge) bridge.setPort(config.apiPort);
    if (config.autoLaunch !== prev.autoLaunch) applyAutoLaunch(config.autoLaunch);
    if (config.keepAwake !== prev.keepAwake) syncKeepAwake();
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
    keepAwake: keepAwakeActive(),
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

  // 洛雪播放方式（列表循环 / 随机播放 / 顺序播放 / 单曲循环 / 播完即停）
  ipcMain.handle('play-mode:get', () => playModeState());

  ipcMain.handle('play-mode:set', async (_event, mode) => {
    if (IS_CAPTURE && !PLAY_MODE_TEST) {
      const wanted = playMode.normalizeMode(mode);
      const base = playModeState();
      if (!wanted) return { ok: false, reason: 'invalid-mode', state: base };
      return { ok: true, changed: false, mode: wanted, state: { ...base, mode: wanted } };
    }
    const res = await playMode.setMode(mode);
    if (res && res.state) publishPlayModeState(res.state);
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
      { style: 'mirrorlake', file: '11-mirrorlake.png', progress: 36.8 },
      { style: 'startrail', file: '12-startrail.png', progress: 41.8 },
      { style: 'firefly', file: '13-firefly.png', progress: 34.2 },
      { style: 'aurora', file: '14-aurora.png', progress: 43.6 },
      { style: 'sonar', file: '15-sonar.png', progress: 33.6 },
      { style: 'jelly', file: '16-jelly.png', progress: 31.8 },
      { style: 'garden', file: '17-garden.png', progress: 33.6 },
      { style: 'mist', file: '18-mist.png', progress: 37.4 },
      { style: 'sunsetcity', file: '19-sunsetcity.png', progress: 33.2 },
      { style: 'retro', file: '20-retro.png', progress: 36.4 },
      { style: 'study', file: '21-study.png', progress: 37.0 },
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

    // 播放方式浮层
    await js(`window.__tlCapture.prepare('cyber', { chrome: true, panel: 'playmode', demo: true, progress: 30.4, playMode: 'random' })`);
    await delay(350);
    await js('window.__tlCapture.tick()');
    await delay(100);
    await captureTo(path.join(CAPTURE_DIR, '10-playmode-panel.png'));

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
/* 洛雪桌面歌词自动跟随联调（TL_LYRIC_AUTO_TEST=1）                      */
/* 壁纸显示 → 隐藏洛雪桌面歌词；隐藏到托盘 → 恢复显示；退出 → 恢复显示     */
/* ------------------------------------------------------------------ */

async function runLyricAutoTest() {
  if (captureRunning) return;
  captureRunning = true;
  const report = { ok: false, skipped: '', steps: [], error: '' };
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const initial = desktopLyric.status();
  const waitVisible = async (want, label) => {
    const end = Date.now() + 3200;
    let last = null;
    while (Date.now() < end) {
      last = desktopLyric.status();
      if (last.found && last.visible === want) return last;
      await delay(60);
    }
    throw new Error(`洛雪桌面歌词未按预期${want ? '显示' : '隐藏'}（${label}）：` + JSON.stringify(last));
  };
  const uiProbe = () =>
    js(`(() => {
      const btn = document.getElementById('btnDesktopLyric');
      const sw = document.getElementById('swDesktopLyric');
      const st = document.getElementById('desktopLyricStatus');
      return {
        pressed: btn ? btn.getAttribute('aria-pressed') : '',
        on: btn ? btn.classList.contains('is-on') : false,
        swChecked: sw ? !!sw.checked : null,
        statusText: st ? st.textContent : '',
      };
    })()`);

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
      // 基线：模拟听澜启动前洛雪桌面歌词处于显示状态
      await desktopLyric.setVisible(true);
      await waitVisible(true, '基线');

      // 1) 听澜窗口显示 → 自动隐藏洛雪桌面歌词（窗口全透明并移出屏幕，避免打断桌面）
      win.setOpacity(0);
      win.setPosition(-4000, -4000);
      win.show();
      await waitVisible(false, '壁纸显示时');
      await delay(180);
      let ui = await uiProbe();
      report.steps.push({ step: 'window-shown', lxVisible: desktopLyric.status().visible, ui });
      if (ui.pressed !== 'false' || ui.on || ui.swChecked !== false) {
        throw new Error('壁纸显示后界面仍显示桌面歌词为开启：' + JSON.stringify(ui));
      }

      // 2) 隐藏到托盘 → 自动恢复显示洛雪桌面歌词
      win.hide();
      await waitVisible(true, '隐藏到托盘');
      await delay(180);
      ui = await uiProbe();
      report.steps.push({ step: 'hidden-to-tray', lxVisible: desktopLyric.status().visible, ui });
      if (ui.pressed !== 'true' || !ui.on || ui.swChecked !== true) {
        throw new Error('隐藏到托盘后界面未显示桌面歌词为开启：' + JSON.stringify(ui));
      }

      // 3) 再次显示壁纸 → 再次自动隐藏
      win.show();
      await waitVisible(false, '再次显示');
      report.steps.push({ step: 'shown-again', lxVisible: desktopLyric.status().visible });

      // 4) 走真实退出流程：由 before-quit 恢复显示，父脚本在进程退出后再核对一次
      report.steps.push({ step: 'quit-requested', lxVisible: desktopLyric.status().visible });
      report.ok = true;
    }
  } catch (err) {
    report.error = String((err && err.message) || err);
  } finally {
    if (!report.ok) {
      try {
        if (initial.supported && initial.found) {
          const cur = desktopLyric.status();
          if (cur.found && cur.visible !== initial.visible) await desktopLyric.setVisible(initial.visible);
        }
      } catch (_) {
        /* ignore */
      }
    }
  }
  try {
    fs.writeFileSync(path.join(CAPTURE_DIR, 'lyric-auto-report.json'), JSON.stringify(report, null, 2), 'utf8');
  } catch (_) {
    /* ignore */
  }
  console.log('[lyric-auto-test] ' + JSON.stringify(report));
  if (!report.ok) {
    isQuitting = true;
    app.exit(1);
    return;
  }
  // 交给真实退出路径：before-quit 会把洛雪桌面歌词恢复为显示
  app.quit();
}

/* ------------------------------------------------------------------ */
/* 屏幕常亮开关联调（TL_KEEP_AWAKE_TEST=1，隐藏窗口验证阻止器随开关启停）   */
/* ------------------------------------------------------------------ */

async function runKeepAwakeTest() {
  if (captureRunning) return;
  captureRunning = true;
  const report = { ok: false, steps: [], error: '' };
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const initialKeep = config.keepAwake;
  try {
    fs.mkdirSync(CAPTURE_DIR, { recursive: true });
    for (let i = 0; i < 80; i += 1) {
      const ready = await js('!!(window.__tlCapture && window.__tlCapture.ready())').catch(() => false);
      if (ready) break;
      await delay(100);
    }
    await delay(300);

    const probe = () =>
      js(`(() => {
        const sw = document.getElementById('swKeepAwake');
        const pop = document.getElementById('settingsPopover');
        return {
          checked: sw ? !!sw.checked : null,
          disabled: sw ? !!sw.disabled : null,
          panelOpen: pop ? !pop.hidden : false,
        };
      })()`);
    const readDisk = () => {
      try {
        return JSON.parse(fs.readFileSync(configPath, 'utf8'));
      } catch (_) {
        return {};
      }
    };
    const snapshot = async () => ({
      keepAwake: config.keepAwake,
      blockerActive: keepAwakeActive(),
      disk: !!readDisk().keepAwake,
      ui: await probe(),
    });

    // 1) 启动后默认开启：系统电源阻止器正在运行
    const initial = await snapshot();
    report.steps.push({ step: 'initial', ...initial });
    if (initial.keepAwake !== true || !initial.blockerActive) {
      throw new Error('启动后屏幕常亮未生效：' + JSON.stringify(initial));
    }

    // 2) 打开设置面板：开关应处于开启状态
    await js(`document.getElementById('btnSettings').click(); true`);
    await delay(240);
    const opened = await snapshot();
    report.steps.push({ step: 'settings-open', ...opened });
    if (!opened.ui.panelOpen) throw new Error('设置面板没有打开');
    if (opened.ui.checked !== true || opened.ui.disabled) {
      throw new Error('设置面板里的屏幕常亮开关状态不对：' + JSON.stringify(opened.ui));
    }

    const waitFor = async (want, label) => {
      const end = Date.now() + 2500;
      let last = null;
      while (Date.now() < end) {
        last = await snapshot();
        if (last.keepAwake === want && last.blockerActive === want && last.disk === want && last.ui.checked === want) {
          return last;
        }
        await delay(60);
      }
      throw new Error(`屏幕常亮开关未按预期${want ? '开启' : '关闭'}（${label}）：` + JSON.stringify(last));
    };

    // 3) 点击开关关闭：阻止器停止、配置写入 false
    await js(`document.getElementById('swKeepAwake').click(); true`);
    const off = await waitFor(false, '关闭开关');
    report.steps.push({ step: 'toggle-off', ...off });

    // 4) 再次点击打开：阻止器恢复、配置写入 true
    await js(`document.getElementById('swKeepAwake').click(); true`);
    const on = await waitFor(true, '重新开启');
    report.steps.push({ step: 'toggle-on', ...on });

    await js(`document.getElementById('btnDoneSettings').click(); true`);
    await delay(140);
    report.ok = true;
  } catch (err) {
    report.error = String((err && err.message) || err);
  } finally {
    // 无论成功失败都恢复到测试前的配置与阻止器状态
    try {
      saveConfig({ keepAwake: initialKeep });
      syncKeepAwake();
    } catch (_) {
      /* ignore */
    }
  }
  try {
    fs.writeFileSync(path.join(CAPTURE_DIR, 'keep-awake-report.json'), JSON.stringify(report, null, 2), 'utf8');
  } catch (_) {
    /* ignore */
  }
  console.log('[keep-awake-test] ' + JSON.stringify(report));
  isQuitting = true;
  syncKeepAwake();
  app.exit(report.ok ? 0 : 1);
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
/* 洛雪播放方式联调（TL_PLAY_MODE_TEST=1）                               */
/* 隐藏窗口打开控制条浮层 → 选目标方式 → 核对真实配置与界面 → 切回原方式  */
/* ------------------------------------------------------------------ */

async function runPlayModeTest() {
  if (captureRunning) return;
  captureRunning = true;
  const report = { ok: false, skipped: '', steps: [], error: '' };
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const initial = playMode.status();
  const waitMode = async (want, timeoutMs = 6000) => {
    const end = Date.now() + timeoutMs;
    let last = null;
    while (Date.now() < end) {
      last = playMode.status();
      if (last.mode === want) return last;
      await delay(90);
    }
    throw new Error(`洛雪播放方式未切换为 ${want}：` + JSON.stringify(last));
  };
  const probe = () =>
    js(`(() => {
      const app = document.getElementById('app');
      const btn = document.getElementById('btnPlayMode');
      const pop = document.getElementById('playModePopover');
      const st = document.getElementById('playModeStatus');
      const items = Array.from(document.querySelectorAll('[data-playmode-option]'));
      const current = items.find((el) => el.getAttribute('aria-checked') === 'true');
      const checked = items.find((el) => el.classList.contains('is-current'));
      return {
        appMode: app ? app.dataset.playmode || '' : '',
        btnTitle: btn ? btn.title : '',
        panelOpen: pop ? !pop.hidden : false,
        optionCount: items.length,
        currentOption: current ? current.dataset.playmodeOption : '',
        checkedOption: checked ? checked.dataset.playmodeOption : '',
        statusText: st ? st.textContent : '',
      };
    })()`);
  const clickOption = (mode) =>
    js(`(() => {
      const el = document.querySelector('[data-playmode-option="${mode}"]');
      if (!el) return false;
      el.click();
      return true;
    })()`);

  try {
    fs.mkdirSync(CAPTURE_DIR, { recursive: true });
    for (let i = 0; i < 80; i += 1) {
      const ready = await js('!!(window.__tlCapture && window.__tlCapture.ready())').catch(() => false);
      if (ready) break;
      await delay(100);
    }
    await delay(300);
    report.initial = initial;
    report.steps.push({ step: 'initial', ...initial });

    if (!initial.supported) {
      report.ok = true;
      report.skipped = 'unsupported';
    } else if (!initial.configOk) {
      report.ok = true;
      report.skipped = 'lx-config-not-found';
    } else if (!initial.found) {
      report.ok = true;
      report.skipped = 'lx-window-not-found';
    } else if (!initial.mode) {
      report.ok = true;
      report.skipped = 'lx-mode-unknown';
    } else {
      const target = initial.mode === 'random' ? 'singleLoop' : 'random';

      // 1) 点击控制条播放方式按钮：弹出 5 个选项，当前方式高亮
      await js(`document.getElementById('btnPlayMode').click(); true`);
      await delay(280);
      let ui = await probe();
      report.steps.push({ step: 'panel-open', ui });
      if (!ui.panelOpen) throw new Error('播放方式浮层没有打开');
      if (ui.optionCount !== 5) throw new Error('播放方式选项数量不是 5：' + ui.optionCount);
      if (ui.currentOption !== initial.mode) {
        throw new Error(`当前高亮项应为 ${initial.mode}，实际为 ${ui.currentOption}`);
      }
      if (ui.appMode !== initial.mode) throw new Error('控制条按钮未显示当前播放方式：' + ui.appMode);

      // 2) 点选目标方式：真实切换洛雪配置，界面同步并自动收起浮层
      if (!(await clickOption(target))) throw new Error('没有找到目标选项：' + target);
      let st = await waitMode(target);
      await delay(340);
      ui = await probe();
      report.steps.push({ step: 'set-' + target, mode: st.mode, ui });
      if (st.mode !== target) throw new Error('洛雪真实播放方式未变为 ' + target);
      if (ui.appMode !== target || ui.currentOption !== target) {
        throw new Error('界面播放方式未同步：' + JSON.stringify(ui));
      }
      if (ui.panelOpen) throw new Error('选择后浮层没有自动关闭');

      // 3) 再次打开浮层，切回测试前的方式
      await js(`document.getElementById('btnPlayMode').click(); true`);
      await delay(240);
      if (!(await clickOption(initial.mode))) throw new Error('没有找到原方式选项：' + initial.mode);
      st = await waitMode(initial.mode);
      await delay(340);
      ui = await probe();
      report.steps.push({ step: 'restore-' + initial.mode, mode: st.mode, ui });
      if (st.mode !== initial.mode) throw new Error('洛雪播放方式未恢复为 ' + initial.mode);
      if (ui.appMode !== initial.mode || ui.currentOption !== initial.mode) {
        throw new Error('恢复后界面状态不同步：' + JSON.stringify(ui));
      }
      // 4) 洛雪窗口的可见 / 最小化状态不应被改变
      const after = playMode.status();
      report.after = { iconic: after.iconic, visible: after.visible };
      report.ok = after.mode === initial.mode && !!after.iconic === !!initial.iconic && !!after.visible === !!initial.visible;
      if (!report.ok) report.error = '切换后状态没有完全恢复到测试前';
    }
  } catch (err) {
    report.error = String((err && err.message) || err);
  } finally {
    // 无论成功失败，都尽量把洛雪播放方式恢复为测试前的值
    if (initial.supported && initial.configOk && initial.found && initial.mode) {
      try {
        const cur = playMode.status();
        if (cur.mode && cur.mode !== initial.mode) await playMode.setMode(initial.mode);
      } catch (_) {
        /* ignore */
      }
    }
  }
  try {
    fs.writeFileSync(path.join(CAPTURE_DIR, 'play-mode-report.json'), JSON.stringify(report, null, 2), 'utf8');
  } catch (_) {
    /* ignore */
  }
  console.log('[play-mode-test] ' + JSON.stringify(report));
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
      console.log(
        `[capture] playMode supported=${playMode.isSupported()}${playMode.error ? ` error=${playMode.error}` : ''}`,
      );
      if (KEEP_AWAKE_TEST) syncKeepAwake();
      createCaptureWindow();
    } else {
      if (config.autoLaunch) applyAutoLaunch(true);
      syncKeepAwake();
      createMainWindow();
      ensureTray();
      startDesktopLyricWatch();
      startPlayModeWatch();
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

  app.on('before-quit', (e) => {
    isQuitting = true;
    syncKeepAwake();
    if (stopDesktopLyricWatch) {
      stopDesktopLyricWatch();
      stopDesktopLyricWatch = null;
    }
    if (stopPlayModeWatch) {
      stopPlayModeWatch();
      stopPlayModeWatch = null;
    }
    // 退出（含托盘退出、系统关机等）时恢复显示洛雪桌面歌词；ShowWindowAsync 需要一点时间落地
    if ((!IS_CAPTURE || LYRIC_AUTO_TEST) && !desktopLyricRestoredOnQuit && desktopLyric.isSupported()) {
      desktopLyricRestoredOnQuit = true;
      e.preventDefault();
      applyDesktopLyricVisible(true, 'quit').then(() => {
        if (bridge) bridge.stop();
        app.quit();
      });
      return;
    }
    if (bridge) bridge.stop();
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });
}
