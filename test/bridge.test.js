'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { LxBridge: Bridge } = (() => {
  // 允许测试在未安装依赖时单独运行（lib 不依赖 electron）
  return require('../lib/lx-bridge');
})();
const { createMockServer } = require('../scripts/mock-lx');
const LRC = require('../src/js/lrc.js');

function waitFor(emitter, event, predicate, timeout = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      emitter.removeListener(event, onEvent);
      reject(new Error(`等待事件 ${event} 超时`));
    }, timeout);
    function onEvent(payload) {
      if (predicate && !predicate(payload)) return;
      clearTimeout(timer);
      emitter.removeListener(event, onEvent);
      resolve(payload);
    }
    emitter.on(event, onEvent);
  });
}

test('SSE 连接后桥接能拿到快照、歌词与控制结果', async () => {
  const mock = createMockServer({ startAt: 12 });
  const port = await mock.listen(0);
  const bridge = new Bridge(port);
  try {
    const statusP = waitFor(bridge, 'status', (s) => s.connected);
    bridge.start();
    const st = await statusP;
    assert.equal(st.connected, true);
    assert.equal(st.port, port);

    // 等首帧进度事件写进快照
    await waitFor(bridge, 'event', (ev) => ev.event === 'progress', 3000).catch(() => null);
    const snap = bridge.snapshot;
    assert.equal(snap.name, '星河入梦');
    assert.equal(snap.singer, '林间晚风');
    assert.ok(Number(snap.duration) > 0, 'duration 应为正数');
    assert.ok(Number(snap.progress) >= 12 && Number(snap.progress) < 60, 'progress 应从 12s 附近开始');
    assert.equal(snap.status, 'playing');

    // /status 带 filter
    const partial = JSON.parse(await bridge.request('/status?filter=status,name,progress'));
    assert.deepEqual(Object.keys(partial).sort(), ['name', 'progress', 'status']);
    assert.equal(partial.name, '星河入梦');

    // /lyric-all 能解析成逐字歌词并合并翻译
    const payload = JSON.parse(await bridge.request('/lyric-all'));
    assert.ok(payload.lxlyric && payload.lxlyric.includes('<'), '模拟服务应返回逐字歌词');
    const parsed = LRC.buildLyrics(payload, { duration: Number(snap.duration) });
    assert.ok(parsed.wordLevel, '应走逐字歌词路径');
    assert.ok(parsed.lines.length >= 20, '歌词行数应足够');
    assert.ok(parsed.hasTranslation, '应合并到翻译');
    const line = parsed.lines.find((l) => l.text.includes('月亮'));
    assert.ok(line && line.trans.toLowerCase().includes('moon'), '译文应挂到对应行');
    assert.ok(line.segments.length === Array.from(line.text).length, '逐字段数应与字符数一致');

    // 暂停：状态事件 + /status 反映暂停，进度冻结
    const pausedP = waitFor(bridge, 'event', (ev) => ev.event === 'status' && ev.data === 'paused', 3000);
    await bridge.request('/pause');
    await pausedP;
    const p1 = Number(mock.snapshot().progress);
    await new Promise((r) => setTimeout(r, 500));
    const p2 = Number(mock.snapshot().progress);
    assert.equal(p1, p2, '暂停后进度不应继续走');

    // 继续播放 + 跳转
    await bridge.request('/play');
    await bridge.request('/seek?offset=30');
    assert.ok(Math.abs(Number(mock.snapshot().progress) - 30) < 1.2);

    // 下一首：SSE 推送新歌名
    const nameP = waitFor(bridge, 'event', (ev) => ev.event === 'name' && ev.data === '霓虹心跳', 3000);
    await bridge.request('/skip-next');
    await nameP;
    const nextLyrics = LRC.buildLyrics(JSON.parse(await bridge.request('/lyric-all')), {});
    assert.ok(nextLyrics.lines.some((l) => l.text.includes('霓虹')), '切歌后歌词应换成新歌');
  } finally {
    bridge.stop();
    await mock.close();
  }
});

test('模拟服务停止后桥接报告断开，并能在恢复后重连', async () => {
  const mock = createMockServer({ startAt: 5 });
  const port = await mock.listen(0);
  const bridge = new Bridge(port);
  try {
    const on = waitFor(bridge, 'status', (s) => s.connected);
    bridge.start();
    await on;

    const offP = waitFor(bridge, 'status', (s) => !s.connected, 4000);
    await mock.close();
    const off = await offP;
    assert.equal(off.connected, false);
    assert.ok(off.error, '断开时应带原因');

    // 同一端口重新启动模拟服务，桥接在 1.5s 重连间隔后自行恢复
    const mock2 = createMockServer({ startAt: 7 });
    await new Promise((resolve, reject) => {
      mock2.server.once('error', reject);
      mock2.server.listen(port, '127.0.0.1', resolve);
    });
    // mock2 需要自行推进进度（listen 内部通过包装方法启动计时器）
    const backP = waitFor(bridge, 'status', (s) => s.connected, 5000);
    await backP;
    const again = JSON.parse(await bridge.request('/status'));
    assert.equal(again.name, '星河入梦');
    await mock2.close();
  } finally {
    bridge.stop();
  }
});

test('桥接拒绝非法的接口路径', async () => {
  const bridge = new Bridge(23399);
  await assert.rejects(() => bridge.request('status'), /非法接口路径/);
  await assert.rejects(() => bridge.request('//evil.example/x'), /非法接口路径/);
});
