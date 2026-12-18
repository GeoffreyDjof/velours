'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const advanceWithSun = require('./advance.js');

const source = ['i18n', 'world', 'week', 'neighbour', 'human', 'court', 'race', 'life', 'save'].map((name) =>
  readFileSync(require.resolve('../src/' + name + '.js'), 'utf8')
);
const { Life, newLife, restoreGame, dailyWishes, scenes, actions, gameMath, t } = runInNewContext(
  source.join('\n') + '\nMath.random = () => 0.4; ({ Life, newLife, restoreGame, dailyWishes, scenes, actions, gameMath: Math, t })',
  { navigator: { language: 'fr' } }
);

function start(state = newLife(), events = []) {
  return new Life(state, (type, value, vars) => events.push([type, type === 'notice' ? t(value, vars) : value]));
}

function reload(game, events) {
  return start(JSON.parse(JSON.stringify(game.state)), events);
}

function near(value, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(value - expected) < tolerance, `${value} au lieu de ${expected}`);
}

function finish(game) {
  for (let i = 0; i < 15 * 60; i++) {
    game.tick(1 / 60);
    if (!game.race.running && !game.partner && !game.cat.task && !game.cat.steps.length && !game.other.steps.length) return;
  }
  assert.fail('Action bloquée');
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

test('quatre minutes de jour et deux de nuit, même pendant une sieste', () => {
  const game = start();
  assert.equal(game.hour, 7);
  assert.equal(game.weekDay, 1);
  assert.equal(game.canSleep(), false);
  game.sleepUntilMorning();
  game.go(game.cat, 'nap');
  game.tick(6);
  near(game.hour, 7 + 6 * 13.5 / 240);
  game.tick(233);
  assert.equal(game.canSleep(), false);
  game.tick(1);
  assert.equal(game.hour, 20.5);
  assert.equal(game.canSleep(), true);
  game.tick(40);
  near(game.hour, 0);
  assert.equal(game.weekDay, 1);
  game.tick(79);
  assert.equal(game.canSleep(), true);
  game.tick(1);
  if (game.state.evening) game.sunrise();
  assert.equal(game.weekDay, 2);
  assert.equal(game.hour, 7);
  near(game.time, 360);
});

test('joueur attentif : sept couchers, seuils au J2 et au J4, puis encore un matin', () => {
  const events = [];
  const game = start(newLife(), events);
  const scores = [];
  for (let day = 1; day <= 7; day++) {
    assert.equal(game.weekDay, day);
    assert.equal(game.hour, 7);
    const wake = game.time;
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
    assert.equal(game.state.unlocked.wash, day >= 2);
    assert.equal(game.state.unlocked.cuddle, day >= 4);
    if (day === 2) share(game, 'wash');
    if (day === 4) share(game, 'cuddle');
    game.tick(wake + 240 - game.time);
    if (day === 6) game.tick(45);
    assert.equal(game.canSleep(), true);
    scores.push(game.state.trust);
    if (day === 7) {
      game.begin(game.cat, 'rub');
      game.finish(game.cat);
    }
    const energy = game.state.cats.map((c) => c.stats.energy);
    events.length = 0;
    game.sleepUntilMorning();
    game.sunrise();
    assert.ok(events.some(([type]) => type === 'save'));
    game.state.cats.forEach((c, i) => assert.equal(c.stats.energy, Math.min(100, energy[i] + 30)));
  }
  assert.deepEqual(scores, [35, 45, 55, 65, 75, 85, 95]);
  assert.equal(game.state.album.wash.day, 2);
  assert.equal(game.state.album.cuddle.day, 4);
  assert.equal(game.ended, true);
  assert.equal(game.canSleep(), false);
  assert.equal(game.weekDay, 7);
  game.tick(60);
  game.sleepUntilMorning();
  assert.deepEqual(events.filter(([type]) => type === 'epilogue'), [['epilogue', undefined]]);
  const next = reload(game);
  assert.equal(next.ended, true);
  next.anotherMorning();
  assert.equal(next.state.week, 2);
  assert.equal(next.weekDay, 1);
  assert.equal(next.hour, 7);
  assert.equal(next.ended, false);
  assert.equal(next.state.trust, 95);
  assert.deepEqual(next.state.album, JSON.parse(JSON.stringify(game.state.album)));
  assert.deepEqual(next.state.marks, JSON.parse(JSON.stringify(game.state.marks)));
  next.call();
  finish(next);
  share(next, 'rest');
  share(next, 'rest');
  assert.equal(next.state.trust, 100);
});

test('joueur passif : besoins bornés et épilogue unique avec un carnet vide à 42 minutes', () => {
  const events = [];
  const game = start(newLife(), events);
  for (let i = 0; i < 7 * 360 * 60; i++) {
    assert.equal(game.ended, false);
    game.tick(1 / 60);
    if (game.state.evening) game.sunrise();
    for (const c of game.state.cats)
      for (const n of Object.values(c.stats)) assert.ok(n >= 0 && n <= 100);
  }
  assert.equal(game.ended, true);
  assert.equal(game.state.trust, 25);
  assert.equal(Object.keys(game.state.album).length, 0);
  assert.equal(events.filter(([type]) => type === 'epilogue').length, 1);
  const end = JSON.stringify(game.state);
  game.tick(30);
  assert.equal(JSON.stringify(game.state), end);
});

test('échanger les rôles, recharger et répéter un geste ne doublent ni les gains ni les pages', () => {
  let game = start();
  game.call();
  finish(game);
  share(game, 'chase');
  assert.equal(game.state.trust, 30);
  game.swap();
  const events = [];
  game = reload(game, events);
  share(game, 'chase');
  assert.equal(game.state.album.chase.name, 'Miso');
  assert.equal(game.state.trust, 30);
  share(game, 'rest');
  game.swap();
  share(game, 'rest');
  share(game, 'greet');
  assert.equal(game.state.trust, 35);
  assert.deepEqual(events.filter(([type]) => type === 'memory'), [['memory', 'relais'], ['memory', 'politesse']]);
});

for (const [room, seats] of [['salon', ['sofa', 'perch']], ['terrasse', ['bench', 'bird']]]) {
  test('repos à distance sans seuil, sur deux places distinctes dans la pièce ' + room, () => {
    const game = start();
    game.cat.room = game.other.room = room;
    game.other.stand = null;
    game.cat.stats.calm = 35;
    game.other.stats.calm = 66;
    share(game, 'rest');
    assert.deepEqual([game.cat.stand, game.other.stand], seats);
    near(game.cat.stats.calm, 45 - game.time / 30);
    near(game.other.stats.calm, 70);
    assert.equal(game.state.trust, 30);
    game.cat.stats.calm = 83;
    const before = game.time;
    share(game, 'rest');
    near(game.cat.stats.calm, 83 - (game.time - before) / 30);
    assert.equal(game.state.trust, 30);
  });
}

test('les deux chats peuvent décliner chaque contact sans perte, même après déblocage', () => {
  const events = [];
  const state = newLife();
  state.trust = 60;
  const game = start(state, events);
  game.call();
  finish(game);
  game.state.trust = 39;
  for (const [c, text] of [
    [game.other, 'Un peu plus loin, je t’entends très bien.'],
    [game.cat, 'Pas maintenant. Ça bouge sous le canapé.'],
  ]) {
    c.stats.calm = 39;
    for (const id of ['greet', 'chase', 'wash', 'cuddle']) {
      events.length = 0;
      game.social(id);
      assert.equal(game.partner, null);
      assert.ok(events.some(([type, value]) => type === 'notice' && value === text));
      assert.equal(game.state.trust, 39);
    }
    c.stats.calm = 50;
  }
  share(game, 'wash');
  share(game, 'cuddle');
  assert.equal(game.state.trust, 44);
});

// Les chats restent libres au même endroit pendant la fenêtre voulue.
function evening(game, seconds = 30) {
  game.state.minutes = (game.weekDay - 1) * 1440 + 18 * 60;
  for (const c of game.state.cats) {
    game.clear(c);
    c.idle = -60;
  }
  game.tick(seconds);
  game.state.minutes = (game.weekDay - 1) * 1440 + 20.5 * 60;
  if (game.weekDay === 6) game.tick(45);
  game.sleepUntilMorning();
  game.sunrise();
}

test('érosion au deuxième soir propice, interrompue par un partage, un refus ou un soir trop court', () => {
  const state = newLife();
  state.trust = 50;
  let game = start(state);
  evening(game);
  assert.equal(game.state.trust, 50);
  game = reload(game);
  evening(game);
  assert.equal(game.state.trust, 48);
  share(game, 'chase');
  evening(game);
  evening(game);
  assert.equal(game.state.trust, 53);
  game.other.stats.calm = 37;
  // Depuis J4, la course accepte un spectateur. Le salut reste un contact.
  game.social('greet');
  assert.equal(game.state.missedEvenings, 0);
  assert.equal(game.state.shared, false);
  evening(game);
  assert.equal(game.state.missedEvenings, 1);
  assert.equal(game.state.trust, 53);
  evening(game);
  assert.equal(game.state.trust, 51);
  evening(game, 29.99);
  assert.equal(game.state.trust, 51);
});

test('le registre de J3 survit au rechargement à 2 min 30 et distingue les jours', () => {
  let game = start();
  advanceWithSun(game, 2 * 360 + 120);
  assert.equal(game.weekDay, 3);
  const rain = () => game.applyOnce('rain', () => game.change(game.cat, 'calm', -8));
  assert.equal(game.state.applied['w1-d3-rain'], true);
  assert.equal(rain(), false);
  game.tick(30);
  game = reload(game);
  const saved = game.cat.stats.calm;
  rain();
  assert.equal(game.cat.stats.calm, saved);
  advanceWithSun(game, 210);
  assert.equal(rain(), true);
  assert.equal(game.state.applied['w1-d4-rain'], true);
});

// Sauvegardes produites avec le calendrier de la première version.
for (const [file, trust] of [['j3-0030', 25], ['j10', 45], ['chasse', 38]]) {
  test('migration v1 au premier matin : ' + file, () => {
    const raw = readFileSync(require.resolve('./fixtures/v1-' + file + '.json'), 'utf8');
    const old = JSON.parse(raw);
    const game = start(JSON.parse(raw));
    assert.deepEqual([game.state.week, game.weekDay, game.hour], [1, 1, 7]);
    assert.equal(game.state.trust, trust);
    assert.equal(game.state.unlocked.wash, trust >= 45);
    assert.equal(game.state.unlocked.cuddle, false);
    assert.equal(game.state.bond, undefined);
    assert.deepEqual(game.state.album, old.album);
    assert.deepEqual(Object.keys(game.state.marks), Object.keys(old.marks));
    assert.equal(game.state.marks.scratch.skin, 'miso');
    assert.equal(game.hunt, null);
    assert.equal(game.scent, false);
    assert.equal(game.partner, null);
    assert.deepEqual(game.dreams, newLife().cats[0].dreams);
    assert.ok(game.state.cats.every((c) => !c.done.length && !c.steps.length));
    game.tick(1);
    assert.ok(game.state.marks.scratch);
    game.tick(180);
    assert.equal(game.state.marks.scratch, undefined);
  });
}

test('la migration v1 conserve le compteur d’accueil sans le créer sur une ancienne partie', () => {
  const old = require('./fixtures/v1-chasse.json');
  assert.equal(start(structuredClone(old)).state.welcome, undefined);
  for (const welcome of [1, 3]) {
    const game = start({ ...structuredClone(old), welcome });
    assert.equal(reload(game).state.welcome, welcome);
  }
});

test('v2 sans unlocked à 50 de confiance : seule la toilette est acquise', () => {
  const state = newLife();
  state.trust = 50;
  delete state.unlocked;
  const game = start(state);
  assert.deepEqual({ ...game.state.unlocked }, { wash: true, cuddle: false });
});

test('v2 sans applied : le premier partage reste unique après rechargement', () => {
  const state = newLife();
  delete state.applied;
  const game = start(state);
  share(game, 'rest');
  const next = reload(game);
  share(next, 'rest');
  assert.equal(next.state.trust, 30);
});

test('v2 partielle : les valeurs présentes restent acquises, les champs absents retrouvent leurs défauts', () => {
  const state = newLife();
  state.unlocked = { cuddle: true };
  state.applied['w1-d1-play'] = true;
  for (const key of ['week', 'weekDay', 'ended', 'availableSeconds', 'missedEvenings', 'shared', 'marks', 'album'])
    delete state[key];
  delete state.cats[0].dreams;
  delete state.cats[1].stats.play;
  const game = start(state);
  const defaults = newLife();
  for (const key of Object.keys(defaults)) {
    if (!['cats', 'unlocked', 'applied'].includes(key)) assert.deepEqual(game.state[key], defaults[key], key);
  }
  assert.equal(game.state.unlocked.cuddle, true);
  assert.equal(game.state.unlocked.wash, false);
  assert.equal(game.state.applied['w1-d1-play'], true);
  assert.deepEqual(game.dreams, defaults.cats[0].dreams);
  assert.equal(game.other.stats.play, defaults.cats[1].stats.play);
  game.tick(1);
});

test('les mêmes baisses par minute le matin, au crépuscule et la nuit, sans bruit de volet', () => {
  for (const hour of [7, 18, 22]) {
    const events = [];
    const game = start(newLife(), events);
    game.cat.idle = -90;
    game.state.minutes = hour * 60;
    const before = { ...game.cat.stats };
    game.tick(60);
    for (const [key, loss] of Object.entries({ food: 3, water: 4, energy: 3, play: 4, calm: 2 }))
      near(game.cat.stats[key], before[key] - loss);
    assert.ok(!events.some(([, text]) => text?.includes('volet')));
  }
  const game = start();
  game.cat.idle = -90;
  game.cat.pose = 'sprint';
  game.tick(60);
  near(game.cat.stats.energy, 80);
});

test('un soin choisi rend 30, avec des effets secondaires limités et une sauvegarde après le soin', () => {
  for (const [need, ids] of Object.entries({
    food: ['meal'], water: ['water'], energy: ['nap', 'sofa', 'bench', 'cuddle'],
    play: ['mouse', 'butterfly', 'fountain', 'chase'], calm: ['groom', 'wash'],
  })) {
    for (const id of ids) {
      const gain = actions[id][2];
      assert.equal(gain[need], 30, id);
      for (const key in gain) if (key !== need) assert.ok(Math.abs(gain[key]) <= 10, id);
    }
  }
  const state = newLife();
  const saves = [];
  const game = new Life(state, (type) => {
    if (type === 'save') saves.push(JSON.parse(JSON.stringify(state)));
  });
  game.cat.stats.calm = 59;
  game.go(game.cat, 'groom');
  finish(game);
  assert.equal(saves.length, 1);
  near(saves[0].cats[0].stats.calm, 89 - game.time / 30);
  assert.equal(saves[0].cats[0].task, null);
});

test('à 30 aucun signal, sous 30 le besoin le plus bas prime, à 15 pas encore de secours', () => {
  const game = start();
  Object.assign(game.cat.stats, { food: 30, calm: 30 });
  assert.equal(game.mood(game.cat), 'Curieux');
  Object.assign(game.cat.stats, { food: 22, calm: 15 });
  assert.equal(game.mood(game.cat), 'Sur le qui-vive');
  game.cat.idle = 19;
  game.decide(game.cat);
  assert.equal(game.cat.task, null);
  assert.equal(game.cat.steps.length, 0);
});

test('secours actif ou passif pour les cinq besoins : 30 pile, sans envie ni page', () => {
  for (const key of ['food', 'water', 'energy', 'play', 'calm']) {
    for (const index of [0, 1]) {
      const game = start();
      const c = game.state.cats[index];
      game.clear(c);
      c.stats[key] = 14;
      game.decide(c);
      assert.ok(c.steps.length || c.task?.auto);
      for (let i = 0; i < 900 && (c.task || c.steps.length); i++) game.tick(1 / 60);
      assert.equal(c.stats[key], 30, key);
      assert.equal(c.done.length, 0);
      assert.equal(Object.keys(game.state.album).length, 0);
    }
  }
});

test('refuges et marques apaisent sans abaisser ni dépasser le plafond de 70', () => {
  for (const id of ['den', 'box', 'bench']) {
    for (const calm of [48, 69, 86]) {
      const game = start();
      game.cat.stats.calm = calm;
      game.begin(game.cat, id);
      finish(game);
      near(game.cat.stats.calm, calm === 69 ? 70 : calm + (calm < 70 ? 10 : 0) - game.time / 30);
    }
  }
  const game = start();
  game.begin(game.cat, 'rub');
  game.finish(game.cat);
  Object.assign(game.cat, { x: 305, y: 524, idle: -80 });
  game.cat.stats.calm = 69;
  game.tick(1);
  near(game.cat.stats.calm, 69 - 2 / 60 + 0.18);
  game.tick(10);
  near(game.cat.stats.calm, 70);
  game.cat.stats.calm = 87;
  game.tick(1);
  near(game.cat.stats.calm, 87 - 2 / 60);
});

test('huit réveils, deux sacs complets sans répétition à la jonction, même après reprise', () => {
  for (const rng of [() => 0, () => 0.999, () => 0.4]) {
    let game = new Life(newLife(rng), () => {}, rng);
    const seen = [];
    for (let i = 0; i < 8; i++) {
      if (i === 2) game = new Life(structuredClone(game.state), () => {}, rng);
      assert.notEqual(game.state.mouse, seen.at(-1));
      seen.push(game.state.mouse);
      assert.equal(game.state.mouseBag.length, 3 - i % 4);
      game.state.minutes += 1080; // 1 h du matin, après l’orage du J6.
      game.sleepUntilMorning();
      game.sunrise();
      if (game.ended) game.anotherMorning();
    }
    for (const start of [0, 4])
      assert.deepEqual(seen.slice(start, start + 4).sort((a, b) => a - b), [360, 610, 1090, 1230]);
  }
});

test('la graine détermine l’ordre des cachettes sur deux sacs', () => {
  function draws(seed) {
    const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const game = new Life(newLife(rng), () => {}, rng);
    const order = [game.state.mouse];
    for (let i = 1; i < 8; i++) {
      game.wake();
      order.push(game.state.mouse);
    }
    return order;
  }
  assert.deepEqual(draws(7), draws(7));
  assert.notDeepEqual(draws(7), draws(73));
});

test('aucune zone de souris ne recouvre un autre lieu du salon, sortie comprise', () => {
  const { hit: [x, y, w, h], dest } = scenes.salon.mouse;
  assert.equal(dest[1], 672);
  for (const position of [360, 610, 1090, 1230]) {
    const left = x + position - dest[0];
    for (const [id, { hit: [a, b, width, height] }] of Object.entries(scenes.salon)) {
      if (id === 'mouse') continue;
      assert.ok(left + w <= a || a + width <= left || y + h <= b || b + height <= y, position + ' · ' + id);
    }
  }
});

test('un tirage identique à la veille au remplissage est échangé avec une autre cachette', () => {
  const state = newLife();
  state.mouse = 360;
  state.mouseBag = [];
  const game = new Life(state, () => {}, () => 0);
  game.wake();
  assert.notEqual(game.state.mouse, 360);
  assert.ok(game.state.mouseBag.includes(360));
});

test('deux semaines de tirages distincts par chat, pièce et jour, même avec un hasard constant', () => {
  const salon = ['box', 'scratch', 'sofa', 'perch', 'track'];
  const terrasse = ['grass', 'tree', 'bench', 'butterfly', 'bird'];
  const seen = new Set();
  for (const value of [0, 0.3, 0.5, 0.7, 0.999]) {
    const state = newLife(() => value);
    for (let day = 1; day <= 14; day++) {
      state.weekDay = (day - 1) % 7 + 1;
      const yesterday = state.cats.map((c) => c.dreams.slice(1));
      dailyWishes(state, () => value);
      const today = new Set();
      for (const [i, c] of state.cats.entries()) {
        assert.equal(c.dreams[0], i ? 'nap' : 'mouse');
        assert.ok(salon.includes(c.dreams[1]));
        assert.ok(terrasse.includes(c.dreams[2]));
        for (const id of c.dreams.slice(1)) {
          assert.ok(!yesterday[i].includes(id) && !today.has(id), day + ' · ' + c.skin + ' · ' + id);
          if (state.weekDay === 6) assert.notEqual(id, 'bird');
          today.add(id);
          seen.add(id);
        }
      }
    }
  }
  assert.deepEqual(seen, new Set([...salon, ...terrasse]));
});

test('reprise v2 sans envies au J6 : aucun des deux chats ne tire l’oiseau', () => {
  const state = structuredClone(require('./fixtures/v2-j6-nuit.json'));
  for (const c of state.cats) delete c.dreams;
  // Au J1 ce tirage donne le papillon à Miso puis l’oiseau à Plume.
  const game = new Life(state, () => {}, () => 0.79);
  for (const c of game.state.cats) {
    assert.equal(c.dreams.length, 3);
    assert.ok(!c.dreams.includes('bird'), c.name);
  }
});

test('reprise v2 : Plume doit accomplir les trois envies réparées avant de recevoir le bonus', () => {
  const state = newLife(() => 0);
  const [miso, plume] = state.cats;
  miso.done.push('box');
  plume.dreams = ['inconnue', 'scratch', 'tree'];
  plume.done = ['scratch', 'tree'];
  plume.progress.salon = 2;

  const completed = [];
  const game = restoreGame(JSON.stringify(state), (type, name) => {
    if (type === 'complete') completed.push(name);
  });
  assert.deepEqual(game.cat.dreams, miso.dreams);
  assert.deepEqual(game.cat.done, miso.done);
  game.swap();
  assert.deepEqual(game.cat.progress, plume.progress);
  assert.deepEqual([...game.cat.done], []);
  assert.equal(game.dreams.length, 3);
  for (const [i, id] of game.dreams.entries()) {
    game.begin(game.cat, id);
    game.finish(game.cat);
    assert.deepEqual(completed, i < 2 ? [] : ['Plume']);
  }
});

test('les trois envies du réveil visent le besoin le plus bas de chacun et restent stables', () => {
  let game = start();
  game.state.minutes = 1230;
  game.cat.stats.water = 12;
  game.other.stats.food = 17;
  game.sleepUntilMorning();
  game.sunrise();
  for (const [c, need, id] of [[game.cat, 'water', 'water'], [game.other, 'food', 'meal']]) {
    if (game.cat !== c) game.swap();
    assert.equal(new Set(game.dreams).size, 3);
    assert.ok(game.dreams.includes(id));
    c.stats[need] = 100;
    assert.ok(game.dreams.includes(id));
  }
  game = reload(game);
  assert.ok(game.dreams.includes('meal'));
  game.swap();
  assert.ok(game.dreams.includes('water'));
});

test('à 30 Hz, minuit affiche 00 h 00 et reste sur le même jour de la semaine', () => {
  const game = start();
  for (let frame = 0; frame < 280 * 30; frame++) game.tick(1 / 30);
  assert.equal(game.hour, 0);
  assert.equal(game.weekDay, 1);
});

test('un secours conserve sa cible si un autre besoin devient plus bas en chemin', () => {
  const game = start();
  Object.assign(game.cat.stats, { food: 14, water: 14.01 });
  game.decide(game.cat);
  assert.equal(game.cat.steps.at(-1).id, 'meal');
  finish(game);
  assert.equal(game.cat.stats.food, 30);
  assert.ok(game.cat.stats.water < 14);
});

test('un partage est enregistré quand les deux chats ont fini, en une seule sauvegarde', () => {
  const state = newLife();
  const saves = [];
  const game = new Life(state, (type) => {
    if (type === 'save') saves.push(JSON.parse(JSON.stringify(state)));
  });
  share(game, 'rest');
  assert.equal(saves.length, 1);
  assert.equal(saves[0].trust, 30);
  assert.equal(saves[0].applied['w1-d1-rest'], true);
  assert.ok(saves[0].cats.every((c) => c.task === null));
});

test('un soir additionne les périodes libres après 18 h, même entre minuit et le coucher', () => {
  let game = start();
  game.clear(game.other);
  for (const c of game.state.cats) c.idle = -240;
  game.state.minutes = 18 * 60 - 3.375;
  game.tick(11);
  near(game.state.availableSeconds, 10);
  game.other.room = 'terrasse';
  game.tick(60);
  game = reload(game);
  game.other.room = 'salon';
  game.go(game.cat, 'groom');
  game.tick(3.8);
  near(game.state.availableSeconds, 10);
  game.cat.idle = -100;
  game.tick(20);
  game.sleepUntilMorning();
  game.sunrise();
  assert.equal(game.state.missedEvenings, 1);
});

test('le passage sur la terrasse sauvegarde la nouvelle pièce une fois le trajet terminé', () => {
  const events = [];
  const game = start(newLife(), events);
  game.go(game.cat, 'out');
  finish(game);
  assert.equal(game.cat.room, 'terrasse');
  assert.equal(events.filter(([type]) => type === 'save').length, 1);
});

test('recharger en plein jeu partagé permet de le terminer exactement une fois', () => {
  let game = start();
  game.social('chase');
  game.tick(1);
  game = reload(game);
  finish(game);
  assert.equal(game.state.trust, 30);
  assert.equal(game.state.album.chase.name, 'Miso');
  game = reload(game);
  share(game, 'chase');
  assert.equal(game.state.trust, 30);
});

test('le déblocage vaut dès le seuil et survit à deux soirs sans partage', () => {
  const game = start();
  game.state.trust = 60;
  game.social('cuddle');
  assert.equal(game.partner, 'cuddle');
  game.cancel();
  evening(game);
  evening(game);
  assert.equal(game.state.trust, 58);
  assert.equal(game.state.unlocked.cuddle, true);
  share(game, 'cuddle');
  assert.equal(game.state.trust, 63);
});

test('chaque souvenir conserve la semaine et le jour de sa première inscription', () => {
  const game = start();
  game.remember('mouse', game.cat);
  advanceWithSun(game, 7 * 360);
  game.anotherMorning();
  advanceWithSun(game, 2 * 360);
  game.remember('box', game.cat);
  game.remember('mouse', game.cat);
  const { album } = reload(game).state;
  assert.deepEqual(album.mouse, { name: 'Miso', skin: 'miso', week: 1, day: 1 });
  assert.deepEqual(album.box, { name: 'Miso', skin: 'miso', week: 2, day: 3 });
});

for (const [id, page] of [
  ['bird', 'night'], ['water', 'gorgee'], ['rest', 'politesse'], ['box', 'box'],
  ['perch', 'high'], ['scratch', 'sign'],
]) {
  test('seul le souvenir achevé avant 7 h subsiste après reprise · ' + page, () => {
    let game = start();
    game.state.minutes = 1440 + 419;
    if (id === 'scratch') game.state.marks.tree = { skin: game.cat.skin, expiresAt: 300 };
    game.begin(game.cat, id);
    const completed = reload(game);
    completed.finish(completed.cat);
    advanceWithSun(completed, 0.3);
    assert.equal(reload(completed).state.album[page].day, 1);
    advanceWithSun(game, 0.3);
    assert.equal(game.weekDay, 2);
    game = reload(game);
    finish(game);
    assert.equal(game.state.album[page], undefined);
  });
}

test('la fin du secours préserve le bonus des trois envies reçu entre-temps', () => {
  const game = start();
  game.clear(game.other);
  game.other.stats.calm = 14;
  game.decide(game.other);
  assert.equal(game.other.task.rescue, 'calm');
  game.cat.done = game.dreams.slice(0, 2);
  game.begin(game.cat, game.dreams[2]);
  game.finish(game.cat);
  assert.equal(game.other.stats.calm, 42);
  game.tick(4);
  assert.equal(game.other.task, null);
  near(game.other.stats.calm, 42 - 4 / 30);
});

test('une marque garde sa durée active au coucher et après rechargement', () => {
  for (const sleep of [true, false]) {
    let game = start();
    game.state.minutes = 20.5 * 60;
    game.begin(game.cat, 'scratch');
    game.finish(game.cat);
    game.tick(10);
    if (sleep) {
      game.sleepUntilMorning();
      game.sunrise();
    }
    game = reload(game);
    // Sans saut de nuit, les 565 minutes de cette marque s’écoulent à 5,25 min/s.
    game.tick(565 / 5.25 - 10 - 0.1);
    assert.ok(game.state.marks.scratch);
    game.tick(0.2);
    assert.equal(game.state.marks.scratch, undefined);
  }
});

test('le coût du jeu partagé s’arrête à 15 uniquement pour le chat invité', () => {
  const game = start();
  game.cat.stats.energy = game.other.stats.energy = 18;
  share(game, 'chase');
  near(game.other.stats.energy, 15);
  assert.ok(game.cat.stats.energy < 11);
  assert.ok(game.other.stats.play > 95);
});

for (const action of ['social', 'call']) {
  for (const [role, name] of [['cat', 'Miso'], ['other', 'Plume']]) {
    test(action + ' respecte le secours en cours de ' + name, () => {
      const events = [];
      const game = start(newLife(), events);
      const c = game[role];
      game.clear(c);
      c.stats.energy = 14;
      game.decide(c);
      assert.equal(c.task.rescue, 'energy');
      game.state.missedEvenings = 1;
      events.length = 0;
      if (action === 'call') game.call();
      else game.social('rest');
      assert.equal(c.task?.rescue, 'energy');
      assert.equal(game.partner, null);
      assert.ok(events.some(([type, text]) => type === 'notice' && text.includes(c.name)));
      assert.equal(game.state.missedEvenings, 0);
      assert.equal(game.state.shared, false);
      assert.equal(game.state.trust, 25);
      game.tick(6);
      assert.equal(c.stats.energy, 30);
    });
  }
}

for (const active of [0, 1]) {
  test('trois jours passifs avec ' + (active ? 'Miso' : 'Plume') + ' en autonomie', (t) => {
    // Rejouer les mêmes choix autonomes à chaque exécution.
    let seed = 1;
    t.mock.method(gameMath, 'random', () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    });
    const game = start();
    if (active) game.swap();
    const frames = 3 * 360 * 10;
    let idle = 0;
    for (let frame = 0; frame < frames; frame++) {
      game.tick(0.1);
      if (game.state.evening) game.sunrise();
      if (!game.other.task && !game.other.steps.length) idle++;
    }
    const percent = 100 * idle / frames;
    assert.ok(percent < 60, game.other.name + ' sans activité pendant ' + percent.toFixed(1) + ' %');
    assert.equal(Object.keys(game.state.album).length, 0);
  });
}

test('la confiance ne dépasse jamais 100, même avec deux gains depuis 99', () => {
  const game = start();
  game.state.trust = 99;
  share(game, 'chase');
  assert.equal(game.state.trust, 100);
  share(game, 'rest');
  assert.equal(game.state.trust, 100);
});

test('une invitation et un appel laissent le chat assoiffé rejoindre sa gamelle', () => {
  const game = start();
  game.clear(game.other);
  game.other.stats.water = 14;
  game.decide(game.other);
  assert.equal(game.other.steps.at(-1)?.id, 'water');
  game.social('chase');
  game.call();
  assert.equal(game.other.steps.at(-1)?.id, 'water');
  game.tick(6);
  assert.ok(game.other.stats.water > 29);
});

test('entre 15 et 30, seul le chat autonome agit et son activité ne rend aucun point', () => {
  const game = start();
  for (const c of game.state.cats) {
    game.clear(c);
    c.stats.energy = 20;
    c.idle = 40;
    game.decide(c);
  }
  assert.equal(game.cat.task, null);
  assert.equal(game.cat.steps.length, 0);
  assert.ok(game.other.task || game.other.steps.length);
  game.tick(15);
  assert.ok(game.other.stats.energy <= 20);
  assert.equal(game.other.done.length, 0);
});

test('le coût de la tâche du compagnon ne prélève que la part disponible', () => {
  const game = start();
  game.clear(game.other);
  game.begin(game.other, 'chase');
  game.other.task.companion = true;
  game.other.stats.energy = 17;
  game.progressTask(game.other, 1);
  assert.equal(game.other.stats.energy, 15);
  game.other.stats.energy = 14;
  game.progressTask(game.other, 1);
  assert.equal(game.other.stats.energy, 14);
});

test('la durée restante d’une ancienne marque v2 tient compte du crépuscule', () => {
  const state = newLife();
  state.minutes = 20.5 * 60;
  state.marks.scratch = { skin: 'miso', at: state.minutes - 460 };
  const game = start(state);
  game.sleepUntilMorning();
  game.sunrise();
  game.tick(19.9);
  assert.ok(game.state.marks.scratch);
  game.tick(0.2);
  assert.equal(game.state.marks.scratch, undefined);
});
