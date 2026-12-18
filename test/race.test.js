'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const source = ['i18n', 'world', 'week', 'neighbour', 'human', 'court', 'race', 'life', 'ui',
  'wild', 'wild-stack', 'wild-rocket', 'wild-socks', 'wild-balloon', 'wild-disco', 'wild-simon', 'wild-medley', 'save']
  .map((file) => readFileSync('src/' + file + '.js', 'utf8')).join('\n');
const api = runInNewContext(source + `
  Math.random = () => 0.4;
  ({ Life, newLife, validSave, restoreGame, runToCourt, floorPoint, suggest, setLanguage, memoryTitle,
     story: g => raceStory(g) })`, { navigator: { language: 'fr' } });

function start(day = 4, events = []) {
  const state = api.newLife();
  state.weekDay = day;
  state.minutes += 1440 * (day - 1);
  const g = new api.Life(state, (...args) => events.push(args));
  g.clear(g.other);
  Object.assign(g.other, { x: 990, y: 655, stand: null });
  return g;
}

function choose(g, a = 'scratch', b = 'sofa') {
  g.race.pick(a);
  g.race.pick(b);
}

function finish(g) {
  assert.ok(g.race.running);
  for (let i = 0; i < 140 && g.race.running; i++) g.tick(0.1);
  assert.ok(!g.race.running);
}

const sounds = (events, name) => events.filter(([type, id]) => type === 'sound' && id === name).length;

test('le premier J4 attend la reprise du temps pour planter les trois fanions, une seule fois', () => {
  const events = [];
  const g = start(1, events);
  for (let day = 1; day <= 7; day++) {
    assert.equal(g.race.available, day >= 4);
    if (day === 4) {
      g.tick(0);
      assert.equal(sounds(events, 'plant'), 0);
      g.tick(0.01);
      assert.equal(sounds(events, 'plant'), 1);
    }
    g.tick(2);
    assert.equal(sounds(events, 'plant'), day < 4 ? 0 : 3);
    g.cat.room = 'terrasse';
    assert.equal(g.race.available, false);
    g.cat.room = 'salon';
    g.state.minutes = (day - 1) * 1440 + 1230;
    assert.equal(g.race.available, false);
    g.race.pick('box');
    assert.equal(g.race.order.length, 0);
    if (day === 6) g.tick(45);
    g.sleepUntilMorning();
    g.sunrise();
  }
  g.anotherMorning();
  assert.ok(g.race.available);
  g.tick(2);
  assert.equal(sounds(events, 'plant'), 3);
});

test('la poursuite invite à tracer au salon et conserve sa boucle sur la terrasse', () => {
  const g = start();
  api.suggest(g).find((a) => a.id === 'chase').run();
  assert.ok(g.race.pulse);
  assert.equal(g.partner, null);
  g.tick(2);
  assert.equal(g.cat.steps.length, 0);
  g.cancel();
  g.cat.room = g.other.room = 'terrasse';
  g.social('chase');
  assert.equal(g.partner, 'chase');
  assert.deepEqual(Array.from(g.cat.steps.slice(-3), (s) => s.x), [1300, 360, 950]);
});

test('un deuxième appui, huit secondes, la souris, la cour, une porte ou le maître effacent le tracé', () => {
  for (const action of ['again', 'wait', 'mouse', 'out', 'human', 'court']) {
    const g = start(6);
    g.race.pick('scratch');
    g.tick(7.99);
    assert.deepEqual([...g.race.order], ['scratch']);
    if (action === 'again') g.race.pick('scratch');
    else if (action === 'wait') g.tick(0.01);
    else if (action === 'court') api.runToCourt(g);
    else g.go(g.cat, action);
    assert.equal(g.race.order.length, 0, action);
    if (action === 'mouse') assert.equal(g.cat.steps.at(-1).id, action);
    assert.equal(g.state.race.count, 0);
  }
});

for (const a of ['scratch', 'sofa', 'box']) for (const b of ['scratch', 'sofa', 'box']) {
  if (a === b) continue;
  test('sprint du ' + a + ' au ' + b + ', dans l’ordre et avec le bon gag', () => {
    const events = [];
    const g = start(4, events);
    choose(g, a, b);
    g.tick(0.59);
    assert.equal(sounds(events, 'whistle'), 0);
    g.tick(0.01);
    assert.equal(sounds(events, 'whistle'), 1);
    const passed = [[], []];
    const starts = [], cushion = [];
    let party = false;
    for (let i = 0; i < 660 && g.race.running; i++) {
      g.tick(1 / 60);
      if (g.race.slide) cushion.push(g.other.x);
      if (g.state.cats.every((c) => c.pose === 'play')) party = true;
      if (g.race.started == null) continue;
      for (const [j, c] of g.state.cats.entries()) {
        if (c.pose === 'sprint') starts[j] ??= g.time;
        const id = [a, b][passed[j].length];
        if (!id) continue;
        const p = g.race.flags[id];
        assert.deepEqual({ ...api.floorPoint('salon', p.x, p.y) }, { x: p.x, y: p.y });
        if (Math.hypot(c.x - p.x, c.y - p.y) < 70) passed[j].push(id);
      }
    }
    assert.ok(g.time >= 6 && g.time <= 10, String(g.time));
    assert.deepEqual(passed, [[a, b], [a, b]]);
    assert.ok(Math.abs(starts[1] - starts[0] - 0.6) < 0.05);
    assert.ok(party);
    assert.equal(g.state.race.count, 1);
    assert.equal(g.race.order.length, 0);
    assert.equal(sounds(events, 'slide'), [a, b].includes('sofa') ? 1 : 0);
    if ([a, b].includes('sofa')) assert.ok(Math.max(...cushion) - Math.min(...cushion) >= 55);
    assert.equal(sounds(events, 'cardboard'), 0);
    assert.ok(g.hour > 7);
  });
}

test('le duo partage les effets de chase et le relais, avec un seul gain de confiance par jour', () => {
  const g = start();
  for (const c of g.state.cats) Object.assign(c.stats, { energy: 55, play: 21 });
  choose(g);
  finish(g);
  assert.equal(g.state.trust, 30);
  for (const c of g.state.cats) {
    assert.ok(c.stats.play > 50 && c.stats.play <= 51);
    assert.ok(c.stats.energy > 46 && c.stats.energy <= 47);
  }
  assert.equal(g.state.album.chase.name, 'Miso');
  assert.equal(g.state.album.race.day, 4);
  assert.equal(g.state.album.relais, undefined);
  g.swap();
  choose(g);
  finish(g);
  assert.equal(g.state.trust, 30);
  assert.equal(g.state.album.relais.name, 'Plume');
});

test('sous 40 le spectateur suit le meneur sans effet, même quand le spectateur est le chat actif', () => {
  for (const active of [false, true]) {
    const events = [];
    const g = start(4, events);
    const watcher = active ? g.cat : g.other;
    const runner = active ? g.other : g.cat;
    watcher.stats.calm = 39;
    runner.stats.calm = 40;
    const before = { ...watcher.stats };
    choose(g, 'scratch', 'box');
    const dirs = new Set();
    while (g.race.running && g.time < 11) {
      g.tick(0.05);
      if (runner.pose === 'sprint' && g.race.started != null && Math.abs(runner.x - watcher.x) > 80) {
        assert.equal(watcher.pose, 'watch');
        assert.equal(watcher.dir, Math.sign(runner.x - watcher.x));
        dirs.add(watcher.dir);
      }
    }
    assert.equal(dirs.size, 2);
    assert.deepEqual({ ...watcher.stats }, before);
    assert.ok(!events.some(([type]) => type === 'notice'));
    assert.equal(g.state.trust, 25);
    assert.equal(g.state.race.count, 1);
    assert.equal(g.state.album.race.skin, runner.skin);
    assert.equal(g.state.firstPlayer, active ? null : runner.skin);
  }
});

function restingPair() {
  const g = start();
  g.social('rest');
  for (let i = 0; i < 100 && !g.cat.task; i++) g.tick(0.1);
  const rest = g.cat.task;
  assert.equal(rest?.id, 'rest');
  assert.equal(g.partner, 'rest');
  g.cat.stats.calm = 30;
  g.race.pick('scratch');
  return g;
}

test('annuler au premier fanion laisse le repos compter pour les deux chats', () => {
  const g = restingPair();
  assert.ok(g.race.choosing);
  g.race.cancel();
  g.tick(g.cat.task.left);
  assert.equal(g.state.shared, true);
  assert.equal(g.state.trust, 30);
});

test('une course solo laisse le chat actif se reposer sans valider le repos partagé interrompu', () => {
  const g = restingPair();
  const { trust, shared } = g.state;
  const rest = g.cat.task;
  assert.equal(g.partner, 'rest');
  g.race.pick('sofa');
  assert.equal(g.partner, null);
  assert.deepEqual([...g.race.runners], [g.other]);
  finish(g);
  assert.equal(g.state.race.count, 1);
  assert.equal(g.cat.task, rest);
  g.tick(rest.left);
  assert.equal(g.cat.task, null);
  assert.deepEqual([g.state.trust, g.state.shared], [trust, shared]);
});

test('passer sur la spectatrice à 39 de calme ne lui donne pas le relais', () => {
  const g = start();
  g.other.stats.calm = 39;
  choose(g);
  finish(g);
  assert.equal(g.state.firstPlayer, 'miso');
  assert.equal(g.state.album.relais, undefined);

  g.swap();
  choose(g);
  assert.deepEqual([...g.race.runners], [g.other]);
  finish(g);
  assert.equal(g.state.race.count, 2);
  assert.equal(g.state.album.relais, undefined);
  assert.equal(g.state.firstPlayer, 'miso');
});

test('deux chats inquiets demandent du calme sans refus ni départ', () => {
  const events = [];
  const g = start(4, events);
  for (const c of g.state.cats) c.stats.calm = 10;
  choose(g);
  assert.ok(g.race.leavesUntil > g.time);
  assert.equal(g.race.order.length, 0);
  assert.equal(events.length, 0);
});

test('l’appel traverse la porte, sauf si l’autre chat dort avec peu d’énergie', () => {
  for (const asleep of [false, true]) {
    const g = start();
    g.other.room = 'terrasse';
    if (asleep) {
      g.begin(g.other, 'nap');
      g.other.stats.energy = 20;
    }
    g.race.pick('scratch');
    if (!asleep) assert.equal(g.cat.task?.id, 'call');
    g.race.pick('sofa');
    g.tick(4);
    assert.equal(g.other.room, asleep ? 'terrasse' : 'salon');
    if (asleep) assert.equal(g.other.pose, 'sleep');
    finish(g);
    assert.equal(g.state.race.count, 1);
    assert.equal(g.state.trust, asleep ? 25 : 30);
  }
});

test('les gestes au maître, le secours, la cour et la scène du voisin ont la priorité', () => {
  for (const id of ['humanCheek', 'humanPaw', 'court', 'rescue', 'bell']) {
    const g = start(id === 'bell' ? 4 : 6);
    if (id === 'bell') g.tick(120);
    else if (id === 'court') api.runToCourt(g);
    else if (id === 'rescue') {
      g.other.stats.water = 10;
      g.decide(g.other);
    } else g.go(g.cat, 'human', false, id);
    choose(g);
    assert.equal(g.race.order.length, 0, id);
    if (id === 'court') assert.ok(g.courtRun);
    if (id === 'rescue') assert.ok(g.rescuing(g.other));
  }
});

test('une course sur deux, puis à chaque passage, le carton change le récit dans les deux langues', () => {
  const g = start();
  for (const [count, offer] of [[0, false], [1, true], [2, false], [3, true], [4, true]]) {
    g.race.pick('scratch');
    assert.equal(g.race.offer, offer);
    g.race.pick(count === 1 ? 'sofa' : 'box');
    finish(g);
    assert.equal(g.state.race.shortcut, count >= 3);
    assert.equal(g.state.race.count, count + 1);
  }
  const saved = api.restoreGame(JSON.stringify(g.state), () => {});
  assert.equal(saved.state.race.shortcut, true);
  for (const lang of ['fr', 'en']) {
    api.setLanguage(lang);
    assert.equal(api.memoryTitle('race'), lang === 'fr' ? 'La course aux fanions' : 'The Flag Race');
    assert.notEqual(api.story(saved), api.story(start()));
    assert.match(api.story(saved), /Plume/);
  }
  api.setLanguage('fr');
});

test('Plume traverse le carton en première ou dernière étape, rattrape Miso ou prend de l’avance', () => {
  for (const lead of [false, true]) for (const first of [false, true]) {
    const events = [];
    const g = start(4, events);
    if (lead) g.swap();
    g.state.race.count = 1;
    choose(g, first ? 'box' : 'scratch', first ? 'sofa' : 'box');
    let jump = false;
    const arrived = {};
    while (g.race.running && g.time < 12) {
      g.tick(1 / 60);
      if ((lead ? g.cat : g.other).pose === 'jump') jump = true;
      for (const c of g.state.cats) if (c.pose === 'play') arrived[c.skin] ??= g.time;
    }
    assert.ok(jump);
    assert.equal(sounds(events, 'cardboard'), 1);
    assert.ok(lead ? arrived.miso - arrived.plume > 1 : Math.abs(arrived.miso - arrived.plume) < 0.1);
    assert.equal(g.state.race.shortcut, true);
  }
});

test('99 courses au maximum et aucun progrès en cas de nuit, de changement de chat ou de reprise', () => {
  for (const action of ['night', 'swap', 'reload', 'finish']) {
    let g = start();
    const count = action === 'finish' ? 99 : 1;
    g.state.race.count = count;
    if (action === 'night') g.state.minutes = 4320 + 1230 - 4 * 3.375;
    choose(g, 'scratch', 'box');
    g.tick(3);
    assert.ok(g.race.running);
    if (action === 'night') g.tick(1);
    if (action === 'swap') g.swap();
    if (action === 'reload') g = api.restoreGame(JSON.stringify({ ...g.state, cats: g.race.savedCats() }), () => {});
    if (action === 'finish') finish(g);
    assert.deepEqual(structuredClone(g.state.race), { count, shortcut: action === 'finish' });
    assert.equal(g.race.order.length, 0);
    assert.equal(!!g.state.album.race, action === 'finish');
    assert.ok(g.state.cats.every((c) => c.pose === 'idle' && !c.steps.length));
  }
});

test('les anciennes parties reçoivent uniquement les deux valeurs par défaut, y compris le jour 5 sans course', () => {
  for (const file of readdirSync('test/fixtures')) {
    const g = api.restoreGame(readFileSync('test/fixtures/' + file, 'utf8'), () => {});
    const count = ['v2-s2-fanions.json', 'v2-s2-surprises.json'].includes(file) ? 1 : 0;
    assert.deepEqual(structuredClone(g.state.race), { count, shortcut: false }, file);
    if (file === 'v2-j5-cour.json') {
      assert.equal(g.weekDay, 5);
      assert.deepEqual(structuredClone(g.state.court), { visits: 2, favorite: 'cheek' });
    }
  }
});

test('race ne garde ni trajets ni valeurs trafiquées et valide les champs indépendamment', () => {
  for (const race of [null, [], 7, 'x', { count: -1 }, { count: 1.5 }, { count: 100 }, { count: '1' },
    { count: [2], shortcut: 'true' }, { shortcut: 1 }, { count: null, shortcut: [] },
    JSON.parse('{"__proto__":{"count":5,"shortcut":true}}'), { __proto__: { count: 1, shortcut: true } }]) {
    const state = { ...api.newLife(), race };
    assert.ok(api.validSave(state));
    assert.deepEqual(structuredClone(state.race), { count: 0, shortcut: false });
  }
  for (const race of [{ count: 99, shortcut: 1 }, { count: -1, shortcut: true, steps: ['box'] }]) {
    const state = { ...api.newLife(), race };
    assert.ok(api.validSave(state));
    assert.deepEqual(structuredClone(state.race), { count: race.count === 99 ? 99 : 0, shortcut: race.shortcut === true });
  }
});

test('la pente du tapis et le raccourci après dérapage se parcourent sans téléportation', () => {
  for (const count of [0, 1]) {
    const g = start();
    g.state.race.count = count;
    choose(g, 'sofa', 'box');
    let longest = 0;
    for (let i = 0; i < 700 && g.race.running; i++) {
      const before = g.state.cats.map(({ x, y }) => ({ x, y }));
      g.tick(1 / 60);
      for (const [j, c] of g.state.cats.entries()) {
        longest = Math.max(longest, Math.hypot(before[j].x - c.x, before[j].y - c.y));
      }
    }
    assert.equal(g.race.running, false);
    assert.equal(g.state.race.count, count + 1);
    assert.ok(longest < 22, String(longest));
  }
});

test('Plume ne reste pas suspendue au-dessus du carton dans la sauvegarde', () => {
  const g = start();
  g.state.race.count = 1;
  choose(g, 'scratch', 'box');
  for (let i = 0; i < 420 && !g.race.jump?.out; i++) g.tick(1 / 60);
  assert.ok(g.race.jump?.out);
  const c = g.race.savedCats()[1];
  assert.equal(c.pose, 'idle');
  assert.equal(c.y, api.floorPoint('salon', c.x, c.y).y);
  assert.equal(g.other.pose, 'jump');
  finish(g);
  choose(g, 'box', 'scratch');
  finish(g);
  assert.equal(g.state.race.count, 3);
});

test('un départ autonome vers la terrasse pendant le choix ne laisse aucun coureur dehors', () => {
  const g = start();
  g.go(g.other, 'out', true);
  g.race.pick('sofa');
  g.tick(1.2);
  g.race.pick('box');
  g.tick(3);
  assert.equal(g.other.room, 'salon');
  assert.equal(g.other.pose, 'sprint');
});

test('en repartant du premier fanion, les deux chats font la même boucle d’élan', () => {
  const g = start();
  Object.assign(g.cat, { x: 619, y: 600 });
  choose(g, 'sofa', 'scratch');
  let peak = 0;
  while (g.time < 5) {
    g.tick(1 / 60);
    if (g.race.started === null || g.race.slide) continue;
    if (g.time - g.race.started > 0.6) peak = Math.max(peak, g.other.x);
  }
  assert.ok(peak > 800, String(peak));
});

test('le premier J4 sur la terrasse attend le salon pour planter les fanions', () => {
  const events = [];
  const g = start(4, events);
  g.cat.room = 'terrasse';
  g.wake();
  g.tick(2);
  assert.equal(g.race.plantedAt, Infinity);
  assert.equal(sounds(events, 'plant'), 0);
  g.cat.room = 'salon';
  g.tick(2);
  assert.equal(sounds(events, 'plant'), 3);
});

test('la deuxième semaine, aucun son de plantation au réveil du J4', () => {
  const events = [];
  const g = start(4, events);
  g.state.week = 2;
  g.wake();
  g.tick(2);
  assert.equal(sounds(events, 'plant'), 0);
});

test('sur le banc, Plume retrouve son énergie entre les deux touches et rentre avant de courir', () => {
  const g = start();
  Object.assign(g.other, { room: 'terrasse', x: 313, y: 390, stand: 'bench' });
  g.begin(g.other, 'bench');
  g.other.stats.energy = 31.5;
  g.race.pick('scratch');
  g.tick(0.5);
  assert.ok(g.other.stats.energy > 32);
  g.race.pick('sofa');
  assert.ok(g.other.steps.some((s) => s.to === 'salon'));
  for (let i = 0; i < 50 && g.race.started === null; i++) g.tick(0.1);
  assert.notEqual(g.race.started, null);
  assert.equal(g.other.room, 'salon');
  assert.equal(g.other.stand, null);
  finish(g);
  assert.equal(g.state.trust, 30);
});

test('Miso profondément endormi laisse Plume rentrer et courir seule', () => {
  const g = start();
  g.begin(g.cat, 'nap');
  g.cat.stats.energy = 20;
  g.other.room = 'terrasse';
  g.race.pick('box');
  assert.equal(g.cat.pose, 'sleep');
  assert.equal(g.cat.task.id, 'nap');
  assert.equal(g.other.steps.at(-2).to, 'salon');
  g.race.pick('scratch');
  assert.deepEqual(Array.from(g.race.runners, (c) => c.skin), ['plume']);
  finish(g);
  assert.equal(g.cat.pose, 'sleep');
  assert.equal(g.other.room, 'salon');
  assert.equal(g.state.trust, 25);
});

test('la spectatrice anxieuse garde son activité sur le canapé pendant et après la course', () => {
  const g = start();
  g.other.stats.calm = 30;
  Object.assign(g.other, { x: 568, y: 357, stand: 'sofa' });
  g.begin(g.other, 'sofa');
  const nap = g.other.task;
  choose(g);
  g.tick(2);
  assert.equal(g.other.stand, 'sofa');
  assert.equal(g.other.task, nap);
  assert.equal(g.other.pose, 'sleep');
  assert.equal(g.race.savedCats()[1].task, nap);
  finish(g);
  assert.equal(g.other.task, nap);
  assert.equal(g.other.stand, 'sofa');
});

for (const reason of ['calme', 'sieste']) {
  test('pas d’offre de raccourci pour Plume en cas de ' + (reason === 'calme' ? 'calme insuffisant' : 'sieste profonde'), () => {
    const g = start();
    g.state.race.count = 1;
    if (reason === 'calme') g.other.stats.calm = 39;
    else {
      g.begin(g.other, 'nap');
      g.other.stats.energy = 20;
    }
    g.race.invite();
    assert.equal(g.race.offer, false);
    g.race.pick('scratch');
    assert.equal(g.race.offer, false);
  });
}

test('à 39 de calme, Plume spectatrice ne traverse pas le carton et ne débloque rien', () => {
  for (const count of [0, 1]) {
    const events = [];
    const g = start(4, events);
    g.state.race.count = count;
    g.other.stats.calm = 39;
    choose(g, 'box', 'scratch');
    finish(g);
    assert.equal(g.state.race.shortcut, false);
    assert.equal(sounds(events, 'cardboard'), 0);
  }
});

test('un autre meneur sans changer de chat ne donne pas le relais', () => {
  const g = start();
  choose(g);
  finish(g);
  g.cat.stats.calm = 32;
  choose(g);
  finish(g);
  assert.equal(g.state.album.relais, undefined);
});

for (const leaves of [false, true]) {
  test((leaves ? 'les feuilles interrompent' : 'la course solo interrompt') + ' la série de soirs manqués', () => {
    const g = start();
    g.state.missedEvenings = 1;
    g.other.stats.calm = 20;
    if (leaves) g.cat.stats.calm = 20;
    choose(g);
    if (!leaves) finish(g);
    assert.equal(g.state.missedEvenings, 0);
    assert.equal(g.state.trust, 25);
  });
}

test('sauvegarder le premier choix conserve une sieste ordinaire ou profonde après rechargement', () => {
  for (const energy of [55, 20]) {
    const g = start();
    g.other.stats.energy = energy;
    g.begin(g.other, 'nap');
    g.race.pick('box');
    const cats = g.race.savedCats();
    assert.equal(cats[1].pose, 'sleep');
    const reloaded = api.restoreGame(JSON.stringify({ ...g.state, cats }), () => {});
    assert.equal(reloaded.other.task.id, 'nap');
    assert.equal(reloaded.other.pose, 'sleep');
    assert.equal(reloaded.race.order.length, 0);
  }
});

test('le double toucher est ignoré pendant 0,35 s, puis le même fanion annule', () => {
  const g = start();
  g.race.pick('box');
  g.tick(0.34);
  g.race.pick('box');
  assert.deepEqual([...g.race.order], ['box']);
  g.tick(0.02);
  g.race.pick('box');
  assert.equal(g.race.order.length, 0);
});

test('de nuit au salon, l’invitation propose la poursuite classique du J4', () => {
  const g = start();
  g.state.minutes = 4320 + 1230;
  const invitation = api.suggest(g).find((a) => a.id === 'chase');
  assert.equal(invitation?.icon, 'ball');
  invitation.run();
  assert.equal(g.partner, 'chase');
  assert.equal(g.race.choosing, false);
});

test('les fanions laissent la chasse à la souris continuer', () => {
  const g = start();
  g.begin(g.cat, 'mouse');
  const hunt = g.hunt;
  choose(g);
  g.tick(0.3);
  assert.equal(g.race.order.length, 0);
  assert.equal(g.hunt, hunt);
  assert.ok(hunt.elapsed > 0);
});

for (const stage of ['invitation', 'premier fanion']) {
  test('pendant les huit secondes du choix, ni repas ni boisson autonomes · ' + stage, () => {
    const g = start();
    g.cat.stats.food = g.other.stats.water = 10;
    if (stage === 'invitation') g.race.invite();
    else g.race.pick('box');
    g.tick(7.99);
    assert.ok(g.race.choosing);
    for (const c of g.state.cats) {
      assert.equal(c.steps.length, 0);
      assert.equal(c.task, null);
    }
    g.tick(0.02);
    assert.ok(g.rescuing(g.cat) && g.rescuing(g.other));
  });
}

test('le pilotage direct après le premier fanion annule le choix', () => {
  const g = start();
  g.race.pick('box');
  const x = g.cat.x;
  g.direct(1, 0, 1 / 60, false);
  assert.ok(g.cat.x > x);
  assert.equal(g.race.order.length, 0);
});

for (const room of ['salon', 'terrasse']) {
  test('le coup de sifflet attend le second coureur depuis x 1500 · ' + room, () => {
    const events = [];
    const g = start(4, events);
    Object.assign(g.other, { room, x: 1500 });
    choose(g);
    for (let i = 0; i < 360 && !sounds(events, 'whistle'); i++) {
      if (g.race.started !== null) assert.fail('Départ avant le sifflet');
      g.tick(1 / 60);
    }
    assert.equal(sounds(events, 'whistle'), 1);
    for (const [j, c] of g.race.runners.entries()) {
      const target = j ? g.race.side : g.race.origin;
      assert.equal(c.room, 'salon');
      assert.equal(c.steps.length, 0);
      assert.ok(Math.hypot(c.x - target.x, c.y - target.y) < 1);
    }
    const before = g.state.cats.map(({ x, y }) => ({ x, y }));
    g.tick(1 / 60);
    for (const [j, c] of g.state.cats.entries())
      assert.ok(Math.hypot(before[j].x - c.x, before[j].y - c.y) < 22);
    finish(g);
  });
}

test('le spectateur à 10 d’énergie ne perd rien, le coureur à 55 dépense plus de huit points', () => {
  for (const active of [false, true]) {
    const g = start();
    const [watcher, runner] = active ? [g.cat, g.other] : [g.other, g.cat];
    Object.assign(watcher.stats, { calm: 39, energy: 10 });
    runner.stats.energy = 55;
    choose(g);
    for (let i = 0; i < 140 && g.race.running; i++) {
      g.tick(0.1);
      assert.ok(watcher.stats.energy >= 10);
    }
    assert.ok(!g.race.running);
    assert.ok(runner.stats.energy < 47);
  }
});

test('le raccourci est sauvegardé dès la traversée, même si on interrompt la course', () => {
  for (const stop of ['nuit', 'chat', 'reprise']) {
    const events = [];
    let g = start(4, events);
    g.state.race.count = 1;
    choose(g, 'box', 'scratch');
    for (let i = 0; i < 300 && !g.race.jump?.out; i++) g.tick(1 / 60);
    assert.ok(g.race.jump?.out);
    assert.ok(events.some(([type]) => type === 'save'));
    if (stop === 'chat') g.swap();
    if (stop === 'nuit') {
      g.state.minutes = 4320 + 1230;
      g.tick(0.1);
    }
    if (stop === 'reprise') g = api.restoreGame(JSON.stringify({ ...g.state, cats: g.race.savedCats() }), () => {});
    assert.equal(g.race.running, false);
    assert.deepEqual({ ...g.state.race }, { count: 1, shortcut: true });
  }
});

test('les deux chats encadrent l’arrivée, même après le coussin ou le carton', () => {
  for (const [a, b] of [['sofa', 'scratch'], ['scratch', 'sofa'], ['box', 'sofa'], ['sofa', 'box']]) {
    const g = start();
    choose(g, a, b);
    const flag = g.race.flags[b];
    for (let i = 0; i < 700 && g.race.cheerAt === null; i++) {
      g.tick(1 / 60);
      if (b === 'sofa' && g.race.slide) assert.ok(Math.abs(g.cat.x - g.race.cushion.x) >= 160);
    }
    assert.notEqual(g.race.cheerAt, null);
    const gap = Math.abs(g.cat.x - g.other.x);
    assert.ok(gap >= 160 && gap <= 190, String(gap));
    for (const c of g.state.cats) {
      const dx = Math.abs(c.x - flag.x);
      assert.ok(dx >= 70 && dx <= (b === 'box' ? 270 : 90), b + ' ' + dx);
    }
    finish(g);
  }
});

test('Plume ressort du carton du côté de la suite du trajet, sans reculer après le saut', () => {
  for (const first of [true, false]) {
    const g = start();
    g.state.race.count = 1;
    choose(g, first ? 'box' : 'scratch', first ? 'scratch' : 'box');
    let exit;
    for (let i = 0; i < 700 && g.race.running; i++) {
      g.tick(1 / 60);
      if (g.race.jump?.out) exit = { x: g.other.x, dir: g.other.dir };
      else if (exit) {
        assert.equal(exit.dir, -1);
        assert.ok(g.other.x <= exit.x + 1);
        if (!first && g.other.pose === 'play') assert.ok(exit.x - g.other.x < 90);
      }
    }
    assert.ok(exit);
    assert.equal(g.race.running, false);
  }
});

test('la spectatrice au sol reste à au moins 80 px du parcours, raccourci compris', () => {
  for (const [active, x, y] of [[0, 619, 600], [1, 1200, 685]]) {
    const g = start();
    g.state.active = active;
    g.state.race.count = active;
    Object.assign(g.other, { x, y });
    g.other.stats.calm = 39;
    choose(g, 'sofa', 'box');
    let closest = Infinity;
    for (let i = 0; i < 700 && g.race.running; i++) {
      g.tick(1 / 60);
      if (g.race.started === null || g.race.cheerAt !== null || g.race.jump) continue;
      closest = Math.min(closest, Math.hypot(g.cat.x - g.other.x, g.cat.y - g.other.y));
    }
    assert.ok(closest >= 80 && closest < Infinity, String(closest));
  }
});

test('avec ou sans raccourci, les coureurs ne se superposent pas en rejoignant leurs places', () => {
  for (const active of [0, 1]) for (const count of [0, 1]) {
    for (const [a, b] of [['box', 'sofa'], ['box', 'scratch'], ['scratch', 'box'], ['sofa', 'box']]) {
      const g = start();
      g.state.active = active;
      g.state.race.count = count;
      choose(g, a, b);
      let gap = Infinity, cushion = Infinity;
      for (let i = 0; i < 700 && g.race.running; i++) {
        g.tick(1 / 60);
        if (b === 'sofa' && g.race.slide) cushion = Math.min(cushion, Math.abs(g.cat.x - g.race.cushion.x));
        if (g.race.progress >= 1.9) gap = Math.min(gap, Math.hypot(g.cat.x - g.other.x, g.cat.y - g.other.y));
      }
      const route = [active, count, a, b].join(' ');
      assert.equal(g.race.running, false, route);
      assert.ok(gap >= 80 && gap < Infinity, route + ' ' + gap);
      if (b === 'sofa') assert.ok(cushion >= 160 && cushion < Infinity, route + ' ' + cushion);
    }
  }
});

test('une plantation interrompue en quittant le salon ne sonne pas le lendemain', () => {
  const events = [];
  const g = start(4, events);
  g.wake();
  g.tick(0.1);
  assert.equal(sounds(events, 'plant'), 1);
  g.cat.room = 'terrasse';
  g.tick(2);
  assert.equal(sounds(events, 'plant'), 1);
  g.state.minutes = 4320 + 1230;
  g.sleepUntilMorning();
  g.sunrise();
  g.cat.room = 'salon';
  g.tick(1);
  assert.equal(sounds(events, 'plant'), 1);
});

function raceMorning() {
  const g = start(1);
  Object.assign(g.state, { week: 2, minutes: 7 * 1440 + 420,
    surprises: ['race', 'court', 'human', 'court', 'human', 'race', 'court'] });
  g.state.race.count = 3;
  return g;
}

test('le matin des fanions, le compagnon s’assoit à côté sans engager de course', () => {
  const g = raceMorning();
  g.wake();
  g.tick(3);
  assert.equal(g.other.pose, 'watch');
  assert.ok(Object.values(g.race.flags).some((p) => Math.hypot(g.other.x - p.x, g.other.y - p.y) < 150));
  assert.equal(g.race.choosing, false);
});

test('le halo du matin survit à une annulation et s’éteint à la première arrivée du jour', () => {
  const g = raceMorning();
  g.wake();
  g.race.pick('sofa');
  g.tick(9);
  assert.equal(g.race.choosing, false);
  assert.ok(g.race.pulse);
  choose(g);
  finish(g);
  assert.equal(g.applied('race'), true);
  assert.equal(g.race.pulse, false);
  assert.equal(api.restoreGame(JSON.stringify(g.state), () => {}).race.pulse, false);
});

for (const tired of [true, false]) {
  test('les fanions pulsent sans déplacer le compagnon ' + (tired ? 'endormi' : 'à 39 de calme'), () => {
    const g = raceMorning();
    if (tired) {
      g.other.pose = 'sleep';
      g.other.stats.energy = 31;
    } else g.other.stats.calm = 39;
    const { x, y } = g.other;
    g.wake();
    g.tick(3);
    assert.deepEqual([g.other.x, g.other.y], [x, y]);
    assert.ok(g.race.pulse);
  });
}
