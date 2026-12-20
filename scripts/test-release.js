const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { browserAccount } = require('./browser-account');
const engine = process.env.ENGINE || 'chromium';
const driver = require('playwright-core')[engine];
const base = new URL(process.env.BASE_URL || 'http://127.0.0.1:3160/Spotify-Craft/');
const dir = path.join(process.env.QA_ARTIFACT_DIR || 'qa-artifacts', engine);
const sizes =
  '320x568 360x640 360x800 375x667 375x812 384x854 390x844 393x852 412x915 430x932 844x390 768x1024 820x1180 1024x768 1280x720 1366x768 1440x900 1536x864 1920x1080 2560x1440 3440x1440'.split(
    ' ',
  );
const routes = [
  '',
  'album',
  'history',
  'jam',
  'library',
  'playlist',
  'podcasts',
  'search',
  'settings',
  'upload',
  'wrapped',
];
fs.mkdirSync(dir, { recursive: true });
const report = { engine, sizes, checks: [], errors: [], axe: [], metrics: [] };
async function check(page, name) {
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const issues = await page.evaluate(async () =>
    (
      await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      })
    ).violations.map((v) => [v.impact, v.id, v.nodes.length, v.nodes.slice(0, 3).map((n) => n.target)]),
  );
  report.axe.push({ name, issues });
  console.log(name, JSON.stringify(issues).slice(0, 750));
}
async function run() {
  const executablePath = engine === 'chromium' ? process.env.CHROME_PATH : driver.executablePath();
  const browser = await driver.launch({ executablePath });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      hasTouch: true,
      colorScheme: 'dark',
      reducedMotion: 'reduce',
    });
    page.on('pageerror', (e) => report.errors.push(new URL(page.url()).pathname + ' ' + e.message));
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return;
      const resource = url.pathname.slice(base.pathname.length);
      if (new URL(page.url()).pathname === base.pathname &&
          ['upload/index.txt', 'podcasts/index.txt'].includes(resource)) {
        report.errors.push('Unexpected Home prefetch ' + resource);
      }
    });
    page.on('response', (r) => {
      if (r.status() >= 400 && r.url().startsWith(base.origin))
        report.errors.push(r.status() + ' ' + new URL(r.url()).pathname);
    });
    await page.route('https://**', (r) => r.abort());
    await browserAccount(page, false);
    await page.addInitScript(() => {
      window.vitals = { lcp: 0, cls: 0 };
      if (PerformanceObserver.supportedEntryTypes.includes('largest-contentful-paint'))
        new PerformanceObserver((l) => (window.vitals.lcp = l.getEntries().at(-1).startTime)).observe({
          type: 'largest-contentful-paint',
          buffered: true,
        });
      if (PerformanceObserver.supportedEntryTypes.includes('layout-shift'))
        new PerformanceObserver((l) =>
          l.getEntries().forEach((e) => {
            if (!e.hadRecentInput) window.vitals.cls += e.value;
          }),
        ).observe({ type: 'layout-shift', buffered: true });
    });
    const button = (name) => page.getByRole('button', { name, exact: true });
    const go = async (route) => {
      const response = await page.goto(new URL(route, base).href, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200, route);
    };
    const sweep = async (name) => {
      for (const size of sizes) {
        const [width, height] = size.split('x').map(Number);
        await page.setViewportSize({ width, height });
        const bad = await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const root = document.querySelector('#main-content') || document.querySelector('main');
          const list = [];
          if (
            root.scrollWidth > root.clientWidth + 2 ||
            document.documentElement.scrollWidth > innerWidth + 2
          )
            list.push('overflow');
          for (const el of document.querySelectorAll(
            '.wl-entry input,.wl-entry button,.wl-mini button,.wl-top button,nav a',
          )) {
            const r = el.getBoundingClientRect();
            if (r.width && (r.left < -2 || r.right > innerWidth + 2))
              list.push(el.getAttribute('aria-label') || el.innerText);
          }
          return list;
        });
        if (bad.length) report.errors.push([name, size, bad]);
        if (engine === 'chromium' || ['393x852', '1440x900'].includes(size))
          await page.screenshot({ path: path.join(dir, name + '-' + size + '.png') });
      }
      report.checks.push(name + ' responsive');
    };
    const gate = button('Log In');
    const shell = page.locator('#main-content');
    for (const route of routes) {
      await go(route ? route + '/' : '');
      await gate.waitFor();
      assert.equal(await page.locator('#main-content,audio').count(), 0);
    }
    report.checks.push('direct routes gated');
    await go('playlist/?id=night-signals');
    await gate.waitFor();
    await page.waitForTimeout(500);
    report.metrics.push(await page.evaluate(() => window.vitals));
    if (engine === 'chromium') await check(page, 'login');
    await sweep('gateway');
    await page.setViewportSize({ width: 393, height: 852 });
    await button('Privacy').click();
    await page.keyboard.press('Escape');
    await button('Terms').click();
    await button('Close').click();
    await button('Create account').click();
    await page.getByLabel('Username').fill('listener');
    if (engine === 'chromium') await check(page, 'signup');
    await button('Log in').click();
    await page.getByLabel('Email address').fill('listener@example.invalid');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'secret');
    await page.keyboard.type('fixture-only');
    await button('Show password').tap();
    assert.equal(await page.locator('#secret').getAttribute('type'), 'text');
    await button('Hide password').tap();
    await gate.tap();
    await shell.getByRole('heading', { name: 'Night Signals' }).waitFor();
    assert.equal(new URL(page.url()).search, '?id=night-signals');
    await page.reload();
    await shell.waitFor();
    assert.equal(await gate.count(), 0);
    report.checks.push('legal, signup, keyboard, touch, bookmark, session restore');
    await sweep('playlist');
    await page.setViewportSize({ width: 393, height: 852 });
    if (engine === 'chromium') {
      await check(page, 'playlist');
      const start = Date.now();
      await button('Play playlist').click();
      await page.waitForFunction(() => document.querySelector('audio')?.currentTime > 0);
      report.metrics.push({ startToProgressMs: Date.now() - start });
      await button('Expand now playing').click();
      await button('Open queue').click();
      const queue = page.getByRole('dialog', { name: 'Play Queue' });
      await queue.getByLabel('Move up Slow Orbit').click();
      assert.match(
        await queue
          .getByRole('button', { name: /^Play / })
          .first()
          .innerText(),
        /Slow Orbit/,
      );
      await queue.getByLabel('Remove Glass Harbour').click();
      await queue.getByText('Next Up (1)').waitFor();
      await check(page, 'queue');
      await page.keyboard.press('Escape');
      const next = Date.now();
      await button('Next track').click();
      await page.waitForFunction(
        () =>
          document.querySelector('audio').currentSrc.endsWith('/2.mp3') &&
          document.querySelector('audio').currentTime > 0,
      );
      report.metrics.push({ nextToProgressMs: Date.now() - next });
      report.checks.push('original audio, queue reorder/remove and next');
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    for (const route of routes) {
      await go(route ? route + '/' : '');
      await shell.waitFor();
      await page.waitForLoadState('networkidle');
      if (engine === 'chromium' && ['', 'library', 'search', 'settings'].includes(route))
        await check(page, route || 'home');
      const links = await page.locator('a[href]').evaluateAll((nodes) =>
        nodes
          .map((n) => new URL(n.href))
          .filter((u) => u.origin === location.origin)
          .map((u) => u.pathname),
      );
      for (const href of new Set(links)) {
        assert(href.startsWith(base.pathname) || href + '/' === base.pathname, href);
        const dest = href.slice(base.pathname.length).replace(/\/$/, '');
        assert(
          fs.statSync(path.join('frontend/out', dest)).isFile() ||
            fs.existsSync(path.join('frontend/out', dest, 'index.html')),
          href,
        );
      }
    }
    report.checks.push('authenticated routes and internal destinations');
    console.log(report);
    assert.deepEqual(report.errors, []);
    assert(
      !report.axe.some((a) => a.issues.some(([impact]) => impact === 'critical' || impact === 'serious')),
      'Critical or serious accessibility finding',
    );
    if (engine === 'chromium') {
      assert(report.metrics[0].lcp > 0 && report.metrics[0].lcp <= 2500, 'Login LCP budget');
      assert(report.metrics[0].cls <= 0.1, 'Login CLS budget');
    }
  } finally {
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
