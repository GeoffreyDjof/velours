'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const advanceWithSun = require('./advance.js');

const source = ['i18n', 'world', 'week', 'neighbour', 'human', 'court', 'race', 'life', 'ui', 'save']
  .map((file) => readFileSync('src/' + file + '.js', 'utf8')).join('\n');
const {
  Life, newLife, restoreGame, validSave, suggest, humanPresent, pretending, humanStory, paperHit, toeHit, rollPaper,
  scenes, mouseSpots, floorPoint, morning, nightfall, dayRate, actions, t, setLanguage,
} = runInNewContext(source + `
  Math.random = () => 0.4;
  ({ Life, newLife, restoreGame, validSave, suggest, humanPresent, pretending, humanStory, paperHit, toeHit, rollPaper,
    scenes, mouseSpots, floorPoint, morning, nightfall, dayRate, actions, t, setLanguage })`,
{ navigator: { language: 'fr' } });

function start(day = 3, seconds = 0, events = []) {
  const state = newLife();
  state.weekDay = day;
  state.minutes = (day - 1) * 1440 + morning + seconds * dayRate;
  return new Life(state, (...args) => events.push(args));
}

function visit(game) {
  game.go(game.cat, 'human');
  for (let step = 0; step < 60 && game.cat.steps.length; step++) game.tick(0.1);
  assert.deepEqual(Array.from(suggest(game), (a) => a.id), ['humanCheek', 'humanPaw']);
}

test('au pouf, le chat laisse la pointe de l’orteil libre et la chaussette distingue la farce de la souris', () => {
  const game = start();
  visit(game);
  assert.ok(game.cat.x + 100 < 1250);
  assert.deepEqual(Array.from(suggest(game), (a) => a.icon), ['heart', 'sock']);
});

test('sans premier geste, toucher l’orteil ne lance ni trajet ni farce', () => {
  const game = start();
  game.touchToe();
  assert.equal(game.cat.steps.length, 0);
  visit(game);
  game.touchToe();
  assert.equal(game.cat.task, null);
});

test('le premier pas au clavier fait tomber le chapeau', () => {
  const game = start();
  visit(game);
  suggest(game)[1].run();
  game.tick(4);
  assert.equal(game.state.human.hat, 'miso');
  game.direct(-1, 0, 0.1, false);
  assert.equal(game.state.human.hat, null);
  assert.ok(game.fallenHat);
});

test('un coup à distance ne déplace pas la boulette', () => {
  const game = start();
  const ball = { x: 946, y: 652 };
  game.state.human.ball = ball;
  assert.equal(rollPaper(game, game.cat), false);
  assert.equal(game.state.human.ball, ball);
  assert.equal(game.paperFlight, null);
});

test('deux matins de 7 h à 110 s exclues, même après un grand pas et jamais de nuit', () => {
  for (let day = 1; day <= 7; day++) {
    for (const seconds of [0, 0.1, 109.99, 110, 150, 240, 359]) {
      const game = start(day, seconds);
      assert.equal(humanPresent(game), [3, 6].includes(day) && seconds < 110, [day, seconds].join('/'));
    }
  }
  const game = start();
  game.tick(109.5);
  game.go(game.cat, 'human');
  game.tick(1.5);
  assert.ok(!humanPresent(game));
  assert.ok(!suggest(game).some((a) => a.id === 'humanPaw'));
  game.tick(9);
  assert.equal(game.raining, true);
});

test('la joue caresse puis endort sous la main, avec les gains de cuddle y compris au-delà de 70', () => {
  const game = start();
  visit(game);
  Object.assign(game.cat.stats, { energy: 40, calm: 72 });
  suggest(game)[0].run();
  assert.equal(game.cat.pose, 'rub');
  game.tick(2);
  assert.equal(game.cat.pose, 'sleep');
  game.tick(actions.cuddle[1] - 2);
  assert.ok(Math.abs(game.cat.stats.energy - 70) < 0.2);
  assert.ok(Math.abs(game.cat.stats.calm - 82) < 0.3);
  assert.equal(game.state.human.firstGesture, 'cheek');
  assert.equal(game.state.marks.box, undefined);
  game.touchToe();
  assert.equal(game.cat.task.id, 'humanPaw');
});

test('vingt farces de suite par l’orteil, vingt éternuements, un seul chapeau et une seule boulette', () => {
  const events = [];
  const game = start(3, 0, events);
  visit(game);
  suggest(game)[0].run();
  game.tick(2);
  const count = (type, key) => events.filter(([a, b]) => a === type && b === key).length;
  for (let i = 1; i <= 20; i++) {
    const old = game.state.human.ball;
    game.touchToe();
    assert.equal(game.state.human.hat, null);
    game.tick(4);
    assert.equal(count('sound', 'sneeze'), i);
    assert.equal(count('notice', 'human.sneeze'), i);
    const { human } = game.state;
    assert.equal(human.hat, 'miso');
    assert.ok(human.ball && old !== human.ball);
    assert.deepEqual(structuredClone(human), { firstGesture: 'cheek', visits: 1, hat: 'miso',
      ball: { x: human.ball.x, y: human.ball.y } });
    assert.deepEqual(structuredClone(game.state.applied), { 'w1-d3-human': true });
  }
  assert.equal(count('memory', 'human'), 1);
  game.swap();
  game.go(game.cat, 'nap');
  assert.equal(game.state.human.hat, 'miso');
  game.swap();
  game.walk(game.cat, 800, 700);
  assert.equal(game.state.human.hat, null);
});

test('la boulette survit au départ, roule au toucher et disparaît à nightfall', () => {
  const events = [];
  const game = start(3, 101, events);
  visit(game);
  suggest(game)[1].run();
  game.tick(9);
  assert.ok(!humanPresent(game));
  game.cat.stats.play = 35;
  for (let i = 0; i < 25; i++) {
    const old = game.state.human.ball;
    assert.ok(old);
    events.length = 0;
    game.go(game.cat, 'paperBall');
    game.tick(3);
    const { x, y } = game.state.human.ball;
    assert.notDeepEqual(game.state.human.ball, old);
    assert.deepEqual(game.state.human.ball, floorPoint('salon', x, y));
    assert.ok(events.some(([a, b]) => a === 'sound' && b === 'rustle'));
    assert.ok(game.cat.stats.play > 40);
    noOverlap(paperHit({ x, y }));
  }
  game.state.minutes = 2 * 1440 + nightfall - dayRate;
  game.tick(0.99);
  assert.ok(game.state.human.ball);
  game.tick(0.01);
  assert.equal(game.state.human.ball, null);
});

test('seul le premier geste du J6 commence par 0,8 s de chatouille', () => {
  for (const day of [3, 6]) for (const i of [0, 1]) {
    const game = start(day);
    assert.equal(pretending(game), day === 6);
    visit(game);
    suggest(game)[i].run();
    game.tick(0.79);
    assert.equal(game.cat.pose === 'surprise', day === 6);
    game.tick(0.01);
    assert.notEqual(game.cat.pose, 'surprise');
    game.tick(8);
    game.touchToe();
    assert.equal(game.cat.pose, 'play');
  }
});

test('une page pour les deux visites, racontée selon le tout premier geste, même après reprise', () => {
  for (const i of [0, 1]) {
    const game = start();
    visit(game);
    suggest(game)[i].run();
    game.tick(8);
    const resumed = restoreGame(JSON.stringify(game.state), () => {});
    resumed.touchToe();
    resumed.tick(4);
    assert.equal(resumed.state.human.visits, 1);
    advanceWithSun(resumed, 3 * 360 - resumed.state.activeSeconds + 0.1);
    assert.equal(resumed.weekDay, 6);
    visit(resumed);
    suggest(resumed)[1 - i].run();
    resumed.tick(8);
    assert.equal(resumed.state.human.visits, 2);
    assert.deepEqual(Object.keys(resumed.state.album), ['human']);
    assert.equal(resumed.state.album.human.day, 3);
    for (const lang of ['fr', 'en']) {
      setLanguage(lang);
      assert.equal(humanStory(resumed), t(i ? 'memory.human.paw' : 'memory.human.cheek'));
    }
    advanceWithSun(resumed, 720);
    resumed.anotherMorning();
    assert.equal(resumed.state.human.visits, 0);
    assert.equal(resumed.state.human.firstGesture, i ? 'paw' : 'cheek');
  }
});

test('une v2 sans données du maître reprend ses envies et son sac, sans visite du maître', () => {
  const raw = readFileSync('test/fixtures/v2-j1-cachettes.json', 'utf8');
  const old = JSON.parse(raw);
  assert.equal(old.human, undefined);
  const { state } = restoreGame(raw, () => {});
  assert.deepEqual(structuredClone(state.human), { firstGesture: null, visits: 0, ball: null, hat: null });
  assert.deepEqual([...state.mouseBag], old.mouseBag);
  assert.deepEqual([...state.cats[0].dreams], old.cats[0].dreams);
  assert.equal(state.album.gorgee.day, 1);
});

test('validSave répare chaque champ indépendamment et écarte les données étrangères', () => {
  const valid = { firstGesture: 'paw', visits: 2, ball: { x: 946, y: 652 }, hat: 'plume' };
  const defaults = { firstGesture: null, visits: 0, ball: null, hat: null };
  function check(human, expected) {
    const state = { ...newLife(), human };
    assert.equal(validSave(state), true);
    assert.deepEqual(structuredClone(state.human), expected);
  }
  for (const value of [false, null, [], 'x', 7]) check(value, defaults);
  for (const [field, values] of Object.entries({
    firstGesture: ['<img>', ['paw'], 'miso', {}],
    visits: [-1, 3, '1', 1.5, Infinity, true],
    ball: [{}, { x: '900', y: 600 }, { x: 2000, y: 600 }, { x: 200, y: 480 }, { x: 670, y: 802 }],
    hat: ['cheek', 'other', '<img>', ['miso']],
  })) for (const value of values) check({ ...valid, [field]: value }, { ...valid, [field]: defaults[field] });
  check({ ...valid, extra: '<img>', ball: { ...valid.ball, extra: 7 } }, valid);
});

function noOverlap([x, y, w, h]) {
  for (const mouse of mouseSpots) for (const [id, p] of Object.entries(scenes.salon)) {
    if (id === 'human') continue;
    const [left, b, width, height] = p.hit;
    const a = left + (id === 'mouse' ? mouse - p.dest[0] : 0);
    assert.ok(x + w <= a || a + width <= x || y + h <= b || b + height <= y, id + ' · ' + mouse);
  }
}

test('aucune des trois zones ne mord sur un lieu ou une cachette, même au premier lancer', () => {
  noOverlap(scenes.salon.human.hit);
  noOverlap(toeHit);
  const game = start();
  visit(game);
  suggest(game)[1].run();
  game.tick(4);
  noOverlap(paperHit(game.state.human.ball));
});

test('reprise en pleine farce au J6 sans doubler la chatouille, le son ni la visite', () => {
  const events = [];
  let game = start(6, 0, events);
  const resume = () => {
    game = restoreGame(JSON.stringify(game.state), (...args) => events.push(args));
  };
  visit(game);
  suggest(game)[1].run();
  game.tick(0.3);
  resume();
  assert.equal(game.cat.pose, 'surprise');
  game.tick(1.34);
  resume();
  game.tick(1.4);
  assert.equal(game.state.human.hat, 'miso');
  resume();
  game.tick(3);
  assert.equal(game.state.human.visits, 1);
  assert.ok(game.state.human.ball);
  assert.equal(events.filter(([a, b]) => a === 'sound' && b === 'sneeze').length, 1);
  assert.equal(events.filter(([a, b]) => a === 'notice' && b === 'human.sneeze').length, 1);
  game.touchToe();
  assert.equal(game.cat.pose, 'play');
});

test('la boulette roule devant la patte à chaque coup, même en changeant de côté', () => {
  const game = start();
  visit(game);
  suggest(game)[1].run();
  game.tick(4);
  for (let i = 0; i < 4; i++) {
    const { x } = game.state.human.ball;
    game.go(game.cat, 'paperBall');
    game.tick(3);
    const dir = Math.sign(game.state.human.ball.x - x);
    assert.equal(game.cat.dir, dir);
    assert.equal(Math.sign(x - game.cat.x), dir);
  }
});

test('un besoin urgent laisse le temps de choisir au pouf puis le secours reprend', () => {
  const game = start();
  game.cat.stats.water = 10;
  visit(game);
  game.tick(3);
  assert.deepEqual(Array.from(suggest(game), (a) => a.icon), ['heart', 'sock']);
  game.tick(6);
  assert.equal(game.cat.task?.rescue, 'water');
  game.tick(3);
  assert.ok(game.cat.stats.water > 29);
});

test('la boulette est rejouable dès qu’elle s’arrête', () => {
  const game = start();
  visit(game);
  suggest(game)[1].run();
  game.tick(4);
  game.go(game.cat, 'paperBall');
  for (let i = 0; i < 50 && game.cat.steps.length; i++) game.tick(0.1);
  game.tick(0.85);
  assert.equal(game.paperFlight, null);
  const old = game.state.human.ball;
  game.go(game.cat, 'paperBall');
  game.tick(2);
  assert.notDeepEqual(game.state.human.ball, old);
});

test('les choix et le départ du geste tiennent compte de la chatouille et des 110 s', () => {
  for (const [day, cheek, paw] of [[3, 103, 106.2], [6, 102.2, 105.4]]) {
    const game = start(day);
    visit(game);
    const choices = (seconds) => {
      game.state.minutes = (day - 1) * 1440 + morning + seconds * dayRate;
      return Array.from(suggest(game), (a) => a.id).filter((id) => id.startsWith('human'));
    };
    assert.deepEqual(choices(cheek), ['humanCheek', 'humanPaw']);
    assert.deepEqual(choices(cheek + 0.01), ['humanPaw']);
    game.begin(game.cat, 'humanCheek');
    assert.equal(game.cat.task, null);
    assert.deepEqual(choices(paw + 0.01), []);
    game.begin(game.cat, 'humanPaw');
    assert.equal(game.cat.task, null);
    assert.deepEqual(choices(paw), ['humanPaw']);
    game.begin(game.cat, 'humanPaw');
    assert.ok(game.cat.task);
    game.tick(110 - paw);
    assert.equal(game.cat.task, null);
    assert.equal(game.paperFlight, null);
    assert.equal(game.state.human.hat, 'miso');
  }
});

test('à 107 s ni le lieu ni l’orteil ne détournent le chat, même à son arrivée', () => {
  const game = start(3, 106);
  game.toeReady = true;
  game.touchToe();
  assert.equal(game.cat.steps.at(-1).id, 'humanPaw');
  game.tick(1.5);
  assert.equal(game.cat.task, null);
  game.walk(game.cat, 900, 650);
  const step = game.cat.steps[0];
  game.touchToe();
  game.go(game.cat, 'human');
  assert.equal(game.cat.steps[0], step);
});

test('une caresse du matin reste acquise après reprise, y compris les deux matins de la deuxième semaine', () => {
  for (const [week, day] of [[1, 6], [2, 3], [2, 6]]) {
    const game = start(day);
    game.state.week = week;
    game.state.minutes += (week - 1) * 7 * 1440;
    game.state.album.human = { week: 1, day: 3, name: 'Plume', skin: 'plume' };
    game.state.human.firstGesture = 'cheek';
    visit(game);
    suggest(game)[0].run();
    game.tick(8);
    game.walk(game.cat, 925, 705);
    game.tick(1);
    const resumed = restoreGame(JSON.stringify(game.state), () => {});
    assert.equal(resumed.toeReady, true);
    assert.equal(resumed.humanTouched, true);
    assert.equal(resumed.applied('human'), true);
    visit(resumed);
    resumed.touchToe();
    assert.equal(resumed.cat.pose, 'play');
    assert.equal(resumed.cat.task.duration, 3.8);
  }
});

test('recharger le soir du J3 ou du J6 ne compte pas le réveil suivant comme une visite', () => {
  let game = start();
  for (const [day, count] of [[3, 1], [6, 2]]) {
    game.tick(245);
    assert.equal(game.state.human.visits, count);
    game = restoreGame(JSON.stringify(game.state), () => {});
    advanceWithSun(game, 115);
    assert.equal(game.weekDay, day + 1);
    assert.equal(game.state.human.visits, count);
    if (day === 3) advanceWithSun(game, 720);
  }
});

test('la dernière fraction de nuit ne montre pas le maître du jour précédent', () => {
  const game = start(6);
  game.state.minutes += 1440;
  assert.equal(humanPresent(game), false);
});

test('le faux sommeil et les visites suivent l’ordre des dates, même si les jours sont mélangés', () => {
  const check = runInNewContext(source + `
    humanDays = () => [6, 3];
    (game) => { resetHuman(game, true); return [pretending(game), game.humanSeen]; }`);
  for (const day of [3, 6]) {
    const game = start(day);
    game.state.human.visits = 1;
    assert.deepEqual([...check(game)], [day === 6, day === 3]);
  }
});

test('le changement de chat libère aussi le pouf pendant le trajet vers une caresse', () => {
  const game = start();
  game.go(game.cat, 'human', false, 'humanCheek');
  game.swap();
  game.go(game.cat, 'human');
  game.tick(3);
  assert.notEqual(game.cat.x, game.other.x);
  assert.equal(game.other.task, null);
});

test('sur la terrasse, la farce du salon se termine sans son ni sous-titre', () => {
  const events = [];
  const game = start(3, 0, events);
  visit(game);
  suggest(game)[1].run();
  game.other.room = 'terrasse';
  game.swap();
  events.length = 0;
  game.tick(4);
  assert.ok(game.state.human.ball);
  assert.equal(game.state.human.hat, 'miso');
  assert.deepEqual(events.filter(([type]) => ['notice', 'sound'].includes(type)), []);
});

test('deux pas feutrés signalent un seul départ au salon, jamais sur la terrasse', () => {
  for (const room of ['salon', 'terrasse']) {
    const events = [];
    const game = start(3, 108, events);
    game.cat.room = room;
    game.tick(4);
    assert.equal(events.filter(([type, sound]) => type === 'sound' && sound === 'footsteps').length,
      room === 'salon' ? 1 : 0);
  }
});

test('validSave ne garde que les coordonnées entières des deux zones de roulage et de la chute', () => {
  const state = newLife();
  for (const [x, y, valid] of [
    [755, 566, true], [790, 675, true], [914, 644, true], [949, 691, true], [946, 652, true],
    [755, 565], [791, 566], [790, 676], [754, 630], [914, 643], [950, 691], [949, 692], [913, 650],
    [780.5, 634], [925, 652.5], [1451, 670], ...mouseSpots.map((x) => [x, 672]),
  ]) {
    state.human.ball = { x, y };
    assert.ok(validSave(state));
    assert.deepEqual(structuredClone(state.human.ball), valid ? { x, y } : null, [x, y].join('/'));
  }
});
