'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const source = ['i18n', 'world', 'week', 'neighbour', 'human', 'court', 'race', 'life', 'ui']
  .map((name) => readFileSync(require.resolve('../src/' + name + '.js'), 'utf8'))
  .join('\n');
const { Life, newLife, suggest, recordHelp } = runInNewContext(
  source + '\nMath.random = () => 0.4; ({Life, newLife, suggest, recordHelp})',
  { navigator: { language: 'fr' } }
);

function start() {
  const game = new Life(newLife(), () => {});
  game.clear(game.other);
  return game;
}

function verbs(game) {
  return Array.from(suggest(game), (action) => action.verb);
}

test('deux choix de rendez-vous précèdent le soin, sans dépasser trois actions ni agir au rendu', () => {
  const game = start();
  game.cat.stats.food = 20;
  game.other.idle = -30;
  game.tick(20);
  const before = structuredClone(game.state);
  assert.deepEqual(verbs(game), ['Suivre l’ombre', 'Observer depuis l’abri', 'Manger']);
  const choices = suggest(game);
  assert.deepEqual(structuredClone(game.state), before);
  choices[1].run();
  assert.equal(game.cat.steps.at(-1).stand, 'den');
  assert.equal(game.cat.steps.at(-1).id, 'hide');
});

test('sous 30, seul le soin le plus urgent précède la proposition au chat présent', () => {
  const game = start();
  Object.assign(game.cat.stats, { food: 30, water: 30 });
  assert.equal(verbs(game)[0], 'Jouer avec Plume');
  Object.assign(game.cat.stats, { food: 29.99, water: 22 });
  assert.deepEqual(verbs(game).slice(0, 2), ['Boire', 'Jouer avec Plume']);
  assert.ok(!verbs(game).includes('Manger'));
  suggest(game)[0].run();
  assert.equal(game.cat.steps.at(-1).id, 'water');
  suggest(game)[1].run();
  assert.equal(game.partner, 'chase');
});

test('dans la même pièce, sous 40 de calme pour l’un des chats, l’invitation devient un repos', () => {
  for (const cat of ['cat', 'other']) {
    const game = start();
    game[cat].stats.calm = 40;
    assert.equal(suggest(game)[0].id, 'chase');
    game[cat].stats.calm = 39;
    const [invite] = suggest(game);
    assert.equal(invite.id, 'rest');
    assert.equal(invite.verb, 'Me reposer près de Plume');
    invite.run();
    assert.equal(game.partner, 'rest');
  }
});

test('les cinq soins conduisent à la bonne commande, sans doubler une envie identique', () => {
  for (const [need, verb, target] of [
    ['food', 'Manger', 'meal'],
    ['water', 'Boire', 'water'],
    ['energy', 'Dormir', 'nap'],
    ['play', 'Jouer', 'mouse'],
    ['calm', 'Me mettre à l’abri', 'den'],
  ]) {
    const game = start();
    game.cat.stats[need] = 29.99;
    const choices = suggest(game);
    assert.equal(choices[0].verb, verb);
    assert.equal(choices.filter((a) => a.id === target).length, 1);
    choices[0].run();
    assert.equal(game.cat.task?.id ?? game.cat.steps.at(-1).id, target);
  }
});

test('sans Plume, une seule envie réalisable à la fois, puis toujours un geste disponible', () => {
  const game = start();
  game.cat.dreams = ['mouse', 'scratch', 'grass'];
  game.other.room = 'terrasse';
  assert.deepEqual(verbs(game), ['Attraper la souris']);
  suggest(game)[0].run();
  assert.equal(game.cat.steps.at(-1).id, 'mouse');
  game.cat.done.push('mouse');
  assert.deepEqual(verbs(game), ['Faire mes griffes']);
  game.cat.done = [...game.dreams];
  assert.equal(suggest(game).length, 1);
  assert.ok(!verbs(game).join(' ').includes('Plume'));
});

test('le coucher suit le soin et le partage, de 20 h 30 inclus à 7 h exclu, si autorisé', () => {
  const game = start();
  game.cat.stats.food = 20;
  const sleep = 'Dormir jusqu’à demain';
  game.state.minutes = 1230;
  game.canSleep = undefined;
  assert.ok(!verbs(game).includes(sleep));
  game.canSleep = () => false;
  assert.ok(!verbs(game).includes(sleep));
  game.canSleep = () => true;
  assert.deepEqual(verbs(game), ['Manger', 'Jouer avec Plume', sleep]);
  for (const [minutes, available] of [[1229, false], [1439, true], [0, true], [419, true], [420, false]]) {
    game.state.minutes = minutes;
    assert.equal(verbs(game).includes(sleep), available, String(minutes));
  }
});

test('le coucher remplace le dernier geste même avec deux choix, un soin ou une chasse', () => {
  const game = start();
  game.cat.stats.water = 19;
  game.tick(20);
  for (const minutes of [1230, 1439, 1440, 1859.99]) {
    game.state.minutes = minutes;
    for (const hunt of [null, { id: 'mouse' }]) {
      game.hunt = hunt;
      const choices = suggest(game);
      assert.equal(choices.length, 3);
      assert.equal(choices.at(-1).id, 'bedtime');
      assert.equal(choices.filter((a) => a.id === 'bedtime').length, 1);
      if (hunt) assert.ok(choices.some((a) => a.id === 'pounce'));
    }
  }
  game.state.minutes = 1860;
  assert.ok(!suggest(game).some((a) => a.id === 'bedtime'));
});

test('l’indice sous 30 fait changer de chat une seule fois par jour', () => {
  const game = start();
  game.other.stats.water = 30;
  const help = () => suggest(game).find((a) => a.id === 'help-cat');
  assert.equal(help(), undefined);
  game.other.stats.water = 29;
  assert.equal(help().verb, 'Plume a besoin de toi');
  help().run();
  assert.equal(game.cat.name, 'Plume');
  game.swap();
  assert.equal(help(), undefined);
  game.state.minutes = 1230;
  game.sleepUntilMorning();
  game.sunrise();
  assert.equal(help().verb, 'Plume a besoin de toi');
});

test('dix clics entre la barre et la gamelle ne relancent ni le trajet ni la boisson', () => {
  const events = [];
  const game = new Life(newLife(), (...args) => events.push(args));
  game.cat.stats.water = 19;
  const drink = suggest(game)[0];
  for (let i = 0; i < 10; i++) {
    if (i % 2) game.go(game.cat, 'water');
    else drink.run();
    game.tick(0.45);
  }
  game.tick(0.5);
  assert.equal(events.filter(([type, id]) => type === 'sound' && id === 'drink').length, 1);
  assert.equal(game.cat.task, null);
  assert.equal(game.state.album.gorgee?.name, 'Miso');
});

test('en visée, recliquer sur la proie ou sur le soin de jeu ne relance pas l’approche', () => {
  for (const room of ['salon', 'terrasse']) {
    const game = start();
    game.cat.room = room;
    game.cat.stats.play = 25;
    const hunt = suggest(game).find((action) => action.id === game.pet);
    hunt.run();
    game.tick(3);
    const elapsed = game.hunt.elapsed;
    assert.ok(elapsed > 0);
    game.go(game.cat, game.pet);
    hunt.run();
    assert.equal(game.hunt?.elapsed, elapsed);
    assert.equal(game.cat.steps.length, 0);
  }
});

test('les clics répétés pendant le saut vers un lieu ne coupent pas la montée', () => {
  const game = start();
  for (let i = 0; i < 10; i++) {
    game.go(game.cat, 'perch');
    game.tick(0.3);
  }
  assert.equal(game.cat.task?.id, 'perch');
  game.tick(5);
  assert.equal(game.state.album.high?.name, 'Miso');
});

test('dix invitations identiques laissent finir la course à deux', () => {
  const game = start();
  const play = suggest(game)[0];
  for (let i = 0; i < 10; i++) {
    play.run();
    game.tick(0.6);
  }
  game.tick(4);
  assert.equal(game.partner, null);
  assert.equal(game.state.trust, 30);
  assert.equal(game.state.album.chase?.name, 'Miso');
});

test('l’invitation attend la fin du trajet et du soin de secours de l’autre chat', () => {
  const game = start();
  const invited = () => suggest(game).some((a) => ['rest', 'chase'].includes(a.id));
  game.other.stats.water = 14;
  game.decide(game.other);
  assert.equal(game.other.steps.at(-1).rescue, 'water');
  assert.equal(invited(), false);
  game.tick(4);
  assert.equal(game.other.task?.rescue, 'water');
  assert.equal(invited(), false);
  game.tick(3);
  assert.equal(invited(), true);
});

test('l’indice affiché survit au rechargement et à la chasse, puis disparaît à la bascule', () => {
  let game = start();
  const hint = () => verbs(game).includes('Plume a besoin de toi');
  game.other.stats.water = 24;
  assert.ok(hint());
  recordHelp(game);
  game = new Life(JSON.parse(JSON.stringify(game.state)), () => {});
  assert.ok(hint());
  game.begin(game.cat, 'mouse');
  assert.equal(hint(), false);
  game.cancel();
  assert.ok(hint());
  game.swap();
  game.swap();
  assert.equal(hint(), false);
  assert.equal(game.state.helpTarget, null);
});

test('le secours qui ramène le besoin à 30 clôt l’indice même pendant la chasse', () => {
  const game = start();
  game.other.stats.water = 14;
  recordHelp(game);
  game.begin(game.cat, 'mouse');
  game.tick(7);
  game.cancel();
  assert.equal(game.state.helpTarget, null);
  assert.ok(!verbs(game).includes('Plume a besoin de toi'));
});

test('un deuxième besoin sous 30 ne prolonge pas l’indice du premier après son secours', () => {
  const game = start();
  Object.assign(game.other.stats, { water: 14, food: 22 });
  recordHelp(game);
  game.tick(7);
  assert.ok(game.other.stats.water > 29 && game.other.stats.food < 30);
  assert.ok(!verbs(game).includes('Plume a besoin de toi'));
});

test('un second clic sur la scène en plein bond laisse le chat attraper la souris', () => {
  const game = start();
  const clickScene = runInNewContext(source + '\nclickScene', { game, interact: (fn) => fn() });
  game.begin(game.cat, 'mouse');
  game.hunt.elapsed = 0.5;
  game.pounce();
  game.tick(0.05);
  clickScene({
    detail: 2, clientX: 200, clientY: 600,
    currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1672, height: 941 }) },
  });
  assert.equal(game.cat.steps[0]?.caught, true);
  game.tick(5);
  assert.equal(game.state.album.mouse?.name, 'Miso');
});
