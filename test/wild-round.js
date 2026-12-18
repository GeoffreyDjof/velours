'use strict';

const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const files = [...readFileSync('index.html', 'utf8').matchAll(/src="src\/(wild[\w-]*)\.js"/g)];
const source = ['i18n', 'world', 'week', ...files.map((m) => m[1]), 'save']
  .map((name) => readFileSync('src/' + name + '.js', 'utf8')).join('\n');
const sounds = [];
const api = runInNewContext(source + '\n({ wildDreams, WILD_IDS, tonightDream, wildStars, wildRng, validWild, medleyGoal, strings, DreamArt, discoRoom })',
  { Path2D: class {}, audio: { effect: (name) => sounds.push(name) } });

function play(id, { wild = false, pace = 1, seed = 18 } = {}) {
  sounds.length = 0;
  return api.wildDreams[id].create({ rng: api.wildRng(seed), wild, skin: 'miso', other: 'plume', pace });
}

function advance(round, seconds) {
  for (let left = seconds; left > 1e-8; left -= 1 / 60) round.tick(Math.min(left, 1 / 60));
}

function perfect(id, game) {
  if (game.curtain) return;
  const round = game.part ?? game;
  if (id === 'medley') id = game.dream.id;
  if (id === 'stack' && Math.abs(round.item.x - round.top.x) < 10) game.input('down');
  if (id === 'rocket') {
    const fish = round.targets.find((p) => p.kind !== 'pigeon' && p.x >= round.x);
    const y = fish?.y ?? 500;
    game.input(round.y + round.velocity * 0.11 > y ? 'down' : 'up');
  }
  if (id === 'socks' && round.socks.length) {
    const { x, y } = round.socks[0];
    game.input('down', x, y);
  }
  if (id === 'balloon' && round.bubbles.length) game.input('move', round.bubbles[0].x);
  if (id === 'disco') {
    const pose = round.elapsed / (2 * round.beat);
    if (pose > 0 && Math.abs(pose - Math.round(pose)) < 0.01) game.input('down', 500, 500, 'key');
  }
  if (id === 'simon' && round.phase === 'copy') game.input('down', 155 + 230 * round.sequence[round.cursor], 818);
}

module.exports = { ...api, sounds, play, advance, perfect };
