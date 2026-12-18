import assert from 'node:assert/strict';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

const name = Buffer.from('index.html');

export function checkResources(html) {
  // Les licences contiennent des liens en texte brut, jamais chargés par le jeu.
  const source = html.replace(/<script type="text\/plain" id="font-licenses">[^]*?<\/script>/, '');
  const resource = /(?:\b(?:src|srcset|href|poster)\s*=|\b(?:url|fetch|import)\s*\(|@import)\s*["'`]?\s*\//i;
  // Inclure les chemins mis en variable, sans confondre join('/') et les fins de balises SVG avec un chemin.
  const absolute = /https?:\/\/|["'`]\/[^>"'`]/i;
  if (resource.test(source) || absolute.test(source)) throw new Error('URL ou chemin absolu dans le jeu autonome.');
}

// ZIP classique à une entrée, sans commentaire ni champs supplémentaires (comme zip -X).
export function zipIndex(html) {
  const data = deflateRawSync(html);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(20, 4); // ZIP 2.0
  local.writeUInt16LE(8, 8); // Deflate
  local.writeUInt16LE(0x2821, 12); // 1er janvier 2000, format DOS
  local.writeUInt32LE(crc32(html), 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(html.length, 22);
  local.writeUInt16LE(name.length, 26);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50);
  central.writeUInt16LE(20, 4);
  local.copy(central, 6, 4); // De la version requise à la longueur des champs supplémentaires.

  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12);
  end.writeUInt32LE(local.length + name.length + data.length, 16);
  return Buffer.concat([local, name, data, central, name, end]);
}

export function readIndex(zip) {
  const end = zip.subarray(-22);
  assert.equal(end.readUInt32LE(), 0x06054b50, 'Fin du zip absente');
  assert.equal(end.readUInt16LE(10), 1, 'Une entrée unique attendue');
  const offset = end.readUInt32LE(16);
  const central = zip.subarray(offset, -22);
  assert.equal(central.readUInt32LE(), 0x02014b50);
  assert.equal(central.length, 46 + name.length);
  assert.equal(central.readUInt16LE(28), name.length);
  assert.ok(central.subarray(46).equals(name), 'index.html attendu à la racine');
  assert.equal(central.readUInt32LE(42), 0);
  assert.equal(zip.readUInt32LE(), 0x04034b50);
  assert.ok(zip.subarray(4, 30).equals(central.subarray(6, 32)), 'En-têtes ZIP différents');
  assert.ok(zip.subarray(30, 30 + name.length).equals(name), 'Nom local différent de index.html');
  const data = zip.subarray(30 + name.length, offset);
  assert.equal(data.length, central.readUInt32LE(20));
  const method = central.readUInt16LE(10);
  assert.ok(method === 0 || method === 8);
  const html = method === 8 ? inflateRawSync(data) : data;
  assert.equal(html.length, central.readUInt32LE(24));
  assert.equal(crc32(html), central.readUInt32LE(16));
  return html;
}
