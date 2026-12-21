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
    window.tones = 0;
    window.flashes = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (this.id === 'coach' && frames.some((frame) => frame.boxShadow && frame.transform)) window.flashes++;
      return animate.call(this, frames, options);
    };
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
  assert.ok(!/按住|按键|空格|[↑↓←→]|\bW\b/.test(await p.locator('#coach').innerText()));
  await p.keyboard.press('h');
  assert.equal(await p.locator('#dialog kbd').count(), 0);
  await p.locator('[data-action=chime]').click();
  await p.locator('[data-action=chime]').click();
  await p.keyboard.press('Escape');
  await p.keyboard.press('v');
  await p.keyboard.press('Space');
  await p.keyboard.down('w');
  await p.waitForSelector('#coach[data-result=success]', { timeout: 25000 });
  await p.keyboard.up('w');
  assert.equal(await p.locator('#coach[data-result=success]').count(), 1);
  console.log(await p.locator('#coach').innerText());
  assert.equal(await p.evaluate(() => window.tones), 1);
  assert.equal(await p.evaluate(() => window.flashes), 1);
  await p.waitForSelector('#coach.crossing:not(.is-hidden)', { timeout: 20000 });
  assert.match(await p.locator('#cue-text').innerText(), /前方有行人，限速 15 km\/h/);
  assert.equal(await p.locator('#game').getAttribute('data-camera'), '1');
  await p.keyboard.press('v');
  assert.equal(await p.locator('#game').getAttribute('data-camera'), '3');
  await p.keyboard.down('s');
  await p.waitForFunction(() => document.querySelector('#speed-value').textContent === '0.0');
  await p.keyboard.up('s');
  assert.equal(await p.evaluate(() => window.tones), 1);
  assert.equal(await p.evaluate(() => window.flashes), 1);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
