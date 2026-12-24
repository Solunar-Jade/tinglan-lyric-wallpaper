'use strict';

/**
 * 切换洛雪音乐「桌面版」的播放方式（切歌方式）。
 *
 * 洛雪开放 API 没有播放方式接口（只有播放 / 暂停 / 切歌 / 进度等），
 * 所以这里沿用桌面歌词开关的思路，通过 Win32 操作洛雪自己的主窗口：
 *   1. 读取洛雪配置 LxDatas/config_v2.json 中的 player.togglePlayMethod 得知当前方式；
 *   2. 给主窗口的「播放方式」按钮位置投递一次鼠标点击（PostMessage，无需抢焦点、
 *      即使窗口被其他窗口挡住也能生效）；
 *   3. 在弹出的 5 个方式图标行里点击目标方式；
 *   4. 轮询配置文件，确认洛雪确实已切到目标方式，才返回成功。
 *
 * 说明：
 *  - 若洛雪主窗口最小化或在托盘里，会先用 SW_SHOWNOACTIVATE 临时还原 / 显示，
 *    操作完成后恢复原状（通常被听澜全屏壁纸挡住，看不到闪烁）；
 *  - 不改洛雪代码或配置文件，不重启洛雪，播放不会中断；
 *  - 按钮位置按洛雪 2.12 的桌面版布局（可随 DPI 缩放）计算；点击后一定以配置
 *    文件是否真的改变来兜底校验，避免误报成功；
 *  - 仅 Windows 可用；非 Windows 或 koffi 不可用时 supported:false，不影响其他功能。
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

const MODES = ['listLoop', 'random', 'list', 'singleLoop', 'none'];
const MODE_LABELS = {
  listLoop: '列表循环',
  random: '随机播放',
  list: '顺序播放',
  singleLoop: '单曲循环',
  none: '播完即停',
};

const WINDOW_CLASS = 'Chrome_WidgetWin_1';
const WM_MOUSEMOVE = 0x0200;
const WM_LBUTTONDOWN = 0x0201;
const WM_LBUTTONUP = 0x0202;
const WM_KEYDOWN = 0x0100;
const WM_KEYUP = 0x0101;
const VK_ESCAPE = 0x1b;
const SW_HIDE = 0;
const SW_SHOWNOACTIVATE = 4;
const SW_MINIMIZE = 6;
const SW_SHOWNOACTIVATE_FLAG = 4;
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const POLL_INTERVAL = 1200;

/**
 * 播放方式浮层与「播放方式」按钮的几何位置（逻辑像素，即 96dpi 下的 CSS 像素）。
 * 实测自洛雪 2.12.0 桌面版 150% 缩放的默认主窗口（1530×990 物理像素）：
 *   按钮中心 (1258.5, 928.5) → 距右 181、距底 41；
 *   浮层五个图标中心 y=865（按钮上方 42），相对按钮 x 偏移 -67.3,-33,1,34.7,68.7。
 * 这些偏移只跟洛雪自身的布局常量有关，随系统 DPI 等比缩放。
 */
const GEO = {
  buttonRight: 181,
  buttonLeft: 181,
  buttonBottom: 41,
  popupDy: -42.3,
  popupDx: [-67.3, -33, 1, 34.7, 68.7],
};

let koffiLib = null;
let api = null;
let initError = '';
let dpiAware = false;

/** 声明进程 DPI 感知（per-monitor v2，退回旧接口）；已设置过时会失败，忽略即可 */
function enableDpiAwareness(koffi, user32) {
  try {
    const setCtx = user32.func('bool __stdcall SetProcessDpiAwarenessContext(intptr_t value)');
    // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
    if (setCtx(-4) || setCtx(-3)) {
      dpiAware = true;
      return;
    }
  } catch (_) {
    /* 旧版 Windows 没有该接口，尝试 shcore */
  }
  try {
    const shcore = koffi.load('shcore.dll');
    const setAwareness = shcore.func('int __stdcall SetProcessDpiAwareness(int awareness)');
    const hr = Number(setAwareness(2)); // PROCESS_PER_MONITOR_DPI_AWARE
    dpiAware = hr === 0 || hr === -2147024891; // S_OK 或 E_ACCESSDENIED（此前已设置过）
  } catch (_) {
    dpiAware = false;
  }
}
let chain = Promise.resolve();
const pidCache = new Map();

/* ------------------------------------------------------------------ */
/* Win32 绑定                                                          */
/* ------------------------------------------------------------------ */

function ensureApi() {
  if (api) return api;
  if (initError) return null;
  if (process.platform !== 'win32') {
    initError = 'unsupported-platform';
    return null;
  }
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const kernel32 = koffi.load('kernel32.dll');
    // koffi 的类型名在整个进程内共享，统一加 TL_PM_ 前缀，避免与桌面歌词模块重复注册
    const HANDLE = koffi.pointer('TL_PM_HANDLE', koffi.opaque());
    const HWND = koffi.alias('TL_PM_HWND', HANDLE);
    const EnumWindowsProc = koffi.proto('bool __stdcall TL_PM_EnumWindowsProc(TL_PM_HWND hwnd, intptr_t lParam)');
    const lib = {
      EnumWindows: user32.func('bool __stdcall EnumWindows(TL_PM_EnumWindowsProc *cb, intptr_t lParam)'),
      GetWindowTextW: user32.func(
        'int __stdcall GetWindowTextW(TL_PM_HWND hWnd, _Out_ uint16_t *lpString, int nMaxCount)',
      ),
      GetClassNameW: user32.func(
        'int __stdcall GetClassNameW(TL_PM_HWND hWnd, _Out_ uint16_t *lpString, int nMaxCount)',
      ),
      IsWindow: user32.func('bool __stdcall IsWindow(TL_PM_HWND hWnd)'),
      IsWindowVisible: user32.func('bool __stdcall IsWindowVisible(TL_PM_HWND hWnd)'),
      IsIconic: user32.func('bool __stdcall IsIconic(TL_PM_HWND hWnd)'),
      ShowWindowAsync: user32.func('bool __stdcall ShowWindowAsync(TL_PM_HWND hWnd, int nCmdShow)'),
      GetClientRect: user32.func('bool __stdcall GetClientRect(TL_PM_HWND hWnd, _Out_ int32_t *rect)'),
      GetWindowRect: user32.func('bool __stdcall GetWindowRect(TL_PM_HWND hWnd, _Out_ int32_t *rect)'),
      GetWindowThreadProcessId: user32.func(
        'uint32_t __stdcall GetWindowThreadProcessId(TL_PM_HWND hWnd, _Out_ uint32_t *lpdwProcessId)',
      ),
      PostMessageW: user32.func(
        'bool __stdcall PostMessageW(TL_PM_HWND hWnd, uint32_t msg, uintptr_t wParam, intptr_t lParam)',
      ),
      OpenProcess: kernel32.func(
        'void * __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)',
      ),
      QueryFullProcessImageNameW: kernel32.func(
        'bool __stdcall QueryFullProcessImageNameW(void *hProcess, uint32_t flags, _Out_ uint16_t *lpExeName, _Inout_ uint32_t *lpdwSize)',
      ),
      CloseHandle: kernel32.func('bool __stdcall CloseHandle(void *h)'),
      GetDpiForWindow: null,
    };
    try {
      lib.GetDpiForWindow = user32.func('uint32_t __stdcall GetDpiForWindow(TL_PM_HWND hWnd)');
    } catch (_) {
      lib.GetDpiForWindow = null;
    }
    koffiLib = koffi;
    api = lib;
    // 必须让当前进程按物理像素读取窗口尺寸，否则在高 DPI 缩放下：
    // GetClientRect / GetWindowRect 会返回被虚拟化缩小的逻辑尺寸，
    // 而 PostMessage 点击坐标需要的是物理客户区像素，二者对不上就会点偏。
    // Electron 主进程本身已具备 DPI 感知（这里调用失败无妨）；直接用 node 跑联调时需要这一步。
    enableDpiAwareness(koffi, user32);
    return api;
  } catch (err) {
    initError = (err && err.message) || 'load-failed';
    api = null;
    return null;
  }
}

function readWide(hwnd, fn) {
  const buf = Buffer.alloc(1024);
  const len = fn(hwnd, buf, 512);
  if (!Number.isFinite(len) || len <= 0) return '';
  try {
    return koffiLib.decode(buf, 'char16', Math.min(len, 511));
  } catch (_) {
    return '';
  }
}

function getPid(a, hwnd) {
  try {
    const out = [0];
    const tid = a.GetWindowThreadProcessId(hwnd, out);
    return tid || out[0] ? Number(out[0]) || 0 : 0;
  } catch (_) {
    return 0;
  }
}

function processExe(pid) {
  if (!pid) return '';
  const now = Date.now();
  const cached = pidCache.get(pid);
  if (cached && now - cached.at < 15000) return cached.exe;
  let exe = '';
  let handle = null;
  try {
    const a = api;
    handle = a.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
    if (handle) {
      const buf = Buffer.alloc(2048);
      const size = [1024];
      if (a.QueryFullProcessImageNameW(handle, 0, buf, size)) {
        exe = koffiLib.decode(buf, 'char16', Math.max(0, Math.min(size[0], 1024)));
      }
    }
  } catch (_) {
    exe = '';
  } finally {
    if (handle) {
      try {
        api.CloseHandle(handle);
      } catch (_) {
        /* ignore */
      }
    }
  }
  pidCache.set(pid, { exe, at: now });
  if (pidCache.size > 64) {
    const first = pidCache.keys().next().value;
    pidCache.delete(first);
  }
  return exe;
}

/** 可执行文件名是否像洛雪音乐桌面版（导出便于测试） */
function isLxExeName(exe) {
  const base = String(exe || '')
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    .toLowerCase();
  return base === 'lx-music-desktop.exe' || /^lx[-_.]?music/.test(base);
}

function getClientSize(a, hwnd) {
  const r = [0, 0, 0, 0];
  try {
    if (!a.GetClientRect(hwnd, r)) return { width: 0, height: 0 };
  } catch (_) {
    return { width: 0, height: 0 };
  }
  return { width: Math.max(0, r[2] - r[0]), height: Math.max(0, r[3] - r[1]) };
}

function getWindowArea(a, hwnd) {
  const r = [0, 0, 0, 0];
  try {
    if (!a.GetWindowRect(hwnd, r)) return 0;
  } catch (_) {
    return 0;
  }
  const w = Math.max(0, r[2] - r[0]);
  const h = Math.max(0, r[3] - r[1]);
  // 最小化窗口的矩形在屏幕外（-32000），面积不可比
  if (r[0] <= -30000 || r[1] <= -30000) return 0;
  return w * h;
}

/**
 * 查找洛雪音乐主窗口：同进程（lx-music-desktop.exe）里排除桌面歌词窗与 User api 辅助窗，
 * 取面积最大的那个；最小化时（矩形在屏幕外）取唯一的候选。
 */
function findLxMainWindow(a) {
  const lib = a || ensureApi();
  if (!lib) return null;
  const candidates = [];
  try {
    lib.EnumWindows((hwnd) => {
      const title = readWide(hwnd, lib.GetWindowTextW);
      if (!title) return true;
      const cls = readWide(hwnd, lib.GetClassNameW);
      if (cls !== WINDOW_CLASS) return true;
      const pid = getPid(lib, hwnd);
      if (!pid) return true;
      if (!isLxExeName(processExe(pid))) return true;
      const lower = title.toLowerCase();
      if (lower === 'lyric - lx music' || lower === 'user api') return true;
      candidates.push({
        hwnd,
        pid,
        title,
        iconic: !!lib.IsIconic(hwnd),
        visible: !!lib.IsWindowVisible(hwnd),
        area: getWindowArea(lib, hwnd),
      });
      return true;
    }, 0);
  } catch (_) {
    return null;
  }
  if (!candidates.length) return null;
  candidates.sort((x, y) => {
    if (x.iconic !== y.iconic) return x.iconic ? 1 : -1;
    return y.area - x.area;
  });
  return candidates[0];
}

/* ------------------------------------------------------------------ */
/* 配置读取                                                            */
/* ------------------------------------------------------------------ */

function lxConfigPath() {
  if (process.env.TL_LX_CONFIG) return path.resolve(process.env.TL_LX_CONFIG);
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appData, 'lx-music-desktop', 'LxDatas', 'config_v2.json');
}

function normalizeMode(value) {
  return MODES.includes(value) ? value : '';
}

/** 从洛雪配置文本解析播放方式与控制按钮位置（导出供测试） */
function parseLxConfig(text) {
  try {
    const data = JSON.parse(String(text || ''));
    const setting = data && typeof data.setting === 'object' && data.setting ? data.setting : {};
    const mode = normalizeMode(setting['player.togglePlayMethod']);
    const controlBtnPosition = setting['common.controlBtnPosition'] === 'left' ? 'left' : 'right';
    return { ok: !!mode, mode, controlBtnPosition };
  } catch (_) {
    return { ok: false, mode: '', controlBtnPosition: 'right' };
  }
}

function readLxState() {
  try {
    const raw = fs.readFileSync(lxConfigPath(), 'utf8');
    return parseLxConfig(raw);
  } catch (_) {
    return { ok: false, mode: '', controlBtnPosition: 'right', missing: true };
  }
}

/* ------------------------------------------------------------------ */
/* 点击位置计算（导出供测试）                                          */
/* ------------------------------------------------------------------ */

/**
 * 根据窗口客户区尺寸、DPI 缩放与洛雪控制按钮位置，计算：
 *   button —— 「播放方式」按钮中心（客户区坐标）
 *   option —— 目标方式在图标注标行里的中心
 */
function computeClickPlan(mode, opts) {
  const options = opts || {};
  const index = MODES.indexOf(mode);
  const width = Number(options.width) || 0;
  const height = Number(options.height) || 0;
  const dpi = Number(options.dpi) || 96;
  if (index < 0) return { ok: false, reason: 'invalid-mode' };
  if (!(width > 0) || !(height > 0)) return { ok: false, reason: 'invalid-size' };
  const s = dpi > 0 ? dpi / 96 : 1;
  // 洛雪主窗口默认 1020×660 逻辑像素，过小的窗口（如最小化后的占位矩形）无法点击
  if (width < 560 * s || height < 380 * s) return { ok: false, reason: 'window-too-small' };

  const left = options.controlBtnPosition === 'left';
  const bx = left ? Math.round(GEO.buttonLeft * s) : Math.round(width - GEO.buttonRight * s);
  const by = Math.round(height - GEO.buttonBottom * s);
  const ox = Math.round(bx + GEO.popupDx[index] * s);
  const oy = Math.round(by + GEO.popupDy * s);
  const clampX = (v) => Math.max(1, Math.min(width - 2, v));
  const clampY = (v) => Math.max(1, Math.min(height - 2, v));
  const button = { x: clampX(bx), y: clampY(by) };
  const option = { x: clampX(ox), y: clampY(oy) };
  return { ok: true, mode, index, scale: s, button, option };
}

/* ------------------------------------------------------------------ */
/* 对外状态与操作                                                      */
/* ------------------------------------------------------------------ */

function isSupported() {
  return !!ensureApi();
}

/** 只读状态：是否支持、是否找到主窗口、当前播放方式（来自洛雪配置） */
function status() {
  const a = ensureApi();
  const cfg = readLxState();
  const base = {
    supported: !!a,
    found: false,
    mode: cfg.ok ? cfg.mode : '',
    configOk: !!cfg.ok,
    controlBtnPosition: cfg.controlBtnPosition || 'right',
  };
  if (!a) return base;
  const w = findLxMainWindow(a);
  if (w) {
    base.found = true;
    base.visible = !!w.visible;
    base.iconic = !!w.iconic;
  }
  return base;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clickAt(a, hwnd, x, y) {
  const lp = ((y & 0xffff) << 16) | (x & 0xffff);
  a.PostMessageW(hwnd, WM_MOUSEMOVE, 0, lp);
  return sleep(45)
    .then(() => {
      a.PostMessageW(hwnd, WM_LBUTTONDOWN, 1, lp);
      return sleep(70);
    })
    .then(() => {
      a.PostMessageW(hwnd, WM_LBUTTONUP, 0, lp);
    });
}

async function sendEscape(a, hwnd) {
  try {
    a.PostMessageW(hwnd, WM_KEYDOWN, VK_ESCAPE, 0);
    await sleep(30);
    a.PostMessageW(hwnd, WM_KEYUP, VK_ESCAPE, 0);
  } catch (_) {
    /* ignore */
  }
}

function dpiOf(a, hwnd) {
  try {
    if (a.GetDpiForWindow) {
      const dpi = Number(a.GetDpiForWindow(hwnd));
      if (dpi >= 48 && dpi <= 960) return dpi;
    }
  } catch (_) {
    /* ignore */
  }
  return 96;
}

/** 等窗口恢复到有正常布局尺寸的客户区（从最小化 / 托盘还原后 Chromium 需要一点时间） */
async function waitUsableClient(a, hwnd, scale, timeoutMs = 1800) {
  const minW = 560 * scale;
  const minH = 380 * scale;
  const deadline = Date.now() + timeoutMs;
  let size = null;
  while (Date.now() < deadline) {
    size = getClientSize(a, hwnd);
    if (size.width >= minW && size.height >= minH) return size;
    await sleep(60);
  }
  return null;
}

async function waitMode(wanted, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  let cfg = readLxState();
  while (Date.now() < deadline) {
    if (cfg.ok && cfg.mode === wanted) return cfg;
    await sleep(80);
    cfg = readLxState();
  }
  return cfg;
}

async function doSetMode(mode) {
  const wanted = normalizeMode(mode);
  if (!wanted) return { ok: false, reason: 'invalid-mode', state: status() };
  const a = ensureApi();
  if (!a) return { ok: false, reason: 'unsupported', state: status() };
  const cfg0 = readLxState();
  if (!cfg0.ok) return { ok: false, reason: 'config-unreadable', state: status() };
  if (cfg0.mode === wanted) return { ok: true, changed: false, state: status() };

  const win = findLxMainWindow(a);
  if (!win) return { ok: false, reason: 'not-found', state: status() };
  const hwnd = win.hwnd;

  const wasIconic = !!a.IsIconic(hwnd);
  const wasVisible = !!a.IsWindowVisible(hwnd);
  let altered = false;
  let ok = false;
  let reason = '';
  let expected = null;
  try {
    if (wasIconic || !wasVisible) {
      a.ShowWindowAsync(hwnd, SW_SHOWNOACTIVATE_FLAG);
      altered = true;
    }
    const dpi = dpiOf(a, hwnd);
    const scale = dpi / 96;
    const size = await waitUsableClient(a, hwnd, scale);
    if (!size) {
      reason = 'window-not-ready';
    } else {
      // 还原 / 显示后给 Chromium 一次布局与渲染的时间；再清掉可能残留的浮层
      if (altered) await sleep(320);
      await sendEscape(a, hwnd);
      await sleep(110);
      if (!a.IsWindow(hwnd)) {
        reason = 'window-closed';
      } else {
        const plan = computeClickPlan(wanted, {
          width: size.width,
          height: size.height,
          dpi,
          controlBtnPosition: cfg0.controlBtnPosition,
        });
        if (!plan.ok) {
          reason = plan.reason;
        } else {
          expected = plan;
          // 1) 点开「播放方式」浮层
          await clickAt(a, hwnd, plan.button.x, plan.button.y);
          await sleep(340);
          // 2) 点选目标方式
          await clickAt(a, hwnd, plan.option.x, plan.option.y);
          const cfg = await waitMode(wanted, 2200);
          if (cfg.ok && cfg.mode === wanted) {
            ok = true;
          } else {
            reason = 'no-effect';
          }
        }
      }
    }
  } catch (_) {
    reason = 'system-error';
  } finally {
    try {
      if (!ok && expected) await sendEscape(a, hwnd);
    } catch (_) {
      /* ignore */
    }
    if (altered) {
      try {
        if (wasIconic) a.ShowWindowAsync(hwnd, SW_MINIMIZE);
        else a.ShowWindowAsync(hwnd, SW_HIDE);
      } catch (_) {
        /* ignore */
      }
    }
  }

  const st = status();
  if (ok) return { ok: true, changed: true, mode: wanted, state: st };
  return { ok: false, reason: reason || 'no-effect', state: st };
}

/** 切换洛雪音乐的播放方式（串行执行，避免连续点击互相干扰） */
function setMode(mode) {
  const run = chain.then(() => doSetMode(mode));
  chain = run.catch(() => {});
  return run;
}

/**
 * 轮询播放方式（及窗口是否找到），仅在变化时回调（包括首次）。
 * @param {(state:object)=>void} callback
 * @param {number} [intervalMs]
 * @returns {() => void}
 */
function watch(callback, intervalMs = POLL_INTERVAL) {
  let lastKey = '';
  let stopped = false;
  const check = () => {
    if (stopped) return;
    const st = status();
    const key = `${st.supported}|${st.found}|${st.mode}|${st.configOk}`;
    if (key === lastKey) return;
    lastKey = key;
    try {
      callback(st);
    } catch (_) {
      /* ignore listener errors */
    }
  };
  check();
  const timer = setInterval(check, Math.max(300, Number(intervalMs) || POLL_INTERVAL));
  if (timer.unref) timer.unref();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}

module.exports = {
  MODES,
  MODE_LABELS,
  WINDOW_CLASS,
  GEO,
  isSupported,
  status,
  setMode,
  watch,
  normalizeMode,
  parseLxConfig,
  computeClickPlan,
  lxConfigPath,
  isLxExeName,
  findLxMainWindow,
  get error() {
    return initError;
  },
};
