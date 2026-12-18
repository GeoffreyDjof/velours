'use strict';

const morning = 7 * 60;
const nightfall = 20 * 60 + 30;
const dayRate = (nightfall - morning) / 240;
const nightRate = (1440 - nightfall + morning) / 120;
const surpriseTypes = ['human', 'court', 'race'];
const firstPlan = [null, 'court', 'human', 'race', null, 'human', null];
const WILD_IDS = ['stack', 'rocket', 'socks', 'balloon', 'disco', 'simon', 'medley'];

function drawSurprises(rng, yesterday) {
  const pick = (list) => list[Math.floor(rng() * list.length)];
  function trio(previous, first) {
    const days = [...surpriseTypes];
    const start = pick(days.filter((id) => id !== previous && !(first && id === 'human')));
    const i = days.indexOf(start);
    [days[0], days[i]] = [days[i], days[0]];
    if (rng() < 0.5) [days[1], days[2]] = [days[2], days[1]];
    return days;
  }
  const early = trio(yesterday, true);
  const late = trio(early[2], false);
  // Insérer le doublon dans un intervalle libre, même à la jonction des deux trios.
  const extra = pick(surpriseTypes);
  const gaps = [0, 1, 2, 3].filter((i) => (late[i - 1] ?? early[2]) !== extra && late[i] !== extra);
  late.splice(pick(gaps), 0, extra);
  return early.concat(late);
}

function weekFields() {
  return {
    version: 2,
    minutes: morning,
    activeSeconds: 0,
    week: 1,
    weekDay: 1,
    surprises: [...firstPlan],
    evening: false,
    wild: { seen: [], best: {} },
    ended: false,
    applied: {},
    appointmentDone: false,
    helpTarget: null,
    firstPlayer: null,
    trust: 25,
    unlocked: { wash: false, cuddle: false },
    availableSeconds: 0,
    missedEvenings: 0,
    shared: false,
  };
}

function eventKey({ week, weekDay }, event) {
  return 'w' + week + '-d' + weekDay + '-' + event;
}

function unlockGestures(state) {
  if (state.trust >= 45) state.unlocked.wash = true;
  if (state.trust >= 60) state.unlocked.cuddle = true;
}

function fillMissing(target, defaults) {
  for (const [key, value] of Object.entries(defaults)) {
    if (target[key] === undefined) target[key] = value;
  }
}

function completeSave(state, defaults) {
  fillMissing(state, defaults);
  fillMissing(state.unlocked, defaults.unlocked);
  state.cats.forEach((cat, i) => {
    const initial = defaults.cats[i];
    fillMissing(cat, initial);
    fillMissing(cat.stats, initial.stats);
    fillMissing(cat.progress, initial.progress);
  });
  state.trust = clamp(state.trust, 25, 100);
}

function restoreWeek(state, rng = Math.random) {
  const minutes = state.minutes ?? morning;
  if (state.version === 1) {
    const defaults = newLife(rng);
    defaults.album = state.album ?? {};
    defaults.marks = state.marks ?? {};
    defaults.trust = clamp(state.bond ?? 25, 25, 45);
    defaults.muted = state.muted ?? false;
    if (state.welcome !== undefined) defaults.welcome = state.welcome;
    state = defaults;
  } else {
    const beforeNeighbour = state.appointmentDone === undefined;
    completeSave(state, lifeDefaults());
    if (state.cats.some((c) => !c.dreams)) dailyWishes(state, rng, true);
    if (beforeNeighbour) {
      const { scene, start } = rendezvous[state.weekDay - 1];
      if (secondsToday(minutes) >= start) state.applied[eventKey(state, scene)] = true;
    }
    if (state.weekDay === 2 && state.applied[eventKey(state, 'feather')])
      state.feather ??= newFeather(state, rng);
    replaceBirdWish(state);
    for (const c of state.cats) {
      // Les anciens lots pouvaient contenir deux lieux de la même pièce.
      if (!c.lastDreams.length) c.lastDreams = c.dreams.filter((id) => wishRooms.some((room) => room.includes(id)));
    }
  }
  for (const mark of Object.values(state.marks)) {
    if (mark.at === undefined) continue;
    mark.expiresAt = markExpiry(state, mark.at, minutes);
    delete mark.at;
  }
  unlockGestures(state);
  return state;
}

// Convertir les 565 minutes de l’ancien délai au rythme du jour et de la nuit,
// comme si le joueur restait éveillé. Un coucher ne change plus cette échéance.
function secondsAt(minutes) {
  return ((dayStart(minutes) - morning) / 1440) * 360 + secondsToday(minutes);
}

function secondsToday(minutes) {
  const elapsed = minutes - dayStart(minutes);
  const day = Math.min(elapsed, nightfall - morning);
  return day / dayRate + (elapsed - day) / nightRate;
}

function markExpiry(state, at = state.minutes, now = state.minutes) {
  return state.activeSeconds + secondsAt(at + 565) - secondsAt(now);
}

function lowestNeed(c) {
  return Object.keys(needs).reduce((a, b) => (c.stats[a] < c.stats[b] ? a : b));
}

function drawMouse(state, rng = Math.random, yesterday = state.mouse) {
  const bag = state.mouseBag;
  if (!bag.length) {
    bag.push(...mouseSpots);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    // Un échange suffit, même avec un générateur constant.
    const last = bag.length - 1;
    if (bag[last] === yesterday) {
      const j = Math.floor(rng() * last);
      [bag[last], bag[j]] = [bag[j], bag[last]];
    }
  }
  state.mouse = bag.pop();
}

function dailyWishes(state, rng = Math.random, restore = false) {
  // À la reprise, réserver les lieux déjà tirés et garder les gestes qui comptent encore.
  const taken = new Set(restore ? state.cats.flatMap((c) => c.dreams ?? []) : []);
  if (state.weekDay === 6) taken.add('bird');
  for (const c of state.cats) {
    if (restore && c.dreams) continue;
    if (!restore) {
      c.done = [];
      c.progress = { salon: 0, terrasse: 0 };
    }
    const yesterday = restore ? [] : c.lastDreams;
    c.lastDreams = wishRooms.map((room) => {
      const choices = room.filter((id) => !taken.has(id) && !yesterday.includes(id));
      const id = choices[Math.floor(rng() * choices.length)];
      taken.add(id);
      return id;
    });
    c.dreams = [foodAndWater[lowestNeed(c)], ...c.lastDreams];
    if (restore) c.done = c.done.filter((id) => c.dreams.includes(id));
  }
}

function replaceBirdWish(state) {
  if (state.weekDay !== 6) return;
  const { dreams, done } = state.cats[0];
  const index = dreams.indexOf('bird');
  if (index === -1) return;
  // Le soin du réveil occupe normalement la place du perchoir.
  dreams[index] = dreams.includes('perch') ? 'scratch' : 'perch';
  const completed = done.indexOf('bird');
  if (completed !== -1) done[completed] = dreams[index];
}

function dayStart(minutes) {
  return Math.floor((minutes - morning) / 1440) * 1440 + morning;
}

function countEvening(state, start, dt) {
  if (state.shared || state.availableSeconds >= 30) return;
  const evening = start + (18 * 60 - morning);
  if (state.minutes < evening) return;
  state.availableSeconds += Math.min(dt, (state.minutes - evening) / dayRate);
}

function closeEvening(state) {
  const eligible = !state.shared && state.availableSeconds >= 30 - 1e-8;
  state.missedEvenings = eligible ? state.missedEvenings + 1 : 0;
  if (state.missedEvenings >= 2) state.trust = Math.max(25, state.trust - 2);
  state.availableSeconds = 0;
  state.shared = false;
}
