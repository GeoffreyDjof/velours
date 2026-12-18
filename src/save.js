'use strict';

const saveKey = 'velours-paris-v2';
let pendingBackup = null,
  backupSaved = false;

function validMouseBag(bag, mouse = places.mouse.dest[0]) {
  return Array.isArray(bag) && bag.length < mouseSpots.length &&
    new Set(bag).size === bag.length && bag.every((x) => mouseSpots.includes(x) && x !== mouse);
}

function validToss({ room, x, y, at }) {
  return ['salon', 'terrasse'].includes(room) && [x, y, at].every(Number.isFinite) &&
    x >= 0 && x <= W && y >= 0 && y <= H && at >= 0 && at <= rendezvous[1].duration;
}

function validFeather(feather) {
  const { variant, touches, toss, nose, peekAt } = feather;
  if (!Number.isInteger(touches) || touches < 0) return false;
  if (!touches || !toss || !validToss(toss)) delete feather.toss;
  if (variant === 'hide') {
    // Les premières sauvegardes du cache-cache n'avaient pas de plume sur le nez.
    return (!nose || (touches > 0 && ['miso', 'plume'].includes(nose))) && (!touches || Number.isFinite(peekAt));
  }
  if (variant !== 'follow' || touches > 3) return false;
  if (touches === 3 ? !['miso', 'plume'].includes(nose) : nose) return false;
  return true;
}

function validHuman(value, maxVisits) {
  const { firstGesture, visits, ball, hat } = value ?? {};
  const { x, y } = ball ?? {};
  const onRug = Number.isInteger(x) && Number.isInteger(y) && paperZones.some(([left, top, w, h]) =>
    x >= left && x < left + w && y >= top && y < top + h);
  return {
    firstGesture: ['cheek', 'paw'].includes(firstGesture) ? firstGesture : null,
    visits: Number.isInteger(visits) && visits >= 0 && visits <= maxVisits ? visits : 0,
    ball: onRug ? { x, y } : null,
    hat: ['miso', 'plume'].includes(hat) ? hat : null,
  };
}

function validWild(value) {
  const seen = Array.isArray(value?.seen) ? value.seen.filter((id) => WILD_IDS.includes(id)) : [];
  const best = {};
  for (const id of WILD_IDS) {
    const { stars, score } = value?.best?.[id] ?? {};
    if (!Number.isInteger(score) || score < 0 || score > 9999) continue;
    if (!Number.isInteger(stars) || stars < 1 || stars > 3) continue;
    const dream = wildDreams[id];
    best[id] = { stars: dream ? wildStars(dream, score) : stars, score };
  }
  return { seen: [...new Set(seen.reverse())].reverse(), best };
}

function validPlan(plan, week) {
  if (!Array.isArray(plan) || plan.length !== 7) return false;
  // Les parties à calendrier fixe suivaient le même calendrier toutes les semaines.
  if (firstPlan.every((id, i) => plan[i] === id)) return true;
  if (!(week > 1) || plan[0] === 'human') return false;
  if (![...plan].every((id, i) => surpriseTypes.includes(id) && id !== plan[i - 1])) return false;
  return new Set(plan.slice(0, 3)).size === 3 && new Set(plan.slice(3)).size === 3;
}

// Valider avant que la migration ne complète les champs absents.
function validSave(state) {
  if (![1, 2].includes(state?.version)) return false;
  if (!Array.isArray(state.cats) || state.cats.length !== 2) return false;
  if (state.version === 2 && ![0, 1].includes(state.active)) return false;
  for (const cat of state.cats) {
    if (!['miso', 'plume'].includes(cat?.skin) || !['salon', 'terrasse'].includes(cat.room)) return false;
    if (!Array.isArray(cat.dreams) || cat.dreams.length !== 3 ||
        !cat.dreams.every((id) => typeof id === 'string' && Object.hasOwn(wishes, id))) delete cat.dreams;
    if (!Array.isArray(cat.lastDreams) || cat.lastDreams.length > 2 ||
        !cat.lastDreams.every((id) => wishRooms.some((room) => room.includes(id)))) delete cat.lastDreams;
  }
  // Ces champs facultatifs peuvent être réparés sans écarter la partie.
  if (state.wild !== undefined) state.wild = validWild(state.wild);
  if (!validPlan(state.surprises, state.week)) delete state.surprises;
  if (state.ended || typeof state.evening !== 'boolean') delete state.evening;
  if (!['miso', 'plume'].includes(state.surpriseSkin)) delete state.surpriseSkin;
  if (state.applied !== undefined &&
      (!state.applied || typeof state.applied !== 'object' || Array.isArray(state.applied))) state.applied = {};
  if (state.race !== undefined) {
    const race = state.race && !Array.isArray(state.race) ? state.race : {};
    const { count, shortcut } = race;
    state.race = {
      count: Object.hasOwn(race, 'count') && Number.isInteger(count) && count >= 0 && count <= 99 ? count : 0,
      shortcut: Object.hasOwn(race, 'shortcut') && shortcut === true,
    };
  }
  if (state.court !== undefined) {
    const { favorite, visits } = state.court ?? {};
    state.court = {
      favorite: ['ball', 'cheek'].includes(favorite) ? favorite : null,
      visits: Number.isInteger(visits) && visits >= 0 && visits <= 3 ? visits : 0,
    };
  }
  if (state.human !== undefined) state.human = validHuman(state.human, state.week > 1 ? 3 : 2);
  if (!mouseSpots.includes(state.mouse)) delete state.mouse;
  if (!validMouseBag(state.mouseBag, state.mouse)) delete state.mouseBag;
  if (typeof state.mousePending !== 'boolean') delete state.mousePending;
  if (![null, 'follow', 'hide'].includes(state.j1)) delete state.j1;
  if (state.feather != null && (state.weekDay !== 2 || !validFeather(state.feather))) delete state.feather;
  if (!state.misses || typeof state.misses !== 'object' || Array.isArray(state.misses) ||
      !Object.values(state.misses).every(Number.isFinite)) delete state.misses;
  return true;
}

function restoreGame(raw, emit) {
  try {
    const state = JSON.parse(raw);
    if (validSave(state)) return new Life(state, emit);
  } catch {
    // Une erreur de restauration doit préserver le texte original, comme un JSON illisible.
  }
  pendingBackup = raw;
  saveBackup();
}

function saveBackup() {
  if (pendingBackup === null) return;
  const key = saveKey + '-backup';
  const current = localStorage.getItem(key);
  if (current !== pendingBackup) {
    if (current !== null) localStorage.setItem(key + '-prev', current);
    localStorage.setItem(key, pendingBackup);
  }
  pendingBackup = null;
  backupSaved = true;
}
