const { chromium } = require('playwright-core');
const { browserAccount } = require('./browser-account');
const assert = require('node:assert/strict');
const root = new URL(process.env.BASE_URL);
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, reducedMotion: 'reduce' });
    await page.route('https://**', (r) => r.abort());
    await browserAccount(page, false);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 160,
      downloadThroughput: 200000,
      uploadThroughput: 64000,
    });
    await page.goto(root.href, { timeout: 90000 });
    await page.getByRole('button', { name: 'Log In', exact: true }).waitFor();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await page.evaluate(() => document.fonts.ready);
    const still = () => page.screenshot({ animations: 'disabled', caret: 'hide' });
    const reference = await still();
    assert(reference.equals(await still()), 'Unstable reduced-motion login');
    await page.addStyleTag({ content: 'html{font-size:150%!important;zoom:1.25}' });
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2),
      'Large type overflow',
    );
    await page.getByLabel('Email address').fill('listener@example.invalid');
    await page.locator('#secret').fill('fixture-only');
    await page.getByRole('button', { name: 'Log In', exact: true }).click();
    await page.locator('#main-content').waitFor();
    await page.evaluate(() => {
      const tracks = Array.from({ length: 500 }, (_, i) => ({
        id: 'local:' + i,
        title: 'Recording ' + i,
        artistName: 'Wavelength',
        provider: 'local',
        providerTrackId: String(i),
        duration: 30,
      }));
      localStorage.setItem(
        'wl_cloud_playlists:qa',
        JSON.stringify([{ id: 'scale', title: 'Large collection', tracks, createdAt: 1 }]),
      );
    });
    const start = Date.now();
    await page.goto(new URL('playlist/?id=scale', root).href);
    for (let i = 0; i < 6; i++) await page.getByRole('button', { name: /Show more tracks/ }).click();
    const last = page.getByRole('button', { name: 'Play Recording 499 Wavelength', exact: true });
    await last.scrollIntoViewIfNeeded();
    console.log('500 tracks to last visible row (ms)', Date.now() - start);
    await page.context().setOffline(true);
    assert(await last.isVisible());
    await page.context().setOffline(false);
    assert(await last.isVisible());
  } finally {
    await browser.close();
  }
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
