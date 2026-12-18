'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const advanceWithSun = require('./advance.js');

const source = ['i18n', 'world', 'week', 'neighbour', 'human', 'court', 'race', 'life', 'icons', 'ui',
  'wild', 'wild-stack', 'wild-rocket', 'wild-socks', 'wild-balloon', 'wild-disco', 'wild-simon', 'wild-medley', 'save']
  .map((file) => readFileSync('src/' + file + '.js', 'utf8')).join('\n');
const backup = 'velours-paris-v2-backup';
const previous = backup + '-prev';
const fixture = (file) => readFileSync('test/fixtures/' + file, 'utf8');

function load(language = 'fr') {
  const values = new Map();
  const localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const api = runInNewContext(source + '\nMath.random = () => 0.4; ({ validSave, restoreGame, saveBackup, backupWarning, newLife, wildDreams })',
    { localStorage, navigator: { language } });
  return { ...api, values, localStorage };
}

test('validSave accepte les sauvegardes v1 et v2 sans les modifier', () => {
  const { validSave, newLife } = load();
  for (const file of readdirSync('test/fixtures')) {
    const raw = fixture(file);
    const state = JSON.parse(raw);
    assert.equal(validSave(state), true, file);
    // validHuman reconstruit la boulette dans le contexte VM à partir de la sauvegarde de la farce.
    assert.deepEqual(structuredClone(state), JSON.parse(raw), file);
  }
  assert.equal(validSave({ ...newLife(), active: 1 }), true);
  assert.equal(validSave({ ...newLife(), version: 1, active: undefined }), true);
});

test('validSave exige une version connue, deux chats et un indice actif valide en v2', () => {
  const { validSave, newLife } = load();
  const state = newLife();
  for (const value of [null, undefined, {}, 1, 'v2']) assert.equal(validSave(value), false);
  for (const version of [undefined, 0, '1', '2', 3]) assert.equal(validSave({ ...state, version }), false);
  for (const active of [undefined, null, false, '1', -1, 0.5, 2]) assert.equal(validSave({ ...state, active }), false);
  for (const cats of [undefined, null, { length: 2 }, [], [state.cats[0]], [...state.cats, null], [null, null]])
    assert.equal(validSave({ ...state, cats }), false);
});

test('validSave vérifie le pelage et la pièce des deux chats avant toute migration', () => {
  const { validSave, newLife } = load();
  for (const version of [1, 2]) {
    for (const index of [0, 1]) {
      for (const field of ['skin', 'room']) {
        for (const value of [undefined, null, 0, '', 'inconnu', '<img>', ['miso'], ['salon']]) {
          const state = newLife();
          state.version = version;
          state.cats[index][field] = value;
          assert.equal(validSave(state), false, [version, index, field, value].join(' · '));
        }
      }
    }
  }
});

test('restoreGame migre la v1, reprend la v2 et conserve à l’identique les données refusées', () => {
  const { restoreGame, newLife, values } = load();
  assert.equal(restoreGame(fixture('v1-chasse.json')).state.trust, 38);
  assert.equal(restoreGame(fixture('v2-j3-0320.json')).weekDay, 3);
  assert.equal(values.size, 0);
  for (const field of ['room', 'skin']) {
    const state = newLife();
    state.cats[1][field] = '<img>';
    const raw = '  ' + JSON.stringify(state);
    assert.equal(restoreGame(raw), undefined, field);
    assert.equal(values.get(backup), raw);
  }
});

test('reprise d’une v2 sans sac de cachettes sans nouveau tirage en cours de journée', () => {
  const { restoreGame } = load();
  const raw = fixture('v2-j1-matin.json');
  const game = restoreGame(raw, () => {});
  assert.equal(game.state.version, 2);
  assert.equal(game.state.album.gorgee.skin, 'miso');
  assert.equal(game.state.mouse, 1090);
  assert.equal(game.state.mouseBag.length, 0);
  assert.equal(game.state.j1, null);
  const old = JSON.parse(raw);
  for (const [i, c] of game.state.cats.entries()) {
    assert.deepEqual([...c.dreams], old.cats[i].dreams);
    assert.deepEqual([...c.lastDreams], old.cats[i].dreams.slice(1));
  }
  advanceWithSun(game, 360);
  assert.notEqual(game.state.mouse, 1090);
});

test('les champs de variété invalides sont remplacés sans perdre la partie', () => {
  const { restoreGame, values } = load();
  for (const mouseBag of [null, 1230, {}, [360, '610'], [610, 610], [610, 900]]) {
    const state = JSON.parse(fixture('v2-j1-matin.json'));
    Object.assign(state, { mouse: '610', mouseBag, j1: 'shadow' });
    const game = restoreGame(JSON.stringify(state), () => {});
    assert.equal(game.state.mouse, 1090);
    assert.equal(game.state.mouseBag.length, 0);
    assert.equal(game.state.j1, null);
    assert.equal(game.state.album.gorgee.skin, 'miso');
    advanceWithSun(game, 360);
  }
  assert.equal(values.size, 0);
});

test('validSave écarte les historiques d’envies invalides avant le réveil suivant', () => {
  const { validSave, restoreGame, newLife } = load();
  for (const lastDreams of [{ length: 1 }, ['<img src=x onerror="alert(1)">'], ['grass', 'tree', 'box']]) {
    const state = newLife();
    state.cats[1].lastDreams = lastDreams;
    assert.ok(validSave(state));
    assert.ok(!Object.hasOwn(state.cats[1], 'lastDreams'));
    const game = restoreGame(JSON.stringify(state), () => {});
    advanceWithSun(game, 360);
    assert.equal(game.weekDay, 2);
    assert.equal(game.other.dreams.length, 3);
  }
});

test('une sauvegarde trafiquée avec applied non objet simple reste jouable au premier événement', () => {
  const { restoreGame, newLife } = load();
  for (const applied of ['x', 5, true, null, [], [1]]) {
    const state = { ...newLife(), applied, minutes: 420 + 20 * 3.375 };
    const game = restoreGame(JSON.stringify(state), () => {});
    assert.deepEqual(structuredClone(game.state.applied), {});
    game.tick(0.1);
    assert.equal(game.applied('shadow'), true);
  }
});

test('validSave refuse le sac qui contient la cachette actuelle', () => {
  const { validSave, newLife } = load();
  const state = { ...newLife(), mouse: 610, mouseBag: [360, 610] };
  assert.ok(validSave(state));
  assert.ok(!Object.hasOwn(state, 'mouseBag'));
});

test('validSave refuse les ratés à null ou sous forme de chaîne', () => {
  const { validSave, newLife } = load();
  for (const misses of [null, '', 'mouse', 1]) {
    const state = { ...newLife(), misses };
    assert.ok(validSave(state));
    assert.ok(!Object.hasOwn(state, 'misses'));
  }
});

test('seul un booléen peut reporter le déplacement de la souris', () => {
  const { restoreGame, newLife } = load();
  for (const mousePending of [true, false, 'false', 1, null]) {
    const game = restoreGame(JSON.stringify({ ...newLife(), mousePending }));
    assert.equal(game.state.mousePending, mousePending === true);
  }
});

test('une envie invalide relance le tirage du jour pour son chat sans effacer la progression', () => {
  const { restoreGame, validSave } = load();
  for (const dreams of [{ length: 3 }, ['meal'], ['nap', 'tree', 'unknown'], ['nap', 'box', 'constructor']]) {
    const state = JSON.parse(fixture('v2-j6-nuit.json'));
    state.cats[0].dreams = ['water', 'scratch', 'tree'];
    state.cats[0].done = ['water'];
    state.cats[1].progress.salon = 2;
    state.cats[1].dreams = dreams;
    assert.ok(validSave(state));
    assert.ok(!Object.hasOwn(state.cats[1], 'dreams'));
    const game = restoreGame(JSON.stringify(state));
    assert.deepEqual([...game.cat.dreams], ['water', 'scratch', 'tree']);
    assert.deepEqual([...game.cat.lastDreams], ['scratch', 'tree']);
    assert.deepEqual([...game.cat.done], ['water']);
    assert.equal(game.other.progress.salon, 2);
    assert.equal(game.other.dreams.length, 3);
    assert.ok(!game.other.dreams.includes('bird'));
    assert.ok(!game.other.dreams.some((id) => ['scratch', 'tree'].includes(id)));
  }
});

test('J2 conserve les touches et le nez mais retire un lancer hors du décor ou de la scène', () => {
  const { restoreGame, newLife } = load();
  const state = newLife();
  state.weekDay = 2;
  state.applied['w1-d2-feather'] = true;
  state.minutes += 1440 + 130 * 3.375;
  for (const [x, y, at, valid] of [
    [0, 0, 0, true], [1672, 941, 60, true],
    [-1, 200, 1], [1673, 200, 1], [800, -1, 1], [800, 942, 1], [800, 200, -1], [800, 200, 61],
  ]) {
    const toss = { room: 'salon', x, y, at };
    state.feather = { variant: 'follow', touches: 3, nose: 'miso', toss };
    const game = restoreGame(JSON.stringify(state));
    assert.equal(game.state.feather.nose, 'miso');
    assert.equal(game.state.feather.touches, 3);
    assert.deepEqual(structuredClone(game.state.feather.toss), valid ? toss : undefined);
  }
});

test('les valeurs valides du sac, du choix et des envies survivent à la reprise', () => {
  const { restoreGame, newLife } = load();
  const state = newLife();
  Object.assign(state, { mouse: 360, mouseBag: [610, 1230], j1: 'hide' });
  const game = restoreGame(JSON.stringify(state));
  assert.equal(game.state.mouse, 360);
  assert.deepEqual([...game.state.mouseBag], [610, 1230]);
  assert.equal(game.state.j1, 'hide');
  assert.deepEqual([...game.cat.lastDreams], [...state.cats[0].lastDreams]);
});

test('reprise en plein raté à 7 h : la chasse est annulée et le bonus de la veille disparaît', () => {
  const { restoreGame, newLife } = load();
  const state = newLife(() => 0);
  const game = restoreGame(JSON.stringify(state), () => {});
  game.go(game.cat, 'mouse');
  game.tick(4);
  game.state.minutes = 1440 + 420 - 0.5;
  game.hunt.elapsed = 0;
  game.pounce();
  advanceWithSun(game, 0.2);
  const raw = JSON.stringify({ ...game.state, hunt: game.hunt });
  const resumed = restoreGame(raw, () => {});
  assert.equal(resumed.state.mouse, state.mouseBag.at(-1));
  assert.equal(resumed.hunt, null);
  resumed.go(resumed.cat, 'mouse');
  resumed.tick(5);
  assert.equal(resumed.hunt.id, 'mouse');
  assert.ok(resumed.margin < 0.5);
  resumed.tick(3);
  resumed.hunt.elapsed = 0.5;
  resumed.pounce();
  resumed.tick(3);
  assert.equal(resumed.state.album.mouse?.skin, 'miso');
  assert.equal(resumed.state.mouse, state.mouseBag.at(-1));
});

test('reprise au milieu du J2, même sans les données d’animation', () => {
  const { restoreGame } = load();
  const state = JSON.parse(fixture('v2-j1-matin.json'));
  state.weekDay = 2;
  state.minutes = 1440 + 420 + 121 * 3.375;
  state.applied['w1-d2-feather'] = true;
  for (const extra of [{}, { misses: null, feather: { variant: 'follow', nose: 'miso' } }]) {
    const game = restoreGame(JSON.stringify({ ...state, ...extra }), () => {});
    assert.equal(game.rollAge('mouse'), null);
    game.touchFeather();
    assert.equal(game.state.feather.touches, 1);
    assert.equal(game.rendezvous()[0].id, 'pluck');
    assert.equal(game.state.album.gorgee.skin, 'miso');
  }
});

test('J2 : retrouver le pigeon du cache-cache conserve la plume sur le nez après reprise', () => {
  const { restoreGame, newLife } = load();
  const state = { ...newLife(), weekDay: 2, j1: 'hide' };
  const game = restoreGame(JSON.stringify(state), () => {});
  game.tick(121);
  game.touchFeather();
  const { feather } = restoreGame(JSON.stringify(game.state)).state;
  assert.equal(feather.nose, 'miso');
  assert.equal(feather.touches, 1);
  assert.equal(feather.variant, 'hide');
});

test('saveBackup conserve la bonne copie précédente, sans tourner à nouveau pour un doublon', () => {
  const { restoreGame, saveBackup, values } = load();
  const good = fixture('v2-j6-nuit.json');
  values.set(backup, good);
  values.set(previous, 'ancien');
  restoreGame('illisible');
  assert.equal(values.get(previous), good);
  assert.equal(values.get(backup), 'illisible');
  restoreGame('illisible');
  saveBackup();
  assert.equal(values.get(previous), good);
  restoreGame('autre');
  assert.equal(values.get(previous), 'illisible');
  assert.equal(values.get(backup), 'autre');
  assert.equal(values.size, 2);
});

test('backupWarning reste affiché après un échec de copie et disparaît quand saveBackup réussit', () => {
  for (const [lang, text] of [
    ['fr', 'Elle était illisible et n’a pas pu être copiée\u00a0; une nouvelle partie l’effacera.'],
    ['en', 'It couldn’t be read or copied. A new game will erase it.'],
  ]) {
    const { restoreGame, saveBackup, backupWarning, localStorage, values } = load(lang);
    const good = fixture('v2-j3-0320.json');
    values.set(backup, good);
    assert.equal(backupWarning(), '');
    const write = localStorage.setItem;
    localStorage.setItem = () => { throw new Error('quota'); };
    assert.throws(() => restoreGame('  {'), /quota/);
    assert.ok(backupWarning().includes(text));
    assert.equal(values.get(backup), good);
    localStorage.setItem = write;
    saveBackup();
    assert.equal(values.get(previous), good);
    assert.equal(values.get(backup), '  {');
    assert.equal(backupWarning(), '');
  }
});

test('le livre des rêves conserve les records valides et répare chaque entrée séparément', () => {
  const { newLife, validSave, restoreGame } = load();
  const state = newLife();
  const empty = { seen: [], best: {} };
  assert.deepEqual(structuredClone(state.wild), empty);
  delete state.wild;
  const restore = () => structuredClone(restoreGame(JSON.stringify(state), () => {}).state.wild);
  assert.deepEqual(restore(), empty);
  const best = { stack: { score: 0, stars: 1 }, rocket: { score: 9999, stars: 3 } };
  state.wild = { seen: ['rocket', 'stack'], best };
  assert.deepEqual(restore(), state.wild);
  for (const entry of [{ stars: 0, score: 0 }, { stars: 4, score: 11 }, { stars: 1.5, score: 3 },
    { stars: 1, score: -1 }, { stars: 1, score: 0.1 }, { stars: 3, score: 10000 }, null]) {
    state.wild = { seen: ['rocket', 'bad', 'rocket', 'socks'], best: { ...best, bad: best.stack, stack: entry } };
    assert.ok(validSave(state));
    assert.deepEqual(structuredClone(state.wild), { seen: ['rocket', 'socks'], best: { rocket: best.rocket } });
  }
  for (const value of [false, null, [], { seen: 'rocket', best: 0 }]) {
    state.wild = value;
    assert.deepEqual(restore(), empty);
  }
});

test('le livre conserve la dernière apparition de chaque rêve', () => {
  const { newLife, validSave } = load();
  const state = newLife();
  state.wild.seen = ['rocket', 'stack', 'socks', 'rocket', 'inconnu'];
  assert.ok(validSave(state));
  assert.deepEqual([...state.wild.seen], ['stack', 'socks', 'rocket']);
});

test('les seuils du rêve réparent les étoiles sans effacer les rêves à venir', () => {
  const { newLife, validSave, wildDreams } = load();
  delete wildDreams.disco;
  const state = newLife();
  state.wild.best = {
    stack: { score: 11, stars: 1 }, rocket: { score: 14, stars: 3 }, disco: { score: 5, stars: 2 },
  };
  assert.ok(validSave(state));
  assert.deepEqual(structuredClone(state.wild.best), {
    stack: { score: 11, stars: 3 }, rocket: { score: 14, stars: 2 }, disco: { score: 5, stars: 2 },
  });
});

test('la sauvegarde reprend les deux premiers rêves et leurs records', () => {
  const player = require('../tools/player.js')(17, () => {});
  player.reload(fixture('v2-j2-reves.json'));
  assert.deepEqual(structuredClone(player.game.state.wild), {
    seen: ['stack', 'rocket'], best: { stack: { stars: 3, score: 11 }, rocket: { stars: 2, score: 14 } },
  });
});
