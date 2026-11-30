// The screenshot runner: serves game/ with serve.ts, drives the machine's headless Chromium over
// the DevTools protocol (no npm dependency: Node's own WebSocket) and writes each shot in
// shots.json into screenshots/ as a JPEG. A shot is done when the page sets window.__shotReady,
// which main.js does only after it has staged the scene and painted it twice, so every file is a
// real render of the game's own code at 1280x720.
//
//   node tools/shoot.mjs                 every shot in shots.json
//   node tools/shoot.mjs 3-twist 4-fail  only the named shots
//
// CHROME_BIN points at the browser; without it the usual Chrome and Edge places are tried.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The frame size comes from shots.json so a shot can be retaken at another size without touching
// this file; these are the fallback for an entry that names none.
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 720;
const QUALITY = 84;
const PORT = 8123;

const here = fileURLToPath(new URL('..', import.meta.url));
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
const wanted = new Set(process.argv.slice(2));
const chosen = wanted.size === 0 ? shots : shots.filter((shot) => wanted.has(shot.name.replace(/\.\w+$/, '')));

function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    join(process.env.LOCALAPPDATA ?? '', 'ms-playwright/chromium-1255/chrome-win64/chrome.exe'),
  ];
  const found = candidates.find((path) => path && existsSync(path));
  if (!found) throw new Error('no Chromium found; set CHROME_BIN');
  return found;
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** One DevTools session over a page target, with request ids and a small event hook. */
function connect(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  const events = [];
  let serial = 0;
  socket.addEventListener('message', (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(data.error.message));
      else resolve(data.result);
    } else if (data.method) {
      events.push(data);
    }
  });
  const ready = new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      serial += 1;
      pending.set(serial, { resolve, reject });
      socket.send(JSON.stringify({ id: serial, method, params }));
    });
  return { ready, send, events, close: () => socket.close() };
}

async function capture(page, shot) {
  const width = shot.width ?? DEFAULT_WIDTH;
  const height = shot.height ?? DEFAULT_HEIGHT;
  const session = connect(page.webSocketDebuggerUrl);
  await session.ready;
  await session.send('Page.enable');
  await session.send('Runtime.enable');
  await session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await session.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${shot.query}` });
  let ready = false;
  for (let attempt = 0; attempt < 240 && !ready; attempt += 1) {
    await sleep(150);
    const result = await session.send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
    ready = result.result.value === true;
  }
  if (!ready) throw new Error(`${shot.name}: the scene never reported __shotReady`);
  // Two more frames so the last paint the loop made is the one captured.
  await sleep(120);
  // The PNG readback is the one that carries colour: this headless build's own JPEG encoder writes
  // a luminance-only frame. So ask for PNG, then have the page re-encode it as JPEG, where Skia
  // does the work and the result is a normal, small file.
  const shotResult = await session.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const encoded = await session.send('Runtime.evaluate', {
    expression: `(async () => {
      const image = new Image();
      image.src = 'data:image/png;base64,${shotResult.data}';
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas.toDataURL('image/jpeg', ${(QUALITY / 100).toFixed(2)}).split(',')[1];
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  const mode = await session.send('Runtime.evaluate', { expression: 'String(window.__shotMode)', returnByValue: true });
  writeFileSync(join(here, 'screenshots', shot.name), Buffer.from(encoded.result.value, 'base64'));
  session.close();
  return mode.result.value;
}

const profile = mkdtempSync(join(tmpdir(), 'crumble-shots-'));
const server = spawn(process.execPath, [join(here, 'serve.ts'), '--port', String(PORT)], { stdio: 'ignore' });
await sleep(700);

const chrome = spawn(findChrome(), [
  '--headless=new',
  `--remote-debugging-port=${PORT + 1}`,
  `--user-data-dir=${profile}`,
  `--window-size=${DEFAULT_WIDTH},${DEFAULT_HEIGHT}`,
  '--hide-scrollbars',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--enable-unsafe-swiftshader',
  '--use-angle=swiftshader',
  'about:blank',
], { stdio: 'ignore' });

try {
  let version = null;
  for (let attempt = 0; attempt < 100 && !version; attempt += 1) {
    await sleep(120);
    try {
      version = await (await fetch(`http://127.0.0.1:${PORT + 1}/json/version`)).json();
    } catch {
      version = null;
    }
  }
  if (!version) throw new Error('the browser never answered on its debugging port');
  const browser = connect(version.webSocketDebuggerUrl);
  await browser.ready;

  mkdirSync(join(here, 'screenshots'), { recursive: true });
  for (const shot of chosen) {
    const created = await browser.send('Target.createTarget', { url: 'about:blank' });
    const targets = await (await fetch(`http://127.0.0.1:${PORT + 1}/json/list`)).json();
    const page = targets.find((target) => target.id === created.targetId);
    const mode = await capture(page, shot);
    await browser.send('Target.closeTarget', { targetId: created.targetId });
    console.log(`${shot.name}  ${shot.width ?? DEFAULT_WIDTH}x${shot.height ?? DEFAULT_HEIGHT}  mode=${mode}`);
  }
  browser.close();
} finally {
  chrome.kill();
  server.kill();
  await sleep(600);
  // The browser can still hold its profile folder for a moment on Windows; a leftover temp
  // directory is harmless, a failed run is not.
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    // left for the system's own temp cleanup
  }
}
