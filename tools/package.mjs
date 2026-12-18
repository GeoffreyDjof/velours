import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { checkResources, readIndex, zipIndex } from './itch.mjs';

const index = 'dist/itch/index.html';
const archive = 'dist/velours-itch.zip';

// Le build contrôle déjà les références vers src/, art/ et fonts/.
execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
const html = readFileSync('dist/Velours.html');
assert.ok(html.length < 200_000_000, 'index.html atteint ou dépasse 200 Mo');

checkResources(html.toString());

mkdirSync('dist/itch', { recursive: true });
copyFileSync('dist/Velours.html', index);
writeFileSync(archive, zipIndex(html));

const zip = readFileSync(archive);
assert.ok(readIndex(zip).equals(html), 'Le contenu du zip diffère de Velours.html');
console.log(archive, zip.length, 'octets, SHA-256', createHash('sha256').update(zip).digest('hex'));
