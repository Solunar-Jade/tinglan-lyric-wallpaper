'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const liveTest = process.env.TL_LIVE_TEST === '1' && !!process.env.TL_CAPTURE_DIR;
const capture = !!process.env.TL_CAPTURE_DIR && !liveTest;
const flags = {
  capture,
  demo: capture || process.env.TL_FORCE_DEMO === '1' || process.argv.includes('--demo'),
  lyricTest: !!process.env.TL_CAPTURE_DIR && process.env.TL_LYRIC_TEST === '1',
  playModeTest: !!process.env.TL_CAPTURE_DIR && process.env.TL_PLAY_MODE_TEST === '1',
  platform: process.platform,
};

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, payload) => {
    try {
      callback(payload);
    } catch (err) {
      console.error(`[preload] ${channel} listener failed`, err);
    }
  };
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('tl', {
  flags,
  onLxEvent: (cb) => subscribe('lx:event', cb),
  onLxStatus: (cb) => subscribe('lx:status', cb),
  onCommand: (cb) => subscribe('app:command', cb),
  onConfigChanged: (cb) => subscribe('config:changed', cb),
  onWindowState: (cb) => subscribe('window:state', cb),
  onClickThrough: (cb) => subscribe('window:click-through', cb),
  onDesktopLyricState: (cb) => subscribe('desktop-lyric:state', cb),
  onPlayModeState: (cb) => subscribe('play-mode:state', cb),

  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (patch) => ipcRenderer.invoke('config:set', patch),
  getAppState: () => ipcRenderer.invoke('app:get-state'),
  getSnapshot: () => ipcRenderer.invoke('lx:snapshot'),
  request: (path) => ipcRenderer.invoke('lx:request', path),
  control: (action, value) => ipcRenderer.invoke('lx:control', action, value),

  hide: () => ipcRenderer.invoke('app:hide'),
  show: () => ipcRenderer.invoke('app:show'),
  setClickThrough: (enabled) => ipcRenderer.invoke('app:set-click-through', enabled),
  toggleClickThrough: () => ipcRenderer.invoke('app:toggle-click-through'),
  getDesktopLyric: () => ipcRenderer.invoke('desktop-lyric:get'),
  setDesktopLyric: (visible) => ipcRenderer.invoke('desktop-lyric:set', !!visible),
  toggleDesktopLyric: () => ipcRenderer.invoke('desktop-lyric:toggle'),
  getPlayMode: () => ipcRenderer.invoke('play-mode:get'),
  setPlayMode: (mode) => ipcRenderer.invoke('play-mode:set', String(mode == null ? '' : mode)),
  setTrayTip: (tip) => ipcRenderer.send('app:tray-tip', tip),
  quit: () => ipcRenderer.send('app:quit'),
});
