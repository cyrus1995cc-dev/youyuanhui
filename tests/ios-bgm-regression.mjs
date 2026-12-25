import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium, devices, webkit } from '@playwright/test';
import { createServer } from 'vite';

// Simulate a restrictive touch policy. Successful attempts still play the real MP3.
function restrictFirstPlay() {
  const attempts = window.musicAttempts = [];
  const play = HTMLMediaElement.prototype.play;
  let refusedOnce = false;
  HTMLMediaElement.prototype.play = function () {
    if (this.matches('[data-park-music]')) {
      const event = window.event;
      const eligible = event?.isTrusted && ['touchend', 'click'].includes(event.type);
      const allowed = eligible && refusedOnce;
      attempts.push({ event: event?.type || 'async', allowed });
      if (!allowed) {
        // iOS rejects the first eligible activation in this fixture. A
        // later eligible activation must still be allowed to retry.
        if (eligible) refusedOnce = true;
        return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'));
      }
    }
    return play.call(this);
  };
}

async function checkMusic(engine, url) {
  const browser = await (engine === 'chrome' ? chromium.launch({ channel: 'chrome' }) : webkit.launch());
  try {
    const page = await browser.newPage(devices['iPhone 13']);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(restrictFirstPlay);
    await page.goto(url);
    const cue = page.locator('[data-cue=hit]');
    const music = page.locator('[data-park-music]');
    const toggle = page.locator('[data-music-toggle]');
    await cue.tap();
    await cue.tap();
    const attempts = await page.evaluate(() => window.musicAttempts);
    assert.deepEqual(attempts.map(attempt => attempt.event), ['touchend', 'click'],
      `${engine}: BGM attempted playback from the wrong touch event or did not retry: ${JSON.stringify(attempts)}`);
    assert.equal(attempts[0].allowed, false,
      `${engine}: the simulated first eligible playback was not rejected`);
    assert.equal(attempts[1].allowed, true,
      `${engine}: ordinary tap did not recover BGM after the first rejection`);
    await page.waitForFunction(() => {
      const audio = document.querySelector('[data-park-music]');
      return !audio.paused && audio.currentTime > 0.15 && audio.currentSrc.endsWith('/catch.mp3');
    }, null, { timeout: 6000 });
    assert.equal(await toggle.getAttribute('aria-label'), '关闭背景音乐');
    await toggle.tap();
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    await cue.tap();
    assert.equal(await music.evaluate(audio => audio.paused), true);
    assert.deepEqual(await page.evaluate(() => window.musicAttempts), attempts);
    assert.deepEqual(errors, []);
    console.log(engine, 'PASS', attempts);
  } finally {
    await browser.close();
  }
}

const server = await createServer({
  root: resolve(import.meta.dirname, '..'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
try {
  await server.listen();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/tests/fixtures/leader-audio.html`;
  for (const engine of ['chrome', 'webkit']) {
    try {
      await checkMusic(engine, url);
    } catch (error) {
      console.error(engine, error);
      process.exitCode = 1;
    }
  }
} finally {
  await server.close();
}
