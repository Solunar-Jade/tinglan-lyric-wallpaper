#!/usr/bin/env node
/**
 * 听澜 · 洛雪桌面歌词「自动跟随」联调
 * 规则：听澜壁纸显示时隐藏洛雪桌面歌词；隐藏到托盘或退出听澜时恢复显示。
 *   node scripts/lyric-auto-test.js
 *
 * 前置：洛雪音乐已启动并在洛雪里开启「桌面歌词」。
 * 说明：测试窗口为全透明并移出屏幕，不会打断桌面；结束后按规则洛雪桌面歌词保持显示
 * （若测试前它是隐藏的，脚本结束时会还原为隐藏）。报告写到 .preview/lyric-auto-test/lyric-auto-report.json。
 */
'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const electron = require('electron');
const desktopLyric = require('../lib/desktop-lyric');

const root = path.resolve(__dirname, '..');
const outDir = path.resolve(root, '.preview/lyric-auto-test');
const userData = path.resolve(root, '.preview/lyric-auto-test-userdata');

if (!desktopLyric.isSupported()) {
  console.log('[lyric-auto-test] 当前系统不支持 Win32 窗口控制，跳过。');
  process.exit(0);
}
const before = desktopLyric.status();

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
  TL_LYRIC_AUTO_TEST: '1',
  TL_USER_DATA: userData,
  TL_CAPTURE_W: '1600',
  TL_CAPTURE_H: '900',
};
delete env.ELECTRON_RUN_AS_NODE;
delete env.TL_FORCE_DEMO;
delete env.TL_LIVE_TEST;
delete env.TL_LYRIC_TEST;
delete env.TL_KEEP_AWAKE_TEST;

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

const restoreInitial = async () => {
  try {
    if (before.supported && before.found) {
      const cur = desktopLyric.status();
      if (cur.found && cur.visible !== before.visible) await desktopLyric.setVisible(before.visible);
    }
  } catch (_) {
    /* ignore */
  }
};

child.on('error', (err) => {
  clearTimeout(killer);
  console.error('[lyric-auto-test] 启动 Electron 失败：', err.message);
  process.exit(1);
});

child.on('exit', async (code) => {
  clearTimeout(killer);
  let report = null;
  try {
    report = JSON.parse(fs.readFileSync(path.join(outDir, 'lyric-auto-report.json'), 'utf8'));
  } catch (_) {
    report = null;
  }
  // 关键收尾核对：进程真正退出后，洛雪桌面歌词窗口应处于「显示」状态
  const afterQuit = desktopLyric.status();
  const quitRestored = !!(afterQuit.found && afterQuit.visible);
  console.log(`[lyric-auto-test] 用时 ${((Date.now() - started) / 1000).toFixed(1)}s，退出码 ${code}${timedOut ? '（超时）' : ''}`);
  if (report) {
    for (const step of report.steps || []) console.log('  · ' + JSON.stringify(step));
    if (report.error) console.log('  ! ' + report.error);
  }
  console.log('  · ' + JSON.stringify({ step: 'after-quit', lxVisible: afterQuit.visible }));

  const skipped = report && (report.skipped === 'lyric-window-not-found' || report.skipped === 'unsupported');
  let ok = code === 0 && !!report && !!report.ok;
  if (!skipped) ok = ok && quitRestored;
  if (ok && report.skipped === 'lyric-window-not-found') {
    console.log('[lyric-auto-test] 跳过：当前没有检测到洛雪的桌面歌词窗口（请先在洛雪音乐里开启桌面歌词）。');
  } else if (ok && report.skipped === 'unsupported') {
    console.log('[lyric-auto-test] 跳过：当前环境不支持 Win32 窗口控制。');
  } else if (ok) {
    console.log('[lyric-auto-test] 通过：壁纸显示时自动隐藏洛雪桌面歌词，隐藏到托盘与退出时自动恢复显示。');
  } else {
    console.log('[lyric-auto-test] 未通过：请确认洛雪音乐正在运行并已开启桌面歌词。');
  }
  if (!before.visible) await restoreInitial();
  process.exit(ok ? 0 : 1);
});
