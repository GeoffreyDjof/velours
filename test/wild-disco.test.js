'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { play, advance, sounds, wildRng, wildDreams, wildStars } = require('./wild-round.js');

test('boum · parfait, bien et contretemps de part et d’autre de la pose', () => {
  for (const [offset, value] of [[0, 2], [-0.179, 2], [0.18, 1], [0.25, 1], [-0.25, 1], [0.32, 0], [0.5, 0]]) {
    const r = play('disco');
    advance(r, 1.25 + offset);
    r.input('down');
    assert.equal(r.score, value, String(offset));
    r.input('down');
    assert.equal(r.score, value);
  }
  const r = play('disco');
  advance(r, 1.25);
  r.input('down');
  for (let i = 0; i < 3; i++) {
    advance(r, 0.75);
    for (let j = 0; j < 5; j++) r.input('down');
    advance(r, 0.5);
  }
  assert.equal(r.score, 2);
  assert.equal(sounds.filter((s) => s === 'meow').length, 3);
});

test('boum · le battement suit la manche à 4, 30 et 120 images/s, y compris accélérée', () => {
  for (const fps of [4, 30, 120]) for (const wild of [false, true]) for (const pace of [1, 1.3]) {
    const r = play('disco', { wild, pace });
    const bpm = wild ? 108 : 96;
    for (let frame = 1; frame <= 30 * fps; frame++) {
      r.tick(1 / fps);
      assert.equal(sounds.length, Math.floor(frame / fps * bpm * pace / 60 + 1e-8));
    }
    assert.ok(sounds.every((s, i) => s === (i % 2 ? 'beat' : 'hat')));
    advance(r, 3);
    assert.ok(r.done && sounds.includes('pouf'));
  }
});

test('boum folle · au doigt un côté sur deux, Espace suit le laser actif', () => {
  const r = play('disco', { wild: true });
  for (let i = 0; i < 8; i++) {
    advance(r, 120 / 108);
    const left = i % 2 === 0;
    if (i < 4) r.input('down', left ? 250 : 750, 780, 'pointer');
    else r.input('down', left ? 750 : 250, 500, 'key');
    assert.equal(r.score, 2 * (i + 1));
  }
});

test('boum · aucun point à la pose zéro, un contretemps ou une mauvaise patte épuise la pose', () => {
  for (const wild of [false, true]) {
    const r = play('disco', { wild });
    r.input('down', 750);
    assert.equal(r.score, 0);
    advance(r, r.beat);
    r.input('down', 250);
    advance(r, r.beat);
    r.input('down', 250);
    assert.equal(r.score, 0);
    advance(r, 2 * r.beat);
    r.input('down', 250);
    r.input('down', 750);
    assert.equal(r.score, wild ? 0 : 2);
    advance(r, 2 * r.beat);
    r.input('down', 250);
    assert.equal(r.score, wild ? 2 : 4);
  }
});

for (const wild of [false, true]) {
  const mode = wild ? 'folle' : 'normale';
  test('boum ' + mode + ' · 3 à 8 frappes par seconde, une étoile au moins 36 fois sur 40', () => {
    for (let rate = 3; rate <= 8; rate++) {
      let one = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const r = play('disco', { wild, seed }), random = wildRng(seed);
        for (let i = 0; i < 30 * rate; i++) {
          advance(r, (i + random()) / rate - r.elapsed);
          r.input('down', random() * 1000, 780, wild ? 'key' : 'pointer');
        }
        if (wildStars(wildDreams.disco, r.score) === 1) one++;
      }
      assert.ok(one >= 36, rate + '/s, ' + one + '/40');
    }
  });

  test('boum ' + mode + ' · trois étoiles pour le jeu parfait et en majorité à ±110 ms avec 20 % d’oublis', () => {
    let three = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const random = wildRng(seed + 42);
      const child = play('disco', { wild, seed }), perfect = play('disco', { wild, seed });
      const period = 2 * child.beat;
      for (let n = 1; n * period < child.duration - 1e-8; n++) {
        const x = n % 2 ? 250 : 750;
        advance(perfect, period);
        perfect.input('down', x);
        if (random() < 0.2) continue;
        advance(child, n * period + 0.22 * (random() - 0.5) - child.elapsed);
        child.input('down', x);
      }
      assert.equal(perfect.score, wild ? 52 : 46);
      assert.equal(wildStars(wildDreams.disco, perfect.score - 8), 3);
      if (wildStars(wildDreams.disco, child.score) === 3) three++;
    }
    assert.ok(three > 20, three + '/40');
  });
}

test('boum · une seule étoile pour un toucher au hasard par seconde', () => {
  for (const wild of [false, true]) for (let seed = 0; seed < 50; seed++) {
    const rng = wildRng(seed), random = play('disco', { wild });
    for (let i = 0; i < 30; i++) {
      advance(random, i + rng() - random.elapsed);
      random.input('down', rng() * 1000, 700, 'pointer');
    }
    assert.equal(wildStars(wildDreams.disco, random.score), 1, String(seed));
  }
});

function laserAtTop() {
  const r = play('disco');
  const ovals = [];
  const art = { g: { save() {}, restore() {} }, paw() {}, oval(...args) { ovals.push(args); } };
  r.laser(art, 500, 0);
  return ovals;
}

test('boum · l’ombre reste large et opaque en haut de l’arc', () => {
  const [, , width, height, color] = laserAtTop().find((o) => o[1] === 816);
  assert.ok(width >= 40 && height >= 14);
  assert.ok(color.length === 7 || parseInt(color.slice(7), 16) >= 210);
});

test('boum · le sommet du laser reste à distance des chats', () => {
  const [x, y] = laserAtTop().find((o) => o[4] === '#ff1234');
  assert.ok(Math.abs(x - 500) <= 240 && y >= 650);
});

test('boum · sur 30 secondes, moins de trois pics par seconde pour chaque dalle, facette et étincelle', () => {
  const { DreamArt, discoRoom } = require('./wild-round.js');
  const noop = () => {};
  const stack = [], lights = [];
  const g = {
    canvas: { width: 10000, height: 5000 },
    getTransform: () => ({ a: 1, d: 1, e: 4500, f: 1500 }),
    globalAlpha: 1, translate: noop, rotate: noop, clip: noop, arc: noop, beginPath: noop, ellipse: noop,
    moveTo: noop, stroke: noop, createLinearGradient: () => ({ addColorStop: noop }),
    save() { stack.push(this.globalAlpha); },
    restore() { this.globalAlpha = stack.pop(); },
    fillRect(x, y, w) { if (w === 17) lights.push(this.globalAlpha); },
    lineTo() { this.tile = true; },
    fill() {
      if (this.tile) lights.push(this.globalAlpha);
      this.tile = false;
    },
  };
  const art = new DreamArt(g);
  art.sparkle = (x, y, size) => lights.push(size);
  const peaks = [], fps = 30;
  let previous = [], before = [];
  for (let frame = 0; frame <= fps * 30; frame++) {
    discoRoom(art, frame / fps);
    assert.ok(lights.length >= 64 + 80 + 24 * 11);
    for (const [i, level] of lights.entries()) {
      if (previous[i] > before[i] && previous[i] >= level) {
        const times = peaks[i] ??= [];
        times.push(frame);
        if (times.length >= 3) assert.ok(frame - times.at(-3) >= fps, 'lumière ' + i);
      }
    }
    before = previous;
    previous = lights.splice(0);
  }
  assert.ok(peaks.filter((times) => times.length > 10).length >= 64 + 80 + 24 * 11);
});

test('boum · l’arc du point passe au-dessus de la corde reliant deux positions', () => {
  const r = play('disco');
  const art = {
    g: { save() {}, restore() {} }, paw() {},
    oval(x, y, w, h, color) { if (color === '#ff1234') this.point = { x, y }; },
  };
  const [a, b, c] = [0.05, 0.3, 0.55].map((time) => {
    r.elapsed = 1.25 + time;
    r.laser(art, 500, 0);
    return art.point;
  });
  const chord = a.y + (c.y - a.y) * (b.x - a.x) / (c.x - a.x);
  assert.ok(b.y < chord - 5);
});
