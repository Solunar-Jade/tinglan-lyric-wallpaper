#!/usr/bin/env node
/**
 * 听澜 · 更新桌面快捷方式
 * 在桌面创建指向新版 听澜.exe 的「听澜.lnk」，并删除旧版快捷方式。
 * 用法（需用 Electron 运行，因为要用 shell.writeShortcutLink）：
 *   electron scripts/make-shortcut.js <听澜.exe 的路径>
 * 可用 TL_DESKTOP_DIR 指定其它桌面目录（默认当前用户桌面）。
 * scripts/build.js 打包完成后会自动调用本脚本（TL_NO_DESKTOP_SHORTCUT=1 可跳过）。
 */
'use strict';

const path = require('path');
const fs = require('fs');
const os = require('os');
const { app, shell } = require('electron');

const exeArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
const desktopDir = process.env.TL_DESKTOP_DIR || path.join(os.homedir(), 'Desktop');
const SHORTCUT_NAME = '听澜.lnk';

/** 是否为听澜的快捷方式（按文件名或指向的目标判断，避免误删桌面其他快捷方式） */
function isTinglanShortcut(linkPath) {
  const base = path.basename(linkPath, path.extname(linkPath));
  if (base === '听澜' || base.startsWith('听澜 ') || base.startsWith('听澜-') || base.startsWith('听澜_')) return true;
  try {
    const info = shell.readShortcutLink(linkPath);
    const target = (info && info.target) || '';
    if (!target) return false;
    const name = path.basename(target).toLowerCase();
    return name === '听澜.exe' || /tinglan-lyric-wallpaper/i.test(target);
  } catch (_) {
    return false;
  }
}

app.whenReady().then(() => {
  try {
    if (!exeArg) {
      console.error('[shortcut] 缺少参数：请传入 听澜.exe 的路径');
      app.exit(1);
      return;
    }
    const target = path.resolve(exeArg);
    if (!fs.existsSync(target)) {
      console.error(`[shortcut] 找不到可执行文件：${target}`);
      app.exit(1);
      return;
    }
    fs.mkdirSync(desktopDir, { recursive: true });
    const removed = [];
    for (const name of fs.readdirSync(desktopDir)) {
      if (!/\.lnk$/i.test(name)) continue;
      const linkPath = path.join(desktopDir, name);
      if (!isTinglanShortcut(linkPath)) continue;
      try {
        fs.unlinkSync(linkPath);
        removed.push(name);
      } catch (err) {
        console.warn(`[shortcut] 未能删除旧快捷方式 ${name}：${err.message}`);
      }
    }
    const lnkPath = path.join(desktopDir, SHORTCUT_NAME);
    const ok = shell.writeShortcutLink(lnkPath, 'create', {
      target,
      cwd: path.dirname(target),
      description: '听澜 · 洛雪音乐歌词桌面壁纸',
      icon: target,
      iconIndex: 0,
    });
    if (!ok) {
      console.error('[shortcut] 创建桌面快捷方式失败');
      app.exit(1);
      return;
    }
    console.log(
      `[shortcut] 桌面快捷方式已更新：${lnkPath} → ${target}` +
        (removed.length ? `（已删除旧快捷方式：${removed.join('、')}）` : ''),
    );
    app.exit(0);
  } catch (err) {
    console.error('[shortcut] 更新桌面快捷方式失败：', (err && err.message) || err);
    app.exit(1);
  }
});
