#!/usr/bin/env node
/**
 * 听澜 · 打包为 Windows 免安装目录
 * 产物：release/听澜-win32-x64-v<版本>/听澜.exe（整个文件夹即为绿色版，可拷贝到任意位置运行）
 *   node scripts/build.js
 *   可用 TL_BUILD_OUT 指定其它输出根目录（默认 release/）
 */
'use strict';

const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));

/** 更新桌面快捷方式：删除旧版听澜快捷方式，创建指向本次产物的「听澜.lnk」 */
function updateDesktopShortcut(exePath) {
  if (process.env.TL_NO_DESKTOP_SHORTCUT === '1') return true;
  if (!fs.existsSync(exePath)) return false;
  let electronBin = '';
  try {
    electronBin = require('electron');
  } catch (_) {
    electronBin = '';
  }
  if (!electronBin || !fs.existsSync(electronBin)) {
    console.warn('[build] 未找到 Electron 运行时，跳过桌面快捷方式更新');
    return false;
  }
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const res = spawnSync(electronBin, [path.join(root, 'scripts', 'make-shortcut.js'), exePath], {
    env,
    stdio: 'inherit',
    windowsHide: true,
  });
  if (res.status !== 0) {
    console.warn(`[build] 桌面快捷方式更新失败（退出码 ${res.status}），不影响程序使用`);
    return false;
  }
  return true;
}

const USAGE_TEXT = [
  '听澜 · 洛雪歌词壁纸  使用说明',
  '================================',
  '',
  '【启动】双击 听澜.exe',
  '',
  '【连接洛雪音乐】',
  '1. 打开洛雪音乐，确认可以正常播放歌曲。',
  '2. 洛雪音乐：设置 → 开放 API → 打开开关，端口保持默认 23330。',
  '3. 启动听澜，几秒内会自动连上并显示当前歌曲的歌词、翻译与动态效果。',
  '   没连上时会先播放内置演示，并弹出引导卡片，可点「重新检测」。',
  '   洛雪之后才打开也能自动连上，无需重启听澜。',
  '',
  '【日常操作】',
  '· 鼠标移入画面，顶部出现控制条：样式选择 / 上一首 / 播放暂停 / 下一首 / 播放方式 / 点击穿透 / 洛雪桌面歌词 / 设置 / 隐藏',
  '· 点击底部进度条：跳转到对应时间',
  '· 空格：播放/暂停     ← →：上一首/下一首     Esc：关闭浮层 / 隐藏到托盘',
  '· 托盘图标：单击显示或隐藏；右键切换样式、点击穿透、洛雪桌面歌词、播放方式、开机自启、退出',
  '· 再次双击 听澜.exe：把隐藏或处于穿透状态的壁纸找回来并解锁',
  '',
  '【切换播放方式】点击控制条的播放方式按钮（上一首 / 下一首右侧的循环或随机图标）：',
  '· 可选：列表循环 / 随机播放 / 顺序播放 / 单曲循环 / 播完即停；托盘菜单里也可以切换。',
  '· 切换的是洛雪音乐自己的切歌方式，不重启洛雪、不打断播放；界面按钮图标会跟着当前方式变化。',
  '· 若洛雪主窗口已最小化，听澜会在后台临时还原它完成切换再最小化回去，通常看不到闪烁。',
  '· 如果提示未检测到洛雪，请先打开洛雪音乐；仅 Windows 支持该功能。',
  '',
  '【洛雪桌面歌词】自动跟随听澜（默认行为）：',
  '· 听澜壁纸显示时，自动隐藏洛雪音乐自带的桌面歌词悬浮窗（不是听澜壁纸里的歌词）；',
  '  听澜隐藏到托盘或退出后，自动恢复显示洛雪的桌面歌词。',
  '· 也可以用控制条对话气泡按钮、设置面板里的“显示洛雪的桌面歌词”开关、托盘菜单手动切换；',
  '  若提示“未检测到”，请先在洛雪音乐里开启它的桌面歌词，之后就能随时切换。',
  '',
  '【点击穿透】',
  '点控制条上的锁形按钮（或按穿透快捷键）：壁纸仍在最上层，鼠标可以操作下面的窗口。',
  '再按一次穿透快捷键即可解锁；右下角角标会一直提示当前生效的解锁键。',
  '',
  '【全局快捷键（括号内为备用键，首选键被其他软件占用时自动启用）】',
  '· 显示 / 隐藏壁纸      Ctrl+Alt+L（Ctrl+Alt+H）',
  '· 开启 / 解除点击穿透  Ctrl+Alt+T（Ctrl+Alt+U）',
  '· 播放 / 暂停          Ctrl+Alt+Space（Ctrl+Alt+P）',
  '· 下一首               Ctrl+Alt+→（Ctrl+Alt+.）',
  '· 上一首               Ctrl+Alt+←（Ctrl+Alt+,）',
  '· 切换下一套样式       Ctrl+Alt+S（Ctrl+Alt+D）',
  '实际生效的按键以「设置」面板里的快捷键列表为准；被占用的会标明。',
  '',
  '【十六套样式】控制条样式按钮或托盘菜单可随时切换，样式浮层内按分组滚动选择：',
  '· 星与夜：星河流光 / 镜湖星河 / 星轨长夜 / 萤火之森 / 极光冰原 / 落日城市',
  '· 光与声：赛博霓虹 / 深海声呐 / 荧光水母',
  '· 小屋与窗：温馨小屋 / 花房午后 / 复古客厅 / 雨夜书房',
  '· 晴与墨：雨后彩虹 / 远山淡影 / 墨色极简',
  '',
  '【律动】跟随换句呼吸与逐字吐字，不再按固定鼓点机械跳动；灵敏度可在设置里调节。',
  '',
  '【退出】托盘图标右键 →「退出听澜」，或设置面板 →「退出听澜」。',
  '      直接关闭窗口或按 Esc 只是隐藏到托盘，程序仍在后台运行。',
  '',
  '【设置】端口（默认 23330）、律动灵敏度、是否显示翻译、洛雪桌面歌词开关、屏幕常亮、开机自启、退出程序。',
  '【屏幕常亮】运行期间保持屏幕不熄灭（默认开启，设置里可关闭）：',
  '        通过系统电源请求阻止显示器自动熄屏与空闲休眠，退出听澜后自动释放；',
  '        合盖、手动休眠或系统节能策略仍由 Windows 决定。',
  '【隐私】只访问本机 127.0.0.1 的洛雪开放 API，不联网、不下载封面、不上传数据。',
  '        配置保存在 %APPDATA%\\听澜\\config.json。',
  '',
  '更多说明见项目 README.md。',
  '',
].join('\r\n');

function dirSize(dir) {
  let total = 0;
  let count = 0;
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else {
        count += 1;
        try {
          total += fs.statSync(full).size;
        } catch (_) {
          /* ignore */
        }
      }
    }
  };
  walk(dir);
  return { total, count };
}

/** 查找本机已下载的 Electron 压缩包（npm install 时缓存的），避免重复下载 */
function findCachedElectronZip(version) {
  const bases = [];
  if (process.env.LOCALAPPDATA) bases.push(path.join(process.env.LOCALAPPDATA, 'electron', 'Cache'));
  if (process.env.ELECTRON_CACHE) bases.push(process.env.ELECTRON_CACHE);
  const wanted = `electron-v${version}-win32-x64.zip`;
  for (const base of bases) {
    if (!base || !fs.existsSync(base)) continue;
    let subs = [];
    try {
      subs = fs.readdirSync(base);
    } catch (_) {
      continue;
    }
    if (fs.existsSync(path.join(base, wanted))) return path.join(base, wanted);
    for (const sub of subs) {
      const zip = path.join(base, sub, wanted);
      try {
        if (fs.statSync(zip).size > 50 * 1024 * 1024) return zip;
      } catch (_) {
        /* ignore */
      }
    }
  }
  return '';
}

async function main() {
  const iconIco = path.join(root, 'src', 'assets', 'icon.ico');
  if (!fs.existsSync(iconIco)) {
    console.error('[build] 缺少 src/assets/icon.ico，请先运行：npm run icons');
    process.exit(1);
  }

  const electronVersion = String(pkg.devDependencies.electron || '').replace(/^[^\d]*/, '');
  const exeName = pkg.productName || '听澜';
  const cachedZip = findCachedElectronZip(electronVersion);
  console.log(
    `[build] 正在打包 ${exeName} v${pkg.version}（Electron ${electronVersion}，win32-x64）…` +
      (cachedZip ? `使用本地缓存 ${path.basename(cachedZip)}` : '需要下载 Electron 运行时'),
  );

  const { packager } = await import('@electron/packager');
  // 输出根目录：release/（可用 TL_BUILD_OUT 指定）。先打包到临时暂存目录，再改名为带版本号的
  // 听澜-win32-x64-v<版本>，这样旧版本目录即使被系统短暂占用也不会影响构建。
  const outRoot = process.env.TL_BUILD_OUT ? path.resolve(root, process.env.TL_BUILD_OUT) : path.join(root, 'release');
  const stagingDir = path.join(outRoot, '.build-staging');
  fs.mkdirSync(outRoot, { recursive: true });
  const started = Date.now();
  const extra = cachedZip
    ? { electronZipDir: path.dirname(cachedZip) }
    : { download: { mirror: process.env.ELECTRON_MIRROR || 'https://npmmirror.com/mirrors/electron/' } };
  const stagedPaths = await packager({
    dir: root,
    out: stagingDir,
    name: exeName,
    executableName: exeName,
    appVersion: pkg.version,
    electronVersion,
    platform: 'win32',
    arch: 'x64',
    icon: iconIco,
    // koffi 的 .node 原生模块需要解包到 app.asar.unpacked 才能在打包后加载
    asar: { unpack: '**/*.node' },
    prune: false,
    overwrite: true,
    quiet: true,
    ...extra,
    ignore: [
      // 仅保留洛雪桌面歌词开关用到的 koffi 及 @koromix 下的平台二进制包
      /^\/node_modules\/(?!koffi($|\/)|@koromix($|\/))/,
      /^\/release($|\/)/,
      /^\/\.preview($|\/)/,
      /^\/\.probe($|\/)/,
      /^\/\.workbuddy($|\/)/,
      /^\/scripts($|\/)/,
      /^\/test($|\/)/,
      /^\/README\.md$/,
      /^\/\.gitignore$/,
      /^\/package-lock\.json$/,
      /\.log$/,
    ],
    win32metadata: {
      CompanyName: 'TingLan',
      FileDescription: '听澜 · 洛雪歌词壁纸',
      ProductName: exeName,
      InternalName: exeName,
      OriginalFilename: exeName + '.exe',
      ShortcutName: exeName,
    },
  });

  const appPaths = [];
  for (const stagedPath of stagedPaths) {
    // packager 产出形如 <staging>/听澜-win32-x64；移动到 <outRoot>/听澜-win32-x64-v<版本>
    const versionedName = `${path.basename(stagedPath)}-v${pkg.version}`;
    const versionedPath = path.join(outRoot, versionedName);
    try {
      if (fs.existsSync(versionedPath)) fs.rmSync(versionedPath, { recursive: true, force: true });
      fs.renameSync(stagedPath, versionedPath);
      appPaths.push(versionedPath);
    } catch (err) {
      console.warn(`[build] 未能重命名为 ${versionedName}（${err.code || err.message}），保留暂存目录 ${stagedPath}`);
      appPaths.push(stagedPath);
    }
  }
  try {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  } catch (_) {
    /* 暂存目录可能仍被占用，可稍后手动删除 */
  }

  for (const appPath of appPaths) {
    try {
      fs.writeFileSync(path.join(appPath, '使用说明.txt'), USAGE_TEXT, 'utf8');
    } catch (_) {
      /* ignore */
    }
    const stat = dirSize(appPath);
    const exePath = path.join(appPath, exeName + '.exe');
    console.log(`[build] 完成（${((Date.now() - started) / 1000).toFixed(1)}s）`);
    console.log(`[build] 目录：${appPath}`);
    console.log(`[build] 可执行文件：${exePath}${fs.existsSync(exePath) ? '' : '（未找到同名 exe，请检查输出目录）'}`);
    console.log(`[build] 体积：${(stat.total / 1024 / 1024).toFixed(1)} MB，共 ${stat.count} 个文件`);
    if (fs.existsSync(exePath)) updateDesktopShortcut(exePath);
  }
}

main().catch((err) => {
  console.error('[build] 打包失败：', err);
  process.exit(1);
});
