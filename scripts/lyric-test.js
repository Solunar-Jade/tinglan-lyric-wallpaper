#!/usr/bin/env node
/**
 * 听澜 · 洛雪桌面歌词开关联调（隐藏窗口，真实切换显示↔隐藏，结束后恢复原状）
 * 前置：洛雪音乐已启动，并且已经在洛雪里开启「桌面歌词」（能看到它的悬浮歌词窗）
 *   node scripts/lyric-test.js
 *
 * 验证链路：顶部对话气泡按钮 / 设置面板开关 → 主进程 IPC → Win32 显示或隐藏洛雪的
 * 桌面歌词悬浮窗，并核对窗口真实可见状态与界面状态是否一致。报告写到 .preview/lyric-test/lyric-report.json。
 */
'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const electron = require('electron');

const root = path.resolve(__dirname, '..');
const outDir = path.resolve(root, '.preview/lyric-test');
const userData = path.resolve(root, '.preview/lyric-test-userdata');

fs.rmSync(userData, { recursive: true, force: true });
fs.mkdirSync(userData, { recursive: true });
fs.writeFileSync(
  path.join(userData, 'config.json'),
  JSON.stringify({ style: 'starlight', apiPort: 23339, autoLaunch: false, sensitivity: 1, showTranslation: true, clickThrough: false }, null, 2),
);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const env = {
  ...process.env,
  TL_CAPTURE_DIR: outDir,
  TL_LYRIC_TEST: '1',
  TL_USER_DATA: userData,
  TL_CAPTURE_W: '1600',
  TL_CAPTURE_H: '900',
};
delete env.ELECTRON_RUN_AS_NODE;
delete env.TL_FORCE_DEMO;
delete env.TL_LIVE_TEST;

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
}, 40000);

child.on('error', (err) => {
  clearTimeout(killer);
  console.error('[lyric-test] 启动 Electron 失败：', err.message);
  process.exit(1);
});

child.on('exit', (code) => {
  clearTimeout(killer);
  let report = null;
  try {
    report = JSON.parse(fs.readFileSync(path.join(outDir, 'lyric-report.json'), 'utf8'));
  } catch (_) {
    report = null;
  }
  console.log(`[lyric-test] 用时 ${((Date.now() - started) / 1000).toFixed(1)}s，退出码 ${code}${timedOut ? '（超时）' : ''}`);
  if (report) {
    for (const step of report.steps || []) console.log('  · ' + JSON.stringify(step));
    if (report.error) console.log('  ! ' + report.error);
  }
  const ok = code === 0 && report && report.ok;
  if (ok && report.skipped === 'lyric-window-not-found') {
    console.log('[lyric-test] 跳过：当前没有检测到洛雪的桌面歌词窗口（请先在洛雪音乐里开启桌面歌词）。');
  } else if (ok && report.skipped === 'unsupported') {
    console.log('[lyric-test] 跳过：当前环境不支持 Win32 窗口控制。');
  } else if (ok) {
    console.log('[lyric-test] 通过：按钮与设置开关均能真实显示 / 隐藏洛雪桌面歌词，并已恢复原状态。');
  } else {
    console.log('[lyric-test] 未通过：请确认洛雪音乐正在运行并已开启桌面歌词。');
  }
  process.exit(ok ? 0 : 1);
});
