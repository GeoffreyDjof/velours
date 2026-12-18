'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { play, wildRng, wildDreams, wildStars } = require('./wild-round.js');

function distribution(id, wild, gesture) {
  const counts = [0, 0, 0, 0];
  for (let seed = 1; seed <= 40; seed++) {
    const round = play(id, { seed, wild });
    const random = wildRng(seed + 42);
    for (let frame = 0; frame < 900; frame++) {
      round.tick(1 / 30);
      gesture(round, frame, random);
    }
    counts[wildStars(wildDreams[id], round.score)]++;
  }
  return counts;
}

for (const wild of [false, true]) {
  const mode = wild ? 'fou' : 'ordinaire';
  test('ballon ' + mode + ' · sans geste, une étoile au moins 38 fois sur 40', () => {
    const counts = distribution('balloon', wild, () => {});
    assert.ok(counts[1] >= 38, counts.join());
  });

  test('ballon ' + mode + ' · guidage précis, trois étoiles 40 fois sur 40', () => {
    const counts = distribution('balloon', wild, (r) => {
      if (r.bubbles.length) r.input('move', r.bubbles[0].x);
    });
    assert.equal(counts[3], 40, counts.join());
  });

  test('ballon ' + mode + ' · une décision par seconde à ±150, deux étoiles en majorité', () => {
    const counts = distribution('balloon', wild, (r, frame, random) => {
      if (frame % 30 === 0 && r.bubbles.length) r.input('move', r.bubbles[0].x + 300 * random() - 150);
    });
    assert.ok(counts[2] > 20, counts.join());
  });

  test('chaussettes · mode ' + mode + ' · trois tapes au hasard par seconde, au plus quatre réussites à trois étoiles', () => {
    const counts = distribution('socks', wild, (r, frame, random) => {
      // Même en concentrant les tapes dans la zone de vol.
      if (frame % 10 === 0) r.input('down', 100 + 800 * random(), 100 + 700 * random(), 'pointer');
    });
    assert.ok(counts[3] <= 4, counts.join());
  });
}
