'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const LRC = require('../src/js/lrc.js');

test('parseLrc: 多时间标签、元数据、offset 与增强标签', () => {
  const raw = [
    '[ti:测试歌曲]',
    '[ar:测试歌手]',
    '[offset:500]',
    '[00:01.00][00:10.5]第一句',
    '[00:05.250]第二句<00:05.250>带增强标签',
    '[00:08.5]',
    '没有时间标签的行',
    '[00:12.999] 最后  一句 ',
  ].join('\r\n');
  const res = LRC.parseLrc(raw);
  assert.equal(res.meta.ti, '测试歌曲');
  assert.equal(res.meta.ar, '测试歌手');
  assert.equal(res.offsetMs, 500);
  assert.deepEqual(
    res.lines.map((l) => [l.time, l.text]),
    [
      [0.5, '第一句'],
      [4.75, '第二句带增强标签'],
      [10, '第一句'],
      [12.499, '最后 一句'],
    ],
  );
});

test('parseLrc: 空文本与非法输入安全返回', () => {
  assert.deepEqual(LRC.parseLrc('').lines, []);
  assert.deepEqual(LRC.parseLrc(null).lines, []);
  assert.equal(LRC.parseLrc('随便写点东西').lines.length, 0);
});

test('parseAnyListen: 逐字时间、空格与中英混排', () => {
  const raw = [
    '[ti:逐字]',
    '[00:10.000]<0,300>你<300,420>好 <720,500>world<1220,400>!',
    '[00:20.500]<0,1468>词<1468,1468>：<2936,1468>方<4404,1468>文<5872,1468>山',
  ].join('\n');
  const res = LRC.parseAnyListen(raw);
  assert.equal(res.hasWordLevel, true);
  assert.equal(res.lines.length, 2);
  const line = res.lines[0];
  assert.equal(line.text, '你好 world!');
  assert.equal(line.time, 10);
  assert.equal(line.segments.length, 4);
  assert.equal(line.segments[0].text, '你');
  assert.equal(line.segments[1].start, 0.3);
  assert.equal(line.segments[1].end, 0.72);
  // 末尾空格已清理
  assert.equal(line.segments[2].text, 'world');
  assert.equal(res.lines[1].text, '词：方文山');
  assert.equal(res.lines[1].segments.length, 5);
});

test('buildLyrics: 优先使用逐字歌词并合并翻译', () => {
  const lyric = [
    '[00:10.00]Hello world',
    '[00:15.00]第二句',
    '[00:20.00]第三句',
  ].join('\n');
  const lxlyric = [
    '[00:10.000]<0,500>Hello <500,500>world',
    '[00:15.000]<0,400>第<400,400>二<800,400>句',
    '[00:20.000]<0,300>第<300,300>三<600,300>句',
  ].join('\n');
  const tlyric = [
    '[00:10.00]你好世界',
    '[00:15.05]The second line',
    '[00:20.00]The third line',
  ].join('\n');
  const data = LRC.buildLyrics({ lyric, lxlyric, tlyric }, { duration: 24 });
  assert.equal(data.lines.length, 3);
  assert.equal(data.wordLevel, true);
  assert.equal(data.lines[0].text, 'Hello world');
  assert.equal(data.lines[0].trans, '你好世界');
  assert.equal(data.lines[0].segments[1].start, 0.5);
  assert.equal(data.lines[1].trans, 'The second line');
  assert.equal(data.hasTranslation, true);
});

test('buildLyrics: 只有普通 LRC 时均分生成逐字段', () => {
  const lyric = '[00:02.00]一二三四\n[00:06.00]五六';
  const data = LRC.buildLyrics({ lyric }, { duration: 9 });
  assert.equal(data.wordLevel, false);
  assert.equal(data.lines.length, 2);
  const segs = data.lines[0].segments;
  assert.equal(segs.length, 4);
  assert.equal(segs.map((s) => s.text).join(''), '一二三四');
  // 时长 4 秒，0.92 比例，每字 0.92 秒
  assert.ok(Math.abs(segs[0].dur - 0.92) < 0.02);
  assert.ok(segs[3].end <= 4);
  // 最后一行按 duration 补齐
  assert.equal(data.lines[1].segments.length, 2);
  assert.ok(data.lines[1].segments[1].end > 1.5);
});

test('buildLyrics: 逐字数据异常时回退普通 LRC', () => {
  const lyric = '[00:01.00]甲\n[00:02.00]乙\n[00:03.00]丙\n[00:04.00]丁';
  const lxlyric = '[00:01.000]<0,300>甲';
  const data = LRC.buildLyrics({ lyric, lxlyric }, { duration: 6 });
  assert.equal(data.wordLevel, false);
  assert.equal(data.lines.length, 4);
  assert.equal(data.lines[0].segments[0].text, '甲');
});

test('findActiveLine / formatTime / visualLength', () => {
  const lines = [{ time: 5 }, { time: 10 }, { time: 15 }];
  assert.equal(LRC.findActiveLine(lines, 4.99), -1);
  assert.equal(LRC.findActiveLine(lines, 5), 0);
  assert.equal(LRC.findActiveLine(lines, 12), 1);
  assert.equal(LRC.findActiveLine(lines, 99), 2);
  assert.equal(LRC.formatTime(0), '00:00');
  assert.equal(LRC.formatTime(125.9), '02:05');
  assert.equal(LRC.formatTime(NaN), '00:00');
  assert.ok(LRC.visualLength('你好ab') > 2.5 && LRC.visualLength('你好ab') < 3.5);
  assert.equal(LRC.visualLength('你好'), 2);
});
