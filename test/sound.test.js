'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const soundBoard = require('./sound-board.js');

test('le son direct et la réverbération passent par master, les carillons le contournent', () => {
  const { master, chimes, mix, routes } = soundBoard();
  const paths = routes(mix);
  assert.equal(paths.length, 2);
  assert.ok(paths.every((path) => path.includes(master)), 'Sortie du mix sans master');
  const bells = routes(chimes);
  assert.ok(bells.length > 0 && bells.every((path) => !path.includes(master)));
});

for (const name of ['moon', 'sun']) {
  test('le carillon laisse le jeu silencieux en pause et respecte la coupure générale · ' + name, () => {
    const { audio, outputs, master, chimes } = soundBoard();
    outputs.length = 0;
    audio.effect('memory');
    assert.ok(master.gain.value > 0 && outputs.length && outputs.every((path) => path.includes(master)));
    outputs.length = 0;
    audio.pause(true);
    assert.equal(master.gain.value, 0);
    audio.effect(name);
    assert.equal(master.gain.value, 0);
    assert.ok(chimes.gain.value > 0 && outputs.length && outputs.every((path) => path.includes(chimes)));
    audio.mute(true);
    assert.deepEqual([master.gain.value, chimes.gain.value], [0, 0]);
    audio.mute(false);
    assert.equal(master.gain.value, 0);
    audio.pause(false);
    assert.ok(master.gain.value > 0);
  });
}

test('les effets des rêves passent par mix et master et respectent le silence', () => {
  const { audio, outputs, master, mix, chimes } = soundBoard();
  for (const name of ['boing', 'pop', 'whoosh', 'pouf', 'ding', 'star', 'hic']) {
    outputs.length = 0;
    audio.effect(name);
    assert.ok(outputs.length && outputs.every((p) => p.includes(mix) && p.includes(master) && !p.includes(chimes)), name);
    outputs.length = 0;
    audio.mute(true);
    audio.effect(name);
    assert.equal(outputs.length, 0);
    audio.mute(false);
  }
});

test('pendant un rêve, seuls ses effets restent audibles, même après une pause', () => {
  const { audio, outputs, schedule, context } = soundBoard();
  const audible = (path) => path.every((node) => !node.gain || node.gain.value > 0);
  const wind = outputs[0][1].gain;
  schedule();
  audio.effect('moon');
  assert.ok(wind.value > 0 && outputs.length > 2 && outputs.every(audible));
  audio.pause(true);
  audio.dream(true);
  audio.pause(false);
  audio.scene('terrasse', 23);
  assert.equal(wind.value, 0);
  assert.ok(!outputs.some(audible), 'Notes et carillon déjà programmés');
  outputs.length = 0;
  context.currentTime = 8;
  schedule();
  assert.equal(outputs.length, 0);
  audio.effect('memory');
  audio.effect('chirp');
  assert.ok(!outputs.some(audible), 'Les sons de la maison traversent le rêve');
  for (const name of ['boing', 'pop', 'whoosh', 'pouf', 'ding', 'star', 'hic', 'land']) {
    outputs.length = 0;
    audio.effect(name);
    assert.ok(outputs.some(audible), name);
    audio.mute(true);
    assert.ok(!outputs.some(audible));
    audio.mute(false);
    audio.pause(true);
    assert.ok(!outputs.some(audible));
    audio.pause(false);
    assert.equal(wind.value, 0);
  }
  audio.dream(false);
  assert.ok(!outputs.some(audible));
  outputs.length = 0;
  schedule();
  assert.ok(wind.value > 0 && outputs.some(audible));
});
