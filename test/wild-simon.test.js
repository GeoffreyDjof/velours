'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { play, advance, sounds, wildStars, wildDreams } = require('./wild-round.js');

function choose(r, index) {
  r.input('down', 155 + 230 * index, 818, 'pointer');
}

test('Biscotte · chaque pose a sa note, les touchers attendent le tour du chat', () => {
  for (const pace of [1, 1.3]) {
    const r = play('simon', { wild: false, pace });
    const sequence = [...r.sequence];
    assert.equal(sequence.length, 2);
    for (const pose of sequence) {
      advance(r, 0.6 / pace);
      assert.equal(r.shown, pose);
      choose(r, pose);
      assert.equal(r.cursor, 0);
      advance(r, 0.1 / pace);
    }
    assert.equal(r.phase, 'copy');
    assert.deepEqual(sounds, [...sequence.map((n) => 'note' + (n + 1)), 'ding']);
    r.input('down', 500, 300, 'pointer');
    assert.equal(r.cursor, 0);
    for (const pose of sequence) choose(r, pose);
    assert.equal(r.score, 2);
    assert.equal(r.pose, sequence[1]);
    advance(r, 0.8);
    assert.equal(r.sequence.length, 3);
    assert.equal(r.phase, 'show');
  }
});

test('Biscotte · atchoum et reprise de la même suite sans perdre les poses gagnées', () => {
  const r = play('simon');
  advance(r, 1.4);
  for (const pose of r.sequence) choose(r, pose);
  advance(r, 3);
  const same = [...r.sequence];
  choose(r, same[0]);
  choose(r, (same[1] + 1) % 4);
  assert.equal(r.phase, 'sneeze');
  assert.equal(r.score, 2);
  assert.equal(sounds.at(-1), 'atchoum');
  sounds.length = 0;
  advance(r, 1);
  assert.equal(r.phase, 'show');
  assert.deepEqual([...r.sequence], same);
  advance(r, 2);
  assert.equal(r.phase, 'copy');
  assert.deepEqual(sounds, [...same.map((n) => 'note' + (n + 1)), 'ding']);
  for (const pose of same) choose(r, pose);
  assert.equal(r.score, 5);
});

test('Biscotte · les flèches font le tour et Espace valide le bouton sélectionné', () => {
  const r = play('simon');
  advance(r, 1.4);
  const key = (type) => r.input(type, 500, 500, 'key');
  key('left');
  assert.equal(r.selected, 3);
  key('right');
  assert.equal(r.selected, 0);
  for (const pose of r.sequence) {
    for (let i = 0; i < 4 && r.selected !== pose; i++) key('right');
    key('down');
    key('up');
  }
  assert.equal(r.score, 2);
});

for (const wild of [false, true]) {
  test('Biscotte · à une réponse toutes les 400 ms, longueurs, étoiles et finale ' + (wild ? 'folle' : 'simple'), () => {
    for (const mistakes of [false, true]) {
      const r = play('simon', { wild });
      const played = [];
      let turn = 0;
      for (let i = 0; i < 1800; i++) {
        r.tick(1 / 60);
        if (r.phase !== 'copy' || i % 24 || r.ending) continue;
        if (mistakes && !r.cursor && turn++ % 2 === 0) choose(r, (r.sequence[0] + 1) % 4);
        else {
          if (!r.cursor) played.push([...r.sequence]);
          choose(r, r.sequence[r.cursor]);
        }
      }
      const stars = wildStars(wildDreams.simon, r.score);
      if (mistakes) assert.ok(stars <= 2 && r.score > 0 && sounds.includes('atchoum'));
      else {
        const first = wild ? 3 : 2;
        assert.deepEqual(played.slice(0, 5).map((s) => s.length),
          [first, first + 1, first + 2, first + 3, first + 3]);
        assert.notDeepEqual(played[3], played[4]);
        assert.equal(stars, 3);
      }
      sounds.length = 0;
      advance(r, 3);
      assert.deepEqual(sounds, ['atchoum', 'pouf']);
    }
  });
}

test('Biscotte · le relâchement sur perte de focus ne sélectionne aucun bouton au doigt', () => {
  const r = play('simon');
  advance(r, 1.4);
  choose(r, r.sequence[0]);
  r.input('up', 500, 500, 'key');
  assert.equal(r.keyboard, false);
});

test('Biscotte · les bords à 107 sont inclus, la note du bouton retentit au toucher', () => {
  for (const sign of [-1, 1]) {
    const r = play('simon');
    advance(r, 1.4);
    const pose = r.sequence[0], x = 155 + 230 * pose;
    sounds.length = 0;
    r.input('down', x + sign * 108, 818, 'pointer');
    r.input('down', x, 818 + sign * 108, 'pointer');
    assert.deepEqual(sounds, []);
    r.input('down', x + sign * 107, 818 + sign * 107, 'pointer');
    assert.deepEqual(sounds, ['note' + (pose + 1)]);
    assert.equal(r.cursor, 1);
  }
});
