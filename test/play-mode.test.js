'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const pm = require('../lib/lx-play-mode');

test('MODES 覆盖洛雪 5 种播放方式且顺序一致', () => {
  assert.deepEqual(pm.MODES, ['listLoop', 'random', 'list', 'singleLoop', 'none']);
  for (const m of pm.MODES) assert.ok(pm.MODE_LABELS[m], `缺少 ${m} 的中文名`);
  assert.equal(pm.normalizeMode('random'), 'random');
  assert.equal(pm.normalizeMode('shuffle'), '');
  assert.equal(pm.normalizeMode(null), '');
});

test('parseLxConfig 读取播放方式与控制按钮位置', () => {
  const cfg = pm.parseLxConfig(
    JSON.stringify({ setting: { 'player.togglePlayMethod': 'singleLoop', 'common.controlBtnPosition': 'left' } }),
  );
  assert.deepEqual(cfg, { ok: true, mode: 'singleLoop', controlBtnPosition: 'left' });
  const right = pm.parseLxConfig(JSON.stringify({ setting: { 'player.togglePlayMethod': 'listLoop' } }));
  assert.equal(right.controlBtnPosition, 'right');
  assert.equal(pm.parseLxConfig(JSON.stringify({ setting: { 'player.togglePlayMethod': 'weird' } })).ok, false);
  assert.equal(pm.parseLxConfig('not json').ok, false);
  assert.equal(pm.parseLxConfig('').ok, false);
});

test('isLxExeName 识别洛雪主程序', () => {
  assert.equal(pm.isLxExeName('E:\\lx-music-desktop-win_x64-green\\lx-music-desktop.exe'), true);
  assert.equal(pm.isLxExeName('C:\\Users\\x\\LX Music\\lx-music-desktop.exe'), true);
  assert.equal(pm.isLxExeName('C:\\Windows\\explorer.exe'), false);
  assert.equal(pm.isLxExeName(''), false);
});

test('computeClickPlan：150% 缩放下与实测坐标一致', () => {
  const plan = pm.computeClickPlan('random', { width: 1530, height: 990, dpi: 144 });
  assert.equal(plan.ok, true);
  assert.equal(plan.index, 1);
  assert.ok(Math.abs(plan.button.x - 1259) <= 1);
  assert.ok(Math.abs(plan.button.y - 929) <= 1);
  assert.ok(Math.abs(plan.option.x - 1210) <= 1);
  assert.ok(Math.abs(plan.option.y - 866) <= 1);
  // 五个选项从左到右依次排列，且都在按钮上方
  const xs = pm.MODES.map((m) => pm.computeClickPlan(m, { width: 1530, height: 990, dpi: 144 }).option.x);
  for (let i = 1; i < xs.length; i += 1) assert.ok(xs[i] > xs[i - 1]);
  for (const m of pm.MODES) {
    const p = pm.computeClickPlan(m, { width: 1530, height: 990, dpi: 144 });
    assert.ok(p.option.y < p.button.y);
  }
});

test('computeClickPlan：支持左侧按钮、96dpi 与异常输入', () => {
  const right = pm.computeClickPlan('listLoop', { width: 1020, height: 660, dpi: 96 });
  assert.equal(right.ok, true);
  assert.equal(right.button.x, 1020 - 181);
  assert.equal(right.button.y, 660 - 41);
  const left = pm.computeClickPlan('listLoop', { width: 1020, height: 660, dpi: 96, controlBtnPosition: 'left' });
  assert.equal(left.button.x, 181);
  assert.equal(pm.computeClickPlan('bogus', { width: 1020, height: 660 }).ok, false);
  assert.equal(pm.computeClickPlan('listLoop', { width: 0, height: 660 }).ok, false);
  // 最小化时的占位客户区（237×39）不能直接点
  assert.equal(pm.computeClickPlan('listLoop', { width: 237, height: 39, dpi: 144 }).reason, 'window-too-small');
});

test('status 返回稳定结构；watch 读取配置变化并支持停止', async () => {
  const tmp = path.join(os.tmpdir(), `tl-pm-${process.pid}-${Date.now()}.json`);
  const prevEnv = process.env.TL_LX_CONFIG;
  process.env.TL_LX_CONFIG = tmp;
  const write = (mode) => fs.writeFileSync(tmp, JSON.stringify({ setting: { 'player.togglePlayMethod': mode } }));
  write('listLoop');
  let stop = null;
  try {
    const st = pm.status();
    assert.equal(typeof st.supported, 'boolean');
    assert.equal(st.mode, 'listLoop');
    assert.equal(st.configOk, true);
    assert.equal(st.controlBtnPosition, 'right');

    const seen = [];
    stop = pm.watch((s) => seen.push(s.mode), 300);
    assert.deepEqual(seen, ['listLoop']);
    write('random');
    const deadline = Date.now() + 2500;
    while (seen.length < 2 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 60));
    assert.deepEqual(seen, ['listLoop', 'random']);
    stop();
    stop = null;
    write('singleLoop');
    await new Promise((r) => setTimeout(r, 700));
    assert.deepEqual(seen, ['listLoop', 'random']);

    // 非法方式直接拒绝；与当前一致时返回 changed:false（不会触碰真实窗口）
    const bad = await pm.setMode('bogus');
    assert.equal(bad.ok, false);
    assert.equal(bad.reason, 'invalid-mode');
    const same = await pm.setMode('singleLoop');
    assert.equal(same.ok, true);
    assert.equal(same.changed, false);
  } finally {
    if (stop) stop();
    if (prevEnv === undefined) delete process.env.TL_LX_CONFIG;
    else process.env.TL_LX_CONFIG = prevEnv;
    try {
      fs.rmSync(tmp, { force: true });
    } catch (_) {
      /* ignore */
    }
  }
});
