// Capture only the real website and Wavelength's own recordings. No external requests.
const { chromium } = require('playwright-core');
const { browserAccount } = require('./browser-account');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const dir = path.resolve(process.env.QA_ARTIFACT_DIR || 'qa-artifacts', 'campaign');
const base = process.env.BASE_URL || 'http://127.0.0.1:3160/Spotify-Craft/';
fs.mkdirSync(dir, { recursive: true });
const file = (name) => path.join(dir, name);
const data = (src, type) => 'data:' + type + ';base64,' + fs.readFileSync(src).toString('base64');
const titles = [
  'Your music.<br>Your way.',
  'Meet Night<br>Signals.',
  'Keep listening<br>as you browse.',
  'Give the song<br>the whole screen.',
  'Decide what<br>plays next.',
  'One tap.<br>A new favourite.',
  'Set a timer.<br>Drift off.',
  'Find your<br>Wavelength.',
];
async function capture(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    colorScheme: 'dark',
  });
  await page.route('https://**', (r) => r.abort());
  await browserAccount(page, false);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const shot = async (n) => {
    await page.waitForTimeout(530);
    await page.screenshot({ path: file(n + '.png') });
    console.log('frame', n);
  };
  await page.goto(base);
  await button('Log In').waitFor();
  await shot('01');
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot('desktop-login');
  await page.close();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    colorScheme: 'dark',
    recordVideo: { dir, size: { width: 780, height: 1688 } },
  });
  const p = await ctx.newPage();
  const video = p.video();
  await p.route('https://**', (r) => r.abort());
  await browserAccount(p);
  const tap = async (name) => {
    await p.getByRole('button', { name, exact: true }).last().tap({ timeout: 12000 });
    await p.waitForTimeout(600);
  };
  const save = async (n) => {
    await p.screenshot({ path: file('0' + n + '.png') });
    console.log('frame', n);
    await p.waitForTimeout(2600);
  };
  await p.goto(new URL('playlist/?id=night-signals', base).href);
  await p.getByRole('heading', { name: 'Night Signals' }).waitFor();
  await p.waitForTimeout(650);
  await save(2);
  await tap('Play playlist');
  await p.waitForFunction(() => document.querySelector('audio').currentTime > 0);
  await save(3);
  await tap('Expand now playing');
  await save(4);
  await tap('Open queue');
  await save(5);
  await tap('Move up Slow Orbit');
  await p.waitForTimeout(2400);
  await tap('Close queue');
  await tap('Next track');
  await p.waitForTimeout(2200);
  await tap('Like track');
  await save(6);
  await tap('Sleep timer');
  await save(7);
  await tap('Close sleep timer');
  await tap('Next track');
  await save(8);
  await tap('Repeat mode: off');
  await p.waitForTimeout(2500);
  await tap('Minimize player');
  await p.waitForTimeout(2500);
  await tap('Play Afterglow Wavelength');
  await p.waitForTimeout(2400);
  await tap('Expand now playing');
  await p.waitForTimeout(3000);
  await tap('Open queue');
  await p.waitForTimeout(2500);
  await tap('Remove Slow Orbit');
  await p.waitForTimeout(2800);
  await tap('Close queue');
  await p.waitForTimeout(3000);
  await tap('Next track');
  await p.waitForTimeout(4900);
  await ctx.close();
  fs.renameSync(await video.path(), file('capture.webm'));
}
async function compose(browser) {
  const p = await browser.newPage();
  const bg = data('frontend/public/studio/0.webp', 'image/webp');
  const font = data(
    'frontend/out/_next/static/media/' +
      fs.readdirSync('frontend/out/_next/static/media').find((f) => f.includes('.p.woff2')),
    'font/woff2',
  );
  for (let i = 0; i < 8; i++) {
    const image = data(file('0' + (i + 1) + '.png'), 'image/png');
    for (const height of [1350, 1920]) {
      const tall = height > 1500;
      await p.setViewportSize({ width: 1080, height });
      await p.setContent(`<style>
        @font-face{font-family:Studio;src:url("${font}");font-weight:100 900}
        body{margin:0;color:white;font-family:Studio;background:#15122a;overflow:hidden}
        body:before{content:"";position:absolute;inset:0;background:linear-gradient(#100e24 0%, #100e2488 38%,transparent),url("${bg}") ${(i * 100) / 7}% 62%/200% auto}
        header,h1,img{position:absolute}header{top:68px;left:78px;right:78px;font-size:40px;font-weight:850;letter-spacing:-2px}b{font-size:25px;float:right;letter-spacing:2px;color:#bdfabe}
        h1{top:151px;left:78px;font-weight:800;font-size:109px;line-height:.94;letter-spacing:-6px;margin:0}
        img{display:block;width:${tall ? 630 : 496}px;left:${tall ? 212 : 285}px;top:${tall ? 464 : 439}px;border-radius:59px;outline:3px solid #a2a1b6;border:13px solid #090910;box-shadow:0 35px 90px #080916c9;transform:rotate(${[0, 4, -4, 0, 3, -3, 4, 0][i]}deg)}
      </style><header>Wavelength <b>0${i + 1} / 08</b></header><h1>${titles[i]}</h1><img src="${image}">`);
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: file((tall ? 'story' : 'carousel') + '-0' + (i + 1) + '.png') });
    }
  }
}
function encode() {
  const input = file('capture.webm');
  const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
  const duration = Number(
    execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', input]),
  );
  for (const seconds of [15, 30, 60]) {
    const speed = (duration - 1.5) / seconds;
    ff([
      '-ss',
      '1.5',
      '-i',
      input,
      '-stream_loop',
      '-1',
      '-i',
      'frontend/public/studio/0.mp3',
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-vf',
      `setpts=PTS/${speed},fps=24,scale=720:-2,fade=t=out:st=${seconds - 0.5}:d=0.5`,
      '-t',
      String(seconds),
      '-af',
      `afade=t=out:st=${seconds - 1}:d=1`,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
      file('wavelength-' + seconds + '.mp4'),
    ]);
  }
  ff([
    '-ss',
    '1',
    '-t',
    '6',
    '-i',
    file('wavelength-15.mp4'),
    '-vf',
    'fps=8,scale=280:-1:flags=lanczos,split[a][b];[a]palettegen[c];[b][c]paletteuse',
    '-loop',
    '0',
    file('launch.gif'),
  ]);
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    if (!process.argv.includes('--compose')) await capture(browser);
    await compose(browser);
  } finally {
    await browser.close();
  }
  encode();
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
