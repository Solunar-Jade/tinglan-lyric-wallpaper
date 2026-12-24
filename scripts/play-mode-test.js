#!/usr/bin/env node
/**
 * 听澜 · 洛雪播放方式联调（隐藏窗口，真实切换洛雪音乐的切歌方式，结束后恢复原方式）
 * 前置：洛雪音乐正在运行（主窗口可以是最小化 / 隐藏到托盘，测试会自动还原再恢复）
 *   node scripts/play-mode-test.js
 *
 * 验证链路：控制条播放方式按钮 → 浮层 5 个选项 → 主进程 IPC → Win32 点击洛雪主窗口 →
 * 读取洛雪配置确认播放方式真的改变 → 界面高亮同步 → 再切回测试前的方式。
 * 报告写到 .preview/play-mode-test/play-mode-report.json。
 */
'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const electron = require('electron');

const root = path.resolve(__dirname, '..');
const outDir = path.resolve(root, '.preview/play-mode-test');
const userData = path.resolve(root, '.preview/play-mode-test-userdata');

fs.rmSync(userData, { recursive: true, force: true });
fs.mkdirSync(userData, { recursive: true });
fs.writeFileSync(
  path.join(userData, 'config.json'),
  JSON.stringify(
    { style: 'starlight', apiPort: 23339, autoLaunch: false, sensitivity: 1, showTranslation: true, clickThrough: false },
    null,
    2,
  ),
);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const env = {
  ...process.env,
  TL_CAPTURE_DIR: outDir,
  TL_PLAY_MODE_TEST: '1',
  TL_USER_DATA: userData,
  TL_CAPTURE_W: '1600',
  TL_CAPTURE_H: '900',
};
delete env.ELECTRON_RUN_AS_NODE;
delete env.TL_FORCE_DEMO;
delete env.TL_LIVE_TEST;
delete env.TL_LYRIC_TEST;
delete env.TL_KEEP_AWAKE_TEST;
delete env.TL_LYRIC_AUTO_TEST;

const started = Date.now();
const child = spawn(electron, [root], { env, stdio: 'inherit', windowsHide: true });
let timedOut = false;
const killer = setTimeout(() => {
  timedOut = true;
  try {
    child.kill();
  } catch (_) {
    /* ignore */
  }
}, 45000);

child.on('error', (err) => {
  clearTimeout(killer);
  console.error('[play-mode-test] 启动 Electron 失败：', err.message);
  process.exit(1);
});

child.on('exit', (code) => {
  clearTimeout(killer);
  let report = null;
  try {
    report = JSON.parse(fs.readFileSync(path.join(outDir, 'play-mode-report.json'), 'utf8'));
  } catch (_) {
    report = null;
  }
  console.log(`[play-mode-test] 用时 ${((Date.now() - started) / 1000).toFixed(1)}s，退出码 ${code}${timedOut ? '（超时）' : ''}`);
  if (report) {
    for (const step of report.steps || []) console.log('  · ' + JSON.stringify(step));
    if (report.error) console.log('  ! ' + report.error);
  }
  const ok = code === 0 && report && report.ok;
  if (ok && report.skipped === 'unsupported') {
    console.log('[play-mode-test] 跳过：当前环境不支持 Win32 窗口控制。');
  } else if (ok && report.skipped === 'lx-config-not-found') {
    console.log('[play-mode-test] 跳过：没有找到洛雪音乐的配置文件（%APPDATA%\\lx-music-desktop\\LxDatas\\config_v2.json）。');
  } else if (ok && report.skipped === 'lx-window-not-found') {
    console.log('[play-mode-test] 跳过：没有检测到洛雪音乐主窗口（请先打开洛雪音乐）。');
  } else if (ok && report.skipped === 'lx-mode-unknown') {
    console.log('[play-mode-test] 跳过：洛雪当前播放方式不在已知的 5 种之内。');
  } else if (ok) {
    console.log('[play-mode-test] 通过：浮层选项能真实切换洛雪播放方式，界面同步，并已切回原方式。');
  } else {
    console.log('[play-mode-test] 未通过：请确认洛雪音乐正在运行，且主窗口布局未被大幅改动。');
  }
  process.exit(ok ? 0 : 1);
});
