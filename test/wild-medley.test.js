'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { play, advance, perfect, sounds, WILD_IDS, wildDreams, wildStars, wildRng, medleyGoal } = require('./wild-round.js');

for (const wild of [false, true]) {
  const count = wild ? 6 : 5;
  test('méli-mélo · ' + count + ' éclairs de sept secondes en ordre, aucune finale intermédiaire', () => {
    const ids = WILD_IDS.filter((id) => id !== 'medley' && wildDreams[id]);
    const r = play('medley', { wild });
    assert.equal(r.duration, wild ? 48 : 39.8);
    for (let i = 0; i < count; i++) {
      const part = r.part;
      assert.equal(r.dream.id, ids[i % ids.length]);
      assert.equal(part.wild, wild);
      assert.equal(part.pace, 1);
      assert.ok(part.elapsed < 1e-8);
      advance(r, 7);
      assert.ok(Math.abs(part.elapsed - 7) < 1e-8 && !part.ending);
      if (i !== count - 1) {
        assert.ok(r.curtain);
        advance(r, 1.2);
        assert.equal(r.curtain, 0);
      }
    }
    assert.equal(r.elapsed, r.duration);
    assert.ok(r.ending && !r.done);
    assert.equal(r.score, 0);
    sounds.length = 0;
    advance(r, 3);
    assert.ok(r.done && sounds.filter((name) => name === 'snore').length >= 2);
  });
}

test('méli-mélo · une réussite accélère le suivant, un échec conserve la vitesse, plafond à 1,4', () => {
  const r = play('medley', { wild: true });
  assert.deepEqual([...wildDreams.medley.stars], [1, 3, 5]);
  for (const [i, pace] of [1, 1.1, 1.1, 1.2, 1.3, 1.4].entries()) {
    assert.equal(r.part.pace, pace);
    if (i !== 1) r.part.score = 100;
    advance(r, i < 5 ? 8.2 : 7);
    assert.equal(r.score, i === 0 ? 1 : i);
  }
  assert.equal(r.pace, 1.4);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((n) => wildStars(wildDreams.medley, n)), [1, 1, 1, 2, 2, 3, 3]);
});

test('méli-mélo · un seul rêve inédit, objectif par défaut, sources, garde du rideau et mouvement réduit', () => {
  const ids = WILD_IDS.splice(0, WILD_IDS.length, 'medley', 'new');
  const inputs = [];
  wildDreams.new = {
    id: 'new', gesture: 'tap',
    create: (options) => ({
      ...options, score: 0, elapsed: 0,
      input(...args) { inputs.push(args); this.score++; },
      tick(dt) { this.elapsed += dt; },
      draw() {},
    }),
  };
  try {
    const r = wildDreams.medley.create({ rng: wildRng(19), reduced: true, wild: false });
    r.input('down', 320, 500, 'key');
    assert.equal(r.part.reduced, true);
    advance(r, 7);
    assert.equal(r.score, 1);
    for (let i = 0; i < 6; i++) {
      r.input('down', 25, 30, 'pointer');
      r.input('up', 25, 30, 'pointer');
      advance(r, 0.1);
    }
    assert.equal(r.dream.id, 'new');
    assert.equal(r.part.reduced, true);
    assert.equal(r.part.score, 0);
    r.input('down', 35, 40, 'pointer');
    assert.deepEqual(inputs, [['down', 320, 500, 'key'], ['down', 35, 40, 'pointer']]);
    advance(r, 7.6);
    assert.equal(r.score, 2);
  } finally {
    WILD_IDS.splice(0, WILD_IDS.length, ...ids);
    delete wildDreams.new;
  }
});

test('méli-mélo · une grande image à cheval sur le rideau ne perd pas de temps', () => {
  for (const fps of [4, 17, 60]) {
    const r = play('medley', { wild: true });
    for (let i = 0; i < 48 * fps; i++) r.tick(1 / fps);
    assert.ok(r.ending && r.finale < 1e-8);
    assert.ok(Math.abs(r.part.elapsed - 7) < 1e-8);
  }
});

for (const id of Object.keys(wildDreams).filter((key) => key !== 'medley')) {
  test(id + ' · objectif sur vingt graines aux cinq vitesses, joueur précis et joueur immobile', () => {
    for (const wild of [false, true]) for (const pace of [1, 1.1, 1.2, 1.3, 1.4]) {
      let idle = 0;
      for (let seed = 0; seed < 20; seed++) {
        const r = play(id, { wild, pace, seed }), still = play(id, { wild, pace, seed });
        r.duration = still.duration = Infinity;
        for (let f = 0; f < 420; f++) {
          perfect(id, r);
          r.tick(1 / 60);
          still.tick(1 / 60);
        }
        const goal = medleyGoal(id);
        assert.ok(r.score >= goal, [id, wild, pace, seed, r.score, goal].join(' '));
        if (still.score >= goal) idle++;
      }
      assert.ok(idle <= 3, [id, wild, pace, idle].join(' '));
    }
  });
}

test('méli-mélo · maintien pendant le rideau de la fusée et relâchement avant le départ', () => {
  for (const source of ['pointer', 'key']) for (const age of [0.35, 0.6, 0.9]) for (const held of [true, false]) {
    const r = play('medley');
    advance(r, 7 + age);
    r.input('down', 320, 520, source);
    if (!held) r.input('up', 320, 520, source);
    advance(r, 1.2 - age);
    const y = r.part.y;
    advance(r, 0.3);
    assert.equal(r.part.y < y, held, [source, age, held].join(' '));
    assert.equal(r.part.held, held);
  }
});

test('méli-mélo · un éclair court ne déclenche jamais sa finale', () => {
  const { create } = wildDreams.stack;
  try {
    wildDreams.stack.create = (options) => Object.assign(create(options), { duration: 2 });
    const r = play('medley'), first = r.part;
    advance(r, 7);
    assert.ok(!first.ending && Math.abs(first.elapsed - 7) < 1e-8);
  } finally {
    wildDreams.stack.create = create;
  }
});

test('méli-mélo · le glissé du ballon retire le rappel et conserve les bornes du curseur', () => {
  const r = play('medley');
  advance(r, 3 * 8.2);
  assert.equal(r.gesture, 'drag');
  r.input('move', 820, 555, 'pointer');
  assert.equal(r.touched, true);
  assert.deepEqual([...r.cursorRange], [142, 858]);
  assert.equal(r.part.target, 820);
});

test('méli-mélo · un point sous l’objectif échoue, l’égalité suffit pour chaque éclair', () => {
  for (const delta of [-1, 0]) {
    const r = play('medley', { wild: true });
    for (const [i, id] of r.list.entries()) {
      advance(r, 6.99);
      r.part.score = medleyGoal(id) + delta;
      advance(r, 0.01);
      assert.equal(r.score, delta === 0 ? i + 1 : 0, id);
      if (!r.ending) advance(r, 1.2);
    }
  }
});

test('méli-mélo · une seule chaussette ou deux bulles ne suffisent pas', () => {
  assert.ok(medleyGoal('socks') > 1);
  assert.equal(medleyGoal('balloon'), 6);
});

test('méli-mélo · lever le doigt sous le rideau conserve la dernière cible du ballon', () => {
  const r = play('medley');
  advance(r, 2 * 8.2 + 7.2);
  r.input('down', 320, 520, 'pointer');
  r.input('move', 800, 520, 'pointer');
  r.input('up', 800, 520, 'pointer');
  advance(r, 1);
  assert.equal(r.part.target, 800);
});

test('méli-mélo · le dernier déplacement sans appui sous le rideau guide le ballon, jamais la fusée', () => {
  const r = play('medley');
  advance(r, 7.2);
  r.input('down', 320, 520, 'pointer');
  r.input('up', 320, 520, 'pointer');
  r.input('move', 640, 520, 'pointer');
  advance(r, 1);
  assert.equal(r.part.held, false);
  assert.equal(r.touched, false);
  advance(r, 8.2 + 7.2);
  assert.equal(r.gesture, 'drag');
  r.input('move', 280, 500, 'pointer');
  r.input('move', 740, 540, 'pointer');
  assert.equal(r.part.target, 500);
  advance(r, 1);
  assert.equal(r.part.target, 740);
  assert.equal(r.touched, true);
});
