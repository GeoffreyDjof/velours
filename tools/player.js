'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { Script } = require('node:vm');

const source = ['i18n', 'world', 'week', 'neighbour', 'human', 'court', 'race', 'life',
  'wild', 'wild-stack', 'wild-rocket', 'wild-socks', 'wild-balloon', 'wild-disco', 'wild-simon', 'wild-medley', 'save']
  .map((name) => readFileSync(require.resolve('../src/' + name + '.js'), 'utf8')).join('\n');
const script = new Script(source + `
  Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  ({ Life, newLife, validSave, restoreGame, Court, courtEntry, runToCourt, humanChoices, sceneAge,
    dreams: { WILD_IDS, wildDreams, wildRng, tonightDream, wildIntroSeconds, wildFinaleSeconds,
      createWildSession, advanceWild } })`);

function player(seed, onEvent) {
  // Isoler aussi les décisions autonomes de l'autre chat, qui utilisent Math.random.
  const api = script.runInNewContext({ seed, navigator: { language: 'fr' }, audio: { effect() {} } });
  function emit(type, value) {
    if (type === 'court') game.courtVisit = new api.Court(game);
    onEvent(type, value);
  }
  let game = new api.Life(api.newLife(), emit);
  return {
    get game() { return game; },
    validSave: api.validSave,
    dreams: api.dreams,
    reload(raw) { game = api.restoreGame(raw, emit); },
    playDay(profile) {
      if (profile === 'flâneur') game.tick(361);
      else {
        const attentive = profile === 'attentif';
        if (attentive) morning(game, api);
        wishes(game);
        if (attentive) {
          rest(game);
          until(game, () => api.sceneAge(game) >= -1e-8);
          game.rendezvous()[0]?.run();
        }
        until(game, () => game.canSleep());
        game.sleepUntilMorning();
      }
      assert.ok(game.state.evening, 'Fin de journée introuvable');
    },
  };
}

function until(g, ready) {
  for (let i = 0; i <= 3600; i++) {
    if (ready()) return;
    if (g.state.evening || g.ended) break;
    g.tick(0.1);
  }
  assert.fail(`S${g.state.week} J${g.weekDay} bloqué à ${g.hour} h en attendant ${ready}`);
}

function finish(g) {
  until(g, () => {
    if (g.hunt && Math.abs(g.aim - 0.5) <= g.margin) g.pounce();
    return !g.hunt && !g.cat.steps.length && !g.cat.task && !g.partner && !g.race.running && !g.courtReturn;
  });
}

function morning(g, api) {
  if (!g.surprise) return;
  g.tick(0.1); // Déclencher les animations du réveil.
  if (g.cat.room !== 'salon') {
    g.go(g.cat, 'in');
    finish(g);
  }
  if (g.surprise === 'human') {
    g.go(g.cat, 'human');
    finish(g);
    const paw = api.humanChoices(g).find((choice) => choice.id === 'humanPaw');
    assert.ok(paw, 'Chaussette non proposée');
    paw.run();
  } else if (g.surprise === 'court') {
    until(g, () => api.courtEntry(g) === 'ball');
    api.runToCourt(g);
    until(g, () => g.courtVisit);
    g.courtVisit.go('gate');
    g.courtVisit.exchange('ball');
    g.courtVisit.leave();
  } else {
    until(g, () => g.race.available && !g.race.blocked && g.race.planted === 3);
    if (g.state.week > 1) assert.ok(g.race.morningInvite);
    g.race.pick('scratch');
    g.race.pick('sofa');
  }
  finish(g);
  assert.ok(g.applied(g.surprise), 'Surprise manquée : ' + g.surprise);
}

function wishes(g) {
  for (const cat of g.state.cats) {
    if (g.cat !== cat) g.swap();
    for (const id of cat.dreams) {
      // Une piste demande trois gestes. Un lieu occupé peut aussi imposer de réessayer.
      for (let i = 0; i < 10 && !cat.done.includes(id); i++) {
        if (id === 'butterfly') until(g, () => g.butterflyAvailable);
        if (g.busy(g.other, id)) {
          g.swap();
          g.walk(g.cat, 815, 685);
          finish(g);
          g.swap();
        }
        g.go(cat, id);
        finish(g);
      }
      assert.ok(cat.done.includes(id), 'Envie manquée : ' + id);
    }
  }
}

function rest(g) {
  if (g.cat.room !== g.other.room) {
    g.call();
    finish(g);
  }
  g.social('rest');
  finish(g);
}

module.exports = player;
