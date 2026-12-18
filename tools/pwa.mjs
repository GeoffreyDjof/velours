import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const manifest = {
  id: './',
  name: 'Velours',
  short_name: 'Velours',
  lang: 'fr',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'any',
  background_color: '#34251f', // Fond du jeu
  theme_color: '#543628', // --ink
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
const apple = { src: 'apple-touch-icon.png', sizes: '180x180' };
const icons = [...manifest.icons, apple];
const assets = ['manifest.webmanifest', ...icons.map((icon) => icon.src)];

const head = `<link rel="manifest" href="./manifest.webmanifest" />
<meta name="theme-color" content="${manifest.theme_color}" />
<link rel="apple-touch-icon" sizes="${apple.sizes}" href="./${apple.src}" />
<meta name="apple-mobile-web-app-capable" content="yes" />
`;
const registration = `<script>
if (isSecureContext && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js');
}
</script>
`;

function drawIcon({ sizes, purpose }) {
  const canvas = document.createElement('canvas');
  const size = parseInt(sizes, 10);
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { alpha: false });
  const c = size / 2;
  const gradient = ctx.createRadialGradient(c, c, 0, c, c, c);
  gradient.addColorStop(0, '#ffe3b3');
  gradient.addColorStop(1, '#e9a764');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  // Les chats occupent 220 × 100 unités. Garder les queues à l’intérieur du disque de rayon 40 %.
  const scale = size / (purpose === 'maskable' ? 292 : 260) * (purpose === 'any' ? 1.15 : 1);
  ctx.translate(c, c);
  ctx.scale(scale, scale);
  ctx.translate(-44, 49);
  window.drawCat(ctx, { skin: 'miso', pose: 'idle', look: 'front', t: 0.6 });
  ctx.translate(88, 0);
  ctx.filter = 'brightness(0.92) contrast(1.32) saturate(0.78)';
  window.drawCat(ctx, { skin: 'plume', pose: 'idle', look: 'front', dir: -1, t: 2.93 });
  return canvas.toDataURL().split(',')[1];
}

async function writeIcons(outDir) {
  const browser = await chromium.launch({ args: ['--disable-gpu'] });
  try {
    const page = await browser.newPage({ offline: true });
    await page.addScriptTag({ content: readFileSync(new URL('../src/cats.js', import.meta.url), 'utf8') });
    for (const icon of icons) {
      const png = await page.evaluate(drawIcon, icon);
      writeFileSync(join(outDir, icon.src), Buffer.from(png, 'base64'));
    }
  } finally {
    await browser.close();
  }
}

export function cacheVersion(outDir) {
  const hash = createHash('sha256');
  for (const file of ['index.html', ...assets]) hash.update(readFileSync(join(outDir, file)));
  return hash.digest('hex');
}

export async function buildPwa(html, outDir) {
  const index = html.toString()
    .replace('</head>', head + '</head>')
    .replace('</body>', registration + '</body>');

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'index.html'), index);
  writeFileSync(join(outDir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2) + '\n');
  await writeIcons(outDir);

  const hash = cacheVersion(outDir);
  const worker = readFileSync(new URL('./pwa-sw.js', import.meta.url), 'utf8');
  writeFileSync(join(outDir, 'sw.js'),
    `const version = '${hash}';\nconst assets = ${JSON.stringify(assets)};\n` + worker);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await buildPwa(readFileSync('dist/Velours.html', 'utf8'), 'dist/pwa');
  console.log('Version installable dans dist/pwa/');
}
