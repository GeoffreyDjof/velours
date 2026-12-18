'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { wildDreams, wildStars, play, advance, sounds } = require('./wild-round.js');

test('ballon · Plume suit le glissé, à 760 unités/s maximum, sans sortir du carré', () => {
  const round = play('balloon');
  round.input('down', 550, 500);
  round.tick(1 / 30);
  assert.ok(round.x > 500 && round.x < 525);
  for (const target of [1500, -500]) {
    round.input('move', target, 500);
    for (let i = 0; i < 60; i++) {
      const x = round.x;
      round.tick(1 / 30);
      assert.ok(Math.abs(round.x - x) <= 760 / 30 + 1e-8);
      assert.ok(round.x >= 130 && round.x <= 870);
    }
    assert.ok(target > 500 ? round.x > 840 : round.x < 160);
  }
});

test('ballon · un cerf-volant fait rebondir et tournoyer une seule fois sans perte', () => {
  const round = play('balloon');
  round.score = 3;
  round.kites.push({ x: round.x, y: round.y, vx: 310 });
  advance(round, 0.2);
  assert.ok(Math.abs(round.x - 500) > 40 && round.spin > 0);
  advance(round, 0.6);
  assert.equal(round.score, 3);
  assert.equal(sounds.filter((name) => name === 'boing').length, 1);
});

test('ballon · contact, salto du poisson et bulle épargnée à 150 unités', () => {
  const round = play('balloon');
  for (const dx of [0, 150]) round.bubbles.push({ x: round.x + dx, y: round.y });
  round.tick(1 / 60);
  assert.equal(round.score, 1);
  assert.equal(round.fish.length, 1);
  assert.ok(round.bubbles.some((b) => b.x === 650));
  assert.deepEqual(sounds, ['pop']);
});

test('ballon fou · défilement inversé, Miso suit Plume et attrape sa propre bulle', () => {
  const normal = play('balloon'), round = play('balloon', { wild: true });
  const start = round.miso.x;
  round.input('move', 210, 0);
  advance(normal, 0.2);
  advance(round, 0.2);
  assert.ok(normal.scroll > 0 && round.scroll < 0);
  assert.ok(round.x < round.miso.x && round.miso.x < start);
  assert.ok(Math.abs(round.miso.y - round.y) > 150);
  round.bubbles.push({ ...round.miso });
  round.tick(1 / 30);
  assert.equal(round.score, 1);
});

function guide(wild, pace = 1) {
  const round = play('balloon', { wild, pace });
  const seen = new Set();
  while (!round.ending) {
    round.tick(1 / 60);
    for (const b of round.bubbles) seen.add(b);
    const next = round.bubbles[0];
    if (next) round.input('move', next.x, 0);
  }
  return { max: seen.size, score: round.score };
}

for (const wild of [false, true]) {
  test('ballon ' + (wild ? 'fou' : 'ordinaire') + ' · toutes les bulles, la moitié et seuil proche de 80 %', () => {
    const { score, max } = guide(wild);
    assert.ok(max >= 25);
    assert.equal(score, max);
    const dream = wildDreams.balloon;
    assert.deepEqual([0, Math.floor(max / 2), score].map((n) => wildStars(dream, n)), [1, 2, 3]);
    assert.ok(Math.abs(dream.stars[2] / max - 0.8) < 0.05);
  });
}

test('ballon · pace accélère la montée et la cadence, un seul pfffrrt puis atterrissage', () => {
  assert.ok(guide(false, 1.3).max > guide(false).max * 1.2);
  const normal = play('balloon'), fast = play('balloon', { pace: 1.3 });
  advance(normal, 0.5);
  advance(fast, 0.5);
  assert.ok(fast.bubbles[0].y > normal.bubbles[0].y);
  advance(fast, 29.5);
  assert.ok(fast.ending && !sounds.includes('pfffrrt'));
  advance(fast, 1.45);
  assert.ok(sounds.includes('pfffrrt') && !fast.landed);
  advance(fast, 0.85);
  assert.ok(fast.landed && !fast.done);
  advance(fast, 0.2);
  assert.ok(fast.done);
  assert.equal(sounds.filter((s) => s === 'pfffrrt').length, 1);
});

test('ballon · dégonflage visible même en partant des deux bords', () => {
  for (const x of [142, 858]) {
    const round = play('balloon');
    advance(round, 30);
    round.x = x;
    while (!round.done) {
      round.tick(1 / 60);
      assert.ok(round.x >= 130 && round.x <= 870, String(round.x));
      assert.ok(round.y >= 130 && round.y <= 870);
    }
  }
});

test('ballon · mêmes gestes et graine, même série de scores', () => {
  function series(seed) {
    const round = play('balloon', { wild: true, seed });
    return Array.from({ length: 60 }, (_, i) => {
      round.input('move', [185, 413, 805][i % 3]);
      advance(round, 0.5);
      return round.score;
    });
  }
  assert.deepEqual(series(18), series(18));
  assert.notDeepEqual(series(18), series(19));
});

test('ballon · un contact à 125 unités ne suffit plus', () => {
  for (const wild of [false, true]) {
    const r = play('balloon', { wild });
    r.bubbles.push({ x: r.x + 125, y: r.y });
    r.tick(1 / 60);
    assert.equal(r.score, 0);
  }
});

test('ballon · bulles, poissons et cerfs-volants bornés après 30 s', () => {
  for (const wild of [false, true]) {
    const round = play('balloon', { wild, pace: 1.3 });
    advance(round, 30);
    assert.ok(round.bubbles.length <= 5 && round.kites.length <= 2 && round.fish.length <= 3);
  }
});

test('ballon · évacuation des objets et des effets sans modifier le score', () => {
  for (const wild of [false, true]) {
    const round = play('balloon', { wild, pace: 1.3 });
    advance(round, 29.95);
    const { x, y } = round;
    round.bubbles.push({ x, y }, { x: x + 240, y });
    round.kites.push({ x, y, vx: 357 });
    advance(round, 0.05);
    const score = round.score, bubble = round.bubbles.at(-1), kite = round.kites.at(-1);
    assert.ok(round.ending && round.fish.length && kite.hit);
    const lastY = bubble.y, lastX = kite.x;
    advance(round, 0.1);
    assert.ok(wild ? bubble.y < lastY : bubble.y > lastY);
    assert.ok(kite.x > lastX);
    advance(round, 2.4);
    assert.ok(round.done);
    assert.equal(round.score, score);
    assert.equal(round.bubbles.length + round.kites.length + round.fish.length, 0);
  }
});

test('ballon · aucune bulle ne démarre trop tard pour atteindre le chat', () => {
  const round = play('balloon');
  round.duration = 1;
  advance(round, 0.2);
  assert.equal(round.bubbles.length, 0);
});
