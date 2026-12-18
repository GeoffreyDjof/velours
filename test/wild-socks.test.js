'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { wildDreams, wildStars, play, advance, sounds } = require('./wild-round.js');

function catchAtPeak(options, every = 1) {
  const round = play('socks', options);
  const seen = new Set(), past = new Set();
  let points = 0;
  while (!round.ending) {
    const heights = new Map(round.socks.map((s) => [s, s.y]));
    round.tick(1 / 60);
    for (const s of [...round.socks]) {
      seen.add(s);
      if (past.has(s) || !(s.y >= heights.get(s))) continue;
      past.add(s);
      if (past.size % every) continue;
      round.input('down', s.x, s.y, 'pointer');
      points += s.gold ? 3 : 1;
      assert.equal(round.score, points);
      assert.ok(!round.socks.includes(s));
    }
  }
  assert.equal(past.size, seen.size);
  assert.equal(round.pile.length + round.caught.length, Math.floor(seen.size / every) + 1);
  assert.ok(round.caught.length <= 1 && round.floor.length <= 9);
  assert.equal(sounds.filter((name) => name === 'pop').length, Math.floor(seen.size / every));
  return round.score;
}

for (const wild of [false, true]) {
  const mode = wild ? 'folles' : 'ordinaires';
  test('chaussettes ' + mode + ' · toutes au sommet, dorées triples, moitié et seuil de 60 %', () => {
    const max = catchAtPeak({ wild });
    const half = catchAtPeak({ wild }, 2);
    const dream = wildDreams.socks;
    assert.ok(max >= 30 && Math.abs(half / max - 0.5) <= 0.06);
    assert.deepEqual([0, half, max].map((n) => wildStars(dream, n)), [1, 2, 3]);
    assert.ok(Math.abs(dream.stars[2] / max - 0.6) < 0.05);
  });

  test('chaussettes ' + mode + ' · envol plafonné même sans toucher, à deux vitesses', () => {
    for (const pace of [1, 1.3]) {
      const round = play('socks', { wild, pace });
      let peak = 0;
      for (let i = 0; i < 450; i++) {
        round.tick(1 / 15);
        peak = Math.max(peak, round.socks.length);
        for (const s of round.socks) assert.ok(s.x >= 90 && s.x <= 910 && s.y >= 90 && s.y <= 910);
      }
      assert.equal(peak, wild ? 4 : 3);
      assert.equal(round.floor.length, 9);
      assert.equal(round.score, 0);
    }
  });
}

test('chaussettes · disque de 90, un pop par toucher et un flop sans perte au sol', () => {
  const round = play('socks');
  advance(round, 0.5);
  const { x, y } = round.socks[0];
  round.input('move', x, y, 'pointer');
  assert.equal(round.score, 0);
  round.input('down', x + 90, y, 'pointer');
  assert.equal(round.score, 1);
  advance(round, 4);
  assert.equal(round.score, 1);
  assert.ok(sounds.includes('rumble') && sounds.includes('flop'));
  assert.ok(round.floor.length);
  assert.equal(round.pile.length, 2);
});

test('chaussettes · Espace vise la colonne la plus proche, strictement à moins de 180', () => {
  const round = play('socks');
  const near = { x: 560, y: 180, gold: true }, far = { x: 735, y: 500 };
  round.socks = [far, near];
  round.input('move', 555, 500, 'key');
  round.input('down', 555, 500, 'pointer');
  assert.equal(round.score, 0);
  round.input('down', 555, 500, 'key');
  assert.equal(round.score, 3);
  assert.equal(round.socks[0], far);
  round.input('down', 555, 500, 'key');
  assert.equal(round.score, 3);
  round.input('move', 610, 500, 'key');
  round.input('down', 610, 500, 'key');
  assert.equal(round.score, 4);
});

test('chaussettes · mêmes gestes et graine, même série de scores', () => {
  function series(seed) {
    const round = play('socks', { seed });
    return Array.from({ length: 60 }, () => {
      advance(round, 0.5);
      round.input('down', 500, 300, 'pointer');
      return round.score;
    });
  }
  assert.deepEqual(series(18), series(18));
  assert.notDeepEqual(series(18), series(19));
});

test('chaussettes · cadence et vitesse augmentent avec pace, sans accélérer le gag', () => {
  assert.ok(catchAtPeak({ pace: 1.3 }) > catchAtPeak({ pace: 1 }) * 1.2);
  const normal = play('socks');
  advance(normal, 0.45);
  const fast = play('socks', { pace: 1.3 });
  advance(fast, 0.45);
  assert.ok(fast.socks[0].y < normal.socks[0].y);
  advance(fast, 29.55);
  assert.ok(fast.ending && !fast.done && !sounds.includes('hic'));
  advance(fast, 1);
  assert.ok(!fast.crowned);
  advance(fast, 0.1);
  assert.ok(fast.crowned && !fast.buried);
  advance(fast, 1.2);
  assert.ok(fast.buried && !fast.done);
  advance(fast, 0.2);
  assert.ok(fast.done);
  assert.deepEqual(sounds.filter((s) => ['hic', 'ding', 'pouf'].includes(s)), ['hic', 'ding', 'pouf']);
  assert.equal(fast.score, 0);
});

test('chaussettes folles · bonds à travers le salon, puis machine au sol sous les étoiles', () => {
  const round = play('socks', { wild: true });
  const start = round.washer;
  advance(round, 1.3);
  assert.ok(round.washer.y < start.y - 290);
  advance(round, 0.5);
  assert.ok(round.washer.x > start.x + 450);
  advance(round, 31);
  assert.ok(round.done);
  assert.equal(round.washer.y, start.y);
});

test('chaussettes · à saturation, le lancer attend la première place libre', () => {
  for (const wild of [false, true]) {
    const round = play('socks', { wild });
    const limit = wild ? 5 : 3;
    round.flight = 8;
    advance(round, 7.9);
    assert.equal(round.socks.length, limit);
    assert.equal(round.count, limit);
    advance(round, 0.2);
    assert.equal(round.count, limit + 1);
    assert.equal(round.socks.length, limit);
    assert.equal(round.floor.length, 1);
  }
});

test('chaussettes folles · à 110 unités on attrape, à 120 on manque', () => {
  const round = play('socks', { wild: true });
  advance(round, 0.6);
  const { x, y } = round.socks[0];
  round.input('down', x + 120, y, 'pointer');
  assert.equal(round.score, 0);
  round.input('down', x, y - 110, 'pointer');
  assert.equal(round.score, 1);
});

test('chaussettes · les derniers vols finissent par un flop et la dernière prise rejoint la pile', () => {
  for (const wild of [false, true]) {
    const round = play('socks', { wild });
    advance(round, 29.95);
    const last = round.socks.at(-1);
    round.input('down', last.x, last.y, 'pointer');
    advance(round, 0.05);
    assert.ok(round.ending && round.caught.length === 1);
    const score = round.score;
    advance(round, 0.1);
    assert.equal(round.caught.length, 1);
    advance(round, 2.4);
    assert.equal(round.socks.length + round.caught.length, 0);
    assert.equal(round.pile.length, 2);
    assert.equal(sounds.filter((s) => s === 'flop').length, round.count - 1);
    assert.equal(round.score, score);
  }
});

test('chaussettes · le vol et la manche de trente secondes ont des durées indépendantes', () => {
  for (const wild of [false, true]) {
    const round = play('socks', { wild });
    advance(round, 29.9);
    assert.ok(!round.ending);
    advance(round, 0.1);
    assert.equal(round.elapsed, 30);
    assert.ok(round.ending);
  }
});
