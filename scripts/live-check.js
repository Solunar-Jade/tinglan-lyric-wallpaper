#!/usr/bin/env node
/**
 * 听澜 · 连接真实洛雪音乐的只读联调（隐藏窗口，不发送播放/暂停/切歌等任何指令）
 * 前置：洛雪音乐已启动，并在「设置 → 开放 API」打开开关（默认端口 23330）
 *   node scripts/live-check.js [端口]
 *
 * 验证内容：SSE 能连上、能取到当前歌曲与逐字歌词、歌词能渲染到壁纸场景中。
 * 截图与报告输出到 .preview/real-live（10-live.png / live-report.json）。
 */
'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const electron = require('electron');

const root = path.resolve(__dirname, '..');
const port = Number(process.argv[2] || process.env.LX_PORT || 23330) || 23330;
const outDir = path.resolve(root, '.preview/real-live');
const userData = path.resolve(root, '.preview/real-live-userdata');

function main() {
  fs.rmSync(userData, { recursive: true, force: true });
  fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(
    path.join(userData, 'config.json'),
    JSON.stringify({ style: 'starlight', apiPort: port, autoLaunch: false, sensitivity: 1, showTranslation: true, clickThrough: false }, null, 2),
  );
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const env = {
    ...process.env,
    TL_CAPTURE_DIR: outDir,
    TL_LIVE_TEST: '1',
    TL_LIVE_READONLY: '1',
    TL_USER_DATA: userData,
    TL_CAPTURE_W: '1600',
    TL_CAPTURE_H: '900',
  };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.TL_FORCE_DEMO;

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
    console.error('[live-check] 启动 Electron 失败：', err.message);
    process.exit(1);
  });

  child.on('exit', (code) => {
    clearTimeout(killer);
    let report = null;
    try {
      report = JSON.parse(fs.readFileSync(path.join(outDir, 'live-report.json'), 'utf8'));
    } catch (_) {
      report = null;
    }
    console.log(`[live-check] 端口 ${port}，用时 ${((Date.now() - started) / 1000).toFixed(1)}s，退出码 ${code}${timedOut ? '（超时）' : ''}`);
    if (report) {
      for (const step of report.steps || []) console.log('  · ' + JSON.stringify(step));
      if (report.error) console.log('  ! ' + report.error);
    }
    const ok = code === 0 && report && report.ok;
    if (!ok) {
      console.log('[live-check] 未通过：请确认洛雪音乐正在运行、正在播放歌曲，且「设置 → 开放 API」已开启（端口与上面一致）。');
    } else {
      console.log('[live-check] 通过：已连接真实洛雪音乐并渲染出歌词。');
    }
    process.exit(ok ? 0 : 1);
  });
}

main();
