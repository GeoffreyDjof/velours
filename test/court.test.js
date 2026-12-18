'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const source = ['i18n', 'world', 'week', 'neighbour', 'human', 'court', 'race', 'court-art', 'life', 'ui', 'save']
  .map((file) => readFileSync('src/' + file + '.js', 'utf8')).join('\n');
const api = runInNewContext(source + `
  Math.random = () => 0.4;
  ({ Life, newLife, validSave, restoreGame, setLanguage, memoryTitle,
    runToCourt, entry: g => courtEntry(g), ball: g => courtArt.salonBall(g), visit: g => new Court(g), story: g => courtStory(g) })`,
{ navigator: { language: 'fr' } });

function start(day = 2, events = []) {
  const state = api.newLife();
  state.weekDay = day;
  state.minutes += 1440 * (day - 1);
  return new api.Life(state, (...args) => events.push(args));
}

function gate(g) {
  const visit = api.visit(g);
  visit.go('gate');
  return visit;
}

test('reprise d’une v2 sans données de la cour en pleine matinée, sans toucher à la farce', () => {
  const raw = readFileSync('test/fixtures/v2-j3-farce.json', 'utf8');
  const g = api.restoreGame(raw, () => {});
  assert.equal(g.weekDay, 3);
  assert.deepEqual(structuredClone(g.state.human), JSON.parse(raw).human);
  assert.deepEqual(structuredClone(g.state.court), { favorite: null, visits: 0 });
  assert.equal(api.entry(g), 'ball');
});

test('la validation ne conserve que les deux valeurs autorisées, chacune avec son repli', () => {
  for (const court of [null, 8, [], 'ball', { favorite: ['ball'], visits: 1.5 },
    { favorite: '<img>', visits: '2' }, { favorite: '__proto__', visits: -1 }, { visits: 4 }]) {
    const state = { ...api.newLife(), court };
    assert.ok(api.validSave(state));
    assert.deepEqual(structuredClone(state.court), { favorite: null, visits: 0 });
  }
  for (const [favorite, visits] of [['cheek', 3], ['ball', 1], ['constructor', 2], ['ball', 4]]) {
    const g = api.restoreGame(JSON.stringify({ ...api.newLife(), court: { favorite, visits, html: '<img>' } }));
    assert.deepEqual(structuredClone(g.state.court), {
      favorite: favorite === 'constructor' ? null : favorite, visits: visits === 4 ? 0 : visits,
    });
  }
});

test('pas d’invitation au J1, les marches au réveil du J2 seulement, puis la balle reste chaque jour', () => {
  const events = [];
  const g = start(1, events);
  assert.equal(api.entry(g), null);
  for (let day = 2; day <= 7; day++) {
    g.state.minutes = (day - 1) * 1440 + 60;
    assert.equal(api.entry(g), null);
    g.sleepUntilMorning();
    g.sunrise();
    assert.equal(g.weekDay, day);
    g.tick(3);
    assert.equal(api.entry(g), 'ball');
  }
  assert.equal(events.filter(([type, id]) => type === 'sound' && id === 'stairs').length, 1);
});

test('un détour par la flaque sans échange laisse la balle, le carnet et le calendrier intacts', () => {
  const g = start();
  const v = api.visit(g);
  for (let i = 0; i < 10; i++) v.go('puddle');
  v.go('gate');
  v.leave();
  assert.equal(api.entry(g), 'ball');
  assert.equal(g.state.court.visits, 0);
  assert.equal(g.applied('court'), undefined);
  assert.deepEqual(Object.keys(g.state.album), []);
});

test('dix échanges, deux chats et une reprise dans la journée ne font qu’une visite', () => {
  const events = [];
  const g = start(2, events);
  const v = gate(g);
  assert.deepEqual(Array.from(v.choices), ['ball', 'cheek']);
  for (let i = 0; i < 10; i++) v.exchange('ball');
  v.leave();
  assert.equal(g.state.court.visits, 1);
  assert.equal(g.state.applied['w1-d2-court'], true);
  assert.equal(api.entry(g), 'nose');
  const resumed = api.restoreGame(JSON.stringify(g.state), (...args) => events.push(args));
  resumed.swap();
  gate(resumed).exchange('cheek');
  assert.deepEqual(structuredClone(resumed.state.court), { visits: 1, favorite: 'cheek' });
  assert.equal(events.filter(([type]) => type === 'memory').length, 1);
  assert.equal(resumed.state.album.court.name, 'Miso');
  resumed.state.minutes = 1440 + 1230;
  assert.equal(api.entry(resumed), null);
  resumed.sleepUntilMorning();
  resumed.sunrise();
  assert.equal(api.entry(resumed), 'nose');
  assert.deepEqual(Array.from(gate(resumed).choices), ['cheek', 'ball']);
});

test('le dernier geste ouvre la deuxième rencontre, la crêpe arrive au troisième jour distinct', () => {
  const events = [];
  const g = start(2, events);
  const next = () => {
    g.state.minutes = (g.weekDay - 1) * 1440 + 1230;
    g.sleepUntilMorning();
    g.sunrise();
    return gate(g);
  };
  const first = gate(g);
  first.exchange('cheek');
  first.exchange('ball');
  first.leave();
  const second = next();
  assert.deepEqual(Array.from(second.choices), ['ball', 'cheek']);
  second.exchange('cheek');
  second.leave();
  const story = api.story(g);
  assert.doesNotMatch(story, /crêpe/);
  assert.equal(g.state.court.visits, 2);
  assert.ok(!gate(g).stuck);
  const third = next();
  assert.ok(third.stuck);
  assert.deepEqual(Array.from(third.choices), ['ball']);
  assert.equal(g.state.court.visits, 2);
  third.exchange('ball');
  assert.ok(!third.stuck && third.flat);
  third.exchange('ball');
  assert.equal(events.filter(([type, id]) => type === 'sound' && id === 'squeak').length, 1);
  third.exchange('cheek');
  third.leave();
  assert.equal(api.memoryTitle('court'), 'Biscotte');
  assert.equal(api.story(g), 'Il m’a donné une crêpe.');
  api.setLanguage('en');
  assert.equal(api.story(g), 'He gave me a pancake.');
  api.setLanguage('fr');
  const after = next();
  assert.ok(after.flat && !after.stuck);
  assert.deepEqual(Array.from(after.choices), ['cheek', 'ball']);
  after.exchange('ball');
  assert.equal(g.state.court.visits, 3);
  assert.equal(g.state.applied['w1-d5-court'], true);
  assert.deepEqual(Object.keys(g.state.album), ['court']);
  assert.equal(g.state.album.court.day, 2);
});

test('trois descentes le même jour partagent les plafonds par chat, renouvelés au réveil', () => {
  const g = start();
  function play() {
    const { stats } = g.cat;
    Object.assign(stats, { play: 1, calm: 72 });
    const initial = structuredClone(stats);
    for (let i = 0; i < 3; i++) {
      const v = api.visit(g);
      v.go('puddle');
      v.go('puddle');
      assert.equal(stats.play, [13, 35, 43][i]);
      v.go('gate');
      for (let j = 0; j < 2; j++) {
        v.exchange('ball');
        v.exchange('cheek');
      }
      v.go('mat');
      v.leave();
      assert.deepEqual(structuredClone(stats), { ...initial, play: i ? 43 : 29, calm: 82 });
    }
  }
  play();
  g.swap();
  play();
  g.swap();
  gate(g).exchange('ball');
  assert.equal(g.cat.stats.play, 43);
  assert.doesNotMatch(JSON.stringify(g.state), /gains|puddle/i);
  g.state.minutes = 1440 + 1230;
  g.sleepUntilMorning();
  g.sunrise();
  play();
});

test('la balle est absente du dessin au premier jour, puis rebondit sur le tapis', () => {
  assert.equal(api.ball(start(1)), null);
  const g = start();
  const floor = api.ball(g).y;
  const peaks = [];
  let up = false;
  for (let i = 0; i < 80; i++) {
    g.tick(0.1);
    const raised = api.ball(g).y < floor - 5;
    if (raised && !up) peaks.push(i);
    up = raised;
  }
  assert.ok(peaks.length >= 2 && peaks[1] - peaks[0] >= 30 && peaks[1] - peaks[0] <= 40);
});

test('le premier roulé attend le premier tick actif après le coucher', () => {
  const events = [];
  const g = start(1, events);
  g.state.minutes = 1230;
  g.sleepUntilMorning();
  g.sunrise();
  const stairs = () => events.filter(([type, id]) => type === 'sound' && id === 'stairs').length;
  g.tick(0);
  assert.equal(stairs(), 0);
  assert.equal(api.entry(g), null);
  g.tick(0.01);
  assert.equal(stairs(), 1);
  assert.ok(api.ball(g).x < 0);
  g.tick(2.3);
  assert.equal(api.entry(g), 'ball');
  assert.equal(stairs(), 1);
});

test('sans visite, hors des matins de Biscotte, la balle reste en semaine 2 sans rejouer les marches', () => {
  const events = [];
  const g = start(7, events);
  g.state.minutes = 6 * 1440 + 1230;
  g.sleepUntilMorning();
  g.sunrise();
  const rolls = [0.999, 0];
  g.rng = () => rolls.shift() ?? 0;
  g.anotherMorning();
  assert.equal(g.surprise, 'race');
  assert.equal(g.weekDay, 1);
  assert.equal(api.entry(g), 'ball');
  assert.equal(api.ball(g).x, 480);
  g.state.minutes += 810;
  g.sleepUntilMorning();
  g.sunrise();
  assert.equal(g.weekDay, 2);
  assert.equal(api.entry(g), 'ball');
  g.tick(3);
  assert.ok(!events.some(([, id]) => id === 'stairs'));
});

test('en route vers la cour la balle roule devant le chat jusqu’à la porte', () => {
  const events = [];
  const g = start(2, events);
  api.runToCourt(g);
  g.tick(0.4);
  const x = api.ball(g).x;
  assert.ok(x < 480 && x < g.cat.x);
  g.tick(0.6);
  assert.ok(api.ball(g).x < x && api.ball(g).x < g.cat.x);
  g.tick(1);
  assert.equal(events.filter(([type]) => type === 'court').length, 1);
  assert.equal(g.cat.x, 90);
});

for (const stop of ['swap', 'direct', 'cancel']) {
  test('course interrompue par ' + stop + ' sans ouverture ni annulation au prochain changement', () => {
    const events = [];
    const g = start(2, events);
    api.runToCourt(g);
    g.tick(0.2);
    assert.ok(g.courtRun);
    if (stop === 'direct') g.direct(0, 1, 0.1, false);
    else g[stop]();
    assert.equal(g.courtRun, null);
    g.tick(3);
    assert.ok(!events.some(([type]) => type === 'court'));
    const c = g.cat;
    g.go(c, 'groom');
    assert.equal(c.task.id, 'groom');
    g.swap();
    assert.equal(c.task?.id, 'groom');
  });
}

test('Biscotte ne propose le geste préféré qu’à partir du lendemain', () => {
  const g = start();
  const v = gate(g);
  v.exchange('cheek');
  v.go('mat');
  v.go('gate');
  assert.equal(v.offer, null);
  v.leave();
  assert.equal(gate(g).offer, null);
  g.state.minutes = 1440 + 1230;
  g.sleepUntilMorning();
  g.sunrise();
  assert.equal(gate(g).offer, 'cheek');
});

function stuck(g) {
  Object.assign(g.state.court, { visits: 2, favorite: 'cheek' });
  g.courtVisit = gate(g);
  return g.courtVisit;
}

test('une joue contre le portail ne change rien quand le ballon est coincé', () => {
  const events = [];
  const g = start(4, events);
  const v = stuck(g);
  events.length = 0;
  const before = structuredClone(g.state);
  v.exchange('cheek');
  assert.deepEqual(structuredClone(g.state), before);
  assert.ok(!v.gesture && v.stuck);
  assert.deepEqual(events, []);
});

test('le coup de patte imposé ne remplace pas la joue préférée', () => {
  const g = start(4);
  const v = stuck(g);
  v.exchange('ball');
  assert.equal(g.state.court.favorite, 'cheek');
  g.tick(1.5);
  v.exchange('ball');
  assert.equal(g.state.court.favorite, 'ball');
});

test('double toucher à 0,1 s puis joue pendant le Pouic, sans couper la glissade', () => {
  const events = [];
  const g = start(4, events);
  const v = stuck(g);
  v.exchange('ball');
  g.tick(0.1);
  v.exchange('ball');
  assert.ok(v.pop);
  assert.equal(v.age, 0.1);
  g.tick(1.2);
  v.exchange('cheek');
  assert.ok(v.pop && v.flat && v.age >= 1.29);
  assert.equal(events.filter(([, id]) => id === 'squeak').length, 1);
  g.tick(0.2);
  assert.ok(v.age >= 1.49);
  assert.equal(g.time, 0);
  v.exchange('cheek');
  assert.equal(v.gesture, 'cheek');
  assert.ok(!v.pop && v.flat);
});

test('à la troisième visite, le paillasson et la flaque attendent la fin du Pouic', () => {
  const g = start(4);
  const v = stuck(g);
  g.wetSteps[g.cat.skin] = 3;
  v.exchange('ball');
  g.tick(0.1);
  for (const place of ['mat', 'puddle']) {
    v.go(place);
    assert.equal(v.place, 'gate');
    assert.equal(v.pop, true);
    assert.equal(v.age, 0.1);
    assert.equal(g.wetSteps[g.cat.skin], 3);
  }
  g.tick(1.4);
  v.go('mat');
  assert.equal(v.place, 'mat');
  assert.equal(v.pop, false);
  assert.equal(v.age, 0);
  assert.equal(g.wetSteps[g.cat.skin], 0);
});

test('le retour mouillé laisse six appuis tout seul, rend la main puis les efface en vingt secondes', () => {
  const g = start();
  g.cat.x = 90;
  g.cat.y = 665;
  const v = api.visit(g);
  v.go('puddle');
  v.leave();
  g.tick(0.9);
  assert.ok(g.cat.x > 90 && g.cat.x < 270);
  assert.ok(g.prints.length > 0 && g.prints.length < 6);
  const x = g.cat.x;
  g.direct(-1, 0, 0.1, true);
  assert.equal(g.cat.x, x);
  g.tick(1.6);
  assert.equal(g.cat.x, 270);
  assert.equal(g.prints.length, 6);
  assert.equal(new Set(g.prints.map((p) => Math.round(p.x))).size, 6);
  g.direct(1, 0, 0.1, false);
  assert.ok(g.cat.x > 270);
  g.tick(17.5);
  assert.equal(g.prints.length, 6);
  g.tick(2.5);
  assert.equal(g.prints.length, 0);
});

test('les pattes restent mouillées sur la terrasse et marquent six fois le salon au retour', () => {
  for (const sprint of [true, false]) {
    const g = start();
    g.wetSteps.miso = 6;
    g.cat.room = 'terrasse';
    for (let i = 0; i < 60; i++) g.direct(1, 0, 1 / 60, sprint);
    assert.equal(g.prints.length, 0);
    assert.equal(g.wetSteps.miso, 6);
    g.go(g.cat, 'in');
    g.tick(3);
    assert.equal(g.cat.room, 'salon');
    for (let i = 0; i < 60; i++) g.direct(-1, 0, 1 / 60, sprint);
    assert.equal(g.prints.length, 6);
    assert.equal(g.wetSteps.miso, 0);
  }
});

test('au réveil le parquet et les deux chats sont secs', () => {
  const g = start();
  g.wetSteps.miso = g.wetSteps.plume = 6;
  g.direct(1, 0, 0.2, false);
  assert.equal(g.prints.length, 1);
  g.state.minutes = 1440 + 1230;
  g.sleepUntilMorning();
  g.sunrise();
  assert.equal(g.prints.length, 0);
  assert.deepEqual(structuredClone(g.wetSteps), { miso: 0, plume: 0 });
});

test('le paillasson et la reprise sèchent les pattes, aucun état humide dans la v2', () => {
  for (const mat of [true, false]) {
    let g = start();
    const v = api.visit(g);
    v.go('puddle');
    if (mat) v.go('mat');
    v.leave();
    g.tick(0.4);
    assert.equal(g.prints.length, mat ? 0 : 1);
    const raw = JSON.stringify(g.state);
    assert.doesNotMatch(raw, /wet|prints|puddle/);
    if (!mat) g = api.restoreGame(raw, () => {});
    g.walk(g.cat, 900, 712);
    g.tick(3);
    assert.equal(g.prints.length, 0);
  }
});

test('les six empreintes restent dégagées des pattes à la fin de la marche', () => {
  const g = start();
  const v = api.visit(g);
  v.go('puddle');
  v.leave();
  g.tick(2);
  assert.equal(g.prints.length, 6);
  for (const p of g.prints)
    assert.ok(p.x < g.cat.x - 65 || p.y > g.cat.y + 20, JSON.stringify(p));
});

test('la sortie au clavier annule la course même en descendant du canapé', () => {
  const events = [];
  const g = start(2, events);
  g.swap();
  api.runToCourt(g);
  g.tick(0.1);
  assert.equal(g.cat.pose, 'jump');
  g.direct(1, 0, 0.1, false);
  assert.equal(g.courtRun, null);
  g.tick(4);
  assert.ok(!events.some(([type]) => type === 'court'));
});

function ballMorning(events) {
  const g = start(1, events);
  Object.assign(g.state, { week: 2, minutes: 7 * 1440 + 420, court: { visits: 3, favorite: 'cheek' },
    surprises: ['court', 'race', 'human', 'race', 'human', 'court', 'race'] });
  g.wake();
  return g;
}

test('même après trois visites, la balle du matin dévale les marches et ouvre une visite libre', () => {
  const events = [];
  const g = ballMorning(events);
  const stairs = () => events.filter(([type, id]) => type === 'sound' && id === 'stairs').length;
  g.tick(0);
  assert.equal(stairs(), 0);
  assert.equal(api.entry(g), 'nose');
  g.tick(0.01);
  assert.equal(stairs(), 1);
  assert.ok(api.ball(g).x < 0);
  g.tick(2.3);
  assert.equal(stairs(), 1);
  assert.equal(api.ball(g).x, 480);
  assert.equal(api.entry(g), 'ball');
  api.runToCourt(g);
  assert.ok(g.cat.steps.some((step) => step.x === 550));
  g.tick(3);
  assert.ok(events.some(([type]) => type === 'court'));
  const v = gate(g);
  assert.ok(v.flat);
  v.exchange('ball');
  v.leave();
  assert.equal(g.state.court.visits, 3);
  assert.equal(g.applied('court'), true);
  assert.deepEqual(Object.keys(g.state.album), []);
  assert.equal(api.ball(g), null);
  assert.equal(api.entry(g), 'nose');
});

test('la balle du jour attend sur le tapis après reprise et disparaît à la nuit', () => {
  const g = ballMorning([]);
  g.tick(10);
  const resumed = api.restoreGame(JSON.stringify(g.state), () => {});
  assert.equal(api.entry(resumed), 'ball');
  resumed.tick(230);
  assert.equal(api.ball(resumed), null);
});

test('reprendre au réveil avant le premier tick conserve la descente de Biscotte', () => {
  const g = ballMorning([]);
  const events = [];
  const resumed = api.restoreGame(JSON.stringify(g.state), (...args) => events.push(args));
  assert.equal(api.entry(resumed), 'nose');
  resumed.tick(0.1);
  assert.ok(events.some(([type, id]) => type === 'sound' && id === 'stairs'));
  assert.ok(api.ball(resumed).x < 0);
});
