const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const base = (process.env.BASE_URL || 'http://localhost:3001').replace(/\/+$/, '') + '/';
const output = process.env.QA_ARTIFACT_DIR || path.join(__dirname, '..', 'qa-artifacts');
async function run() {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const failures = [];
  try {
    for (const width of [320, 393, 768, 1440, 1920]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768 });
      const page = await context.newPage();
      await require('./browser-account').browserAccount(page);
      await page.route('https://**',route=>new URL(route.request().url()).hostname==='fixture.invalid'?route.fallback():route.abort());
      const postponeUpdate = page.getByRole('button', { name: 'Remind Me Later', exact: true });
      await page.addLocatorHandler(postponeUpdate, () => postponeUpdate.click());
      page.on('pageerror', error => failures.push(width + ': ' + error.message));
      try {
        for (const route of ['', 'search/', 'library/', 'settings/']) {
          try {
            const response = await page.goto(new URL(route, base).href, { waitUntil: 'domcontentloaded' });
            assert(response && response.ok(), 'Navigation failed: ' + route);
            await page.locator('#main-content').waitFor({ state: 'visible' });
            if (route === 'search/') {
              const search = page.getByRole('textbox', { name: 'Search the catalog' });
              await search.fill('Bruno');
              assert.equal(await search.inputValue(), 'Bruno');
              await page.getByRole('button', { name: 'Clear catalog search' }).click();
              assert.equal(await search.inputValue(), '');
            }
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
            assert(!overflow, 'Horizontal document overflow');
          } catch (error) {
            failures.push(width + ' / ' + route + ': ' + error.message);
          } finally {
            await page.screenshot({ path: path.join(output, width + '-' + (route.replaceAll('/', '') || 'home') + '.png') });
          }
        }
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
  if (failures.length) throw new Error(failures.join('\n'));
}
run().catch(error => { console.error(error); process.exitCode = 1; });
