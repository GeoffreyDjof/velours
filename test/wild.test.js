'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const source = ['i18n', 'world', 'week', 'wild', 'wild-stack', 'wild-rocket', 'wild-socks', 'wild-balloon',
  'wild-disco', 'wild-simon', 'wild-medley']
  .map((file) => readFileSync('src/' + file + '.js', 'utf8')).join('\n');
const sounds = [];
const { WILD_IDS, wildDreams, tonightDream, wildStars, wildRng, strings, recordWild } = runInNewContext(source +
  '\n({ WILD_IDS, wildDreams, tonightDream, wildStars, wildRng, strings, recordWild })',
  { audio: { effect: (name) => sounds.push(name) } });

function play(id, wild = false, seed = 17) {
  sounds.length = 0;
  return wildDreams[id].create({ rng: wildRng(seed), wild, skin: 'miso', other: 'plume' });
}

function advance(round, seconds) {
  for (let i = 0; i < Math.round(60 * seconds); i++) round.tick(1 / 60);
}

test('le registre des rêves et les verbes dans les deux langues', () => {
  assert.deepEqual([...WILD_IDS], ['stack', 'rocket', 'socks', 'balloon', 'disco', 'simon', 'medley']);
  for (const [id, gesture, fr, en] of [['stack', 'tap', 'Empile !', 'Stack!'], ['rocket', 'hold', 'Vole !', 'Fly!']]) {
    const dream = wildDreams[id];
    assert.deepEqual([dream.id, dream.gesture, strings.fr[dream.verb], strings.en[dream.verb]], [id, gesture, fr, en]);
    assert.ok(strings.fr[dream.name] && strings.en[dream.name]);
    for (const key of ['tick', 'draw', 'input']) assert.equal(typeof play(id)[key], 'function');
  }
});

test('soirées fixes la première semaine et repli si le méli-mélo est absent', () => {
  const night = (week, weekDay, seen) => structuredClone(tonightDream({ week, weekDay, wild: { seen } }));
  WILD_IDS.forEach((id, i) => assert.deepEqual(night(1, i + 1, []), { id, wild: false }));
  const { medley } = wildDreams;
  try {
    delete wildDreams.medley;
    assert.equal(night(1, 7, []).id, 'stack');
    assert.equal(night(2, 7, ['rocket']).id, 'stack');
  } finally {
    wildDreams.medley = medley;
  }
});

for (const [id, thresholds] of [['stack', [1, 6, 11]], ['rocket', [1, 12, 22]]]) {
  test(id + ' · de une à trois étoiles, pas de défaite, même sans jouer', () => {
    const dream = wildDreams[id];
    assert.deepEqual([...dream.stars], thresholds);
    for (let n = 0; n <= 35; n++)
      assert.equal(wildStars(dream, n), n >= thresholds[2] ? 3 : n >= thresholds[1] ? 2 : 1);
    const round = play(id);
    advance(round, 29.9);
    assert.ok(!round.ending && !round.done);
    advance(round, 0.1);
    assert.ok(round.ending && !round.done);
    advance(round, 4);
    assert.ok(round.done);
  });

  test(id + ' · 30 secondes à 15 images/s et au plus 250 ms de rattrapage', () => {
    const round = play(id);
    const steps = [];
    const playStep = round.play.bind(round);
    round.play = (dt) => { steps.push(dt); playStep(dt); };
    for (let i = 0; i < 449; i++) round.tick(1 / 15);
    assert.ok(!round.ending);
    round.tick(1 / 15);
    assert.equal(round.elapsed, 30);
    assert.ok(round.ending && steps.every((dt) => dt > 0 && dt <= 1 / 30));
    const resumed = play(id);
    resumed.tick(10);
    assert.ok(Math.abs(resumed.elapsed - 0.25) < 1e-8);
  });

  test(id + ' · graine et entrées identiques, même partie', () => {
    function run(seed) {
      const round = play(id, true, seed);
      const scores = [];
      for (let i = 0; i < 75; i++) {
        round.input(i % 2 ? 'up' : 'down', 500, 500);
        advance(round, 0.4);
        scores.push(round.score);
      }
      return scores;
    }
    assert.deepEqual(run(2026), run(2026));
    assert.notDeepEqual(run(2026), run(2027));
  });
}

test('tour · onze lâchers centrés, rebond, ascension et écroulement', () => {
  const round = play('stack');
  for (let i = 1; i <= 11; i++) {
    for (let f = 0; f < 180 && Math.abs(round.item.x - 500) > 10; f++) round.tick(1 / 60);
    assert.ok(Math.abs(round.item.x - 500) <= 10);
    round.input('down');
    round.input('down');
    advance(round, 0.85);
    assert.equal(round.score, i);
  }
  assert.ok(round.camera > 0);
  assert.ok(sounds.includes('ding'));
  advance(round, 30 - round.elapsed);
  assert.ok(round.ending && !round.collapsing);
  advance(round, 1.8);
  assert.ok(round.collapsing);
  advance(round, 2);
  assert.equal(round.score, 11);
  assert.ok(round.done && sounds.includes('pouf'));
});

test('tour · la limite de 60 % est inclusive, une glissade laisse rejouer', () => {
  for (const [ratio, score] of [[0.6, 1], [0.601, 0], [1.1, 0]]) {
    const round = play('stack');
    round.item.x = 500 + ratio * round.item.width;
    round.input('down');
    advance(round, 1.5);
    assert.equal(round.score, score);
    assert.ok(!round.done && !round.ending);
    round.item.x = 500;
    round.input('down');
    advance(round, 1);
    assert.equal(round.score, score + 1);
  }
});

test('fusée · monter, planer et rebondir sans quitter le ciel', () => {
  const round = play('rocket');
  const start = round.y;
  round.input('down');
  advance(round, 0.6);
  assert.ok(round.y < start);
  const high = round.y;
  round.input('up');
  advance(round, 0.9);
  assert.ok(round.y > high);
  for (const type of ['down', 'up']) {
    round.input(type);
    const heights = [];
    for (let i = 0; i < 300; i++) {
      round.tick(1 / 60);
      assert.ok(round.y >= round.ceiling && round.y <= round.roof);
      heights.push(round.y);
    }
    assert.ok(heights.includes(type === 'down' ? round.ceiling : round.roof));
  }
});

test('fusée · sardine, étoile filante triple et pigeon sans pénalité', () => {
  const round = play('rocket', true);
  for (const [kind, score] of [['fish', 1], ['star', 4], ['pigeon', 4]]) {
    round.targets = [{ kind, x: round.x, y: round.y }];
    round.tick(1 / 60);
    assert.equal(round.score, score);
  }
  assert.ok(round.spin > 0 && sounds.includes('boing'));
  advance(round, 1);
  assert.equal(round.score, 4);
});

test('record de la fusée · ni régression, ni égalité', () => {
  const book = { seen: ['rocket'], best: {} };
  const session = { dream: wildDreams.rocket, round: play('rocket') };
  for (const [score, expected] of [[14, true], [3, false], [14, false]]) {
    session.round.score = score;
    recordWild(session, book);
    assert.equal(session.record, expected);
    assert.deepEqual(structuredClone(book.best.rocket), { stars: 2, score: 14 });
  }
});

test('à zéro, la première étoile est acquise sans annoncer de record', () => {
  const book = { seen: ['stack'], best: {} };
  const session = { dream: wildDreams.stack, round: play('stack') };
  recordWild(session, book);
  assert.equal(session.stars, 1);
  assert.equal(session.record, false);
  assert.deepEqual(structuredClone(book.best.stack), { score: 0, stars: 1 });
});

test('fusée · déplacer le doigt ne relâche pas le carton', () => {
  const round = play('rocket');
  round.input('down');
  round.input('move');
  assert.equal(round.held, true);
});

test('tour · un second toucher ne recommence pas la chute', () => {
  const round = play('stack');
  round.input('down');
  advance(round, 0.2);
  const y = round.item.y;
  round.input('down');
  round.tick(1 / 60);
  assert.ok(round.item.y > y);
});

test('fusée · un seul boing par pigeon, même pendant sa fuite', () => {
  const round = play('rocket');
  round.targets = [{ kind: 'pigeon', x: round.x, y: round.y }];
  advance(round, 0.5);
  assert.equal(sounds.filter((s) => s === 'boing').length, 1);
});

test('fusée · seules les nuits folles ont des étoiles filantes', () => {
  for (const wild of [false, true]) {
    const round = play('rocket', wild);
    const kinds = new Set();
    for (let i = 0; i < 900; i++) {
      round.tick(1 / 30);
      for (const target of round.targets) kinds.add(target.kind);
    }
    assert.equal(kinds.has('star'), wild);
  }
});

test('tour folle · fromage, chaussette et chien se balancent plus vite', () => {
  const normal = play('stack'), wild = play('stack', true);
  advance(normal, 0.2);
  advance(wild, 0.2);
  assert.ok(wild.item.x - 500 > normal.item.x - 500 && normal.item.x > 500);
  for (const kind of ['cheese', 'sock', 'dog']) {
    assert.equal(wild.item.kind, kind);
    wild.item.x = 500;
    wild.input('down');
    advance(wild, 1);
  }
});

test('tour · inclinaison plafonnée après huit lâchers décalés de 55 %', () => {
  for (const sign of [-1, 1]) {
    const round = play('stack');
    for (let i = 0; i < 8; i++) {
      round.item.x = round.top.x + sign * 0.55 * round.top.width;
      round.input('down');
      advance(round, 0.9);
      assert.ok(Math.abs(round.lean) <= 0.07);
    }
    assert.equal(round.score, 8);
    assert.equal(round.lean, sign * 0.07);
  }
});

test('fusée · le plafond renvoie doucement le carton vers le bas', () => {
  const round = play('rocket');
  round.y = round.ceiling + 1;
  round.velocity = -380;
  round.input('down');
  round.tick(1 / 60);
  assert.equal(round.y, round.ceiling);
  assert.ok(round.velocity > 0 && round.velocity < 380);
});

test('fusée · un hic pendant la finale uniquement', () => {
  const round = play('rocket');
  advance(round, 30);
  assert.ok(!sounds.includes('hic'));
  advance(round, 4);
  assert.equal(sounds.filter((s) => s === 'hic').length, 1);
});

test('fusée · à 100 unités la sardine échappe au carton, au contact elle est prise', () => {
  const round = play('rocket');
  for (const [dx, dy, score] of [[100, 0, 0], [0, 100, 0], [0, 0, 1]]) {
    round.targets = [{ kind: 'fish', x: round.x + dx, y: round.y + dy }];
    round.tick(1 / 60);
    assert.equal(round.score, score);
  }
});

test('fusée · le pouf du plafond ne se répète pas avant une demi-seconde', () => {
  const round = play('rocket');
  round.input('down');
  const hits = [];
  for (let i = 0; i < 180; i++) {
    sounds.length = 0;
    round.tick(1 / 60);
    for (const name of sounds) if (name === 'pouf') hits.push(i);
  }
  assert.ok(hits.length >= 2 && hits[0] < 60);
  assert.ok(hits.slice(1).every((f, i) => f - hits[i] >= 30));
});

test('fusée · un whoosh par nouveau maintien, au plus une fois par seconde', () => {
  const round = play('rocket');
  const count = () => sounds.filter((name) => name === 'whoosh').length;
  round.input('down');
  assert.equal(count(), 1);
  round.input('up');
  for (let i = 0; i < 29; i++) round.tick(1 / 30);
  round.input('down');
  assert.equal(count(), 1);
  round.tick(1 / 30);
  round.input('down');
  assert.equal(count(), 1);
  round.input('up');
  round.input('down');
  assert.equal(count(), 2);
});

test('le gain de chaque source des rêves reste borné par les effets de la maison', () => {
  const { audio, outputs } = require('./sound-board.js')();
  function peak(name) {
    outputs.length = 0;
    audio.effect(name);
    return Math.max(...outputs.map((path) => path[1].gain.value));
  }
  const limit = Math.max(peak('cardboard'), peak('purr'), peak('slide'));
  assert.ok(limit > 0);
  audio.dream(true);
  for (const name of ['boing', 'pop', 'whoosh', 'pouf', 'ding', 'star', 'hic']) {
    const gain = peak(name);
    assert.ok(gain > 0 && gain <= limit, name);
  }
});
