'use strict';

// Début et durée en secondes actives depuis le réveil. L’invitation survit à la scène.
const rendezvous = [
  {
    jour: 1, start: 20, scene: 'shadow', id: 'filature', titre: 'meeting.filature.title', icon: 'bird',
    story: ({ skin, name }) => (skin ? skin === 'miso' : name === t('cat.miso'))
      ? 'meeting.filature.miso' : 'meeting.filature.plume',
  },
  {
    jour: 2, start: 120, scene: 'feather', id: 'piste', titre: 'meeting.piste.title', icon: 'feather',
    story: 'meeting.piste.story',
  },
  {
    jour: 3, start: 120, scene: 'rain', shock: true, id: 'au-sec', titre: 'meeting.au-sec.title', icon: 'drop',
    story: 'meeting.au-sec.story',
  },
  {
    jour: 4, start: 120, scene: 'bell', shock: true, id: 'courage', titre: 'meeting.courage.title', icon: 'house',
    caption: 'meeting.courage.caption', story: 'meeting.courage.story',
  },
  {
    jour: 5, start: 120, scene: 'coo', id: 'signature', titre: 'meeting.signature.title', icon: 'box',
    caption: 'meeting.signature.caption', story: 'meeting.signature.story',
  },
  {
    jour: 6, start: 240, scene: 'thunder', shock: true, id: 'vigie', titre: 'meeting.vigie.title', icon: 'moon',
    caption: 'meeting.vigie.caption', story: 'meeting.vigie.story',
  },
  {
    jour: 7, start: 120, scene: 'pair', id: 'recensement', titre: 'meeting.recensement.title', icon: 'bird',
    story: 'meeting.recensement.story',
  },
].map((r) => ({ ...r, duration: 60 }));

const refuges = ['den', 'box', 'bench'];

function sceneAge(game) {
  return secondsToday(game.state.minutes) - rendezvous[game.weekDay - 1].start;
}

function newFeather(state, rng) {
  return { variant: state.j1 ?? (rng() < 0.5 ? 'follow' : 'hide'), touches: 0 };
}

// Le dessin et la cible tactile suivent exactement la même trajectoire.
function featherPosition(game) {
  const { room } = game.cat;
  const [x, y] = places.pluck[room];
  const age = sceneAge(game);
  const toss = game.state.feather.toss;
  let dx, dy;
  if (toss?.room === room) {
    const f = clamp((age - toss.at) / 3, 0, 1);
    dx = (toss.x - x - 68) * (1 - f) + 52 * Math.sin(2 * Math.PI * f);
    dy = (toss.y - y) * (1 - f * f) - Math.min(205, toss.y - 100) * 4 * f * (1 - f);
  } else {
    const f = clamp(age / rendezvous[1].duration, 0, 1);
    dx = (1 - f) * ((room === 'terrasse' ? 862 : 1215) - x - 68) + 76 * Math.sin(f * 8 * Math.PI);
    dy = (1 - f) * (201 - y) + 11 * Math.sin(f * 16 * Math.PI);
  }
  const task = game.state.cats.find((c) => c.room === room && c.task?.id === 'pluck')?.task;
  const free = task ? Math.max(0, 1 - (task.duration - task.left) / 0.6) : 1;
  return { x: x + 68 + free * dx, y: y + free * dy };
}

function updateNeighbour(game) {
  const { scene, shock, caption } = rendezvous[game.weekDay - 1];
  if (sceneAge(game) < -1e-8 || game.applied(scene)) return;
  game.applyOnce(scene, () => {
    if (scene === 'feather') game.state.feather = newFeather(game.state, game.rng);
    if (shock) {
      for (const c of game.state.cats) {
        if (refuges.includes(c.stand) || (scene === 'rain' && c.room === 'salon')) continue;
        // Le plancher de l’invité protège du coût du partage, pas des bruits extérieurs.
        c.stats.calm = Math.max(0, c.stats.calm - (c.skin === 'miso' ? 8 : 12));
      }
    }
    if (caption) {
      game.emit('sound', scene);
      game.emit('notice', caption);
    }
  });
}

function neighbourChoices(game) {
  const { scene, icon } = rendezvous[game.weekDay - 1];
  if (game.ended || game.state.appointmentDone) return [];
  const c = game.cat;
  const outside = c.room === 'terrasse';
  const visit = (target, verb, glyph = icon, activity = target) => ({
    id: activity, verb: t(verb), icon: glyph,
    run() {
      game.scent = false;
      game.go(game.cat, target, false, activity);
    },
  });
  const watch = (verb) => visit(game.busy(game.other, 'bird') ? 'lookout' : 'bird', verb, 'bird');
  if (scene === 'thunder' && daytime(game.hour)) return game.applied('late') ? [] : [watch('visit.watch')];
  if (!game.applied(scene)) return [];
  // L’autre chat peut déjà occuper l’abri ou la caisse.
  const shelter = (outside ? ['bench', 'den', 'box'] : ['den', 'box', 'bench'])
    .find((spot) => !game.busy(game.other, spot));
  switch (scene) {
    case 'shadow':
      return [visit('shadow', 'visit.shadow'), visit(shelter, 'visit.hide', 'house', 'hide')];
    case 'feather':
      return [visit('pluck', 'visit.pluck')];
    case 'rain':
      return [outside ? visit('in', game.raining ? 'visit.in' : 'visit.dry') : visit('drops', 'visit.drops')];
    case 'bell':
      return [refuges.includes(c.stand) ? visit('stay', 'visit.stay') : visit(shelter, 'visit.shelter')];
    case 'coo':
      return [visit('cheek', 'visit.cheek')];
    case 'thunder':
      return [watch('visit.welcome')];
    case 'pair':
      return [visit('pair', 'visit.pair')];
  }
}

function chosenGesture(game, c, id, night, date = game.state) {
  const state = game.state;
  const today = date.week === state.week && date.weekDay === game.weekDay;
  if (id === 'water') game.remember('gorgee', c, date);
  if (id === 'rest') game.remember('politesse', c, date);
  if (id === 'chase' && today) {
    if (state.firstPlayer && state.firstPlayer !== c.skin) game.remember('relais', c, date);
    state.firstPlayer = c.skin;
  }
  const appointment = rendezvous[date.weekDay - 1];
  if (!game.applied(appointment.scene, date)) return;
  const matches = {
    shadow: id === 'shadow' || id === 'hide',
    feather: id === 'pluck',
    rain: id === 'in' || id === 'drops',
    bell: refuges.includes(id) || (id === 'stay' && refuges.includes(c.stand)),
    coo: id === 'cheek',
    thunder: (id === 'bird' || id === 'lookout') && night,
    pair: id === 'pair',
  };
  if (matches[appointment.scene]) {
    if (today) {
      state.appointmentDone = true;
      if (appointment.scene === 'shadow') state.j1 = id === 'shadow' ? 'follow' : 'hide';
    }
    game.remember(appointment.id, c, date);
  }
}
