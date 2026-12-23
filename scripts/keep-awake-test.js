#!/usr/bin/env node
/**
 * 听澜 · 屏幕常亮开关联调（隐藏窗口，验证系统电源阻止器随开关启停，结束后恢复原状）
 *   node scripts/keep-awake-test.js
 *
 * 验证链路：设置面板「运行时保持屏幕不熄灭」开关 → 主进程 IPC → 配置落盘 →
 * powerSaveBlocker('prevent-display-sleep') 启动 / 停止，并核对界面状态一致。
 * 报告写到 .preview/keep-awake-test/keep-awake-report.json。
 */
'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const electron = require('electron');

const root = path.resolve(__dirname, '..');
const outDir = path.resolve(root, '.preview/keep-awake-test');
const userData = path.resolve(root, '.preview/keep-awake-test-userdata');

fs.rmSync(userData, { recursive: true, force: true });
fs.mkdirSync(userData, { recursive: true });
// 故意不写 keepAwake：验证旧配置缺失该字段时默认开启屏幕常亮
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
  TL_KEEP_AWAKE_TEST: '1',
  TL_USER_DATA: userData,
  TL_CAPTURE_W: '1600',
  TL_CAPTURE_H: '900',
};
delete env.ELECTRON_RUN_AS_NODE;
delete env.TL_FORCE_DEMO;
delete env.TL_LIVE_TEST;
delete env.TL_LYRIC_TEST;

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
  console.error('[keep-awake-test] 启动 Electron 失败：', err.message);
  process.exit(1);
});

child.on('exit', (code) => {
  clearTimeout(killer);
  let report = null;
  try {
    report = JSON.parse(fs.readFileSync(path.join(outDir, 'keep-awake-report.json'), 'utf8'));
  } catch (_) {
    report = null;
  }
  console.log(`[keep-awake-test] 用时 ${((Date.now() - started) / 1000).toFixed(1)}s，退出码 ${code}${timedOut ? '（超时）' : ''}`);
  if (report) {
    for (const step of report.steps || []) console.log('  · ' + JSON.stringify(step));
    if (report.error) console.log('  ! ' + report.error);
  }
  const ok = code === 0 && report && report.ok;
  if (ok) {
    console.log('[keep-awake-test] 通过：屏幕常亮默认开启，关闭开关后系统阻止器停止，重新开启后恢复，配置已落盘。');
  } else {
    console.log('[keep-awake-test] 未通过，请查看上面的步骤与错误信息。');
  }
  process.exit(ok ? 0 : 1);
});
