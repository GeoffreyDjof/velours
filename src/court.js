'use strict';

function resetCourt(game, waking = game.atWake) {
  game.courtRun = game.courtVisit = null;
  game.courtTouched = false;
  game.courtGains = {};
  game.courtReturn = null;
  game.ballStart = waking && game.surprise === 'court' && ballDay(game) ? Infinity : -Infinity;
  game.wetSteps = { miso: 0, plume: 0 };
  game.prints = [];
}

function updateCourt(game, dt) {
  if (game.ballStart === Infinity) {
    game.ballStart = game.time - dt;
    game.emit('sound', 'stairs');
  }
  while (game.prints.length && game.time - game.prints[0].at >= 20 - 1e-8) game.prints.shift();
}

function ballDay(game) {
  const first = !game.state.court.visits && (game.state.week > 1 || game.weekDay >= 2);
  const today = game.state.week > 1 && game.surprise === 'court' && !game.applied('court');
  return !game.state.evening && (first || today) && daytime(game.hour);
}

const ballDelay = 0.8, ballDuration = 1.4;
function ballRoll(game) {
  return clamp((game.time - game.ballStart - ballDelay) / ballDuration, 0, 1);
}

function courtEntry(game) {
  if (game.cat.room !== 'salon' || !daytime(game.hour)) return null;
  if (ballDay(game) && ballRoll(game) === 1) return 'ball';
  return game.state.court.visits ? 'nose' : null;
}

function runToCourt(game, entry = courtEntry(game)) {
  if (!entry || game.courtRun) return;
  game.courtTouched = true;
  game.scent = false;
  game.walk(game.cat, 90, 665, 'sprint');
  // Seul ce pas précis ouvre le panneau. Une interruption ne laisse rien dans la v2.
  game.courtRun = game.cat.steps.at(-1);
  game.courtRun.entry = entry;
  if (entry === 'ball') {
    // Rejoindre la balle même si le chat se trouve déjà près de la sortie.
    game.cat.steps.splice(-1, 0, { x: 550, y: 742, mode: 'sprint' });
    game.chaseStart = game.time;
  }
}

function courtStory(game) {
  return t(memories.court[game.state.court.visits === 3 ? 4 : 3]);
}

class Court {
  constructor(game) {
    this.game = game;
    this.place = 'door';
    this.from = 'door';
    this.age = 0;
    const day = game.courtGains[eventKey(game.state, 'court')] ??= {};
    this.gains = day[game.cat.skin] ??= { puddle: 3, ball: 3, cheek: 1 };
  }

  get stuck() {
    return this.game.state.court.visits === 2 && !this.game.applied('court');
  }

  get flat() {
    return this.game.state.court.visits === 3;
  }

  get popping() {
    return this.pop && this.age < 1.4;
  }

  get choices() {
    if (this.stuck) return ['ball'];
    return this.offer === 'cheek' ? ['cheek', 'ball'] : ['ball', 'cheek'];
  }

  gain(id, need, amount) {
    if (!this.gains[id]) return;
    this.gains[id]--;
    this.game.change(this.game.cat, need, amount);
  }

  go(place) {
    if (this.popping) return;
    const g = this.game;
    this.from = this.place;
    this.place = place;
    this.age = 0;
    this.gesture = null;
    this.pop = false;
    if (place === 'gate') {
      const previous = g.state.court.visits - (g.applied('court') ? 1 : 0);
      this.offer = previous > 0 ? g.state.court.favorite : null;
      g.emit('sound', 'snuffle');
    } else if (place === 'puddle') {
      g.wetSteps[g.cat.skin] = 6;
      this.gain(place, 'play', 6);
      g.emit('sound', 'splash');
      g.emit('save');
    } else if (place === 'mat') {
      g.wetSteps[g.cat.skin] = 0;
      g.emit('sound', 'rustle');
    }
  }

  exchange(id) {
    if (this.popping) return;
    if (this.place !== 'gate' || !this.choices.includes(id)) return;
    const g = this.game;
    const { court } = g.state;
    this.from = 'gate';
    this.gesture = id;
    this.age = 0;
    this.pop = this.stuck;
    if (id === 'ball') this.gain(id, 'play', 8);
    else this.gain(id, 'calm', 10);
    g.emit('sound', this.pop ? 'squeak' : id === 'ball' ? 'land' : 'snuffle');
    if (!this.pop) court.favorite = id;
    if (!g.applied('court')) {
      g.markSurprise('court', g.cat);
      this.first = court.visits === 0;
      if (!this.flat) {
        court.visits++;
        g.remember('court', g.cat);
      }
    }
    g.emit('save');
  }

  leave() {
    const g = this.game;
    g.courtVisit = null;
    Object.assign(g.cat, { x: 90, y: 665, dir: 1, idle: 0 });
    const wet = g.wetSteps[g.cat.skin] > 0;
    if (this.first || wet) {
      // Laisser le temps de voir la vitre puis de revenir au bord gauche avant de marcher.
      g.courtReturn = { start: g.time, mist: this.first, wet, walkAt: g.time + (this.first ? 2.1 : 0) };
      if (this.first) g.emit('sound', 'snuffle');
      if (wet) g.cat.phase = Math.PI / 2;
    }
    if (this.notice) g.emit('notice', 'notice.memory', { id: this.notice });
    g.emit('save');
  }
}

function returnFromCourt(game) {
  const { walkAt, wet } = game.courtReturn;
  const age = game.time - walkAt;
  if (age < 0) return;
  const c = game.cat;
  if (wet) {
    // Six petits pas de 30 px en deux secondes.
    const done = age >= 2 - 1e-8;
    game.stride(c, { x: done ? 270 : 90 + 90 * age, y: 665 }, 'walk', 60);
    if (!done) return;
    c.pose = 'idle';
  }
  game.courtReturn = null;
}

// Une demi-foulée par empreinte, même si plusieurs appuis tombent dans le même tick.
function wetStride(game, c, next, phase) {
  if (c.room !== 'salon' || !game.wetSteps[c.skin]) return;
  const angle = Math.atan2(next.y - c.y, next.x - c.x);
  for (let i = Math.floor(c.phase / Math.PI) + 1; i * Math.PI <= phase && game.wetSteps[c.skin]; i++) {
    const f = (i * Math.PI - c.phase) / (phase - c.phase);
    // Les pattes arrière se détachent du cercle de sélection pendant les petits pas.
    const returning = game.courtReturn && c === game.cat;
    const side = (i % 2 ? -13 : 13) + (returning ? 20 : 0);
    const back = returning ? 31 : 0;
    game.prints.push({
      x: c.x + (next.x - c.x) * f - side * Math.sin(angle) - back,
      y: c.y + (next.y - c.y) * f + side * Math.cos(angle),
      at: game.time, angle,
    });
    game.wetSteps[c.skin]--;
  }
}

// Les cibles sont agrandies du côté libre du tapis et de la vitre.
function courtHit(entry) {
  let size = mobile ? Math.max(84, minSpotWidth, minSpotHeight) : 84;
  // Au flair les boutons masqués gardent leurs dimensions dans le style.
  if (entry === 'nose') {
    const world = $('#world').getBoundingClientRect();
    size = Math.max(size, Math.ceil(54 * W / world.width), Math.ceil(54 * H / world.height));
    const bottom = parseFloat($('[data-spot="sun"]').style.top) - 1;
    return [Math.max(981, 1040 - size / 2), bottom - size, size, size];
  }
  const mouse = $('[data-spot="mouse"]').style;
  const top = parseFloat(mouse.top) + parseFloat(mouse.height) + 1;
  return [480 - size / 2, Math.max(top, 760 - size / 2), size, size];
}

function buildCourtSpot() {
  const entry = courtEntry(game);
  if (!entry || game.courtRun) return;
  if (game.state.court.visits) addCourtSpot('nose');
  if (entry === 'ball') addCourtSpot('ball');
}

function addCourtSpot(entry) {
  const hit = courtHit(entry);
  if (entry === 'nose') {
    // Réserver le coin inférieur de la vitre, à gauche du bouton Terrasse.
    const out = $('[data-spot="out"]');
    const left = hit[0] + hit[2] + 1;
    const [x, y, w] = places.out.hit;
    placeButton(out, left, y, x + w - left, places.out.hit[3]);
    out.firstChild.style.left = places.out.pin[0] - left + 'px';
    if (mobile) {
      out.firstChild.style.left = '12px';
      out.firstChild.style.top = '205px';
      out.firstChild.style.transform = 'translateY(-50%)';
    }
    const upper = newSpot(out.ariaLabel, [x, y, left - x, hit[1] - y - 1], out.onclick, 'upper-glass');
    upper.style.left = x + 'px';
    upper.style.width = left - x + 'px';
    upper.tabIndex = -1;
    upper.setAttribute('aria-hidden', 'true');
  }
  const label = entry === 'ball' ? t('place.courtBall') : t('place.courtNose', { name: t('dog.name') });
  const button = newSpot(label, hit, () => interact(() => runToCourt(game, entry)), 'court-' + entry);
  if (entry === 'ball') button.innerHTML = icon('redBall');
  else if (!game.applied('court')) {
    button.classList.add('calling');
    button.style.setProperty('--nose-x', 1040 - hit[0] + 'px');
    button.style.setProperty('--nose-y', 404 - hit[1] + 'px');
  }
  tip(button, label);
}

function courtPanel() {
  return '<canvas id="court"></canvas><div id="courtButtons"></div><b id="squeak" role="status" hidden></b>';
}

function showCourt() {
  game.courtVisit = new Court(game);
  $('#court').ariaLabel = t('court.title');
  $('#squeak').textContent = t('court.squeak');
  courtButtons();
  courtArt.paint(game.courtVisit);
}

function courtButtons() {
  const visit = game.courtVisit;
  const buttons = $('#courtButtons');
  buttons.replaceChildren();
  function add(id, glyph, label) {
    const b = document.createElement('button');
    b.dataset.court = id;
    b.ariaLabel = label;
    if (visit.place === 'gate' && !visit.gesture && !visit.stuck && visit.offer === id)
      b.className = 'preferred';
    if (id === 'ball' && visit.stuck) b.className = 'calling';
    b.innerHTML = '<i>' + icon(glyph) + '</i>';
    b.onclick = () => {
      if (id === 'in') return modal.close();
      if (id === 'ball' || id === 'cheek') visit.exchange(id);
      else visit.go(id);
      courtButtons();
      const focus = id === 'gate' ? visit.choices[0] : id;
      buttons.querySelector('[data-court="' + focus + '"]').focus({ preventScroll: true });
    };
    buttons.append(b);
  }
  add('in', 'in', t('court.in'));
  add('mat', 'paw', t('court.mat'));
  add('puddle', 'drop', t('court.puddle'));
  if (visit.place !== 'gate') add('gate', 'dogNose', t('court.gate'));
  else {
    for (const id of visit.choices) {
      if (id === 'cheek') add(id, 'heart', t('court.cheek'));
      else add(id, 'redBall', t(visit.stuck ? 'court.pop' : 'court.ball'));
    }
  }
}
