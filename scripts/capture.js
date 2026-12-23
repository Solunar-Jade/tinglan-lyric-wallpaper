#!/usr/bin/env node
/**
 * 听澜 · 截图验收
 * 用隐藏窗口以固定进度逐一渲染五套样式、控制条、浮层与引导，输出 PNG 到 .preview/captures
 *   node scripts/capture.js [输出目录]
 */
'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const electron = require('electron');

const root = path.resolve(__dirname, '..');
const outDir = path.resolve(root, process.argv[2] || '.preview/captures');
const userData = path.resolve(root, '.preview/capture-userdata');

fs.rmSync(userData, { recursive: true, force: true });
fs.mkdirSync(userData, { recursive: true });
fs.writeFileSync(
  path.join(userData, 'config.json'),
  JSON.stringify({ style: 'starlight', apiPort: 23339, autoLaunch: false, sensitivity: 1, showTranslation: true, clickThrough: false }, null, 2),
);
fs.mkdirSync(outDir, { recursive: true });

const env = { ...process.env, TL_CAPTURE_DIR: outDir, TL_USER_DATA: userData };
delete env.ELECTRON_RUN_AS_NODE;
delete env.TL_LIVE_TEST;

const started = Date.now();
const child = spawn(electron, [root], { env, stdio: 'inherit', windowsHide: true });

const killer = setTimeout(() => {
  console.error('[capture] 超时（90s），终止进程');
  try {
    child.kill();
  } catch (_) {
    /* ignore */
  }
}, 90000);

child.on('error', (err) => {
  clearTimeout(killer);
  console.error('[capture] 启动 Electron 失败：', err.message);
  process.exit(1);
});

child.on('exit', (code) => {
  clearTimeout(killer);
  let files = [];
  try {
    files = fs.readdirSync(outDir).filter((f) => f.endsWith('.png')).sort();
  } catch (_) {
    /* ignore */
  }
  console.log(`[capture] 退出码 ${code}，用时 ${((Date.now() - started) / 1000).toFixed(1)}s，输出 ${files.length} 张：${outDir}`);
  for (const f of files) console.log('  - ' + f);
  process.exit(code || 0);
});
