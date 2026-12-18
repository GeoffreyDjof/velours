import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { chromium } from 'playwright';
import { buildPwa, cacheVersion } from './pwa.mjs';

const html = '<!doctype html>\n<html><head><title>Jeu</title></head><body>Un été 🐾</body></html>\n';
const dir = mkdtempSync(join(tmpdir(), 'velours-pwa-'));
const output = join(dir, 'pwa');
const read = (file) => readFileSync(join(output, file));
const manifest = () => JSON.parse(read('manifest.webmanifest'));

before(() => buildPwa(html, output));
after(() => rmSync(dir, { recursive: true, force: true }));

test('le manifeste lance Velours depuis son dossier, dans les deux orientations', () => {
  const { icons, ...fields } = manifest();
  assert.deepEqual(fields, {
    id: './', name: 'Velours', short_name: 'Velours', lang: 'fr', start_url: './', scope: './',
    display: 'standalone', orientation: 'any', background_color: '#34251f', theme_color: '#543628',
  });
  assert.deepEqual(icons.map(({ sizes, type, purpose }) => [sizes, type, purpose]), [
    ['192x192', 'image/png', 'any'],
    ['512x512', 'image/png', 'any'],
    ['512x512', 'image/png', 'maskable'],
  ]);
});

test('les PNG du manifeste et de l’écran d’accueil Apple ont les dimensions annoncées', () => {
  for (const { src, sizes } of [...manifest().icons, { src: 'apple-touch-icon.png', sizes: '180x180' }]) {
    const png = read(src);
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', src);
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), sizes, src);
  }
});

async function measureIcon(png) {
  const image = new Image();
  image.src = 'data:image/png;base64,' + png;
  await image.decode();
  const size = image.naturalWidth;
  const c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(c, c, 0, c, c, c);
  gradient.addColorStop(0, '#ffe3b3');
  gradient.addColorStop(1, '#e9a764');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const background = new Uint32Array(ctx.getImageData(0, 0, size, size).data.buffer);
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(image, 0, 0);
  const rgba = ctx.getImageData(0, 0, size, size).data;
  const pixels = new Uint32Array(rgba.buffer);
  let left = size, right = -1, radius = 0;
  for (let i = 0; i < pixels.length; i++) {
    if (pixels[i] === background[i]) continue;
    const x = i % size;
    const y = Math.floor(i / size);
    if (rgba[4 * i + 3] !== 255) throw new Error(`Pixel transparent en ${x}, ${y}`);
    if (!x || !y || x === size - 1 || y === size - 1) throw new Error(`Chat au bord en ${x}, ${y}`);
    left = Math.min(left, x);
    right = Math.max(right, x);
    radius = Math.max(radius, Math.hypot(x + 0.5 - c, y + 0.5 - c));
  }
  return { width: (right - left + 1) / size, radius };
}

test('les chats respectent le masque et occupent 97 % des icônes any et 85 % sur Apple', async (t) => {
  const browser = await chromium.launch({ args: ['--disable-gpu'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true });
  for (const { src, purpose } of [...manifest().icons, { src: 'apple-touch-icon.png' }]) {
    await t.test(src, async () => {
      const { width, radius } = await page.evaluate(measureIcon, read(src).toString('base64'));
      if (purpose === 'maskable') assert.ok(radius > 0 && radius <= 0.4 * 512, `Rayon de ${radius} px`);
      else if (purpose === 'any') assert.ok(Math.abs(width - 0.97) <= 0.02, `Largeur de ${width * 100} %`);
      else assert.ok(Math.abs(width - 0.85) <= 0.02, `Largeur de ${width * 100} %`);
    });
  }
});

test('seuls les liens, les métadonnées et l’enregistrement conditionnel changent le HTML', () => {
  const index = read('index.html').toString();
  const head = `<link rel="manifest" href="./manifest.webmanifest" />
<meta name="theme-color" content="${manifest().theme_color}" />
<link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png" />
<meta name="apple-mobile-web-app-capable" content="yes" />
`;
  const script = index.match(/<script>([^]*?)<\/script>\n(?=<\/body>)/);
  assert.ok(script);
  assert.equal(index.replace(script[0], ''), html.replace('</head>', head + '</head>'));
  const calls = [];
  const serviceWorker = { register: (path) => calls.push(path) };
  for (const [isSecureContext, protocol, navigator] of [
    [false, 'http:', { serviceWorker }], [true, 'file:', { serviceWorker }], [true, 'https:', {}],
  ]) {
    runInNewContext(script[1], { isSecureContext, navigator, location: { protocol } });
  }
  assert.deepEqual(calls, []);
  runInNewContext(script[1], { isSecureContext: true, navigator: { serviceWorker }, location: { protocol: 'https:' } });
  assert.deepEqual(calls, ['./sw.js']);
});

test('un octet modifié dans chaque fichier précaché change la version du cache', () => {
  const copy = join(dir, 'copie');
  cpSync(output, copy, { recursive: true });
  const version = cacheVersion(copy);
  const ignored = [];
  for (const file of readdirSync(output)) {
    if (file === 'sw.js') continue;
    const bytes = read(file);
    bytes[0] ^= 1;
    writeFileSync(join(copy, file), bytes);
    if (cacheVersion(copy) === version) ignored.push(file);
    writeFileSync(join(copy, file), read(file));
  }
  assert.deepEqual(ignored, []);
});

const scope = 'https://example.org/velours/';

function loadWorker(caches, fetch) {
  const handlers = {};
  const self = {
    registration: { scope },
    clients: { claim() {} },
    addEventListener(type, handler) { handlers[type] = handler; },
  };
  runInNewContext(read('sw.js').toString(), { self, caches, fetch, URL });
  return handlers;
}

test('le worker précache tous les fichiers du jeu et ne supprime que ses anciennes versions', async () => {
  const hash = createHash('sha256');
  const icons = manifest().icons.map((icon) => icon.src);
  for (const file of ['index.html', 'manifest.webmanifest', ...icons, 'apple-touch-icon.png']) hash.update(read(file));
  const current = 'velours:' + scope + ':' + hash.digest('hex');
  const previous = 'velours:' + scope + ':ancien';
  const removed = [];
  const stored = [];
  const handlers = loadWorker({
    async open(name) {
      assert.equal(name, current);
      return { addAll: (urls) => stored.push(...urls) };
    },
    async keys() { return [current, previous, 'autre', 'velours:' + scope + 'demo/:ancien']; },
    async delete(name) { removed.push(name); },
  });
  for (const event of ['install', 'activate']) {
    await new Promise((resolve) => handlers[event]({ waitUntil: resolve }));
  }
  const files = readdirSync(output).filter((file) => file !== 'sw.js');
  assert.deepEqual(stored.sort(), files.map((file) => scope + file).sort());
  assert.deepEqual(removed, [previous]);
});

test('même si le cache est plein, le jeu privilégie le réseau et les icônes et le manifeste restent en cache', async () => {
  const requests = [];
  const cache = {
    async match(url) { return new Response('cache ' + url); },
    async put() { throw new Error('QuotaExceededError'); },
  };
  const handlers = loadWorker({ open: async () => cache }, async (request) => {
    requests.push(request.url);
    return new Response('réseau');
  });
  async function get(file) {
    const request = new Request(scope + file);
    const response = await new Promise((resolve) => handlers.fetch({ request, respondWith: resolve }));
    return response.text();
  }
  assert.equal(await get(''), 'réseau');
  assert.equal(await get('index.html'), 'réseau');
  for (const file of ['manifest.webmanifest', 'apple-touch-icon.png', ...manifest().icons.map((icon) => icon.src)]) {
    assert.equal(await get(file), 'cache ' + scope + file);
  }
  assert.deepEqual(requests, [scope, scope + 'index.html']);
});

test('deux constructions produisent exactement les mêmes octets', async () => {
  const other = join(dir, 'bis');
  await buildPwa(html, other);
  assert.deepEqual(readdirSync(other).sort(), readdirSync(output).sort());
  for (const file of readdirSync(output)) {
    assert.ok(read(file).equals(readFileSync(join(other, file))), file);
  }
});
