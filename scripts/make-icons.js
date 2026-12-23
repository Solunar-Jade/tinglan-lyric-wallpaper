#!/usr/bin/env node
/**
 * 听澜 · 生成应用图标与托盘图标（纯矢量绘制，无外部素材）
 * 输出：src/assets/icon.png（512）、icon.ico（多尺寸）、tray.png（32）、tray@2x.png（64）
 *   node scripts/make-icons.js
 */
'use strict';

const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const pngToIco = require('png-to-ico').default || require('png-to-ico');

const outDir = path.resolve(__dirname, '..', 'src', 'assets');
fs.mkdirSync(outDir, { recursive: true });

/** 声纹星环：圆环 + 五根声波柱 + 星点 */
function ringSvg({ size, square }) {
  const c = size / 2;
  const r = size * 0.3;
  const barW = size * 0.052;
  const gap = size * 0.024;
  const bars = [0.34, 0.62, 0.86, 0.58, 0.4];
  const totalW = bars.length * barW + (bars.length - 1) * gap;
  const barMaxH = size * 0.3;
  let barMarkup = '';
  bars.forEach((h, i) => {
    const bh = barMaxH * h;
    const x = c - totalW / 2 + i * (barW + gap);
    const y = c - bh / 2;
    barMarkup += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${barW.toFixed(2)}" height="${bh.toFixed(2)}" rx="${(barW / 2).toFixed(2)}" fill="url(#barGrad)"/>`;
  });

  const bg = square
    ? `<rect x="0" y="0" width="${size}" height="${size}" rx="${size * 0.225}" fill="url(#bgGrad)"/>
       <circle cx="${size * 0.2}" cy="${size * 0.18}" r="${size * 0.34}" fill="url(#glowA)"/>
       <circle cx="${size * 0.84}" cy="${size * 0.86}" r="${size * 0.36}" fill="url(#glowB)"/>
       <rect x="${size * 0.012}" y="${size * 0.012}" width="${size * 0.976}" height="${size * 0.976}" rx="${size * 0.215}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="${size * 0.008}"/>`
    : '';

  const stars = [
    [0.2, 0.24, 0.016],
    [0.79, 0.2, 0.012],
    [0.84, 0.68, 0.014],
    [0.24, 0.76, 0.011],
    [0.68, 0.86, 0.009],
  ]
    .map(
      ([fx, fy, fr]) =>
        `<circle cx="${(fx * size).toFixed(2)}" cy="${(fy * size).toFixed(2)}" r="${(fr * size).toFixed(2)}" fill="#ffffff" opacity="${square ? 0.75 : 0.85}"/>`,
    )
    .join('');

  // 光环在方形底上更亮；托盘（透明底）用更粗的环保证小尺寸可见
  const ringW = size * (square ? 0.036 : 0.06);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs>
      <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#0a1030"/>
        <stop offset="0.45" stop-color="#1d1458"/>
        <stop offset="0.8" stop-color="#3a1b6e"/>
        <stop offset="1" stop-color="#141033"/>
      </linearGradient>
      <radialGradient id="glowA" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#3fd2ff" stop-opacity="0.5"/>
        <stop offset="1" stop-color="#3fd2ff" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="glowB" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#ff6fb5" stop-opacity="0.45"/>
        <stop offset="1" stop-color="#ff6fb5" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#7df0ff"/>
        <stop offset="0.5" stop-color="#9d8bff"/>
        <stop offset="1" stop-color="#ff8ed0"/>
      </linearGradient>
      <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.55" stop-color="#d9ecff"/>
        <stop offset="1" stop-color="#b9a8ff"/>
      </linearGradient>
      <radialGradient id="coreGlow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#9fe9ff" stop-opacity="0.55"/>
        <stop offset="0.6" stop-color="#9d8bff" stop-opacity="0.18"/>
        <stop offset="1" stop-color="#9d8bff" stop-opacity="0"/>
      </radialGradient>
    </defs>
    ${bg}
    <circle cx="${c}" cy="${c}" r="${size * 0.33}" fill="url(#coreGlow)"/>
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="url(#ringGrad)" stroke-width="${ringW.toFixed(2)}"/>
    <circle cx="${c}" cy="${c}" r="${(r * 0.78).toFixed(2)}" fill="none" stroke="rgba(180,215,255,${square ? 0.28 : 0.42})" stroke-width="${(size * 0.012).toFixed(2)}" stroke-dasharray="${(size * 0.018).toFixed(2)} ${(size * 0.03).toFixed(2)}"/>
    ${barMarkup}
    ${stars}
  </svg>`;
}

async function main() {
  const iconSvg = ringSvg({ size: 512, square: true });
  const iconPath = path.join(outDir, 'icon.png');
  await sharp(Buffer.from(iconSvg)).png().toFile(iconPath);
  console.log('icon.png  ->', iconPath);

  // 多尺寸 ICO（Windows 窗口/任务栏/资源管理器）
  const icoSizes = [16, 24, 32, 48, 64, 128, 256];
  const pngBuffers = [];
  for (const s of icoSizes) {
    pngBuffers.push(await sharp(Buffer.from(iconSvg)).resize(s, s).png().toBuffer());
  }
  const icoBuf = await pngToIco(pngBuffers);
  const icoPath = path.join(outDir, 'icon.ico');
  fs.writeFileSync(icoPath, icoBuf);
  console.log('icon.ico  ->', icoPath);

  // 托盘：透明底，不带圆角方形背景
  const tray32 = await sharp(Buffer.from(ringSvg({ size: 128, square: false })))
    .resize(32, 32, { kernel: 'lanczos3' })
    .png()
    .toFile(path.join(outDir, 'tray.png'));
  console.log('tray.png  ->', tray32.width + 'x' + tray32.height);
  const tray64 = await sharp(Buffer.from(ringSvg({ size: 128, square: false })))
    .resize(64, 64, { kernel: 'lanczos3' })
    .png()
    .toFile(path.join(outDir, 'tray@2x.png'));
  console.log('tray@2x  ->', tray64.width + 'x' + tray64.height);

  // 256 预览图（便于快速查看）
  const preview = await sharp(Buffer.from(iconSvg)).resize(256, 256).png().toFile(path.join(outDir, 'icon@256.png'));
  console.log('preview  ->', preview.width + 'x' + preview.height);
}

main().catch((err) => {
  console.error('[icons] 生成失败：', err);
  process.exit(1);
});
