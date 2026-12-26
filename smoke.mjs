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
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 400));
  });
  await p.addInitScript(() => {
    window.spoken = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer && !this.loop) window.spoken++;
      return start.apply(this, args);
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
  assert.equal(await p.locator('#coach, #mapButton, #miniMap, #target').count(), 0);
  assert.equal(await p.locator('#end-distance').innerText(), '距终点 1.50 km');
  assert.equal(await p.locator('#progress-track .segment').count(), 6);
  await p.keyboard.press('h');
  await p.locator('[data-action=chime]').click();
  await p.locator('[data-action=chime]').click();
  await p.keyboard.press('Escape');
  await p.keyboard.press('v');
  await p.keyboard.press('Space');
  await p.waitForFunction(() => window.spoken === 1);
  assert.equal(await p.locator('#launch').isVisible(), false);
  await p.keyboard.down('w');
  await p.waitForFunction(() => Number(document.querySelector('#distance').textContent) >= 0.08);
  await p.keyboard.up('w');
  assert.ok((await p.evaluate(() => window.spoken)) >= 2);
  assert.equal(await p.locator('#game').getAttribute('data-camera'), '1');
  await p.keyboard.press('v');
  assert.equal(await p.locator('#game').getAttribute('data-camera'), '3');
  await p.keyboard.press('Space');
  await p.locator('[data-action=map]').click();
  assert.equal(await p.locator('[data-select]').count(), 7);
  await p.locator('[data-select="4"]').click();
  await p.locator('[data-action=chosen]').click();
  await p.locator('[data-action=confirm]').click();
  assert.equal(await p.locator('#stage-name').innerText(), '下坡放松');
  assert.equal(await p.locator('#end-distance').innerText(), '距终点 300 m');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
