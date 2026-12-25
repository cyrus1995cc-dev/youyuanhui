// Run after a build with node --import tsx tests/winter-costumes.mjs.
// PEER_PREVIEW_DIST can point at an isolated Vite build.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';
import { COSTUMES, costumeAsset, costumeTexture, costumeRow } from '../packages/costumes.ts';

const root = new URL('../', import.meta.url);
const output = new URL('test-results/winter-cast/qa/', root);
const host = '127.0.0.1';
const port = Number(process.env.COSTUME_QA_PORT || 42943);
const url = `http://${host}:${port}`;
const env = { ...process.env, HOST: host, PORT: String(port + 1), REALTIME_PORT: String(port + 2),
  NODE_ENV: 'test', DATABASE_URL: ':memory:', ADMIN_KEY: 'isolated-wardrobe-test' };
const children = [], errors = [], logs = [];
const wearer = '试穿新衣';
let browser;

function start(args) {
  const child = spawn(process.execPath, args, {
    cwd: root, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
  });
  children.push(child);
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', chunk => {
      logs.push(String(chunk));
      if (logs.length > 20) logs.shift();
    });
  }
}

async function ready(page) {
  await page.waitForFunction(() => {
    const world = window.__carnivalWorld;
    return world?.scene?.serverPosition && world.scene.environment.ground.ready &&
      world.room?.connection.isOpen && !world.paused;
  }, undefined, { timeout: 45000 });
}

async function login(name, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, reducedMotion: 'no-preference'
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + new URL(response.url()).pathname);
  });
  const result = await page.request.post(url + '/api/demo-login', { data: { name } });
  assert.ok(result.ok(), 'Disposable login');
  const { token } = await result.json();
  await page.addInitScript(value => localStorage.setItem('jiudun-carnival-remake-session', value), token);
  await page.goto(url);
  await ready(page);
  return page;
}

// Chromium encodes directly to WebP so even intermediate screenshots are small.
async function capture(page, name) {
  const session = await page.context().newCDPSession(page);
  try {
    const { data } = await session.send('Page.captureScreenshot', { format: 'webp', quality: 84 });
    await writeFile(new URL(name + '.webp', output), Buffer.from(data, 'base64'));
  } finally {
    await session.detach();
  }
}

async function checkAssets(page) {
  const sizes = { walk: [4, 4], idle: [4, 4], wave: [4, 1], cocoa: [4, 1], skate: [6, 3], actions: [4, 3], gestures: [4,4], 'gestures-preview':[2,.5] };
  const urls = COSTUMES.flatMap((_, i) => Object.keys(sizes).map(part => costumeAsset(i, part)));
  assert.equal(new Set(urls).size, COSTUMES.length * Object.keys(sizes).length);
  const dimensions = await page.evaluate(async urls => Promise.all(urls.map(async src => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  })), urls);
  for (const [i, src] of urls.entries()) {
    const part = src.split('/').at(-1).split('.')[0];
    assert.deepEqual(dimensions[i], sizes[part].map(cells => cells * 256), src);
  }
}

async function pose(page, index, part, peer = false, row = undefined) {
  const key = costumeTexture(index, part);
  await page.waitForFunction(({ index, part, peer, row, key, wearer }) => {
    const scene = window.__carnivalWorld.scene;
    const actor = peer ? [...scene.avatars.values()].find(a => a.player.name === wearer)?.actor :
      scene.self.getData('actor');
    const seated = part === 'cocoa';
    const body = seated ? scene.secrets.seated : actor?.body;
    return actor?.costume === index && (seated ? !scene.self.visible : actor.view.visible) &&
      body.visible && body.texture.key === key && body.frame.width === 256 && body.frame.height === 256 &&
      body.originX === 0.5 && body.originY === 238 / 256 &&
      (row === undefined || Math.floor(Number(body.frame.name) / 4) === row);
  }, { index, part, peer, row, key, wearer }, { timeout: 5000 }).catch(error => {
    throw new Error(`Missing ${peer ? 'remote' : 'local'} ${key}, row ${row}`, { cause: error });
  });
}

async function wardrobe(page, index) {
  await page.getByRole('button', { name: '游园地图', exact: true }).tap();
  await page.getByRole('button', { name: /我的游园护照/ }).tap();
  const panel = page.locator('.costume-wardrobe');
  await panel.scrollIntoViewIfNeeded();
  const button = panel.getByRole('button', { name: '换上' + COSTUMES[index].name, exact: true });
  await button.tap();
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  if (index === 0) {
    const paths = await panel.locator('img').evaluateAll(images => Promise.all(images.map(async image => {
      await image.decode();
      return new URL(image.currentSrc).pathname;
    })));
    assert.deepEqual(paths, COSTUMES.map((_, i) => costumeAsset(i, 'portrait')));
    await capture(page, 'wardrobe');
  }
  await page.getByRole('button', { name: '关闭面板', exact: true }).tap();
  await ready(page);
}

async function walk(page, index, key, facing) {
  const row = costumeRow(facing);
  await page.keyboard.down(key);
  try {
    await pose(page, index, 'walk', false, row);
    const frames = await page.evaluate(async () => {
      const actor = window.__carnivalWorld.scene.self.getData('actor');
      const seen = new Set();
      const start = performance.now();
      while (performance.now() - start < 390) {
        if (actor.moving) seen.add(Number(actor.body.frame.name));
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      return [...seen];
    });
    assert.ok(frames.length >= 2 && frames.every(frame => Math.floor(frame / 4) === row),
      `${COSTUMES[index].name} ${facing} walk frames ${frames}`);
  } finally {
    await page.keyboard.up(key);
  }
  await pose(page, index, 'idle', false, row);
}

async function visit(page, part) {
  await page.evaluate(part => window.__carnivalWorld.discover(part), part);
  await page.waitForFunction(part => {
    const scene = window.__carnivalWorld.scene;
    return part === 'cocoa' ? scene.secrets.sitting : !!scene.skating;
  }, part, { timeout: 60000 });
  for (let index = 0; index < COSTUMES.length; index++) {
    await page.evaluate(i => window.__carnivalWorld.setCostume(i), index);
    await pose(page, index, part);
    await delay(350);
    await capture(page, part + '-' + COSTUMES[index].id);
  }
}

try {
  await mkdir(output, { recursive: true });
  const dist = process.env.PEER_PREVIEW_DIST;
  start(['--import', 'tsx', 'apps/server/index.ts']);
  start(['node_modules/vite/bin/vite.js', 'preview', '--host', host, '--port', String(port),
    '--strictPort', ...(dist ? ['--outDir', dist] : [])]);
  let healthy = false;
  for (let i = 0; i < 120 && !healthy && children.every(p => p.exitCode === null); i++) {
    healthy = await fetch(url + '/api/health', { signal: AbortSignal.timeout(500) })
      .then(r => r.ok).catch(() => false);
    if (!healthy) await delay(150);
  }
  assert.ok(healthy && children.every(p => p.exitCode === null), 'Isolated preview is ready');
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: [
    '--no-proxy-server', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows'
  ] });
  const mobile = await login(wearer, true);
  const desktop = await login('同事观察', false);
  await checkAssets(mobile);
  const directions = [['ArrowUp', 'back'], ['ArrowRight', 'right'], ['ArrowDown', 'front'], ['ArrowLeft', 'left']];
  for (const [index, costume] of COSTUMES.entries()) {
    await wardrobe(mobile, index);
    await Promise.all([pose(mobile, index, 'idle'), pose(desktop, index, 'idle', true)]);
    for (const [key, facing] of directions) await walk(mobile, index, key, facing);
    await mobile.evaluate(() => {
      const world = window.__carnivalWorld;
      world.scene.bubble(world.selfId, '双旦快乐', world.playerName);
    });
    await pose(mobile, index, 'wave');
    await delay(260);
    await capture(mobile, 'wave-' + costume.id);
    await pose(mobile, index, 'idle');
    await capture(desktop, 'peer-' + costume.id);
    console.log('Wardrobe, peer, four directions and wave passed:', costume.name);
  }
  await mobile.reload();
  await ready(mobile);
  await pose(mobile, COSTUMES.length - 1, 'idle');
  await Promise.all([visit(mobile, 'cocoa'), visit(desktop, 'skate')]);
  assert.deepEqual(errors, []);
  console.log('36 images, saved choice, seated cocoa and skating passed. Screenshots:', output.pathname);
} catch (error) {
  console.error(error, errors, logs.join(''));
  process.exitCode = 1;
} finally {
  await browser?.close();
  for (const child of children) child.kill();
}
