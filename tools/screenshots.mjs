// tools/screenshots.mjs — takes the entry's screenshots from the real game and
// smoke-tests live play. Starts `node serve.ts` on port 8080, launches headless
// Chromium, and talks to it over the DevTools protocol with Node's own WebSocket
// (no npm packages). For each shot in shots.json it opens the page at 1280x800,
// waits for window.__shotReady, checks the canvas is not blank, captures a JPEG at
// falling quality until it fits 256 KiB, and writes it to screenshots/. Then it
// plays: Enter to launch, thrust toward a site, E to scan, D to harvest, P to
// pause and resume, R to restart — reading window.__kestrel, and fails on any
// console error.
// Usage: node tools/screenshots.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const PORT = 8080;
const DEBUG_PORT = 9334;
const MAX_BYTES = 256 * 1024;
const QUALITIES = [88, 80, 70, 60, 50];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function startServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, ['serve.ts', '--port', String(PORT)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
    proc.stdout.on('data', (d) => {
      if (String(d).includes(`${PORT}`)) resolve(proc);
    });
    proc.on('exit', (code) => reject(new Error(`serve.ts exited ${code}`)));
  });
}

async function startChrome(profile) {
  const proc = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
    '--no-sandbox', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
    '--mute-audio', '--window-size=1280,800', 'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (res.ok) return proc;
    } catch { /* not up yet */ }
    await sleep(100);
  }
  throw new Error('Chromium did not open its DevTools port');
}

/** A minimal DevTools protocol client for one page target. */
async function openPage() {
  const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' });
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let nextId = 1;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(`${data.error.message}`));
      else resolve(data.result);
    } else if (data.method === 'Runtime.exceptionThrown') {
      errors.push(`exception: ${data.params.exceptionDetails.exception?.description ?? data.params.exceptionDetails.text}`);
    } else if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') {
      errors.push(`console.error: ${data.params.args.map((a) => a.value ?? a.description).join(' ')}`);
    } else if (data.method === 'Log.entryAdded' && data.params.entry.level === 'error') {
      errors.push(`log: ${data.params.entry.text} ${data.params.entry.url ?? ''}`);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(`evaluate failed: ${expression} — ${JSON.stringify(r.exceptionDetails)}`);
    return r.result.value;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  const close = async () => {
    ws.close();
    await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/close/${target.id}`).catch(() => {});
  };
  return { send, evaluate, errors, close };
}

async function waitFor(page, expression, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await page.evaluate(expression)) return true;
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${expression}`);
}

/** Width and height from a JPEG's start-of-frame marker. */
function jpegSize(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error('not a JPEG');
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) throw new Error('bad JPEG marker');
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0x8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error('no SOF marker');
}

// Samples a grid of canvas pixels: how many distinct colours and how bright, to catch a blank frame.
const SAMPLE = `(() => {
  const c = document.getElementById('game');
  const g = c.getContext('2d');
  const seen = new Set();
  let lum = 0, n = 0;
  for (let y = 10; y < c.height; y += 37) for (let x = 10; x < c.width; x += 41) {
    const [r, gr, b] = g.getImageData(x, y, 1, 1).data;
    seen.add((r >> 3) + ',' + (gr >> 3) + ',' + (b >> 3));
    lum += (r + gr + b) / 3; n++;
  }
  return { distinct: seen.size, mean: lum / n };
})()`;

async function capture(shot) {
  const page = await openPage();
  try {
    await page.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${shot.query}` });
    await waitFor(page, 'window.__shotReady === true', 30000);
    await sleep(800);
    const sample = await page.evaluate(SAMPLE);
    if (sample.distinct < 40 || sample.mean < 10) throw new Error(`${shot.name}: canvas looks blank (${JSON.stringify(sample)})`);
    const info = await page.evaluate('window.__shotInfo');
    let chosen = null;
    for (const quality of QUALITIES) {
      const { data } = await page.send('Page.captureScreenshot', { format: 'jpeg', quality, clip: { x: 0, y: 0, width: 1280, height: 800, scale: 1 } });
      const buf = Buffer.from(data, 'base64');
      chosen = { buf, quality };
      if (buf.length <= MAX_BYTES) break;
    }
    if (chosen.buf.length > MAX_BYTES) throw new Error(`${shot.name}: still ${chosen.buf.length} bytes at quality 50`);
    const size = jpegSize(chosen.buf);
    if (size.width !== 1280 || size.height !== 800) throw new Error(`${shot.name}: ${size.width}x${size.height}, wanted 1280x800`);
    writeFileSync(join(ROOT, 'screenshots', shot.name), chosen.buf);
    if (page.errors.length) throw new Error(`${shot.name}: console errors:\n  ${page.errors.join('\n  ')}`);
    console.log(`${shot.name}: ${chosen.buf.length} bytes, q${chosen.quality}, ${size.width}x${size.height}, ${sample.distinct} colours, info ${JSON.stringify(info)}`);
  } finally {
    await page.close();
  }
}

const KEYS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  KeyE: { key: 'e', code: 'KeyE', windowsVirtualKeyCode: 69 },
  KeyD: { key: 'd', code: 'KeyD', windowsVirtualKeyCode: 68 },
  KeyP: { key: 'p', code: 'KeyP', windowsVirtualKeyCode: 80 },
  KeyR: { key: 'r', code: 'KeyR', windowsVirtualKeyCode: 82 },
  Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 },
};
const key = (page, type, name) => page.send('Input.dispatchKeyEvent', { type, ...KEYS[name] });
async function click(page, x, y) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}

async function smokeTest() {
  const page = await openPage();
  const state = () => page.evaluate('({ state: __kestrel.state, fuel: __kestrel.fuel, speed: __kestrel.speed, surveyed: __kestrel.surveyed, credits: __kestrel.credits, log: __kestrel.logEntries, selected: __kestrel.selected, scan: __kestrel.scanReport })');
  try {
    await page.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?seed=1` });
    await waitFor(page, 'typeof window.__kestrel === "object"', 15000);
    const title = await state();
    await key(page, 'keyDown', 'Enter');
    await key(page, 'keyUp', 'Enter');
    await sleep(300);
    const launched = await state();
    // Thrust up-right for a while: the ship must move and burn fuel.
    await key(page, 'keyDown', 'ArrowUp');
    await key(page, 'keyDown', 'ArrowRight');
    await sleep(2500);
    await key(page, 'keyUp', 'ArrowUp');
    await key(page, 'keyUp', 'ArrowRight');
    const moving = await state();
    // Click Vireo Prime (anchor ~205,185) to select it, steer there with the same
    // proportional rule the autopilot uses, then scan and harvest for real.
    await click(page, 205, 185);
    await sleep(200);
    const selected = await state();
    const pos = () => page.evaluate('({ x: __kestrel.shipX, y: __kestrel.shipY })');
    const held = new Set();
    const setKeys = async (want) => {
      for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
        if (want.has(k) && !held.has(k)) { await key(page, 'keyDown', k); held.add(k); }
        if (!want.has(k) && held.has(k)) { await key(page, 'keyUp', k); held.delete(k); }
      }
    };
    let arrived = false;
    for (let i = 0; i < 120 && !arrived; i += 1) {
      const p = await pos();
      const dx = 205 - p.x;
      const dy = 185 - p.y;
      if (Math.hypot(dx, dy) < 55) { arrived = true; break; }
      const want = new Set();
      if (dx > 25) want.add('ArrowRight');
      if (dx < -25) want.add('ArrowLeft');
      if (dy > 25) want.add('ArrowDown');
      if (dy < -25) want.add('ArrowUp');
      await setKeys(want);
      await sleep(100);
    }
    await setKeys(new Set());
    await key(page, 'keyDown', 'Space');
    await sleep(800);
    await key(page, 'keyUp', 'Space');
    await key(page, 'keyDown', 'KeyE');
    await key(page, 'keyUp', 'KeyE');
    await sleep(300);
    const scanned = await state();
    await key(page, 'keyDown', 'KeyD');
    await key(page, 'keyUp', 'KeyD');
    await sleep(300);
    const harvested = await state();
    // Pause and resume with the P key, then restart with R.
    await key(page, 'keyDown', 'KeyP');
    await key(page, 'keyUp', 'KeyP');
    await sleep(200);
    const paused = await state();
    await sleep(400);
    const stillPaused = await state();
    await key(page, 'keyDown', 'KeyP');
    await key(page, 'keyUp', 'KeyP');
    await sleep(200);
    const resumed = await state();
    await key(page, 'keyDown', 'KeyR');
    await key(page, 'keyUp', 'KeyR');
    await sleep(300);
    const restarted = await state();
    console.log('smoke:', JSON.stringify({ title, launched, moving, selected, scanned, harvested, paused, resumed, restarted }));
    const fail = [];
    if (title.state !== 'title') fail.push('did not open on the title screen');
    if (launched.state !== 'playing') fail.push('Enter did not launch');
    if (!(moving.speed > 40)) fail.push(`thrust did not build speed (${moving.speed})`);
    if (!(moving.fuel < launched.fuel)) fail.push('thrust did not burn fuel');
    if (selected.selected !== 'Vireo Prime') fail.push(`click did not select Vireo Prime (got ${selected.selected})`);
    if (scanned.scan !== 'Vireo Prime') fail.push(`E did not scan Vireo Prime (got ${scanned.scan})`);
    if (harvested.surveyed !== 1 || harvested.credits <= 0) fail.push(`D did not harvest (surveyed ${harvested.surveyed}, credits ${harvested.credits})`);
    if (paused.state !== 'paused' || stillPaused.sol !== paused.sol) fail.push('P did not freeze the mission clock');
    if (resumed.state !== 'playing') fail.push('second P did not resume');
    if (restarted.surveyed !== 0 || restarted.credits !== 0 || restarted.state !== 'playing') fail.push('R did not restart');
    if (page.errors.length) fail.push(`console errors: ${page.errors.join(' | ')}`);
    if (fail.length) throw new Error(`smoke test failed: ${fail.join('; ')}`);
    console.log('smoke: OK (title -> launch -> thrust+fuel burn -> click-select Vireo -> scan -> harvest -> pause/resume -> restart, no console errors)');
  } finally {
    await page.close();
  }
}

const shots = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));
mkdirSync(join(ROOT, 'screenshots'), { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'kestrel-chrome-'));
const server = await startServer();
const chrome = await startChrome(profile);
let failed = false;
try {
  for (const shot of shots) await capture(shot);
  if (!process.argv.includes('--no-smoke')) await smokeTest();
} catch (err) {
  failed = true;
  console.error(String(err.stack ?? err));
} finally {
  chrome.kill('SIGKILL');
  server.kill();
  await sleep(200);
  rmSync(profile, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
