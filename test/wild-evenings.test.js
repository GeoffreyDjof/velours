'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tonightDream, wildDreams, strings } = require('./wild-round.js');

for (const [weekDay, id, gesture, fr, en, name, title] of [
  [3, 'socks', 'tap', 'Attrape !', 'Catch!', 'La pluie de chaussettes', 'The sock storm'],
  [4, 'balloon', 'drag', 'Guide !', 'Steer!', 'Le chat-ballon', 'The balloon cat'],
]) {
  test('S1 J' + weekDay + ' · rêve, geste, vignette et traductions', () => {
    const tonight = tonightDream({ week: 1, weekDay, wild: { seen: ['rocket'] } });
    assert.deepEqual(structuredClone(tonight), { id, wild: false });
    const dream = wildDreams[id];
    assert.equal(typeof dream.preview, 'function');
    assert.deepEqual([dream.gesture, strings.fr[dream.verb], strings.en[dream.verb],
      strings.fr[dream.name], strings.en[dream.name]], [gesture, fr, en, name, title]);
  });
}

test('reprise des deux soirées · conserver les scores, recalculer les étoiles', () => {
  const player = require('../tools/player.js')(18, () => {});
  const seen = ['socks', 'balloon'];
  const best = { socks: { score: 35, stars: 1 }, balloon: { score: 0, stars: 3 } };
  player.game.state.wild = { seen, best };
  player.reload(JSON.stringify(player.game.state));
  assert.deepEqual(structuredClone(player.game.state.wild), {
    seen, best: { socks: { score: 35, stars: 3 }, balloon: { score: 0, stars: 1 } },
  });
});

for (const name of ['pfffrrt', 'flop', 'rumble']) {
  test(name + ' · mix puis master, jamais chimes, audible dans le rêve', () => {
    const { audio, outputs, mix, master, chimes } = require('./sound-board.js')();
    for (const dreaming of [false, true]) {
      audio.dream(dreaming);
      outputs.length = 0;
      audio.effect(name);
      assert.ok(outputs.length);
      for (const path of outputs) {
        assert.ok(path.includes(mix) && path.indexOf(mix) < path.indexOf(master) && !path.includes(chimes));
        assert.ok(path[1].gain.value > 0 && path[1].gain.value <= 0.34);
      }
      const audible = (path) => path.every((n) => !n.gain || n.gain.value > 0);
      assert.ok(outputs.some(audible));
      audio.mute(true);
      assert.ok(!outputs.some(audible));
      audio.mute(false);
    }
  });
}

test('pfffrrt · environ 1,5 s de signal non nul sans NaN', () => {
  const { audio, outputs } = require('./sound-board.js')();
  outputs.length = 0;
  audio.effect('pfffrrt');
  const { buffer, playbackRate } = outputs[0][0];
  const samples = buffer.getChannelData(0);
  assert.ok(samples instanceof Float32Array && samples.some((v) => v !== 0));
  assert.ok(samples.every(Number.isFinite));
  assert.ok(Math.abs(samples.length / buffer.sampleRate / playbackRate.value - 1.5) < 0.05);
});

test('S2 à S4 · six rêves fous distincts puis le méli-mélo, quel que soit le livre', () => {
  const ids = ['stack', 'rocket', 'socks', 'balloon', 'disco', 'simon'];
  const orders = new Set();
  for (const week of [2, 3, 4]) {
    const order = [];
    for (let weekDay = 1; weekDay <= 7; weekDay++) {
      const state = { week, weekDay, wild: { seen: [] } };
      const night = tonightDream(state);
      assert.equal(night.wild, true);
      state.wild.seen = [...ids, 'medley'];
      assert.deepEqual(tonightDream(JSON.parse(JSON.stringify(state))), night);
      if (weekDay === 7) assert.equal(night.id, 'medley');
      else order.push(night.id);
    }
    assert.deepEqual(new Set(order), new Set(ids));
    orders.add(order.join());
  }
  assert.ok(orders.size > 1);
});
