'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const advanceWithSun = require('./advance.js');

const i18n = readFileSync(require.resolve('../src/i18n.js'), 'utf8');
const world = readFileSync(require.resolve('../src/world.js'), 'utf8');
const week = readFileSync(require.resolve('../src/week.js'), 'utf8');
const neighbour = readFileSync(require.resolve('../src/neighbour.js'), 'utf8');
const human = readFileSync(require.resolve('../src/human.js'), 'utf8');
const court = readFileSync(require.resolve('../src/court.js'), 'utf8');
const race = readFileSync(require.resolve('../src/race.js'), 'utf8');
const life = readFileSync(require.resolve('../src/life.js'), 'utf8');
const { Life, newLife, t } = runInNewContext(
  `${i18n}\n${world}\n${week}\n${neighbour}\n${human}\n${court}\n${race}\n${life}\nMath.random = () => 0.4; ({Life, newLife, t})`,
  { navigator: { language: 'fr' } }
);

function start(state = newLife(), notices = []) {
  return new Life(state, (type, key, vars) => {
    if (type === 'notice') notices.push(t(key, vars));
  });
}

function advance(game, seconds) {
  for (let frame = 0; frame < seconds * 60; frame++) advanceWithSun(game, 1 / 60);
}

function visit(game, destination, fps = 60) {
  game.go(game.cat, destination);
  for (let frame = 0; frame < 15 * fps; frame++) {
    game.tick(1 / fps);
    if (!game.cat.steps.length && !game.cat.task) return;
  }
  assert.fail(`Action bloquée après 15 s pour ${destination}`);
}

test('rejoindre Plume sur le canapé depuis la terrasse ramène Miso au salon', () => {
  const game = start();
  visit(game, 'out');
  assert.equal(game.cat.room, 'terrasse');
  visit(game, 'sofa');
  assert.equal(game.cat.room, 'salon');
  assert.equal(game.cat.stand, 'sofa');
  assert.notEqual(game.cat.x, game.other.x);
});

test('les abords de la fontaine et de l’herbe restent accessibles à 240 Hz', () => {
  const game = start();
  visit(game, 'fountain', 240);
  assert.ok(game.cat.stats.play > 50);
  visit(game, 'grass', 240);
  assert.ok(game.cat.stats.play > 60);
});

test('la marque du salon et celle de l’olivier doivent appartenir au même chat', () => {
  const game = start();
  visit(game, 'rub');
  game.go(game.cat, 'nap');
  game.swap();
  visit(game, 'tree');
  assert.equal(game.state.album.sign, undefined);
  visit(game, 'scratch');
  assert.equal(game.state.album.sign.name, 'Plume');
  assert.equal(game.state.marks.scratch.skin, 'plume');
});

test('la troisième odeur du salon révèle la plume et valide l’envie de Plume', () => {
  const game = start();
  game.swap();
  game.cat.dreams = ['nap', 'track', 'bird'];
  visit(game, 'track');
  visit(game, 'track');
  assert.equal(game.scent, true);
  assert.equal(game.state.album.feather, undefined);
  assert.equal(game.cat.done.length, 0);
  visit(game, 'track');
  assert.equal(game.state.album.feather.name, 'Plume');
  assert.equal(game.scent, false);
  assert.equal(game.trail, undefined);
  assert.deepEqual([...game.cat.done], ['track']);
  game.swap();
  assert.equal(game.cat.progress.salon, 0);
});

for (const id of ['mouse', 'butterfly']) {
  test(id + ' : le deuxième bond réussit même hors du vert, sans nouvelle approche', () => {
    const game = start();
    const before = game.state.mouse;
    visit(game, id);
    assert.equal(game.margin, 0.17 + game.cat.stats.energy * 0.0009);
    game.pounce();
    advance(game, 1);
    assert.equal(game.state.mouse, before);
    assert.equal(game.state.album[id], undefined);
    assert.equal(game.cat.done.length, 0);
    assert.equal(game.hunt?.id, id);
    assert.equal(game.margin, 0.5, 'Toute la jauge est verte pour réessayer');
    assert.ok(game.rollAge(id) < 2);
    advance(game, 1);
    assert.equal(game.rollAge(id), null);
    game.hunt.elapsed = 0;
    assert.equal(game.aim, 0);
    game.pounce();
    advance(game, 3);
    assert.equal(game.state.album[id].name, 'Miso');
    visit(game, id);
    game.pounce();
    assert.equal(game.cat.steps[0].id, 'miss');
  });
}

test('après la réception du bond raté, le chat reste à l’affût jusqu’à l’abandon', () => {
  const game = start();
  visit(game, 'mouse');
  game.pounce();
  game.tick(0.5);
  assert.equal(game.cat.pose, 'stalk');
  game.tick(3);
  assert.equal(game.cat.pose, 'stalk');
  game.cancel();
  assert.equal(game.cat.pose, 'idle');
});

test('si la chasse est abandonnée, la souris termine sa roulade avant de changer de cachette', () => {
  const game = start();
  visit(game, 'mouse');
  const { mouse, mouseBag } = game.state;
  const next = mouseBag.at(-1);
  game.state.mousePending = true;
  game.pounce();
  game.tick(0.5);
  game.cancel();
  game.tick(1.4);
  assert.equal(game.state.mouse, mouse);
  game.tick(0.1);
  assert.equal(game.state.mouse, next);
  assert.equal(game.state.mousePending, false);
});

test('un second appui sur Bondir pendant le raté attend la réception', () => {
  const game = start();
  visit(game, 'mouse');
  game.pounce();
  game.tick(0.1);
  game.pounce();
  assert.equal(game.cat.steps.length, 1);
  assert.equal(game.cat.steps[0].id, 'miss');
  game.tick(4);
  assert.equal(game.state.album.mouse?.skin, 'miso');
  assert.equal(Math.abs(game.cat.x - game.state.mouse), 52);
});

test('chaque proie garde son propre second essai après interruption et reprise', () => {
  let game = start();
  for (const id of ['mouse', 'butterfly']) {
    visit(game, id);
    game.pounce();
    assert.equal(game.cat.steps[0].id, 'miss');
    advance(game, 2);
    game.cancel();
  }
  game = start(JSON.parse(JSON.stringify(game.state)));
  for (const id of ['mouse', 'butterfly']) {
    visit(game, id);
    game.pounce();
    advance(game, 3);
    assert.equal(game.state.album[id]?.skin, 'miso');
  }
});

for (const phase of ['approche', 'affût', 'bond', 'raté']) {
  test('7 h pendant la chasse · ' + phase + ' : la lune libère la souris', () => {
    const game = start();
    const before = game.state.mouse;
    const next = game.state.mouseBag.at(-1);
    if (phase === 'approche') game.go(game.cat, 'mouse');
    else visit(game, 'mouse');
    if (phase === 'bond' || phase === 'raté') {
      game.hunt.elapsed = phase === 'bond' ? 0.5 : 0;
      game.pounce();
    }
    game.state.minutes = 1440 + 420 - 0.5;
    advanceWithSun(game, 0.1);
    assert.equal(game.weekDay, 2);
    assert.equal(game.hunt, null);
    assert.equal(game.cat.steps.length, 0);
    assert.equal(game.cat.task, null);
    assert.equal(game.state.album.mouse, undefined);
    assert.notEqual(game.state.mouse, before);
    assert.equal(game.state.mouse, next);
  });
}

test('sur une période de chasse, la part de temps dans le vert vaut deux fois la marge', () => {
  const game = start();
  visit(game, 'mouse');
  const period = (2 * Math.PI) / 3.2;
  const samples = 10000;
  let green = 0;
  for (let i = 0; i < samples; i++) {
    game.hunt.elapsed = (period * i) / samples;
    if (Math.abs(game.aim - 0.5) <= game.margin) green++;
  }
  const expected = 2 * game.margin;
  assert.ok(Math.abs(green / samples - expected) <= 0.02, `${green / samples} au lieu de ${expected}`);
});

test('la visée fait un aller-retour à vitesse constante en 2π / 3,2 secondes', () => {
  const game = start();
  visit(game, 'mouse');
  const period = (2 * Math.PI) / 3.2;
  const positions = [0, 0.25, 0.5, 0.75, 1, 0.75, 0.5, 0.25, 0];
  for (const [i, position] of positions.entries()) {
    game.hunt.elapsed = (i * period) / 8;
    assert.ok(Math.abs(game.aim - position) < 1e-10, `Position à ${i}/8 de période`);
  }
});

test('trois envies différentes donnent un souvenir qui reste après minuit et le réveil', () => {
  const game = start();
  game.cat.dreams = ['mouse', 'scratch', 'grass'];
  visit(game, 'mouse');
  advance(game, 0.4);
  game.pounce();
  advance(game, 3);
  assert.equal(game.state.album.mouse.name, 'Miso');
  visit(game, 'scratch');
  visit(game, 'scratch');
  assert.equal(game.cat.done.length, 2);
  assert.equal(game.state.album.wishes, undefined);
  visit(game, 'grass');
  assert.equal(game.cat.done.length, 3);
  assert.equal(game.state.album.wishes.name, 'Miso');

  game.state.minutes = 1439;
  advance(game, 1);
  assert.equal(game.weekDay, 1);
  assert.equal(game.cat.done.length, 3);
  game.sleepUntilMorning();
  game.sunrise();
  assert.equal(game.weekDay, 2);
  assert.equal(game.cat.done.length, 0);
  assert.equal(game.state.album.wishes.day, 1);
});

test('le salut ne donne plus de confiance et le jeu partagé débloque la toilette à 45', () => {
  const state = newLife();
  state.trust = 40;
  const game = start(state);
  game.call();
  advance(game, 1.5);
  game.social('wash');
  assert.equal(game.partner, null);
  assert.equal(game.state.album.wash, undefined);
  game.social('greet');
  advance(game, 5);
  assert.equal(game.state.trust, 40);
  game.social('chase');
  advance(game, 10);
  assert.equal(game.state.trust, 45);
  game.social('wash');
  advance(game, 6);
  assert.equal(game.state.album.wash.name, 'Miso');
});

test('changer de chat pendant l’approche ne donne pas une prise automatique', () => {
  const game = start();
  game.go(game.cat, 'mouse');
  game.swap();
  advance(game, 4);
  assert.equal(game.state.album.mouse, undefined);
  assert.equal(game.other.done.length, 0);
});

test('changer de chat à l’affût interrompt la chasse sans attribuer de prise', () => {
  const game = start();
  visit(game, 'mouse');
  assert.equal(game.hunt.id, 'mouse');
  game.swap();
  assert.equal(game.hunt, null);
  game.pounce();
  advance(game, 3);
  assert.equal(game.state.album.mouse, undefined);
  assert.equal(game.other.done.length, 0);
});

test('une chatte assoiffée rentre de la terrasse pour boire sans consigne', () => {
  const game = start();
  game.swap();
  visit(game, 'out');
  game.cat.stats.water = 5;
  game.swap();
  const plume = game.other;
  for (let frame = 0; frame < 20 * 60; frame++) {
    game.tick(1 / 60);
    if (plume.stats.water > 29 && !plume.task?.rescue) {
      assert.equal(plume.room, 'salon');
      assert.equal(plume.stats.water, 30);
      return;
    }
  }
  assert.fail('Plume n’a pas fini de boire après 20 s');
});

test('un déplacement au clavier quitte l’affût avant de déplacer le chat', () => {
  const game = start();
  visit(game, 'mouse');
  const before = game.cat.x;
  assert.equal(game.hunt.id, 'mouse');
  game.direct(1, 0, 1 / 60, false);
  assert.ok(game.cat.x > before);
  assert.equal(game.hunt, null);
});

test('la jauge Jeu de la terrasse propose la fontaine dès 20 h 30 et le papillon dès 7 h', () => {
  const game = start();
  visit(game, 'out');
  game.state.minutes = 20 * 60 + 29;
  assert.equal(game.pet, 'butterfly');
  game.state.minutes++;
  assert.equal(game.pet, 'fountain');
  game.state.minutes = 1440 + 7 * 60 - 1;
  assert.equal(game.pet, 'fountain');
  game.state.minutes++;
  assert.equal(game.pet, 'butterfly');
});

const sleepingButterflies = 'Les papillons dorment. Ils reviendront au matin.';

test('demander le papillon de nuit prévient le joueur sans lancer de déplacement', () => {
  const notices = [];
  const game = start(newLife(), notices);
  game.state.minutes = 22 * 60;
  assert.equal(game.pet, 'mouse');
  game.go(game.cat, 'butterfly');
  assert.deepEqual(notices, [sleepingButterflies]);
  assert.equal(game.cat.steps.length, 0);
  assert.equal(game.hunt, null);
});

test('une approche à 20 h 29 ne lance pas la chasse au papillon après 20 h 30', () => {
  const notices = [];
  const state = newLife();
  state.minutes = 20 * 60 + 29;
  const game = start(state, notices);
  visit(game, 'butterfly');
  assert.equal(game.cat.room, 'terrasse');
  assert.ok(game.hour > 20.5);
  assert.equal(game.hunt, null);
  assert.deepEqual(notices, [sleepingButterflies]);
  assert.equal(game.state.album.butterfly, undefined);
});

test('la nuit interrompt la visée du papillon avant le bond', () => {
  const notices = [];
  const game = start(newLife(), notices);
  visit(game, 'butterfly');
  assert.equal(game.hunt.id, 'butterfly');
  game.state.minutes = 20 * 60 + 29;
  advance(game, 0.5);
  assert.equal(game.hunt, null);
  assert.equal(game.cat.pose, 'idle');
  assert.deepEqual(notices, [sleepingButterflies]);
  game.pounce();
  advance(game, 3);
  assert.equal(game.state.album.butterfly, undefined);
});

for (const [minutes, night] of [
  [20 * 60 + 29, false],
  [7 * 60 - 1, true],
]) {
  test(`observation à ${night ? '6 h 59 interrompue par la lune' : '20 h 29 achevée de nuit'}`, () => {
    const state = newLife();
    state.minutes = minutes;
    const game = start(state);
    game.swap();
    game.cat.dreams = ['nap', 'track', 'bird'];
    Object.assign(game.cat, { room: 'terrasse', stand: 'bird' });
    game.go(game.cat, 'bird');
    assert.equal(game.cat.task.night, night);
    assert.equal(game.cat.look === 'back', night);
    advance(game, 6);
    assert.equal(game.state.album.bird?.name, night ? undefined : 'Plume');
    assert.equal(game.state.album.night, undefined);
    assert.equal(game.cat.done.includes('bird'), !night);
  });
}

test('seule l’observation de jour valide l’envie de guetter les moineaux', () => {
  const state = newLife();
  state.minutes = 4 * 60;
  const game = start(state);
  game.swap();
  game.cat.dreams = ['nap', 'track', 'bird'];
  assert.ok(game.dreams.includes('bird'));
  visit(game, 'bird');
  assert.equal(game.state.album.night.name, 'Plume');
  assert.ok(!game.cat.done.includes('bird'));
  game.state.minutes = 8 * 60;
  visit(game, 'bird');
  assert.equal(game.state.album.bird.name, 'Plume');
  assert.ok(game.cat.done.includes('bird'));
});

test('le même perchoir donne un souvenir différent à la nuit tombée', () => {
  const state = newLife();
  state.minutes = 1320;
  const game = start(state);
  visit(game, 'bird');
  assert.equal(game.state.album.night.name, 'Miso');
  assert.equal(game.state.album.bird, undefined);
});

test('interrompre le saut vers la plateforme permet de se laver au sol', () => {
  const game = start();
  game.go(game.cat, 'perch');
  advance(game, 1.86);
  assert.equal(game.cat.steps[0].mode, 'jump');
  assert.ok(game.cat.y < 500);
  game.cancel();
  game.go(game.cat, 'groom');
  advance(game, 1);
  assert.equal(game.cat.y, 551);
  assert.equal(game.cat.stand, null);
});

test('la sieste partagée exige la confiance et rend de l’énergie aux deux chats', () => {
  const state = newLife();
  state.trust = 55;
  const game = start(state);
  game.call();
  advance(game, 2);
  game.social('cuddle');
  assert.equal(game.partner, null);
  game.social('rest');
  advance(game, 10);
  assert.equal(game.state.trust, 60);
  game.cat.stats.energy = game.other.stats.energy = 65;
  game.social('cuddle');
  advance(game, 12);
  assert.equal(game.state.album.cuddle.name, 'Miso');
  assert.ok(game.other.stats.energy > 90);
  assert.ok(game.cat.stats.energy > 90);
});

for (const [room, bed, center, seat] of [
  ['salon', 'sofa', 680, 360],
  ['terrasse', 'bench', 330, 390],
]) {
  test(`les deux chats restent sur le couchage après un câlin dans la pièce ${room}`, () => {
    const state = newLife();
    state.trust = 60;
    const game = start(state);
    if (room === 'terrasse') visit(game, 'out');
    game.call();
    advance(game, 4);
    game.social('cuddle');
    advance(game, 3);
    const gap = Math.hypot(game.cat.x - game.other.x, game.cat.y - game.other.y);
    assert.ok(gap > 0 && gap <= 90, `Écart de ${gap} px sur ${bed}`);
    for (const c of game.state.cats) {
      assert.equal(c.task?.id, 'cuddle');
      assert.equal(c.stand, bed);
      assert.ok(Math.abs(c.x - center) <= 50 && Math.abs(c.y - seat) <= 10, 'Dans l’assise');
    }
    advance(game, 7);
    assert.equal(game.state.album.cuddle.name, game.cat.name);
    for (const c of game.state.cats) assert.equal(c.stand, bed);
  });
}
