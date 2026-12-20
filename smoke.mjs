import { chromium } from 'playwright-core';
import { gamePath } from './build.mjs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    (process.platform === 'win32'
      ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
      : '/usr/bin/google-chrome'),
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 220));
  });
  await p.addInitScript(() => {
    window.tones = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a) {
      window.tones++;
      return start.apply(this, a);
    };
  });
  await p.goto(pathToFileURL(gamePath).href);
  await p.waitForSelector('#loader', { state: 'hidden', timeout: 18000 });
  for (const [width, height] of [
    [390, 844],
    [1366, 768],
  ]) {
    await p.setViewportSize({ width, height });
    const dial = await p.locator('#speed').boundingBox(),
      bar = await p.locator('#telemetry').boundingBox();
    console.log(width, dial, bar);
    assert.ok(dial.x < 48 && bar.y > height * 0.7);
    assert.equal(await p.locator('#telemetry .reading').count(), 5);
  }
  await p.keyboard.press('h');
  await p.locator('[data-action=chime]').click();
  await p.locator('[data-action=chime]').click();
  await p.keyboard.press('Escape');
  await p.keyboard.press('v');
  await p.keyboard.press('Space');
  await p.waitForSelector('#coach[data-result=success]', { timeout: 50000 });
  console.log(await p.locator('#coach').innerText());
  assert.equal(await p.evaluate(() => window.tones), 1);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
