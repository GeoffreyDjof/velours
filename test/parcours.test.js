'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const player = require('../tools/player.js');
const { perfect } = require('./wild-round.js');

const nights = ['stack', 'rocket', 'socks', 'balloon', 'disco', 'simon', 'medley'];

function playDream(p) {
  const { state } = p.game;
  const { activeSeconds, week, weekDay } = state;
  const previous = structuredClone(state.wild);
  const { id, wild } = p.dreams.tonightDream(state);
  assert.equal(wild, week > 1);
  assert.deepEqual(structuredClone(state.wild), previous);
  const session = p.dreams.createWildSession(p.game, id, wild, 7 * week + weekDay);
  const { round } = session;
  assert.equal(round.wild, wild);
  assert.ok(state.wild.seen.includes(id));
  let frames = 0;
  while (!round.done && frames < (round.duration + 6) * 60) {
    if (session.intro === p.dreams.wildIntroSeconds && !round.ending) perfect(id, round);
    p.dreams.advanceWild(session, state.wild, 1 / 60);
    frames++;
  }
  assert.equal(session.intro, p.dreams.wildIntroSeconds);
  assert.ok(round.done && round.ending && frames / 60 < round.duration + 6, id);
  assert.equal(round.elapsed, round.duration);
  assert.ok(Math.abs(round.finale - p.dreams.wildFinaleSeconds) < 1e-8);
  assert.ok(round.score > 0 && [1, 2, 3].includes(session.stars), id);
  assert.equal(session.record, round.score > (previous.best[id]?.score ?? 0));
  assert.equal(state.wild.best[id].score, Math.max(previous.best[id]?.score ?? 0, round.score));
  assert.deepEqual(new Set(state.wild.seen), new Set([...previous.seen, id]));
  for (const [key, best] of Object.entries(previous.best)) {
    assert.ok(state.wild.best[key].score >= best.score);
    assert.ok(state.wild.best[key].stars >= best.stars);
  }
  assert.equal(state.activeSeconds, activeSeconds);
  return id;
}

function reloadMoon(p) {
  const raw = JSON.stringify(p.game.state);
  const before = JSON.parse(raw);
  const saved = structuredClone(before);
  assert.ok(p.validSave(saved));
  // validSave peut aussi réparer les champs facultatifs.
  assert.deepEqual(structuredClone(saved), before);
  p.reload(raw);
  assert.ok(p.game.state.evening);
  assert.deepEqual(structuredClone(p.game.state.wild), before.wild);
  assert.deepEqual(p.dreams.tonightDream(p.game.state), p.dreams.tonightDream(saved));
}

function checkWeek(order) {
  assert.deepEqual(order.slice(0, 6).sort(), nights.slice(0, 6).sort());
  assert.equal(order[6], 'medley');
}

test('deux semaines attentives, avec une sauvegarde et une reprise à chaque lune', () => {
  const events = [];
  let saves = 0;
  const p = player(20261214, (type) => {
    if (type === 'save' && p.game.state.evening) saves++;
    if (type === 'moon' || type === 'epilogue') events.push(type);
  });
  let pages = 0, trust = p.game.state.trust;
  function progress() {
    const state = p.game.state;
    const count = Object.keys(state.album).length;
    assert.ok(count >= pages);
    assert.ok(state.trust >= trust);
    pages = count;
    trust = state.trust;
  }

  const surprises = ['court', 'human', 'race'];
  const seen = [new Set(), new Set(), new Set()];
  for (let week = 1; week <= 2; week++) {
    const plan = [...p.game.state.surprises], order = [];
    for (let day = 1; day <= 7; day++) {
      const g = p.game;
      assert.deepEqual([g.state.week, g.weekDay, g.hour, g.ended], [week, day, 7, false]);
      assert.equal(g.surprise, plan[day - 1]);
      const start = g.state.activeSeconds;
      p.playDay('attentif');
      assert.ok(g.state.activeSeconds > start && g.state.activeSeconds <= start + 360 + 1e-6);
      assert.deepEqual(events.splice(0), ['moon']);
      assert.equal(saves, (week - 1) * 7 + day);
      if (g.surprise) {
        assert.ok(g.applied(g.surprise));
        seen[week === 1 ? 0 : day <= 3 ? 1 : 2].add(g.surprise);
      }
      progress();
      order.push(playDream(p));
      reloadMoon(p);
      assert.deepEqual([...p.game.state.surprises], plan);
      progress();
      p.game.sunrise();
      assert.equal(p.game.state.evening, false);
      assert.equal(p.game.ended, day === 7);
      assert.deepEqual(events.splice(0), day === 7 ? ['epilogue'] : []);
      progress();
    }
    if (week === 1) assert.deepEqual(order, nights);
    else checkWeek(order);
    assert.equal(p.game.state.wild.seen.length, 7);
    p.game.anotherMorning();
    progress();
  }
  for (const half of seen) assert.deepEqual(half, new Set(surprises));
  assert.ok(pages > 0);
  assert.deepEqual([p.game.state.week, p.game.weekDay, p.game.hour, p.game.ended], [3, 1, 7, false]);
});

test('un soir sur deux sans rêver en S1, puis les sept rêves joués en S2', () => {
  const p = player(20, () => {});
  const order = [];
  for (let week = 1; week <= 2; week++) {
    for (let day = 1; day <= 7; day++) {
      p.playDay('attentif');
      if (week === 2) order.push(playDream(p));
      else if (day % 2 === 0) playDream(p);
      reloadMoon(p);
      p.game.sunrise();
    }
    if (week === 1) {
      assert.deepEqual([...p.game.state.wild.seen], ['rocket', 'balloon', 'simon']);
      p.game.anotherMorning();
    }
  }
  checkWeek(order);
  assert.deepEqual(new Set(p.game.state.wild.seen), new Set(nights));
});

test('reprise sans rêves au matin de la deuxième semaine, premier rêve le soir', () => {
  const raw = readFileSync('test/fixtures/v2-s2-surprises.json', 'utf8');
  assert.equal(JSON.parse(raw).wild, undefined);
  const p = player(16, () => {});
  p.reload(raw);
  assert.deepEqual([p.game.state.week, p.game.weekDay, p.game.hour, p.game.state.evening], [2, 3, 7, false]);
  assert.deepEqual(structuredClone(p.game.state.wild), { seen: [], best: {} });
  p.playDay('attentif');
  const id = playDream(p);
  assert.ok(nights.slice(0, 6).includes(id));
  reloadMoon(p);
  assert.deepEqual([...p.game.state.wild.seen], [id]);
});
