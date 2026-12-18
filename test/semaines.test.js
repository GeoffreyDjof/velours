'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const source = ['i18n', 'world', 'week', 'neighbour', 'human', 'court', 'race', 'life', 'ui', 'save', 'icons', 'moon']
  .map((file) => readFileSync('src/' + file + '.js', 'utf8')).join('\n');
const api = runInNewContext(source + `
  Math.random = () => 0.4;
  ({ Life, newLife, validSave, restoreGame, humanDays, humanPresent, pretending, suggest,
     ballDay, validPlan, moments: state => dayMoments(state) })`, { navigator: { language: 'fr' } });

const first = [null, 'court', 'human', 'race', null, 'human', null];
const mixed = ['court', 'human', 'race', 'human', 'court', 'race', 'human'];
function start(events = [], rng) {
  return new api.Life(api.newLife(), (...args) => events.push(args), rng);
}

function checkWeek(plan, previous = null) {
  assert.equal(plan?.length, 7);
  for (const half of [plan.slice(0, 3), plan.slice(3)])
    assert.deepEqual(new Set(half), new Set(['court', 'human', 'race']));
  assert.notEqual(plan[0], 'human');
  for (const day of plan) {
    assert.notEqual(day, previous);
    previous = day;
  }
}

function fourWeeks(rng) {
  const g = start([], rng);
  for (let week = 2; week <= 5; week++) {
    const yesterday = g.state.surprises?.[6];
    Object.assign(g.state, { ended: true, weekDay: 7, minutes: (week - 1) * 10080 + 420 });
    g.anotherMorning();
    assert.equal(g.state.week, week);
    assert.ok(api.validPlan(g.state.surprises, week));
    checkWeek(g.state.surprises, yesterday);
  }
  return g.state.surprises;
}

test('la première semaine garde les quatre rendez-vous du calendrier initial', () => {
  assert.deepEqual(structuredClone(api.newLife().surprises), first);
});

test('mille graines en semaines 2 à 5 mélangent les deux moitiés sans doublon à la jonction', () => {
  const plans = new Set();
  const repeatedDays = new Set();
  for (let seed = 1; seed <= 1000; seed++) {
    let n = seed;
    const plan = fourWeeks(() => (n = n * 16807 % 2147483647) / 2147483647);
    plans.add(plan.join());
    const late = plan.slice(3);
    late.forEach((id, i) => {
      if (late.indexOf(id) !== late.lastIndexOf(id)) repeatedDays.add(i + 4);
    });
  }
  assert.ok(plans.size > 10);
  assert.deepEqual(repeatedDays, new Set([4, 5, 6, 7]));
});

for (const value of [0, 0.5, 0.999]) {
  test('un tirage constant de ' + value + ' donne quatre semaines valides', () => fourWeeks(() => value));
}

test('le dernier des trois matins du maître est celui du faux sommeil', () => {
  const g = start();
  assert.deepEqual([...api.humanDays(g.state)], [3, 6]);
  Object.assign(g.state, { week: 2, surprises: mixed });
  assert.deepEqual([...api.humanDays(g.state)], [2, 4, 7]);
  for (let day = 1; day <= 7; day++) {
    Object.assign(g.state, { weekDay: day, minutes: (6 + day) * 1440 + 420 });
    assert.equal(api.humanPresent(g), [2, 4, 7].includes(day));
    assert.equal(api.pretending(g), day === 7);
  }
});

test('la v2 à calendrier fixe en semaine 2 garde son calendrier, son carnet et ses fanions', () => {
  const raw = readFileSync('test/fixtures/v2-s2-fanions.json', 'utf8');
  const g = api.restoreGame(raw, () => {});
  assert.equal(g.state.week, 2);
  assert.equal(g.weekDay, 2);
  assert.equal(g.state.race.count, 1);
  assert.deepEqual(structuredClone(g.state.album), JSON.parse(raw).album);
  assert.deepEqual([...g.state.surprises], first);
  assert.equal(g.state.evening, false);
  const resumed = api.restoreGame(JSON.stringify(g.state), () => {});
  assert.deepEqual([...resumed.state.surprises], first);
  Object.assign(resumed.state, { weekDay: 7, ended: true, minutes: 20580 });
  resumed.anotherMorning();
  checkWeek(resumed.state.surprises);
  g.state.surprises = mixed;
  const again = api.restoreGame(JSON.stringify(g.state), () => {});
  assert.deepEqual([...again.state.surprises], mixed);
});

test('un plan absent ou malformé retrouve le calendrier fixe sans perdre la partie', () => {
  for (const bad of [undefined, null, {}, { length: 7 }, 'court', 7, [], mixed.slice(1), [...mixed, 'race'],
    Array(7).fill(null), Array(7).fill('human'), [null, ...mixed.slice(1)],
    ['human', 'court', ...mixed.slice(2)], ['court', 'human', 'court', ...mixed.slice(3)],
    [...mixed.slice(0, 3), 'race', 'court', 'race', 'human'], [...mixed.slice(0, 5), 'human', 'court'],
    ...['__proto__', 'constructor', 'dog', 0, {}, ['race']].map((x) => [x, ...mixed.slice(1)])]) {
    for (const week of [1, 2]) {
      const state = { ...api.newLife(), week, trust: 61, surprises: bad };
      assert.equal(api.validPlan(bad, week), false);
      assert.ok(api.validSave(state));
      assert.equal(state.surprises, undefined);
      const g = api.restoreGame(JSON.stringify({ ...state, surprises: bad }), () => {});
      assert.equal(g.state.trust, 61);
      assert.deepEqual([...g.state.surprises], first);
    }
  }
});

test('seule la première semaine refuse un tirage pourtant équilibré', () => {
  const state = { ...api.newLife(), weekDay: 4, minutes: 4740, surprises: mixed };
  const g = api.restoreGame(JSON.stringify(state), () => {});
  assert.equal(g.weekDay, 4);
  assert.deepEqual([...g.state.surprises], first);
  for (const week of [1, 2, 5]) {
    assert.ok(api.validPlan(first, week));
    assert.equal(api.validPlan(mixed, week), week > 1);
  }
});

test('seul un booléen conserve la pause du soir', () => {
  for (const evening of [undefined, null, {}, [], '__proto__', 1, 'true', true, false]) {
    const raw = JSON.stringify({ ...api.newLife(), evening });
    assert.equal(api.restoreGame(raw, () => {}).state.evening, evening === true);
  }
});

test('le dernier pas de la nuit suspend le temps et les deux chats, même sur un grand tick', () => {
  const events = [];
  const g = start(events);
  g.tick(950);
  assert.equal(g.state.evening, true);
  assert.equal(g.weekDay, 1);
  assert.equal(g.state.minutes, 1860);
  assert.ok(Math.abs(g.time - 360) < 1e-6);
  const frozen = JSON.stringify(g.state);
  g.tick(600);
  assert.equal(JSON.stringify(g.state), frozen);
  assert.deepEqual(events.filter(([type]) => type === 'moon'), [['moon']]);
  assert.equal(events.at(-2)[0], 'save');
});

test('Dormir donne trente points une seule fois et garde le jour jusqu’au soleil', () => {
  const g = start();
  g.state.minutes = 1230;
  g.cat.stats.energy = 20;
  g.other.stats.energy = 68;
  api.suggest(g).find((a) => a.id === 'bedtime').run();
  assert.equal(g.state.evening, true);
  assert.equal(g.canSleep(), false);
  g.sleepUntilMorning();
  assert.deepEqual([g.cat.stats.energy, g.other.stats.energy], [50, 98]);
  assert.equal(g.weekDay, 1);
  assert.equal(g.state.minutes, 1230);
});

for (const sleep of [true, false]) {
  test('après reprise le soleil passe exactement un matin ' + (sleep ? 'avec coucher' : 'sans coucher'), () => {
    const g = start();
    g.state.minutes = 1859;
    if (sleep) g.sleepUntilMorning();
    else g.tick(1);
    const resumed = api.restoreGame(JSON.stringify(g.state), () => {});
    resumed.tick(600);
    assert.ok(resumed.state.evening);
    assert.equal(resumed.state.minutes, g.state.minutes);
    resumed.sunrise();
    resumed.sunrise();
    assert.equal(resumed.state.evening, false);
    assert.equal(resumed.weekDay, 2);
    assert.equal(resumed.state.minutes, 1860);
  });
}

test('la lune du J7 attend le soleil avant de demander l’épilogue', () => {
  const events = [];
  const g = start(events);
  Object.assign(g.state, { weekDay: 7, minutes: 6 * 1440 + 1230 });
  g.sleepUntilMorning();
  assert.equal(g.ended, false);
  assert.ok(g.state.evening);
  g.sunrise();
  assert.equal(g.ended, true);
  assert.equal(g.state.evening, false);
  assert.equal(events.at(-1)[0], 'epilogue');
});

function moments(g) {
  const before = JSON.stringify(g.state);
  const pair = structuredClone(api.moments(g.state));
  assert.equal(JSON.stringify(g.state), before);
  assert.equal(pair.length, 2);
  assert.notDeepEqual(pair[0], pair[1]);
  return pair;
}

test('les pages récentes des deux chats priment sur les envies et les pages des autres dates', () => {
  const g = start();
  g.state.week = 2;
  g.cat.done = ['water'];
  g.remember('bird', g.other);
  g.remember('box', g.cat);
  g.remember('piste', g.cat);
  g.remember('court', g.other, { week: 1, weekDay: 1 });
  g.remember('human', g.cat, { week: 2, weekDay: 2 });
  assert.deepEqual(moments(g).map((m) => [m.id, m.skin, m.icon, m.room]), [
    ['piste', 'miso', 'feather', 'salon'], ['bird', 'plume', 'bird', 'terrasse'],
  ]);
});

test('une surprise déjà au carnet passe avant les envies sans répéter la page du jour', () => {
  const g = start();
  g.state.weekDay = 2;
  g.state.applied['w1-d2-court'] = true;
  g.other.done = ['meal'];
  assert.deepEqual(moments(g).map((m) => [m.icon, m.room]), [['redBall', 'cour'], ['fish', 'salon']]);
  g.remember('court', g.cat);
  assert.deepEqual(moments(g).map((m) => m.icon), ['redBall', 'fish']);
});

test('le dessin garde le chat du geste même après changement de chat et reprise', () => {
  const g = start();
  g.remember('human', g.other);
  Object.assign(g.state, { weekDay: 3, minutes: 3300 });
  g.begin(g.cat, 'humanPaw');
  g.tick(5);
  g.swap();
  const resumed = api.restoreGame(JSON.stringify(g.state), () => {});
  assert.equal(moments(resumed)[0].skin, 'miso');
  assert.equal(moments(resumed)[0].icon, 'sock');
});

test('les envies de chaque chat complètent les dessins, sans surprise non réalisée', () => {
  const g = start();
  g.state.weekDay = 4;
  g.state.applied['w1-d3-race'] = true;
  g.cat.done = ['water', 'scratch'];
  g.other.done = ['grass'];
  assert.deepEqual(moments(g).map((m) => [m.skin, m.icon]), [['miso', 'drop'], ['plume', 'leaf']]);
});

test('une journée tranquille montre les deux chats endormis, même si une seule envie est réalisée', () => {
  const g = start();
  assert.deepEqual(moments(g).map((m) => [m.id, m.skin]), [['sleep', 'miso'], ['sleep', 'plume']]);
  g.other.done = ['meal'];
  assert.deepEqual(moments(g).map((m) => [m.id, m.skin]), [['meal', 'plume'], ['sleep', 'miso']]);
});

test('le troisième matin du maître reste compté après reprise', () => {
  const g = start();
  Object.assign(g.state, { week: 2, surprises: mixed });
  for (const weekDay of [2, 4, 7]) {
    Object.assign(g.state, { weekDay, minutes: (6 + weekDay) * 1440 + 420 });
    g.wake();
  }
  assert.equal(g.state.human.visits, 3);
  const resumed = api.restoreGame(JSON.stringify(g.state), () => {});
  assert.equal(resumed.state.human.visits, 3);
  assert.ok(resumed.humanSeen);
});

test('la première gorgée et l’envie de boire ne font pas deux dessins identiques', () => {
  const g = start();
  g.cat.dreams = ['water', 'scratch', 'bird'];
  g.begin(g.cat, 'water');
  g.finish(g.cat);
  assert.deepEqual(moments(g).map((m) => m.id), ['gorgee', 'sleep']);
});

test('à 6 h 59 la chasse et le repos de l’autre chat prennent fin sous la lune', () => {
  const g = start();
  g.state.minutes = 1859;
  g.begin(g.cat, 'mouse');
  g.begin(g.other, 'nap');
  assert.equal(g.hunt.id, 'mouse');
  assert.equal(g.other.task.id, 'nap');
  g.tick(1);
  assert.ok(g.state.evening);
  assert.equal(g.hunt, null);
  g.sunrise();
  assert.ok(g.available());
  const actions = api.suggest(g).map((a) => a.id);
  assert.ok(actions.length && !actions.includes('pounce'));
});

test('la fin de nuit coupe aussi le flair', () => {
  const g = start();
  g.state.minutes = 1859;
  g.scent = true;
  g.tick(1);
  assert.equal(g.scent, false);
});

test('après deux pages de Miso, le second dessin préfère une envie ou une surprise de Plume', () => {
  const g = start();
  g.state.weekDay = 2;
  g.remember('box', g.cat);
  g.remember('gorgee', g.cat);
  g.other.done = ['grass'];
  const pair = () => moments(g).map((m) => [m.id, m.skin]);
  assert.deepEqual(pair(), [['gorgee', 'miso'], ['grass', 'plume']]);
  g.markSurprise('court', g.other);
  assert.deepEqual(pair(), [['gorgee', 'miso'], ['court', 'plume']]);
});

test('deux moments de Miso seuls donnent un portrait puis une scène avec Plume en témoin', () => {
  const g = start();
  g.remember('box', g.cat);
  g.remember('gorgee', g.cat);
  assert.deepEqual(moments(g).map((m) => [m.id, m.skin, m.duo, !!m.witness]), [
    ['gorgee', 'miso', false, false], ['box', 'miso', false, true],
  ]);
});

test('sur la lune, seul le témoin est petit et estompé en arrière-plan', () => {
  const cats = [];
  const g = {
    globalAlpha: 1, save() { this.alpha = this.globalAlpha; }, restore() { this.globalAlpha = this.alpha; },
    beginPath() {}, ellipse() {}, fill() {}, translate() {}, scale(x) { this.size = x; },
  };
  const pair = runInNewContext(readFileSync('src/moon.js', 'utf8') + '\nmomentPair', {
    tau: 2 * Math.PI,
    drawCat: (ctx, { skin, pose }) => cats.push([skin, pose, ctx.size, ctx.globalAlpha]),
  });
  pair(g, 'miso', 'box', true);
  pair(g, 'plume', 'race', false);
  assert.deepEqual(cats, [
    ['plume', 'watch', 0.5, 0.8], ['miso', 'watch', 0.94, 1],
    ['miso', 'sprint', 0.84, 1], ['plume', 'sprint', 0.84, 1],
  ]);
});

function secondLabel(game, language) {
  const html = runInNewContext(source + '\nmoonPanel(dayMoments(game.state))', { game, navigator: { language } });
  return [...html.matchAll(/<canvas [^>]*aria-label="([^"]+)"/g)][1][1];
}

for (const [lang, solo, pair] of [
  ['fr', 'Miso · Pile à ma taille', 'Miso et Plume · Politesse'],
  ['en', 'Miso · Just My Size', 'Miso and Plume · Manners'],
]) {
  test('le second dessin nomme uniquement le chat du carton et les deux chats du repos · ' + lang, () => {
    const g = start();
    g.remember('box', g.cat);
    g.remember('gorgee', g.cat);
    assert.equal(secondLabel(g, lang), solo);
    g.remember('politesse', g.cat);
    g.remember('bird', g.cat);
    assert.equal(secondLabel(g, lang), pair);
  });
}

test('les moments partagés du second dessin restent des duos sans témoin', () => {
  for (const id of ['politesse', 'cuddle', 'wash', 'relais', 'race']) {
    const g = start();
    if (id === 'race') g.state.applied['w1-d1-play'] = true;
    g.remember(id, g.cat);
    g.remember('gorgee', g.cat);
    const second = moments(g)[1];
    assert.deepEqual([second.id, second.duo, !!second.witness], [id, true, false]);
  }
});

test('la politesse montre les deux chats avec un cœur, même après un autre repos sans nouvelle page', () => {
  const g = start();
  g.social('rest');
  g.tick(12);
  const [first] = moments(g);
  assert.deepEqual([first.id, first.duo, first.icon], ['politesse', true, 'heart']);
  g.state.minutes = 1230;
  g.sleepUntilMorning();
  g.sunrise();
  g.social('rest');
  g.tick(12);
  assert.ok(moments(g)[0].duo);
});

test('la course à deux montre les deux coureurs, même sur le premier dessin', () => {
  const g = start();
  Object.assign(g.state, { weekDay: 4, minutes: 4740 });
  g.race.pick('sofa');
  g.race.pick('box');
  g.tick(14);
  const [race] = moments(g);
  assert.deepEqual([race.id, race.duo], ['race', true]);
});

test('une journée sans geste donne deux lits distincts et les mêmes dessins à la reprise', () => {
  const g = start();
  const pair = moments(g);
  assert.deepEqual(pair.map((m) => [m.skin, m.bed, m.duo]), [['miso', 'sofa', false], ['plume', 'box', false]]);
  assert.deepEqual(moments(api.restoreGame(JSON.stringify(g.state), () => {})), pair);
});

test('une fin de semaine avec evening au J3 permet de continuer depuis l’épilogue', () => {
  const state = { ...api.newLife(), weekDay: 3, minutes: 3300, ended: true, evening: true };
  const raw = JSON.stringify(state);
  assert.ok(api.validSave(state));
  assert.ok(!Object.hasOwn(state, 'evening'));
  const g = api.restoreGame(raw, () => {});
  assert.equal(g.state.evening, false);
  assert.equal(g.ended, true);
  g.anotherMorning();
  assert.deepEqual([g.state.week, g.weekDay, g.state.minutes], [2, 1, 10500]);
  g.tick(1);
  assert.ok(g.time > 0);
});

test('la lune à 9 h 30 au J2 se lève à 7 h au J3, le maître est là', () => {
  const raw = JSON.stringify({ ...api.newLife(), weekDay: 2, minutes: 1440 + 570, evening: true });
  const g = api.restoreGame(raw, () => {});
  g.sunrise();
  assert.equal(g.weekDay, 3);
  assert.equal(g.state.minutes, 3300);
  assert.ok(api.humanPresent(g));
});

for (const skin of ['dog', '__proto__']) {
  test('un pelage de surprise invalide laisse le dessin au chat actif · ' + skin, () => {
    const state = { ...api.newLife(), weekDay: 2, minutes: 1860, active: 1, surpriseSkin: skin };
    state.applied['w1-d2-court'] = true;
    const g = api.restoreGame(JSON.stringify(state), () => {});
    assert.ok(!Object.hasOwn(g.state, 'surpriseSkin'));
    assert.equal(moments(g)[0].skin, 'plume');
  });
}

test('le chat de la surprise n’est plus mémorisé au réveil suivant', () => {
  const g = start();
  Object.assign(g.state, { weekDay: 2, minutes: 2670 });
  g.markSurprise('court', g.other);
  g.sleepUntilMorning();
  assert.equal(g.state.surpriseSkin, 'plume');
  g.sunrise();
  assert.ok(!Object.hasOwn(g.state, 'surpriseSkin'));
});

for (const [id, day] of [['court', 1], ['race', 3]]) {
  test('la surprise ne réapparaît pas au dernier pas de la nuit · ' + id, () => {
    const g = start();
    Object.assign(g.state, { week: 2, weekDay: day, minutes: (6 + day) * 1440 + 420, surprises: mixed });
    g.state.court.visits = 3;
    const visible = () => id === 'court' ? api.ballDay(g) : g.race.morningInvite;
    assert.equal(visible(), true);
    g.state.minutes += 1439;
    g.tick(1);
    assert.ok(g.state.evening);
    assert.equal(visible(), false);
  });
}
