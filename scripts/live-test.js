#!/usr/bin/env node
/**
 * 听澜 · 直播流程联调（隐藏窗口，不打扰桌面）
 * 启动本地模拟洛雪 API（scripts/mock-lx.js），让程序以直播模式连接它，自动验证：
 *   1. 连接并渲染真实歌词（逐字 lxlyric / 翻译）
 *   2. 暂停 → 继续播放，进度持续推进
 *   3. 下一首：切歌、重新拉取歌词
 *   4. 切换样式：直播模式下只换皮不重载
 * 截图与报告写到 .preview/live-capture（10-live.png / 12-live-next.png / live-report.json）
 *   node scripts/live-test.js
 */
'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const electron = require('electron');
const { createMockServer } = require('./mock-lx');

const root = path.resolve(__dirname, '..');
const outDir = path.resolve(root, '.preview/live-capture');
const userData = path.resolve(root, '.preview/live-userdata');
const MOCK_PORT = 23331;

async function main() {
  fs.rmSync(userData, { recursive: true, force: true });
  fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(
    path.join(userData, 'config.json'),
    JSON.stringify({ style: 'starlight', apiPort: MOCK_PORT, autoLaunch: false, sensitivity: 1, showTranslation: true, clickThrough: false }, null, 2),
  );
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const mock = createMockServer({ startAt: 12 });
  await mock.listen(MOCK_PORT);
  console.log(`[live-test] 模拟洛雪 API 已启动：http://127.0.0.1:${MOCK_PORT}`);

  const env = { ...process.env, TL_CAPTURE_DIR: outDir, TL_LIVE_TEST: '1', TL_USER_DATA: userData, TL_CAPTURE_W: '1600', TL_CAPTURE_H: '900' };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.TL_FORCE_DEMO;

  const started = Date.now();
  const child = spawn(electron, [root], { env, stdio: 'inherit', windowsHide: true });
  const killer = setTimeout(() => {
    try {
      child.kill();
    } catch (_) {
      /* ignore */
    }
  }, 70000);

  const code = await new Promise((resolve) => {
    child.on('error', (err) => {
      console.error('[live-test] 启动 Electron 失败：', err.message);
      resolve(1);
    });
    child.on('exit', (c) => resolve(c == null ? 1 : c));
  });
  clearTimeout(killer);

  let report = null;
  try {
    report = JSON.parse(fs.readFileSync(path.join(outDir, 'live-report.json'), 'utf8'));
  } catch (_) {
    report = { ok: false, error: 'missing live-report.json', steps: [] };
  }
  console.log('[live-test] 用时', ((Date.now() - started) / 1000).toFixed(1) + 's', '退出码', code);
  console.log('[live-test] 控制指令记录：', mock.state.controlLog.join(', '));
  for (const step of report.steps || []) {
    console.log('  · ' + JSON.stringify(step));
  }
  if (report.error) console.log('  ! ' + report.error);

  await mock.close();
  const ok = code === 0 && report.ok;
  console.log(ok ? '[live-test] 通过：直播流程全部验证成功' : '[live-test] 失败');
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error('[live-test] 异常：', err);
  process.exit(1);
});
