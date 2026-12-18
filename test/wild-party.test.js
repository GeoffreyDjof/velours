'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { play, advance, wildDreams, strings, tonightDream, validWild } = require('./wild-round.js');

test('à vitesse normale, les scores de référence sont conservés par tranches de cinq secondes', () => {
  for (const [id, wild, expected] of [
    ['stack', false, [2, 4, 5, 6, 8, 9]], ['stack', true, [3, 6, 8, 11, 14, 16]],
    ['rocket', false, [0, 1, 4, 4, 6, 6]], ['rocket', true, [0, 1, 4, 4, 6, 6]],
  ]) {
    const round = play(id, { wild, pace: 1, seed: 2026 });
    const scores = [];
    for (let i = 0; i < 1800; i++) {
      if (i % 24 === 0) round.input(i % 48 ? 'up' : 'down', 500, 500);
      round.tick(1 / 60);
      if (i % 300 === 299) scores.push(round.score);
    }
    assert.deepEqual(scores, expected, id);
  }
});

test('à 1,3 la tour oscille et tombe plus vite, la fusée vole et rencontre les poissons plus vite', () => {
  const [tower, fast] = [1, 1.3].map((pace) => play('stack', { wild: false, pace }));
  for (const round of [tower, fast]) advance(round, 0.1);
  assert.ok(fast.item.x > tower.item.x);
  for (const round of [tower, fast]) {
    round.input('down');
    advance(round, 0.48);
  }
  assert.deepEqual([fast.score, tower.score], [1, 0]);
  const [slow, quick] = [1, 1.3].map((pace) => play('rocket', { wild: false, pace }));
  for (const round of [slow, quick]) {
    round.input('down');
    advance(round, 0.6);
  }
  assert.ok(quick.y < slow.y && quick.targets[0].x < slow.targets[0].x);
  assert.deepEqual([quick.targets.length, slow.targets.length], [2, 1]);
  advance(quick, 29.4);
  assert.equal(quick.elapsed, 30);
  advance(quick, 1.7);
  assert.ok(!quick.hic);
  advance(quick, 0.05);
  assert.ok(quick.hic);
});

test('calendrier, livre bilingue et réparation des records des trois derniers soirs', () => {
  const seen = ['disco', 'simon', 'medley'];
  const night = (week, weekDay) => structuredClone(tonightDream({ week, weekDay, wild: { seen } }));
  for (const [i, id] of seen.entries()) {
    assert.deepEqual(night(1, i + 5), { id, wild: false });
    const dream = wildDreams[id];
    assert.equal(dream.gesture, ['rhythm', 'sequence', 'mix'][i]);
    assert.equal(typeof dream.preview, 'function');
    for (const lang of ['fr', 'en']) assert.ok(strings[lang][dream.name] && strings[lang][dream.verb]);
    const best = { [id]: { score: dream.stars[2], stars: 1 } };
    const saved = validWild({ seen, best });
    assert.deepEqual([...saved.seen], seen);
    assert.equal(saved.best[id].stars, 3);
  }
  for (const week of [2, 4]) assert.deepEqual(night(week, 7), { id: 'medley', wild: true });
  const drawn = Array.from({ length: 6 }, (_, i) => night(2, i + 1));
  for (const id of ['disco', 'simon']) assert.ok(drawn.some((d) => d.wild && d.id === id));
});

test('les sons de fête traversent mix puis master, même en rêve, jamais les carillons', () => {
  const { audio, outputs, master, mix, chimes } = require('./sound-board.js')();
  for (const dreaming of [false, true]) {
    audio.dream(dreaming);
    for (const name of ['beat', 'hat', 'note1', 'note2', 'note3', 'note4', 'atchoum', 'snore', 'meow']) {
      outputs.length = 0;
      audio.effect(name);
      assert.ok(outputs.length && outputs.every((p) => p.includes(mix) && p.indexOf(master) > p.indexOf(mix) &&
        !p.includes(chimes) && p[1].gain.value <= 0.29), name);
      assert.ok(outputs.some((p) => p.every((node) => !node.gain || node.gain.value > 0)), name);
      audio.mute(true);
      assert.equal(master.gain.value, 0);
      audio.mute(false);
    }
  }
});

test('méli-mélo · tous les dimanches, même avec un livre incomplet', () => {
  for (const seen of [Object.keys(wildDreams), ['medley']]) {
    const drawn = new Set();
    for (let week = 2; week <= 6; week++) for (let weekDay = 1; weekDay <= 7; weekDay++) {
      const { id } = tonightDream({ week, weekDay, wild: { seen } });
      drawn.add(id);
      assert.equal(id === 'medley', weekDay === 7, [week, weekDay, id].join(' '));
    }
    assert.deepEqual(drawn, new Set(Object.keys(wildDreams)));
  }
});

test('la réverbération du salon reste vide pendant le rêve et ne répète pas ses notes au réveil', () => {
  const { audio, outputs } = require('./sound-board.js')();
  audio.dream(true);
  outputs.length = 0;
  audio.effect('note1');
  const wet = outputs.find((path) => path.some((n) => n.buffer && !n.playbackRate));
  const room = wet.findIndex((n) => n.buffer && !n.playbackRate);
  assert.ok(wet.slice(0, room).some((n) => n.gain?.value === 0));
  assert.ok(wet.slice(room + 1).some((n) => n.gain?.value === 0));
});
