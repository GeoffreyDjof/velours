import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { chromium } from 'playwright';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};

// Un sous-dossier permet aussi de détecter un chemin absolu dans la PWA.
const root = '/velours/';
const files = new Map(readdirSync('dist/pwa').map((file) => [root + file, readFileSync('dist/pwa/' + file)]));
const server = createServer((request, response) => {
  const path = request.url === root ? root + 'index.html' : request.url;
  if (!files.has(path)) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': types[extname(path)], 'Cache-Control': 'no-store' });
  response.end(files.get(path));
});

async function check(context, url) {
  const errors = [];
  context.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(10_000);
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  assert.equal(await page.evaluate(() => navigator.serviceWorker.controller.scriptURL), url + 'sw.js');
  const session = await context.newCDPSession(page);
  const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
  await session.detach(); // Laisser Playwright seul piloter le mode hors connexion.
  assert.deepEqual(installabilityErrors, [], 'Installation dans Chromium');
  await page.locator('#new').click();
  await page.keyboard.press('c');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('velours-paris-v2')).active), 1);

  await context.setOffline(true);
  server.close();
  const response = await page.reload();
  assert.ok(response.ok() && response.fromServiceWorker(), 'Rechargement par le service worker');
  assert.equal(await page.evaluate(() => navigator.onLine), false);
  await page.locator('#continue').click();
  await page.locator('#name').filter({ hasText: 'Plume' }).waitFor();
  await page.waitForFunction(() => game.time > 0);
  assert.deepEqual(errors, [], 'Erreurs de la PWA');
}

server.listen(0, 'localhost');
await once(server, 'listening');
try {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ locale: 'fr-FR' });
    await check(context, 'http://localhost:' + server.address().port + root);
    console.log('Service worker actif, partie reprise avec Plume hors ligne, aucune erreur console.');
  } finally {
    await browser.close();
  }
} finally {
  if (server.listening) server.close();
}
