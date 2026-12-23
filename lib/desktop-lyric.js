'use strict';

/**
 * 操控洛雪音乐自带的桌面歌词悬浮窗（不是听澜自己画的歌词）。
 *
 * 洛雪开放 API 与 Scheme URL 都没有桌面歌词接口；它的桌面歌词是一个独立的
 * 无边框置顶窗口（标题固定为 "Lyric - LX Music"，类名 Chrome_WidgetWin_1），
 * 因此这里通过 Win32 顶层窗口枚举找到它，并 ShowWindowAsync 显示 / 隐藏，
 * 再用 IsWindowVisible 读取真实可见状态，供听澜的开关与托盘菜单同步。
 *
 * 说明：
 *  - 只是切换该悬浮窗的可见性，不修改洛雪的配置文件，也不结束 / 重启洛雪；
 *  - 洛雪自己关闭桌面歌词后窗口会被销毁，此时状态为 found:false，需要先在洛雪里开启；
 *  - 仅 Windows 可用；koffi 加载失败或非 Windows 时返回 supported:false，不影响听澜其他功能。
 */

const WINDOW_TITLE = 'Lyric - LX Music';
const WINDOW_CLASS = 'Chrome_WidgetWin_1';
const SW_HIDE = 0;
const SW_SHOWNOACTIVATE = 4;
const POLL_INTERVAL = 1200;

let koffiLib = null;
let api = null;
let initError = '';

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
    const HANDLE = koffi.pointer('HANDLE', koffi.opaque());
    const HWND = koffi.alias('HWND', HANDLE);
    const EnumWindowsProc = koffi.proto('bool __stdcall EnumWindowsProc(HWND hwnd, intptr_t lParam)');
    const EnumWindows = user32.func('bool __stdcall EnumWindows(EnumWindowsProc *cb, intptr_t lParam)');
    const GetWindowTextA = user32.func(
      'int __stdcall GetWindowTextA(HWND hWnd, _Out_ uint8_t *lpString, int nMaxCount)',
    );
    const GetClassNameA = user32.func(
      'int __stdcall GetClassNameA(HWND hWnd, _Out_ uint8_t *lpString, int nMaxCount)',
    );
    const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(HWND hWnd)');
    const IsWindow = user32.func('bool __stdcall IsWindow(HWND hWnd)');
    const ShowWindowAsync = user32.func('bool __stdcall ShowWindowAsync(HWND hWnd, int nCmdShow)');
    koffiLib = koffi;
    api = { EnumWindows, GetWindowTextA, GetClassNameA, IsWindowVisible, IsWindow, ShowWindowAsync };
    return api;
  } catch (err) {
    initError = (err && err.message) || 'load-failed';
    api = null;
    return null;
  }
}

function readText(hwnd, fn) {
  const buf = Buffer.alloc(512);
  const len = fn(hwnd, buf, 256);
  if (!Number.isFinite(len) || len <= 0) return '';
  try {
    return koffiLib.decode(buf, 'char', Math.min(len, 255));
  } catch (_) {
    return '';
  }
}

/** 标题 + 类名是否像洛雪的桌面歌词窗口（导出供测试） */
function isLyricWindow(title, className) {
  if (className !== WINDOW_CLASS || !title) return false;
  const lower = String(title).toLowerCase();
  return lower.includes('lyric') && lower.includes('lx music');
}

/** 找到洛雪桌面歌词窗口的原生句柄；找不到返回 null */
function findLyricWindow(a) {
  const lib = a || ensureApi();
  if (!lib) return null;
  const wins = [];
  try {
    lib.EnumWindows((hwnd) => {
      const title = readText(hwnd, lib.GetWindowTextA);
      if (!title) return true;
      // 先用标题粗筛，省掉大多数窗口的类名查询
      if (!/lyric/i.test(title)) return true;
      const cls = readText(hwnd, lib.GetClassNameA);
      if (!isLyricWindow(title, cls)) return true;
      wins.push({ hwnd, visible: !!lib.IsWindowVisible(hwnd) });
      return true;
    }, 0);
  } catch (_) {
    return null;
  }
  if (!wins.length) return null;
  // 正常只会有一个；若存在多个，优先取当前可见的
  const pick = wins.find((w) => w.visible) || wins[0];
  return pick.hwnd;
}

/** 是否支持（Windows 且 koffi 可用） */
function isSupported() {
  return !!ensureApi();
}

/** 读取洛雪桌面歌词的真实状态（只读） */
function status() {
  const a = ensureApi();
  if (!a) return { supported: false, found: false, visible: false };
  const hwnd = findLyricWindow(a);
  if (!hwnd) return { supported: true, found: false, visible: false };
  let visible = false;
  try {
    visible = !!a.IsWindowVisible(hwnd);
  } catch (_) {
    visible = false;
  }
  return { supported: true, found: true, visible };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 显示或隐藏洛雪桌面歌词。
 * @param {boolean} target true 显示，false 隐藏
 * @returns {Promise<{ok:boolean, changed?:boolean, reason?:string, state:object}>}
 */
async function setVisible(target) {
  const wanted = !!target;
  const a = ensureApi();
  if (!a) return { ok: false, reason: 'unsupported', state: status() };
  const hwnd = findLyricWindow(a);
  if (!hwnd) return { ok: false, reason: 'not-found', state: status() };

  let before = false;
  try {
    before = !!a.IsWindowVisible(hwnd);
  } catch (_) {
    return { ok: false, reason: 'query-failed', state: status() };
  }
  if (before === wanted) return { ok: true, changed: false, state: status() };

  try {
    a.ShowWindowAsync(hwnd, wanted ? SW_SHOWNOACTIVATE : SW_HIDE);
  } catch (_) {
    return { ok: false, reason: 'system-error', state: status() };
  }

  // ShowWindowAsync 是投递给目标线程的，等它落地后再读取真实状态（最多约 240ms）
  let now = before;
  for (let i = 0; i < 12; i += 1) {
    await sleep(20);
    if (!a.IsWindow(hwnd)) return { ok: false, reason: 'window-closed', state: status() };
    now = !!a.IsWindowVisible(hwnd);
    if (now === wanted) break;
  }
  const st = status();
  if (now !== wanted) return { ok: false, reason: 'not-effective', state: st };
  return { ok: true, changed: true, state: st };
}

/** 切换洛雪桌面歌词的显示 / 隐藏 */
async function toggle() {
  const a = ensureApi();
  if (!a) return { ok: false, reason: 'unsupported', state: status() };
  const st = status();
  if (!st.found) return { ok: false, reason: 'not-found', state: st };
  return setVisible(!st.visible);
}

/**
 * 轮询洛雪桌面歌词窗口状态，只在状态变化时回调（包括首次）。
 * @param {(state:object)=>void} callback
 * @param {number} [intervalMs]
 * @returns {() => void} 停止监听
 */
function watch(callback, intervalMs = POLL_INTERVAL) {
  let lastKey = '';
  let stopped = false;
  const check = () => {
    if (stopped) return;
    const st = status();
    const key = `${st.supported}|${st.found}|${st.visible}`;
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
  WINDOW_TITLE,
  WINDOW_CLASS,
  isSupported,
  status,
  setVisible,
  toggle,
  watch,
  isLyricWindow,
  get error() {
    return initError;
  },
};
