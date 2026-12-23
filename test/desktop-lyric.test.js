'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const desktopLyric = require('../lib/desktop-lyric');

test('桌面歌词窗口识别：只匹配洛雪的 Lyric 悬浮窗', () => {
  const { isLyricWindow } = desktopLyric;
  assert.equal(isLyricWindow('Lyric - LX Music', 'Chrome_WidgetWin_1'), true);
  assert.equal(isLyricWindow('lyric - lx music', 'Chrome_WidgetWin_1'), true);
  // 洛雪的主界面 / 其它窗口、其它程序带 lyric 字样的窗口都不应被误判
  assert.equal(isLyricWindow('LX Music', 'Chrome_WidgetWin_1'), false);
  assert.equal(isLyricWindow('User api', 'Chrome_WidgetWin_1'), false);
  assert.equal(isLyricWindow('Lyrics - Spotify', 'Chrome_WidgetWin_1'), false);
  assert.equal(isLyricWindow('Lyric - LX Music', 'OtherClass'), false);
  assert.equal(isLyricWindow('', 'Chrome_WidgetWin_1'), false);
});

test('状态读取是只读且结构稳定的', () => {
  const st = desktopLyric.status();
  assert.equal(typeof st.supported, 'boolean');
  assert.equal(typeof st.found, 'boolean');
  assert.equal(typeof st.visible, 'boolean');
  assert.equal(typeof desktopLyric.isSupported(), 'boolean');
  if (process.platform !== 'win32') {
    assert.equal(st.supported, false);
    assert.equal(st.found, false);
    assert.equal(st.visible, false);
  }
  if (!st.supported) {
    assert.equal(st.found, false);
    assert.equal(st.visible, false);
  }
  // 只读调用不应该改变窗口可见状态
  const again = desktopLyric.status();
  assert.deepEqual(again, st);
});

test('watch：首次回调一次，状态不变时不重复；stop 后不再触发', async () => {
  const events = [];
  const stop = desktopLyric.watch((st) => events.push(st), 350);
  assert.equal(events.length, 1);
  const first = events[0];
  assert.equal(typeof first.supported, 'boolean');
  await new Promise((r) => setTimeout(r, 480));
  // 状态未变则不会重复推送（若测试期间用户恰好切换了洛雪桌面歌词，允许出现第 2 次）
  assert.ok(events.length >= 1 && events.length <= 2, `unexpected watch events: ${events.length}`);
  stop();
  const count = events.length;
  await new Promise((r) => setTimeout(r, 420));
  assert.equal(events.length, count, 'stop 之后不应再回调');
});

test('无窗口 / 不支持时的 setVisible 返回明确原因', async () => {
  const st = desktopLyric.status();
  if (st.supported && st.found) {
    // 真实窗口存在时不做任何切换，避免影响正在播放的桌面歌词
    return;
  }
  const res = await desktopLyric.setVisible(true);
  assert.equal(res.ok, false);
  assert.ok(res.reason === 'not-found' || res.reason === 'unsupported');
  const tog = await desktopLyric.toggle();
  assert.equal(tog.ok, false);
  assert.ok(tog.reason === 'not-found' || tog.reason === 'unsupported');
});
