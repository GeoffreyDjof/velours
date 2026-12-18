'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const advanceWithSun = require('./advance.js');

const source = ['i18n', 'world', 'week', 'neighbour', 'human', 'court', 'race', 'life', 'ui']
  .map((name) => readFileSync(require.resolve('../src/' + name + '.js'), 'utf8'))
  .join('\n');
const { Life, newLife, suggest, pageCount, rendezvous, memories, t, setLanguage, featherPosition } = runInNewContext(
  source + '\nMath.random = () => 0.4; ({ Life, newLife, suggest, pageCount, rendezvous, memories, t, setLanguage, featherPosition })',
  { navigator: { language: 'fr' } }
);

function start(day = 1, seconds = 0, events = []) {
  const state = newLife();
  state.weekDay = day;
  state.minutes += 1440 * (day - 1) + seconds * 3.375;
  const game = new Life(state, (...args) => events.push(args));
  game.clear(game.other);
  return game;
}

function reload(game, events = []) {
  return new Life(JSON.parse(JSON.stringify(game.state)), (...args) => events.push(args));
}

function finish(game) {
  for (let i = 0; i < 200; i++) {
    game.tick(0.1);
    if (game.state.evening) game.sunrise();
    if (!game.race.running && !game.partner && !game.cat.task && !game.cat.steps.length && !game.other.steps.length) return;
  }
  assert.fail('Le geste n’a pas abouti');
}

function share(game, id) {
  game.social(id);
  if (id === 'chase' && game.race.available) {
    if (game.race.blocked) {
      assert.equal(game.partner, null);
      assert.equal(game.race.choosing, false);
      assert.equal(game.race.running, false);
      return;
    }
    assert.ok(game.race.pulse);
    game.race.pick('scratch');
    game.race.pick('box');
  } else assert.equal(game.partner, id);
  finish(game);
}

const ids = ['filature', 'piste', 'au-sec', 'courage', 'signature', 'vigie', 'recensement'];
const pages = [...ids, 'gorgee', 'relais', 'politesse'];

test('joueur attentif : dix nouvelles pages, sans avancer les seuils ni dépasser la confiance du jour', () => {
  const game = start();
  const totals = [], trust = [];
  for (let day = 1; day <= 7; day++) {
    assert.equal(game.weekDay, day);
    const morning = game.time;
    game.call();
    finish(game);
    share(game, 'rest');
    for (const c of game.state.cats) {
      if (c.stats.calm < 41) {
        if (game.cat !== c) game.swap();
        game.go(c, 'groom');
        finish(game);
      }
    }
    share(game, 'chase');
    if (day === 1) {
      game.swap();
      share(game, 'chase');
      game.go(game.cat, 'water');
      finish(game);
    }
    assert.equal(game.state.unlocked.wash, day >= 2);
    assert.equal(game.state.unlocked.cuddle, day >= 4);
    if (day === 2) share(game, 'wash');
    if (day === 4) share(game, 'cuddle');
    game.tick(morning + (day === 6 ? 240 : 120) - game.time);
    suggest(game)[0].run();
    finish(game);
    assert.equal(game.state.album[ids[day - 1]]?.day, day, ids[day - 1]);
    game.tick(morning + 260 - game.time);
    totals.push(pages.filter((id) => game.state.album[id]).length);
    trust.push(game.state.trust);
    game.sleepUntilMorning();
    game.sunrise();
  }
  assert.deepEqual(totals, [4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(trust, [35, 45, 55, 65, 75, 85, 95]);
  assert.equal(game.state.album.wash.day, 2);
  assert.equal(game.state.album.cuddle.day, 4);
  assert.equal(game.state.album.relais.name, 'Plume');
  assert.equal(game.ended, true);
  assert.equal(pageCount, 26);
  assert.deepEqual(Array.from(rendezvous, (r) => r.id), ids);
  assert.equal(t(memories.wash[3]), 'Tu as raté un poil.');
  assert.equal(t(memories.cuddle[3]), 'Ça ronronne des deux côtés.');
});

test('42 minutes passives, les sept scènes et un seul épilogue sans page', () => {
  const events = [];
  const game = start(1, 0, events);
  advanceWithSun(game, 42 * 60);
  assert.equal(game.ended, true);
  assert.equal(events.filter(([type]) => type === 'epilogue').length, 1);
  assert.deepEqual(Object.keys(game.state.album), []);
  for (const [i, key] of ['shadow', 'feather', 'rain', 'bell', 'coo', 'thunder', 'pair'].entries())
    assert.equal(game.state.applied['w1-d' + (i + 1) + '-' + key], true, key);
  game.anotherMorning();
  game.tick(20);
  assert.equal(game.state.applied['w2-d1-shadow'], true);
});

test('les deux choix à 0:20 donnent Filature, signée une fois, même après la scène', () => {
  for (const index of [0, 1]) {
    let game = start();
    if (index) game.swap();
    game.tick(19.99);
    assert.deepEqual(Array.from(game.rendezvous()), []);
    game.tick(0.01);
    assert.deepEqual(Array.from(game.rendezvous(), (a) => a.verb), ['Suivre l’ombre', 'Observer depuis l’abri']);
    if (index) game.tick(65);
    game.rendezvous()[index].run();
    finish(game);
    if (!index) assert.ok(game.time < 30);
    assert.equal(game.state.album.filature.name, index ? 'Plume' : 'Miso');
    const events = [];
    game = reload(game, events);
    game.tick(5);
    assert.deepEqual(Array.from(game.rendezvous()), []);
    assert.ok(!events.some(([type]) => type === 'memory'));
  }
});

test('boire seul, interrompre ou répéter le geste et recharger ne créent pas de page', () => {
  let game = start();
  game.go(game.cat, 'water', true);
  finish(game);
  game.go(game.cat, 'water');
  game.tick(0.5);
  game.cancel();
  game = reload(game);
  assert.deepEqual(Object.keys(game.state.album), []);
  game.go(game.cat, 'water');
  finish(game);
  const events = [];
  game = reload(game, events);
  game.swap();
  game.go(game.cat, 'water');
  finish(game);
  assert.equal(game.state.album.gorgee.name, 'Miso');
  assert.ok(!events.some(([type]) => type === 'memory'));
});

for (const [phase, delay] of [['trajet', 0.1], ['soin', 3]]) {
  test('Boire pendant le ' + phase + ' de secours valide Première gorgée et l’envie', () => {
    const game = start(1, 240);
    game.cat.stats.water = 14;
    game.sleepUntilMorning();
    game.sunrise();
    game.tick(delay);
    const rescue = phase === 'trajet' ? game.cat.steps.at(-1) : game.cat.task;
    assert.equal(rescue?.rescue, 'water');
    const [drink] = suggest(game);
    assert.equal(drink.verb, 'Boire');
    drink.run();
    finish(game);
    assert.equal(game.state.album.gorgee?.name, 'Miso');
    assert.ok(game.cat.done.includes('water'));
  });
}

test('Filature suit le pelage à la reprise et le nom des anciennes pages v2', () => {
  const { story } = rendezvous[0];
  for (const [skin, name] of [['miso', 'Plume'], ['plume', 'Miso']]) {
    const state = structuredClone(require('./fixtures/v2-j3-0320.json'));
    state.album.filature = { name, week: 1, day: 1 };
    const old = new Life(state, () => {});
    assert.equal(story(old.state.album.filature), 'meeting.filature.' + name.toLowerCase());

    const game = start();
    if (skin === 'plume') game.swap();
    game.cat.name = name;
    game.remember('filature', game.cat);
    const page = reload(game).state.album.filature;
    assert.equal(page.skin, skin);
    assert.equal(page.name, name);
    assert.equal(story(page), 'meeting.filature.' + skin);
  }
});

test('J3 : le libellé change à la fin de la pluie, le retour donne toujours Au sec', () => {
  for (const [lang, wet, dry] of [['fr', 'Rentrer au sec', 'Se sécher'], ['en', 'Get out of the rain', 'Dry off']]) {
    const game = start(3, 119);
    game.cat.room = 'terrasse';
    game.other.idle = -100;
    game.tick(60.99);
    try {
      setLanguage(lang);
      assert.equal(game.rendezvous()[0].verb, wet);
      game.tick(0.01);
      const action = game.rendezvous()[0];
      assert.equal(action.verb, dry);
      action.run();
      finish(game);
      assert.equal(game.cat.room, 'salon');
      assert.equal(game.state.album['au-sec'].day, 3);
    } finally {
      setLanguage('fr');
    }
  }
});

test('J3 : choisir de rentrer pendant le trajet automatique donne Au sec', () => {
  const game = start(3, 119);
  game.cat.room = 'terrasse';
  game.tick(1);
  game.go(game.cat, 'in', true);
  game.rendezvous()[0].run();
  finish(game);
  assert.equal(game.state.album['au-sec']?.name, 'Miso');
});

test('une course invitée à 6 h 59 ne commence pas le relais du lendemain', () => {
  let game = start();
  game.state.minutes = 1440 + 419;
  game.social('chase');
  game = reload(game);
  finish(game);
  assert.equal(game.weekDay, 2);
  assert.equal(game.state.firstPlayer, null);
  assert.equal(game.state.album.chase, undefined);
  assert.equal(game.partner, null);
  game.swap();
  share(game, 'chase');
  assert.equal(game.state.album.relais, undefined);
});

test('une course en cours à 7 h ne lit ni ne remplace le premier joueur du nouveau jour', () => {
  const game = start();
  game.state.minutes = 1440 + 419;
  game.begin(game.cat, 'chase');
  advanceWithSun(game, 0.3);
  assert.equal(game.weekDay, 2);
  game.state.firstPlayer = 'plume';
  finish(game);
  assert.equal(game.state.album.relais, undefined);
  assert.equal(game.state.firstPlayer, 'plume');
});

test('Relais est réservé à deux jeux choisis par des chats différents le même jour', () => {
  let game = start();
  share(game, 'chase');
  share(game, 'chase');
  assert.equal(game.state.album.relais, undefined);
  game.state.minutes = 1230;
  game.sleepUntilMorning();
  game.sunrise();
  game.swap();
  share(game, 'chase');
  assert.equal(game.state.album.relais, undefined);
  game = reload(game);
  game.swap();
  share(game, 'chase');
  assert.equal(game.state.album.relais.name, 'Miso');
});

for (const day of [3, 4, 6]) {
  test('J' + day + ' : choc à découvert une fois, y compris après reprise à mi-scène', () => {
    const startTime = day === 6 ? 240 : 120;
    for (const stand of [null, 'den', 'box', 'bench']) {
      const room = stand === 'bench' || !stand ? 'terrasse' : 'salon';
      let game = start(day, startTime - 1);
      for (const c of game.state.cats) Object.assign(c, { room, stand, idle: -80 });
      const calm = game.state.cats.map((c) => c.stats.calm);
      game.tick(31);
      game = reload(game);
      game.tick(30);
      game.state.cats.forEach((c, i) => {
        const shock = stand ? 0 : [8, 12][i];
        assert.ok(Math.abs(c.stats.calm - (calm[i] - shock - 61 / 30)) < 1e-6);
      });
      assert.deepEqual(Object.keys(game.state.album), []);
    }
  });
}

test('J3 : la pluie arrête la visée du papillon sans faire rater le bond', () => {
  const events = [];
  const game = start(3, 115, events);
  game.cat.room = 'terrasse';
  game.go(game.cat, 'butterfly');
  game.tick(4.99);
  assert.equal(game.hunt?.id, 'butterfly');
  const energy = game.cat.stats.energy;
  game.tick(0.01);
  assert.equal(game.hunt, null);
  assert.equal(game.cat.pose, 'idle');
  game.pounce();
  game.tick(3);
  assert.ok(Math.abs(game.cat.stats.energy - (energy - 3.01 / 20)) < 1e-6);
  assert.ok(!events.some(([type, id]) => type === 'reward' || id === 'fail'));
  assert.equal(game.state.album.butterfly, undefined);
});

test('J3 : l’averse interrompt aussi l’approche du papillon, sans bloquer la souris', () => {
  const game = start(3, 119);
  game.go(game.cat, 'butterfly');
  game.tick(1);
  assert.equal(game.cat.steps.length, 0);
  game.go(game.cat, 'butterfly');
  assert.equal(game.cat.steps.length, 0);
  game.go(game.cat, 'mouse');
  finish(game);
  assert.equal(game.hunt?.id, 'mouse');
});

test('J3 : après les 60 s de pluie, Miso peut réaliser son envie de papillon', () => {
  const game = start(2, 240);
  game.sleepUntilMorning();
  game.sunrise();
  game.cat.room = 'terrasse';
  game.cat.dreams = ['mouse', 'box', 'butterfly'];
  game.cat.done = game.dreams.slice(0, 2);
  game.other.idle = -200;
  const offered = () => suggest(game).some((a) => a.id === 'butterfly');
  game.tick(119.99);
  assert.ok(offered());
  game.tick(0.01);
  assert.equal(game.pet, 'fountain');
  assert.ok(!offered());
  game.tick(59.99);
  assert.ok(!offered());
  game.tick(0.01);
  assert.equal(game.pet, 'butterfly');
  suggest(game).find((a) => a.id === 'butterfly').run();
  finish(game);
  game.tick(0.5);
  game.pounce();
  finish(game);
  assert.ok(game.cat.done.includes('butterfly'));
  assert.equal(game.state.album.wishes?.name, 'Miso');
});

test('la vitre protège de la pluie et les deux trajets donnent Au sec', () => {
  for (const room of ['salon', 'terrasse']) {
    const game = start(3, 119);
    game.cat.room = room;
    game.tick(1);
    assert.ok(Math.abs(game.cat.stats.calm - ((room === 'salon' ? 78 : 70) - 1 / 30)) < 1e-6);
    suggest(game)[0].run();
    finish(game);
    assert.equal(game.cat.room, 'salon');
    assert.equal(game.state.album['au-sec'].name, 'Miso');
  }
});

test('Encore un matin rejoue la scène sans remplacer la première signature', () => {
  const game = start();
  game.tick(20);
  game.rendezvous()[0].run();
  finish(game);
  advanceWithSun(game, 42 * 60);
  game.anotherMorning();
  game.swap();
  game.tick(20);
  assert.equal(game.rendezvous().length, 2);
  game.rendezvous()[0].run();
  finish(game);
  assert.equal(game.rendezvous().length, 0);
  assert.equal(game.state.album.filature.week, 1);
  assert.equal(game.state.album.filature.name, 'Miso');
});

test('J4 : rester sur le banc partagé suffit, sortir après 3:00 donne seulement la bulle', () => {
  const events = [];
  const game = start(4, 119, events);
  for (const c of game.state.cats) Object.assign(c, { room: 'terrasse', stand: 'bench', idle: -80 });
  game.tick(1);
  assert.equal(game.state.album.courage, undefined);
  const [stay] = game.rendezvous();
  assert.equal(stay.verb, 'Rester à l’abri');
  stay.run();
  finish(game);
  assert.equal(game.state.album.courage?.name, 'Miso');
  game.tick(61);
  game.walk(game.cat, 510, 610);
  finish(game);
  assert.ok(events.some(([type, value]) => type === 'bubble' && t(value) === 'J’ai vérifié. Le couloir est toujours là.'));
  assert.deepEqual(Object.keys(game.state.album), ['courage']);
});

test('J6 : un guet choisi de jour, même juste avant la nuit, ne suffit pas pour Vigie', () => {
  const events = [];
  const game = start(6, 239, events);
  const [wait] = game.rendezvous();
  assert.equal(wait.verb, 'Guetter');
  wait.run();
  finish(game);
  assert.ok(events.some(([type, text]) => type === 'bubble' && t(text) === 'Il est en retard'));
  assert.deepEqual(Object.keys(game.state.album), []);
  game.rendezvous()[0].run();
  finish(game);
  assert.equal(game.state.album.vigie.name, 'Miso');
});

test('la sonnette, les roucoulements et le grondement sont sous-titrés une seule fois', () => {
  for (const [day, sound, text] of [[4, 'bell', 'On a sonné'], [5, 'coo', 'roucou'], [6, 'thunder', 'grondement']]) {
    const events = [];
    let game = start(day, (day === 6 ? 240 : 120) - 1, events);
    game.tick(1);
    game = reload(game, events);
    game.tick(4);
    assert.equal(events.filter(([type, id]) => type === 'sound' && id === sound).length, 1);
    assert.equal(events.filter(([type, key]) => type === 'notice' && t(key).includes(text)).length, 1);
  }
});

test('à découvert, un choc retire aussi douze points à Plume invitée au repos', () => {
  const game = start(4, 119);
  game.other.stats.calm = 20;
  game.social('rest');
  game.tick(1);
  assert.ok(Math.abs(game.other.stats.calm - (8 - 1 / 30)) < 1e-6);
});

for (const [index, variant] of ['follow', 'hide'].entries()) {
  test('J1 : un geste abandonné ne choisit pas le pigeon du lendemain · ' + variant, () => {
    const game = start();
    game.tick(20);
    game.rendezvous()[index].run();
    game.cancel();
    assert.equal(reload(game).state.j1, null);
  });

  test('J2 : le choix du J1 guide le pigeon après reprise · ' + variant, () => {
    let game = start();
    game.tick(20);
    game.rendezvous()[index].run();
    finish(game);
    assert.equal(game.state.j1, variant);
    const events = [];
    game = reload(game, events);
    advanceWithSun(game, 360 + 120 - game.state.activeSeconds);
    assert.equal(game.state.feather.variant, variant);
    assert.equal(game.rendezvous()[0].id, 'pluck');
    const height = featherPosition(game).y;
    game.touchFeather();
    if (variant === 'follow') {
      game.tick(0.5);
      const higher = featherPosition(game).y;
      assert.ok(higher < height);
      game.touchFeather();
      game.tick(0.25);
      assert.ok(featherPosition(game).y < higher);
      assert.equal(game.state.feather.touches, 2);
      assert.equal(game.state.feather.nose, undefined);
      game = reload(game);
      game.touchFeather();
      assert.equal(game.state.feather.nose, game.cat.skin);
    } else {
      assert.equal(game.state.feather.touches, 1);
      assert.equal(game.state.feather.nose, game.cat.skin);
      const caption = events.find(([type, key]) => type === 'notice' && t(key) === 'Coucou\u00a0!');
      assert.ok(caption);
      setLanguage('en');
      assert.equal(t(caption[1]), 'Peekaboo!');
      setLanguage('fr');
    }
    game.rendezvous()[0].run();
    finish(game);
    assert.equal(game.state.album.piste.day, 2);
    advanceWithSun(game, 6 * 360);
    game.anotherMorning();
    assert.equal(game.state.j1, null);
    assert.equal(game.state.feather, null);
  });
}

test('J2 sans choix au J1 : un seul tirage pour la scène, conservé à la reprise', () => {
  for (const [value, expected] of [[0, 'follow'], [0.99, 'hide']]) {
    const state = newLife();
    state.weekDay = 2;
    const game = new Life(state, () => {}, () => value);
    game.tick(120);
    assert.equal(game.state.j1, null);
    assert.equal(game.state.feather.variant, expected);
    assert.equal(reload(game).state.feather.variant, expected);
  }
});

test('J2 : la plume se prend en vol ou au sol depuis chaque pièce', () => {
  for (const room of ['salon', 'terrasse']) {
    for (const delay of [0, 61]) {
      const game = start(2, 119);
      game.cat.room = room;
      game.tick(1 + delay);
      game.rendezvous()[0].run();
      finish(game);
      assert.equal(game.cat.room, room);
      assert.equal(game.state.album.piste.name, 'Miso');
    }
  }
});

test('J3 : la signature reste celle du chat qui a choisi de rentrer', () => {
  const game = start(3, 119);
  game.cat.room = 'terrasse';
  game.tick(1);
  game.rendezvous()[0].run();
  game.swap();
  game.tick(5);
  assert.equal(game.state.album['au-sec']?.name, 'Miso');
});

test('J5 : la joue laisse sur le carton une marque du chat qui a signé', () => {
  const game = start(5, 119);
  game.tick(1);
  game.rendezvous()[0].run();
  finish(game);
  assert.equal(game.state.album.signature.name, 'Miso');
  assert.equal(game.state.marks.box?.skin, 'miso');
  assert.ok(reload(game).state.marks.box.expiresAt > game.state.activeSeconds);
});

test('J6 : Miso peut réaliser ses trois envies du réveil', () => {
  const game = start(5, 240);
  game.cat.stats.water = 25;
  game.sleepUntilMorning();
  game.sunrise();
  assert.equal(game.weekDay, 6);
  assert.equal(new Set(game.dreams).size, 3);
  assert.ok(game.dreams.includes('water'));
  game.other.idle = -240;
  for (const id of game.dreams) {
    for (let i = 0; i < (id === 'track' ? 3 : 1); i++) {
      game.go(game.cat, id);
      finish(game);
    }
    assert.ok(game.cat.done.includes(id), id);
  }
  assert.equal(game.state.album.wishes?.name, 'Miso');
});

test('J6 : Guetter disparaît dès la bulle, même après reprise, puis le voisin revient', () => {
  let game = start(6);
  assert.equal(suggest(game)[0].verb, 'Guetter');
  suggest(game)[0].run();
  assert.equal(game.rendezvous().length, 0);
  game = reload(game);
  game.tick(239);
  assert.equal(game.rendezvous().length, 0);
  game.tick(1);
  assert.equal(suggest(game)[0].verb, 'Accueillir le voisin');
  suggest(game)[0].run();
  finish(game);
  assert.equal(game.state.album.vigie?.name, 'Miso');
  assert.ok(suggest(game).some((a) => a.id === 'bedtime'));
});

test('J6 : Vigie précède même le bond et réserve les 45 premières secondes de nuit', () => {
  let game = start(6, 239);
  game.tick(1);
  const sleep = () => suggest(game).some((a) => a.id === 'bedtime');
  assert.equal(sleep(), false);
  game.sleepUntilMorning();
  assert.equal(game.weekDay, 6);
  game.tick(44.99);
  game = reload(game);
  assert.equal(sleep(), false);
  game.hunt = { id: 'mouse', elapsed: 0 };
  game.tick(0.01);
  assert.deepEqual(Array.from(suggest(game), (a) => a.id), ['bird', 'pounce', 'bedtime']);
  assert.equal(suggest(game)[0].verb, 'Accueillir le voisin');
});

test('J1 : la barre propose Boire vers 3:00 et permet les quatre nouvelles pages', () => {
  const game = new Life(newLife(), () => {});
  function choose(id) {
    const action = suggest(game).find((a) => a.id === id);
    assert.ok(action, id);
    action.run();
    finish(game);
  }
  choose('rest');
  choose('chase');
  game.swap();
  choose('chase');
  game.swap();
  game.tick(20 - game.time);
  choose('shadow');
  game.tick(179 - game.time);
  assert.ok(!suggest(game).some((a) => a.verb === 'Boire'));
  game.tick(2);
  assert.equal(suggest(game)[0].verb, 'Boire');
  choose('water');
  game.tick(240 - game.time);
  assert.deepEqual(pages.filter((id) => game.state.album[id]), ['filature', 'gorgee', 'relais', 'politesse']);
  assert.equal(game.state.album.gorgee.name, 'Miso');
});

test('J4 : le couloir ne fait parler le chat qu’une fois et seulement après 3:00', () => {
  const events = [];
  let game = start(4, 165, events);
  function leave() {
    Object.assign(game.cat, { stand: 'den', x: 171, y: 521 });
    game.walk(game.cat, 510, 610);
    finish(game);
    return events.filter(([type, text]) => type === 'bubble' && t(text).includes('couloir')).length;
  }
  assert.equal(leave(), 0);
  game.tick(15 - game.time);
  assert.equal(leave(), 1);
  game = reload(game, events);
  assert.equal(leave(), 1);
  game.state.week++;
  assert.equal(leave(), 2);
});

for (const [file, scene, verb] of [
  ['j3-0320', 'rain', 'Se sécher'],
  ['j6-nuit', 'thunder', 'Accueillir le voisin'],
]) {
  test('reprise d’une v2 sans voisin sans choc ni son rétroactif · ' + file, () => {
    const raw = readFileSync(require.resolve('./fixtures/v2-' + file + '.json'), 'utf8');
    const events = [];
    const game = new Life(JSON.parse(raw), (...args) => events.push(args));
    const calm = game.cat.stats.calm;
    game.tick(0.1);
    assert.ok(Math.abs(game.cat.stats.calm - (calm - 0.1 / 30)) < 1e-6);
    assert.ok(!events.some(([type]) => type === 'sound' || type === 'notice'));
    assert.equal(game.applied(scene), true);
    assert.deepEqual(Object.keys(game.state.album), []);
    assert.equal(game.rendezvous()[0].verb, verb);
    assert.ok(!game.dreams.includes('bird'));
  });
}

test('reprise v2 du J6 : le guet déjà fait reste compté dans les envies de Miso', () => {
  const state = structuredClone(require('./fixtures/v2-j6-nuit.json'));
  state.cats[0].done = ['bird', 'water'];
  const game = new Life(state, () => {});
  assert.deepEqual(game.dreams, ['water', 'perch', 'track']);
  assert.deepEqual(game.cat.done, ['perch', 'water']);
});

test('reprise v2 avant la scène : la pluie reste à venir', () => {
  const state = structuredClone(require('./fixtures/v2-j3-0320.json'));
  state.minutes -= 81 * 3.375;
  const game = new Life(state, () => {});
  const calm = game.cat.stats.calm;
  assert.ok(!game.applied('rain'));
  game.tick(1);
  assert.ok(Math.abs(game.cat.stats.calm - (calm - 8 - 1 / 30)) < 1e-6);
});

test('un geste achevé avant la scène ne donne pas sa page, même quand la scène commence', () => {
  const game = start(4, 100);
  game.go(game.cat, 'den');
  finish(game);
  assert.equal(game.cat.stand, 'den');
  assert.ok(game.time < 20);
  game.tick(20 - game.time);
  assert.equal(game.applied('bell'), true);
  assert.equal(game.state.album.courage, undefined);
  assert.equal(game.rendezvous()[0].id, 'stay');
});

for (const [day, page, room, remaining] of [
  [3, 'au-sec', 'terrasse', 0.1],
  [5, 'signature', 'salon', 2],
  [6, 'vigie', 'salon', 0.1],
  [7, 'recensement', 'salon', 1.5],
]) {
  test('J' + day + ' : le geste interrompu à 7 h ne crée pas de page après reprise · ' + page, () => {
    let game = start(day, 239);
    game.tick(121 - remaining);
    game.cat.room = room;
    game.rendezvous()[0].run();
    advanceWithSun(game, remaining);
    if (day === 7) game.anotherMorning();
    assert.equal(game.weekDay, day % 7 + 1);
    assert.equal(game.state.album[page], undefined);
    game = reload(game);
    finish(game);
    assert.equal(game.state.album[page], undefined);
    assert.equal(game.state.appointmentDone, false);
    game.tick(240);
    assert.ok(game.rendezvous().length);
  });
}

test('les tables du monde, les récits et les choix emploient l’apostrophe typographique', () => {
  const tables = runInNewContext(source + '\n({ strings, needs, places, actions, wishes, memories, tracks, rendezvous })');
  const texts = [tables];
  for (const { jour, start: seconds, story } of rendezvous) {
    if (typeof story === 'function') texts.push(story({ skin: 'miso' }), story({ skin: 'plume' }));
    const game = start(jour, seconds - 1);
    texts.push(game.rendezvous());
    game.tick(1);
    for (const room of ['salon', 'terrasse']) {
      game.cat.room = room;
      texts.push(game.rendezvous());
    }
  }
  assert.doesNotMatch(JSON.stringify(texts), /'/);
});
