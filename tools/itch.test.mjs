import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkResources, zipIndex, readIndex } from './itch.mjs';

test('le jeu assemblé avec les pictogrammes de la lune passe le contrôle des ressources itch', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'velours-itch-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'index.html');
  execFileSync(process.execPath, ['assemble.mjs', file]);
  checkResources(readFileSync(file, 'utf8'));
});

test('itch refuse les ressources absolues, y compris les chemins préparés en JavaScript', () => {
  for (const html of [
    '<link href="https://example.invalid/style.css">',
    '<img src=/art/salon.webp>',
    '<style>body { background: url( /art/salon.webp ) }</style>',
    '<script>const logo = "/art/logo.png"; new Image().src = logo;</script>',
  ]) assert.throws(() => checkResources(html), /URL ou chemin absolu/, html);
  checkResources(`<path fill="none"/><script>items.join('/')</script>`);
  checkResources('<script type="text/plain" id="font-licenses">http://scripts.sil.org/OFL</script>');
});

test('zipIndex produit les mêmes octets pour le même HTML', () => {
  const html = Buffer.from('<title>Velours · Une vie de chat</title>');
  assert.deepEqual(zipIndex(html), zipIndex(html));
});

test('le zip ne contient que le fichier index.html à la racine, octet pour octet', () => {
  const html = Buffer.from('<title>Velours · Une vie de chat</title>\n<p>À l’abri 🐾</p>');
  const zip = zipIndex(html);
  assert.deepEqual(readIndex(zip), html);
  zip.write('Index.html', zip.lastIndexOf('index.html'));
  assert.throws(() => readIndex(zip), /index\.html/);
});

test('le contrôle du paquet refuse une deuxième entrée', () => {
  const zip = zipIndex(Buffer.from('Velours'));
  zip.writeUInt16LE(2, zip.length - 12);
  assert.throws(() => readIndex(zip), /unique/);
});
