'use strict';

const keys = new Set();
const modal = $('#modal');
let speed = 1,
  previousSpeed = 1,
  canContinue = false,
  canSave = true;
let noticeTimer,
  currentToast,
  worldKey = '',
  hudKey = '',
  lastHUD = 0,
  lastSave = 0;

function loadGame() {
  try {
    const raw = localStorage.getItem(saveKey) ?? localStorage.getItem('velours-paris-v1');
    if (raw !== null) {
      const restored = restoreGame(raw, onEvent);
      if (restored) {
        canContinue = true;
        return restored;
      }
    }
  } catch {
    canSave = false;
  }
  return new Life(newLife(), onEvent);
}

const game = loadGame();
audio.mute(game.state.muted);

function save() {
  if ($('#stage').inert) return;
  const { state, hunt, scent } = game;
  try {
    saveBackup();
    localStorage.setItem(saveKey, JSON.stringify({ ...state, cats: game.race.savedCats(), hunt, scent }));
    canSave = true;
  } catch {
    canSave = false;
  }
}

let mobile = false;
let spotLayout = '';
let minSpotWidth = 0, minSpotHeight = 0, lastX;
let showingFlags = false;
let morningFocus;

function frameMorning() {
  morningFocus = null;
  if (!mobile || game.cat.room === 'terrasse') return;
  // La première plantation dispose déjà de son propre panoramique.
  if (!game.surprise) {
    followCat(true, game.state.mouse);
    return;
  }
  if (game.surprise === 'race' && game.state.week === 1) return;
  morningFocus = { id: game.surprise, start: game.time };
  $('#edge').hidden = true;
  followCat(true);
}

function followMorning(view, scale) {
  const { id, start } = morningFocus;
  const x = id === 'court' ? courtArt.salonBall(game)?.x ?? 480 : id === 'human' ? 1460 : 465;
  const age = game.time - start;
  const hold = id === 'court' ? ballDelay + ballDuration + 0.6 : 2;
  const f = clamp((age - hold) / 0.45, 0, 1);
  const left = (x) => clamp(x * scale - view.clientWidth / 2, 0, view.scrollWidth - view.clientWidth);
  view.scrollLeft = left(x) + (left(game.cat.x) - left(x)) * f * f * (3 - 2 * f);
  lastX = game.cat.x;
  if (f === 1) morningFocus = null;
}

function followPlanting(view, scale, age) {
  const { flags, plantStep } = game.race;
  const half = view.clientWidth / 2;
  const left = (p) => clamp(p.x * scale - half, 0, view.scrollWidth - view.clientWidth);
  const pair = (flags.sofa.x - flags.scratch.x + 150) * scale <= view.clientWidth;
  const first = pair ? (left(flags.scratch) + left(flags.sofa)) / 2 : left(flags.scratch);
  const stops = [first, pair ? first : left(flags.sofa), left(flags.box), left(game.cat)];
  const i = Math.min(2, Math.floor(age / plantStep));
  const f = clamp((age - i * plantStep - 0.45) / (plantStep - 0.45), 0, 1);
  view.scrollLeft = stops[i] + (stops[i + 1] - stops[i]) * f * f * (3 - 2 * f);
  lastX = game.cat.x;
}

function followRace(view, scale) {
  const race = game.race;
  const half = view.clientWidth / 2;
  const [leader, second] = race.runners;
  const focus = race.jump?.c ?? race.slide?.c ?? leader;
  const companion = leader === game.cat ? game.other : game.cat;
  let pair = leader.x * scale;
  if (companion.room === 'salon') {
    const x = companion.x * scale;
    pair = (leader.x * scale + x) / 2;
    if (!second) pair = clamp(pair, x - half + 60, x + half - 60);
  }
  // Réserver la place du coureur et de son gag, même si les deux chats sont éloignés.
  const margin = Math.max(0, half - 100 * scale);
  const middle = clamp(pair, focus.x * scale - margin, focus.x * scale + margin);
  const f = race.whistleAt === null ? 1 : clamp(1 - (race.whistleAt - game.time) / 0.32, 0, 1);
  view.scrollLeft += f * (middle - half - view.scrollLeft);
  lastX = leader.x;
}

function followCat(center = false, targetX) {
  if (!mobile) return;
  const { x, dir } = game.cat;
  const race = game.race;
  const age = game.time - race.plantedAt;
  // Rendre le dernier cadrage même si la vitesse du jeu saute la fin du panoramique.
  const planting = race.available && !race.choosing && !race.running && Number.isFinite(age) &&
    race.plantStep > 0.45 && (showingFlags || age < 3 * race.plantStep);
  showingFlags = planting && age < 3 * race.plantStep;
  if (!center && !morningFocus && !planting && !race.running && !game.courtReturn && x === lastX) return;
  const view = $('#view');
  const width = view.clientWidth;
  const scale = view.scrollWidth / W;
  if (morningFocus) return followMorning(view, scale);
  if (view.scrollWidth <= width) return;
  if (race.running) return followRace(view, scale);
  const back = game.courtReturn;
  if (back) {
    // Une seconde et demie sur la buée, puis un panoramique avant les six pas.
    const glass = clamp(1040 * scale - width / 2, 0, view.scrollWidth - width);
    const f = back.mist ? clamp((back.walkAt - game.time) / 0.6, 0, 1) : 0;
    view.scrollLeft = glass * f * f * (3 - 2 * f);
    lastX = null;
    return;
  }
  if (planting) return followPlanting(view, scale, age);
  if (lastX === null && !center) {
    view.scrollTo({ left: x * scale - width / 2, behavior: 'smooth' });
    lastX = x;
    return;
  }
  lastX = x;
  if (targetX === undefined && game.humanTouched && humanPresent(game) && atHuman(game.cat)) {
    view.scrollLeft = (x + 225) * scale - width / 2;
    return;
  }
  if (targetX !== undefined) {
    // Au milieu, réserver de chaque côté la place du chat entier et de la cible.
    const radius = Math.max(60 * catSize(game.cat), places.mouse.hit[2] / 2);
    if ((Math.abs(targetX - x) + 2 * radius) * scale <= width)
      view.scrollLeft = (x + targetX) / 2 * scale - width / 2;
    return;
  }
  const left = x * scale - width / 2;
  // Le défilement au doigt reste libre tant que le chat ne bouge pas.
  view.scrollLeft = center
    ? left + dir * width * 0.18
    : clamp(view.scrollLeft, left - width * 0.2, left + width * 0.2);
}

function resize() {
  const compact = getComputedStyle($('#more')).display !== 'none';
  if (mobile !== compact) {
    mobile = compact;
    if (!mobile) morningFocus = null;
    huntHint();
    setDrawer(false);
    if (mobile) $('#more').before($('#needs'));
    else $('#profile').append($('#needs'));
  }
  if (!Number.isFinite(game.race.plantedAt)) game.race.plantStep = mobile ? 1.15 : 0.38;
  const box = $('#world').getBoundingClientRect();
  const scale = 'scale(' + box.width / W + ',' + box.height / H + ')';
  $('#spots').style.transform = scale;
  $('#thoughtLayer').style.transform = scale;
  if (mobile) {
    minSpotWidth = Math.ceil(45 * W / box.width);
    minSpotHeight = Math.ceil(45 * H / box.height);
    $('#world').style.setProperty('--unit', W / box.width);
    $('#world').style.setProperty('--target', minSpotHeight + 'px');
    followCat(true);
  }
  const layout = [mobile, minSpotWidth, minSpotHeight, Math.round(box.width), Math.round(box.height)].join('/');
  if (worldKey && layout !== spotLayout) {
    worldKey = '';
    refreshSpots();
  }
  spotLayout = layout;
  const hud = $('#hud');
  hud.style.transform = mobile || matchMedia('(max-aspect-ratio:7/10)').matches ? 'none' : scale;
  hud.style.setProperty('--mini', Math.min(1, innerWidth / 865));
  hud.style.setProperty('--buttons', Math.min(1, innerWidth / 530));
}
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe($('#view'));
resize();

function renderToast() {
  const { key, vars } = currentToast;
  const el = $('#toast');
  // Le titre du souvenir dépend lui aussi de la langue courante.
  const values = key === 'notice.memory' ? { title: memoryTitle(vars.id) } : vars;
  if ((strings[language][key] ?? strings.fr[key])?.includes('<b>')) el.innerHTML = tHtml(key, values);
  else el.textContent = t(key, values);
  if (vars.retreat) el.append(document.createElement('br'), t('notice.retreat'));
  if (key === 'settings.backup') el.append(' · ' + t('settings.reason'));
  if (key === 'settings.previous') el.append(' · ' + t('settings.noCopy'));
}

function toast(key, vars = {}, seconds = 3.1) {
  const el = $('#toast');
  if (key === 'human.sneeze' && !el.hidden && currentToast?.key === 'notice.memory') {
    currentToast.next = key;
    return;
  }
  clearTimeout(noticeTimer);
  currentToast = { key, vars };
  el.classList.toggle('welcome', key.startsWith('welcome.'));
  renderToast();
  el.hidden = false;
  noticeTimer = setTimeout(() => {
    const next = !el.hidden && currentToast.next;
    el.hidden = true;
    if (next && game.cat.room === 'salon') toast(next);
  }, seconds * 1000);
}
function onEvent(type, value, detail) {
  switch (type) {
    case 'court':
      openPanel('court');
      break;
    case 'frameHuman':
      if (mobile && game.cat.room === 'salon') followCat(true, value);
      break;
    case 'save':
      save();
      break;
    case 'epilogue':
    case 'moon':
      openPanel(type);
      break;
    case 'sound':
      audio.effect(value, detail || game.cat.skin);
      break;
    case 'swap':
      toast('notice.swap', { name: game.cat.name }, 1.7);
      break;
    case 'bubble':
      game.bubble = { cat: game.cat, key: value, until: game.time + 4 };
      break;
    case 'notice':
      if (value === 'notice.morning') frameMorning();
      toast(value, detail, detail?.retreat ? 5 : undefined);
      break;
    case 'room':
      $('#fade').animate([{ opacity: 0.93 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
      audio.effect('change');
      toast('room.' + game.cat.room, {}, 1.8);
      break;
    case 'reward':
      if (value !== 'miss' && value !== 'call') celebrate(game.cat);
      break;
    case 'memory':
      audio.effect('memory');
      if (game.courtVisit) game.courtVisit.notice = value;
      else toast('notice.memory', { id: value });
      break;
    case 'complete':
      celebrate(game.cat, 35);
      toast('notice.complete', { name: value }, 4);
      break;
  }
}

function suspended() {
  return $('#stage').inert || modal.open || $('#wild').open || game.state.evening || document.hidden;
}
function audioState() {
  const dreaming = $('#wild').open;
  audio.dream(dreaming);
  audio.pause(document.hidden || (!dreaming && (!speed || (suspended() && !game.courtVisit))));
}
function setSpeed(n) {
  if (n) previousSpeed = n;
  speed = n;
  for (const el of $('#speed').children) {
    const selected = Number(el.dataset.speed) === n;
    el.classList.toggle('chosen', selected);
    el.setAttribute('aria-pressed', selected);
  }
  $('#paused').hidden = !!speed;
  audioState();
}
function togglePause() {
  setSpeed(speed ? 0 : previousSpeed);
}
function interact(fn) {
  if (game.courtReturn) return;
  morningFocus = null;
  setDrawer(false);
  if (modal.open) modal.close();
  if (!speed) setSpeed(previousSpeed);
  $('#hint').hidden = true;
  $('#toast').hidden = true;
  audio.effect('click');
  fn();
}

function toggleScent() {
  game.race.cancel();
  if (game.hunt) game.cancel();
  game.scent = !game.scent;
  if (!game.scent) return;
  audio.effect('scent');
  const own = Object.keys(game.state.marks).some((id) => roomFor(id) === game.cat.room);
  if (game.trail)
    toast('notice.trail', { step: game.cat.progress[game.cat.room] + 1 }, 3);
  else toast(own ? 'notice.familiar' : 'notice.empty');
}
function command(id) {
  interact(() => {
    switch (id) {
      case 'scent':
        toggleScent();
        break;
      case 'call':
        game.call();
        break;
      case 'swap':
        game.swap();
        break;
      case 'stop':
        game.cancel();
        game.scent = false;
        break;
      case 'pounce':
        game.pounce();
        break;
      case 'track':
        if (!game.scent) toggleScent();
        else game.go(game.cat, id);
        break;
      default:
        game.scent = false;
        game.go(game.cat, id);
    }
  });
}

function updateSound() {
  $('#sound').innerHTML = icon(game.state.muted ? 'muted' : 'volume');
  $('#sound').ariaLabel = t(game.state.muted ? 'unmute' : 'mute');
  audio.mute(game.state.muted);
}

function tip(button, label) {
  const el = $('#hint');
  function show(touch = false) {
    if (game.hunt && !touch) return;
    el.textContent = typeof label === 'function' ? label() : label;
    el.hidden = false;
    const rect = button.getBoundingClientRect(),
      hud = el.offsetParent.getBoundingClientRect();
    const sx = el.offsetParent.offsetWidth / hud.width,
      sy = el.offsetParent.offsetHeight / hud.height;
    el.style.setProperty('--anchor', (rect.left + rect.width / 2 - hud.left) * sx + 'px');
    el.style.setProperty('--margin', el.offsetWidth / 2 + 8 + 'px');
    const y = (rect.top - hud.top) * sy;
    el.style.top = (y < 83 ? (rect.bottom - hud.top) * sy + el.offsetHeight + 12 : y - 11) + 'px';
  }
  button.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') show();
  });
  button.addEventListener('focus', () => {
    if (button.matches(':focus-visible')) show();
  });
  button.addEventListener('pointerleave', () => (el.hidden = true));
  button.addEventListener('blur', () => (el.hidden = true));
  longPress(button, () => show(true));
}

function placeButton(button, x, y, w, h) {
  if (mobile) {
    x = clamp(x - Math.max(0, minSpotWidth - w) / 2, 0, W - minSpotWidth);
    y = clamp(y - Math.max(0, minSpotHeight - h) / 2, 0, H - minSpotHeight);
    w = Math.max(w, minSpotWidth);
    h = Math.max(h, minSpotHeight);
  }
  Object.assign(button.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
}
function newSpot(label, rect, click, name = 'spot') {
  const button = document.createElement('button');
  button.className = name;
  button.ariaLabel = label;
  placeButton(button, ...rect);
  button.onclick = click;
  $('#spots').append(button);
  return button;
}
function visibleSpot(id) {
  if (id === 'human') return canGesture(game);
  if (id === 'butterfly') return game.butterflyAvailable;
  return id !== 'sun' || daytime(game.hour);
}
function markingBox() {
  if (game.scent) return !!game.state.marks.box;
  return game.weekDay === 5 && game.applied('coo') && !game.state.appointmentDone;
}

function buildHumanSpots() {
  if (canGesture(game)) {
    const ready = game.toeReady;
    const label = t(ready ? 'place.toe' : 'place.human');
    const toe = newSpot(label, toeHit, () => ready ? interact(() => game.touchToe()) : command('human'), 'toe-hit');
    // Agrandir vers le bas pour laisser la cachette à 1230 entièrement libre.
    toe.style.top = toeHit[1] + 'px';
    const left = Math.min(toeHit[0], places.human.hit[0] - toe.offsetWidth - 1);
    toe.style.left = left + 'px';
    if (ready) {
      toe.classList.add('ready');
      toe.style.setProperty('--toe-x', 1273 - left + 'px');
    }
    tip(toe, label);
  }
  const ball = game.state.human.ball;
  if (ball && !game.paperFlight && daytime(game.hour)) {
    const label = t('place.paperBall');
    tip(newSpot(label, paperHit(ball), () => command('paperBall'), 'paper-hit'), label);
  }
}

function buildFlagSpots() {
  const w = mobile ? Math.max(120, minSpotWidth) : 120;
  const h = mobile ? Math.max(110, minSpotHeight) : 125;
  for (const [id, p] of Object.entries(game.race.flags)) {
    // Au carton, agrandir vers la droite entre la gamelle et le pouf.
    const left = id === 'box' ? 1522 : p.x - w / 2;
    const top = id === 'box' ? 603 : p.y + (mobile ? 5 : 15) - h;
    const rect = [left, top, w, h];
    // À 320 px de haut, réserver les derniers pixels de la bibliothèque, sous son repère.
    if (id === 'scratch' && top <= 494) {
      const rub = $('[data-spot=rub]');
      rub.style.height = top - places.rub.hit[1] - 1 + 'px';
    }
    const label = id === 'box' && game.race.offer ? t('place.shortcut') : t(p.label);
    const button = newSpot(label, rect, () => {
      if (!game.race.blocked && !game.race.running) interact(() => game.race.pick(id));
    }, 'flag-hit');
    button.dataset.flag = id;
    tip(button, label);
  }
}

function buildSpots() {
  $('#hint').hidden = true;
  $('#spots').replaceChildren();
  const room = game.cat.room;
  for (const [id, p] of Object.entries(scenes[room])) {
    if (!visibleSpot(id)) continue;
    const delta = id === 'mouse' ? game.state.mouse - p.dest[0] : 0;
    const [x, y, w, h] = p.hit;
    let label = t(p.label);
    if (id === 'bird' && !daytime(game.hour)) label = t('place.lights');
    if (id === 'bird' && game.weekDay === 6) label = t(daytime(game.hour) ? 'visit.watch' : 'visit.welcome');
    const markBox = id === 'box' && markingBox();
    if (markBox) label = t('visit.cheek');
    const b = newSpot(label, [x + delta, y, w, h], () => command(markBox ? 'cheek' : id));
    b.dataset.spot = id;
    // Sur un écran court, agrandir vers le bas sans empiéter sur le bain de soleil.
    if (mobile && id === 'mouse') b.style.top = Math.max(p.pin[1], parseFloat(b.style.top)) + 'px';
    const mark = game.state.marks[id];
    const pin = p.pin || [x + w / 2, y + h / 2];
    let marker =
      '<i class="marker' +
      (['meal', 'water', 'grass', 'bird', 'butterfly', 'sofa', 'perch', 'human'].includes(id)
        ? ''
        : ' small') +
      '">' +
      icon(markBox ? 'heart' : p.icon) +
      '</i>';
    if (p.to) marker = '<i class="door">' + t('door.' + p.to) + icon(p.icon) + '</i>';
    else if (game.scent) {
      if (!mark) {
        b.hidden = true;
        continue;
      }
      const owner = game.state.cats.find((c) => c.skin === mark.skin);
      marker = '<i class="trail">' + icon('paw') + tHtml('place.scent', { name: owner.name }) + '</i>';
      label = t('place.renew');
      b.ariaLabel = label;
    }
    b.innerHTML = marker;
    Object.assign(b.firstChild.style, {
      left: pin[0] + delta - parseFloat(b.style.left) + 'px',
      top: pin[1] - parseFloat(b.style.top) + 'px',
      animationDelay: x / 300 + 's',
    });
    if (!p.to || mobile) tip(b, label);
  }
  if (game.scent && game.trail) {
    const [x, y, key] = game.trail;
    const word = t(key);
    const b = newSpot(t('place.sniff', { word }), [x - 80, y - 42, 160, 91], () => command('track'), 'trace');
    b.innerHTML = '<i class="trail" style="left:50%;top:50%">' + icon('nose') + word + '</i>';
    if (mobile) tip(b, b.ariaLabel);
  }
  const b = newSpot(t('place.approach', { name: game.other.name }), [0, 0, 0, 0], () => openPanel('friend'), 'cat-hit');
  tip(b, () => game.other.name + ' · ' + game.mood(game.other));
  if (room === 'salon' && !game.scent) buildHumanSpots();
  if (room === 'salon') buildCourtSpot();
  if (game.race.available) buildFlagSpots();
  if (game.race.leavesUntil > game.time) {
    for (const c of game.state.cats) {
      if (c.room !== room) continue;
      const leaf = document.createElement('i');
      leaf.className = 'race-leaf';
      leaf.innerHTML = icon('leaf');
      leaf.style.left = c.x + 'px';
      leaf.style.top = Math.max(50, c.y - catSize(c) * 148) + 'px';
      $('#spots').append(leaf);
    }
  }
  if (game.state.feather && !game.scent) {
    const touch = () => interact(() => game.touchFeather());
    newSpot(t('trail.salon.2'), [0, 0, 0, 0], touch, 'feather-hit');
    if (game.state.feather.variant === 'hide')
      newSpot(t('place.pigeon'), [0, 0, 0, 0], touch, 'pigeon-hit');
  }
}

function nearestFlag(box) {
  let nearest, gap = Infinity;
  for (const b of document.querySelectorAll('.flag-hit')) {
    if (b.disabled || game.race.order.includes(b.dataset.flag)) continue;
    const r = b.getBoundingClientRect();
    const d = Math.max(box.left - r.left, r.right - box.right);
    if (d <= 0.5) continue;
    if (b.dataset.flag === 'box' && game.race.offer) return b;
    if (d < gap) {
      gap = d;
      nearest = b;
    }
  }
  return nearest;
}

function surpriseWaiting(game) {
  const id = game.surprise;
  if (!id || game.state.evening || game.applied(id)) return false;
  if (id === 'human') return humanPresent(game);
  if (id === 'court') return ballDay(game);
  return id === 'race' && game.race.morningInvite;
}

function edgeTarget(feather) {
  if (!mobile || morningFocus || game.hunt || game.scent || game.race.running || game.courtReturn) return;
  const box = $('#view').getBoundingClientRect();
  const flag = nearestFlag(box);
  if (game.race.choosing) return flag;
  if (atHuman(game.cat) && humanPresent(game)) return;
  const today = game.state.week > 1 && surpriseWaiting(game) ? game.surprise : null;
  const candidates = [
    feather,
    $('[data-spot="in"].inviting'),
    today === 'court' && $('.court-ball'),
    today === 'race' && flag,
    (today === 'human' || !game.humanTouched && !game.applied('human')) && $('[data-spot="human"]'),
    !game.state.race.count && flag,
    !game.courtTouched && $('.court-ball'),
    $('[data-spot="mouse"]'),
    flag,
  ];
  return candidates.find((candidate) => {
    if (!candidate || candidate.hidden) return false;
    const rect = candidate.getBoundingClientRect();
    return rect.left < box.left || rect.right > box.right + 0.5;
  });
}

function refreshEdge(target) {
  const edge = $('#edge');
  edge.hidden = !target;
  if (!target) return;
  const view = $('#view');
  const box = view.getBoundingClientRect();
  const rect = target.getBoundingClientRect();
  const left = rect.left < box.left;
  const shortcut = target.dataset.flag === 'box' && game.race.offer;
  const glyph = shortcut ? 'paw' : target.dataset.flag ? 'flag' : target.classList.contains('court-ball') ? 'redBall'
    : target.dataset.spot === 'human' ? 'sock' : target.dataset.spot === 'in' ? 'in' : 'paw';
  if (edge.dataset.glyph !== glyph) {
    edge.dataset.glyph = glyph;
    edge.innerHTML = icon(glyph) + icon('out');
  }
  edge.ariaLabel = target.ariaLabel;
  edge.classList.toggle('left', left);
  edge.classList.toggle('shortcut', shortcut);
  const size = edge.offsetWidth;
  const top = rect.top - box.top + (rect.height - size) / 2;
  const clock = $('#clock').getBoundingClientRect();
  const header = clock.left < box.right ? clock.bottom - box.top + 6 : 5;
  edge.style.left = view.offsetLeft + (left ? 5 : box.width - size - 5) + 'px';
  edge.style.top = view.offsetTop + clamp(top, header, box.height - size - 5) + 'px';
  const x = target.dataset.spot === 'mouse'
    ? game.state.mouse * view.scrollWidth / W
    : view.scrollLeft + rect.left - box.left + rect.width / 2;
  edge.onclick = () => {
    morningFocus = null;
    view.scrollTo({ left: x - box.width / 2, behavior: 'smooth' });
  };
}

function refreshFeather() {
  const feather = $('.feather-hit');
  if (!feather) return;
  feather.hidden = game.state.appointmentDone || !!game.state.feather.nose;
  const pigeon = $('.pigeon-hit');
  if (pigeon) {
    const age = sceneAge(game);
    pigeon.hidden = game.state.appointmentDone || age < 0 || age >= rendezvous[1].duration;
    if (!pigeon.hidden) {
      const { x, y, scale } = pigeonPosition(game.cat.room === 'terrasse');
      placeButton(pigeon, x - 40 * scale, y - 28 * scale, 80 * scale, 56 * scale);
    }
  }
  if (!feather.hidden) {
    const { x, y } = featherPosition(game);
    placeButton(feather, x - 40, y - 32, 80, 64);
  }
  if (pigeon && !pigeon.hidden) return pigeon;
  if (!feather.hidden) return feather;
}

function refreshSpots() {
  const c = game.cat;
  const key = [
    c.room,
    game.state.active,
    daytime(game.hour),
    game.butterflyAvailable,
    game.state.mouse,
    game.race.available, game.race.offer, game.race.leavesUntil > game.time,
    courtEntry(game),
    game.applied('court'),
    !!game.courtRun,
    game.scent,
    c.progress[c.room],
    game.weekDay,
    game.state.feather?.variant,
    canGesture(game),
    game.toeReady,
    game.paperFlight ? '' : game.state.human.ball?.x,
    game.paperFlight ? '' : game.state.human.ball?.y,
    markingBox(),
    ...c.done,
    JSON.stringify(game.state.marks),
  ].join('/');
  if (worldKey !== key) {
    worldKey = key;
    buildSpots();
  }
  $('#spots').hidden = !!game.hunt;
  $('#hud').classList.toggle('invited', c.room === 'salon' && ballDay(game));
  $('#hud').classList.toggle(
    'climbing',
    c.room === 'salon' && game.state.cats.some((cat) => cat.room === 'salon' && cat.x < 350 && cat.y < 310)
  );
  const trace = $('#spots .trace');
  if (trace) trace.hidden = c.task?.id === 'track' || c.steps.some((s) => s.id === 'track');
  $('#hud').classList.toggle('visiting', c.room === 'salon' && humanPresent(game));
  for (const b of document.querySelectorAll('.flag-hit')) {
    b.ariaPressed = game.race.order.includes(b.dataset.flag);
    b.disabled = game.race.running || !!game.race.blocked;
  }
  $('[data-spot="in"]')?.classList.toggle('inviting', surpriseWaiting(game));
  refreshEdge(edgeTarget(refreshFeather()));
  const other = game.other;
  const catButton = $('.cat-hit');
  catButton.hidden = game.scent || other.room !== c.room;
  if (!catButton.hidden) {
    const scale = catSize(other);
    const h = (other.pose === 'sleep' ? 58 : 98) * scale;
    placeButton(catButton, other.x - 54 * scale, other.y - h, 108 * scale, h + 8);
  }
  for (const b of document.querySelectorAll('.spot[data-spot]')) {
    if (game.scent) continue;
    const id = b.dataset.spot;
    const place = places[id];
    const p = place.pin || [place.hit[0] + place.hit[2] / 2, place.hit[1] + place.hit[3] / 2];
    const x = id === 'mouse' ? game.state.mouse : p[0];
    const behind = game.state.cats.some(
      (cat) =>
        cat.room === c.room &&
        (cat.stand === id || (Math.abs(x - cat.x) < 100 && p[1] > cat.y - 169 && p[1] < cat.y + 12))
    );
    b.firstChild.style.opacity = behind ? 0 : 1;
  }
}

function satisfyNeed(id) {
  command(id === 'play' ? game.pet : foodAndWater[id]);
}

function buildHud() {
  for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);
  for (const [n, symbol, text] of [
    [0, 'pause', 'pause'],
    [1, 'play', 'speed.normal'],
    [3, 'fast', 'speed.fast'],
    [8, 'faster', 'speed.fast'],
  ]) {
    if (!dev && n > 1) continue;
    const button = document.createElement('button');
    button.innerHTML = icon(symbol);
    button.dataset.label = text;
    button.dataset.speed = n;
    button.onclick = () => setSpeed(n);
    tip(button, () => button.ariaLabel);
    $('#speed').append(button);
  }
  for (const [id, [name, glyph, color]] of Object.entries(needs)) {
    const button = document.createElement('button');
    button.className = 'need';
    button.innerHTML =
      icon(glyph) +
      '<span data-i18n="' + name + '"></span><span class="bar"><i style="background:' +
      color +
      '"></i></span>';
    button.onclick = () => satisfyNeed(id);
    tip(button, () => {
      const action = {
        food: 'care.food',
        water: 'care.water',
        energy: 'care.energy',
        play: game.pet === 'fountain' ? 'care.fountain' : 'care.hunt',
        calm: 'care.groom',
      }[id];
      return t('stat.hint', { need: t(name), value: Math.round(game.cat.stats[id]), action: t(action) });
    });
    $('#needs').append(button);
  }
  for (const b of document.querySelectorAll('[data-command]')) {
    b.onclick = () => command(b.dataset.command);
    tip(b, () => t('hint.' + b.dataset.command));
  }
  for (const id of ['journal', 'sound', 'settings', 'help', 'avatar', 'switch'])
    tip($('#' + id), () => $('#' + id).ariaLabel);
  $('#avatar').onclick = () => openPanel('profile');
  $('#switch').onclick = () => command('swap');
  $('#sound').onclick = () => {
    game.state.muted = !game.state.muted;
    updateSound();
    save();
  };
  for (const id of ['help', 'settings', 'journal']) $('#' + id).onclick = () => openPanel(id);
  $('#close').onclick = () => modal.close();
  $('#cancel button').onclick = () => command('stop');
  $('#stopHunt').onclick = () => command('stop');
  setSpeed(1);
  translateUI();
}

function renderHUD() {
  const c = game.cat;
  const minute = Math.floor(game.state.minutes);
  const two = (n) => String(n).padStart(2, '0');
  $('#day').textContent = t('day', { day: game.weekDay });
  $('#hour').textContent = t('clock', { hour: two(Math.floor(minute / 60) % 24), minute: two(minute % 60) });
  $('#mood').textContent = game.mood(c);
  const key = [c.skin, game.weekDay, daytime(game.hour), Object.keys(game.state.album).length, ...c.done].join(
    '/'
  );
  if (hudKey !== key) {
    hudKey = key;
    $('#weather').innerHTML = icon(daytime(game.hour) ? 'sun' : 'moon');
    $('#score').textContent = t('score', { count: Object.keys(game.state.album).length, total: pageCount });
    $('#name').textContent = c.name;
    $('#switch').ariaLabel = t('switch', { action: t('profile.swap', { name: game.other.name }) });
    $('#avatar').ariaLabel = t('profile', { name: c.name });
    portrait($('#avatar canvas'), c.skin);
    portrait($('#switch canvas'), game.other.skin);
  }
  renderActions();
  if (!modal.open) welcomeTip();
  let i = 0;
  for (const key of Object.keys(needs)) {
    const button = $('#needs').children[i++];
    button.querySelector('i').style.width = c.stats[key] + '%';
    button.style.color = c.stats[key] < 30 ? '#af3e28' : '';
    button.ariaLabel = t('stat', { need: t(needs[key][0]), value: Math.round(c.stats[key]) });
  }
  for (const b of document.querySelectorAll('#commands button')) {
    b.classList.toggle(
      'chosen',
      b.dataset.command === 'scent' ? game.scent : c.task?.id === b.dataset.command
    );
  }
  $('#cancel').classList.toggle('outside', c.room === 'terrasse');
  $('#cancel').hidden = (!c.task && !c.steps.length) || !!game.hunt || game.race.running;
  $('#cancel span').textContent = game.mood(c);
  $('#cancel').style.setProperty('--done', c.task ? 100 * (1 - c.task.left / c.task.duration) + '%' : '0%');
  const thought = $('#thought');
  const keyNeed = game.lowest(c);
  const bubble = game.bubble?.cat === c && game.bubble.until > game.time;
  thought.hidden = !!$('.feather-hit:not([hidden]),.pigeon-hit:not([hidden])') || !bubble && !!(
    game.scent ||
    game.hunt ||
    c.task ||
    c.steps.length ||
    c.idle < 2 ||
    c.stats[keyNeed] >= 30
  );
  if (!thought.hidden) {
    thought.disabled = bubble;
    if (bubble) thought.textContent = t(game.bubble.key);
    else thought.innerHTML = icon(needs[keyNeed][1]) + t('thought.' + keyNeed);
    const besideDoor = mobile && innerHeight <= 510 && c.room === 'salon';
    thought.classList.toggle('beside-door', besideDoor);
    const margin = bubble ? thought.offsetWidth / 2 + 8 : 170;
    const view = $('#view');
    const x = besideDoor
      ? (view.scrollLeft + view.clientWidth * 0.23) * W / $('#world').offsetWidth
      : c.x + (c.x > W / 2 ? -123 : 123);
    thought.style.left = clamp(x, margin, W - margin) + 'px';
    thought.style.top = (c.y < 274 ? c.y + 63 : c.y - 144 * catSize(c)) + 'px';
    thought.onclick = bubble ? null : () => satisfyNeed(keyNeed);
  }
  $('#commands').hidden = !!game.hunt;
  $('#hunt').hidden = !game.hunt;
  if (game.hunt) $('#meter div').style.width = game.margin * 200 + '%';
}

function memoryDate(page) {
  return tHtml(page.week > 1 ? 'week' : 'day', page);
}

function memoryStory(id, story) {
  if (id === 'human') return humanStory(game);
  if (id === 'court') return courtStory(game);
  if (id === 'race') return raceStory(game);
  return t(story);
}

function signedStory(id, page) {
  const entry = rendezvous.find((r) => r.id === id);
  const story = entry ? entry.story : memories[id][3];
  const text = memoryStory(id, typeof story === 'function' ? story(page) : story);
  return line(entry?.icon ?? memories[id][0], memoryTitle(id) + ' · ' + escapeHtml(page.name),
    text + ' · ' + memoryDate(page));
}

function epilogue() {
  const first = game.state.week === 1;
  const album = Object.entries(game.state.album).filter(([id]) => memoryTitle(id));
  const slides = album.length
    ? album.map(([id, page]) => signedStory(id, page))
    : game.state.cats.map((c) =>
      '<div class="line"><canvas width="100" height="100"></canvas>' + escapeHtml(c.name) + '</div>');
  return '<h1>' + t(first ? 'end.first' : 'end.title') + '</h1>' +
    '<canvas id="salon" width="950" height="436" aria-label="' + t('end.scene') + '"></canvas>' +
    '<div class="stories"><p><b>' + t('cat.miso') + '</b> ' + t('end.miso') + '<br>' +
    '<b>' + t('cat.plume') + '</b> ' + t('end.plume') + '</p>' +
    '<div id="reel" tabindex="0" aria-label="' + t('end.reel') + '">' + slides.join('') + '</div>' +
    (first ? '' : '<div class="credits">' + credits() + '</div><p>' + t('end.thanks') + '</p>') +
    '</div><button autofocus class="primary" data-act="morning">' + icon('sun') + t('end.morning') + '</button>';
}

function showEpilogue() {
  const canvas = $('#salon');
  if (sprites.salon.complete) paintFinale(canvas);
  else sprites.salon.addEventListener('load', () => paintFinale(canvas), { once: true });
  const reel = $('#reel');
  reel.querySelectorAll('canvas').forEach((el, i) => portrait(el, game.state.cats[i].skin));
  if (reel.children.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const timer = setInterval(() => {
    // Un événement close de la lune précédente peut arriver après l'ouverture du défilé.
    if (!modal.open || !reel.isConnected) return clearInterval(timer);
    if (document.hidden || reel.matches(':focus')) return;
    const next = (Math.round(reel.scrollLeft / reel.clientWidth) + 1) % reel.children.length;
    reel.scrollTo({ left: next * reel.clientWidth, behavior: 'smooth' });
  }, 4000);
}

function helpPanel() {
  const shortcuts = mobile ? '' : t('help.shortcuts') + ' ' + (dev ? t('help.dev') + ' ' : '');
  return '<h1>' + t('subtitle') + '</h1><p>' +
    tHtml(mobile ? 'help.moveTouch' : 'help.move', { name: game.cat.name }) + '</p>' +
    line('paw', t('help.paws'), t(mobile ? 'help.drag' : 'help.keys')) +
    line('nose', t('help.trail'), t(mobile ? 'help.scentTouch' : 'help.scent')) +
    line('ball', t('care.hunt'), t(mobile ? 'help.huntTouch' : 'help.hunt')) +
    line('meow', t('help.cats'), t(mobile ? 'help.friendTouch' : 'help.friend')) +
    line('moon', t('help.day'), shortcuts + t(mobile ? 'help.sleepTouch' : 'help.sleep')) +
    '<button class="primary" data-act="close">' + t('care.play') + '</button>';
}

function settingsPanel() {
  let html = '<h1>' + t('brand') + '</h1><p>' + t('settings.intro') + '</p>';
  html += $('#title .languages').outerHTML;
  html += line('book', t('settings.save'), t(canSave ? 'settings.saved' : 'settings.unavailable'));
  if (backupSaved) html += line('book', t('settings.backup'), t('settings.copy'));
  else html += backupWarning();
  if (document.fullscreenEnabled)
    html += line('expand', t(document.fullscreenElement ? 'settings.exit' : 'settings.full'),
      t('settings.fit'), 'full');
  html += line('help', t('help'), t('settings.help'), 'help');
  html += line('in', t('new'), t('settings.reset'), 'reset');
  return html;
}

let touchReadyAt = 0;
function openPanel(id, fromJournal = false) {
  setDrawer(false);
  $('#hint').hidden = true;
  const content = $('#content');
  modal.classList.toggle('court', id === 'court');
  modal.classList.toggle('almanac', id === 'journal');
  modal.classList.toggle('finale', id === 'epilogue');
  modal.classList.toggle('moon', id === 'moon');
  modal.classList.toggle('wildbook', id === 'wildbook');
  modal.ariaLabel = id === 'moon' ? t('moon.title') : null;
  const locked = id === 'epilogue' || id === 'moon';
  touchReadyAt = locked && !fromJournal ? performance.now() + 600 : 0;
  const moments = id === 'moon' && dayMoments(game.state);
  modal.setAttribute('closedby', locked ? 'none' : 'closerequest');
  let html = '';
  $('#close').hidden = locked || id === 'court';
  if (id === 'court') html = courtPanel();
  else if (id === 'moon') html = moonPanel(moments, !!eveningReplay());
  else if (id === 'wildbook') html = wildBook(game.state.wild);
  else if (id === 'epilogue') {
    $('#actions').hidden = true;
    html = epilogue();
  } else if (id === 'friend' || id === 'profile') {
    const c = id === 'friend' ? game.other : game.cat;
    html =
      '<div class="row"><i class="portrait"><canvas width="180" height="180"></canvas></i><div><h1>' +
      escapeHtml(c.name) +
      '</h1><p>' +
      game.mood(c) +
      ' · ' +
      t('door.' + c.room) +
      '</p></div></div>';
    html += '<p>' + t('profile.' + c.skin) + '</p>';
    html += line('heart', tHtml('trust', { value: game.state.trust }),
      t(game.state.unlocked.wash ? 'profile.friends' : 'profile.trust'));
    if (id === 'friend') {
      html += line('nose', t('action.greet'), t('social.greet'), 'greet');
      html += line(game.race.available ? 'flag' : 'ball', t('social.chase'), t('social.play'), 'chase');
      html += line('moon', t('action.rest'), t('social.rest'), 'rest');
      html += line('groom', t('action.wash'), tHtml('social.unlock', { value: 45 }), 'wash');
      html += line('sleep', t('social.cuddle'), tHtml('social.unlock', { value: 60 }), 'cuddle');
      html += line('swap', tHtml('profile.swap', { name: c.name }), t('social.swap'), 'swap');
    } else {
      html += line(
        'swap',
        tHtml('profile.swap', { name: game.other.name }),
        game.mood(game.other) + ' · ' + t('door.' + game.other.room),
        'swap'
      );
      html += line('meow', tHtml('profile.call', { name: game.other.name }), t('profile.meow'), 'call');
    }
  } else if (id === 'credits') {
    html = credits();
  } else if (id === 'help') {
    html = helpPanel();
  } else if (id === 'journal') {
    const count = Object.keys(game.state.album).length;
    html =
      '<h1>' + t('journal') + '</h1><p>' +
      tHtml('journal.count', { count, total: pageCount }) + ' · ' +
      t(count === pageCount ? 'journal.full' : 'journal.intro') +
      '</p><button class="wild-link" data-act="wildbook">' + icon('cloud') + t('wild.book') + '</button>' +
      appointmentPages(game.state.album) + '<div class="collection">';
    for (const [key, [glyph, title, clue, story]] of Object.entries(memories)) {
      const m = game.state.album[key];
      const text = memoryStory(key, story);
      html +=
        '<div class="page ' +
        (m ? 'found' : '') +
        '">' +
        icon(glyph) +
        '<b>' +
        t(title) +
        '</b>' +
        (m ? text + '<small>' + escapeHtml(m.name) + ' · ' + memoryDate(m) + '</small>' : t(clue)) +
        '</div>';
    }
    html += '</div>';
  } else if (id === 'settings') {
    save();
    html = settingsPanel();
  } else if (id === 'reset') {
    html = '<h1>' + t('reset.title') + '</h1><p>' + t('reset.body') + '</p>' + backupWarning() +
      '<button class="primary danger" data-act="erase">' + t('reset.erase') + '</button>' +
      '<button class="primary" data-act="close">' + t('reset.keep') + '</button>';
  }
  // Dans une iframe d’une autre origine, Chromium refuse l’attribut autofocus.
  if (locked && window.top !== window) html = html.replace('<button autofocus', '<button');
  content.innerHTML = html;
  if (id === 'court') showCourt();
  else if (id === 'wildbook') showWildBook();
  else if (id === 'moon') showMoon(moments);
  else if (id === 'epilogue') showEpilogue();
  else if (content.querySelector('canvas'))
    portrait(content.querySelector('canvas'), (id === 'friend' ? game.other : game.cat).skin);
  if (!modal.open) modal.showModal();
  if (locked) content.querySelector(id === 'moon' ? '[data-act=sun]' : '[data-act=morning]').focus({ preventScroll: true });
  else if (id === 'journal' || id === 'wildbook') $('#close').focus({ preventScroll: true });
  modal.scrollTop = 0;
  keys.clear();
  audioState();
  if (id === 'moon' && !fromJournal) audio.effect('moon');
}
modal.addEventListener('close', () => {
  if (game.state.evening && !modal.open) return openPanel('moon', true);
  if (game.courtVisit) {
    game.courtVisit.leave();
    followCat(true);
    refreshSpots();
  }
  audioState();
});
modal.addEventListener('cancel', (e) => {
  if (modal.getAttribute('closedby') === 'none') e.preventDefault();
});
modal.addEventListener('click', (e) => {
  if (e.target === modal && modal.getAttribute('closedby') !== 'none') {
    const box = modal.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
      modal.close();
  }
  const act = e.target.closest('button')?.dataset.act;
  if (!act) return;
  if (e.detail && e.pointerType !== 'mouse' && performance.now() < touchReadyAt) return;
  if (act === 'dream') {
    const { id, wild } = tonightDream(game.state);
    game.state.applied[eventKey(game.state, 'wild-' + id)] = true;
    startWild(id, wild);
  } else if (act === 'wildbook') openPanel(act);
  else if (act === 'sun') {
    audio.effect('sun');
    game.sunrise();
    if (!game.ended) modal.close();
    last = performance.now();
  } else if (act === 'morning') {
    game.anotherMorning();
    modal.close();
    $('#actions').hidden = false;
  } else if (act === 'erase') {
    pendingBackup = null;
    game.cancel();
    game.state = newLife();
    resetHuman(game);
    resetCourt(game);
    game.race = new Race(game);
    game.scent = false;
    worldKey = hudKey = '';
    updateSound();
    setSpeed(1);
    modal.close();
    startNewGame();
    toast('notice.reset');
  } else if (act === 'full') {
    modal.close();
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => toast('notice.full'));
  } else if (act === 'help' || act === 'reset' || act === 'journal') openPanel(act);
  else if (act === 'close') modal.close();
  else if (['greet', 'wash', 'chase', 'rest', 'cuddle'].includes(act)) interact(() => game.social(act));
  else command(act);
});

$('#scene').onclick = clickScene;
function nearest() {
  const c = game.cat;
  if (game.scent && game.trail) {
    command('track');
    return;
  }
  if (game.other.room === c.room && distance(c, game.other) < 160) {
    openPanel('friend');
    return;
  }
  const ids = Object.keys(scenes[c.room]).filter(visibleSpot);
  const dist = (id) => {
    const p = places[id];
    return distance(c, coord(id === 'mouse' ? [game.state.mouse, 672] : p.base || p.dest));
  };
  ids.sort((a, b) => dist(a) - dist(b));
  if (dist(ids[0]) < 245) command(ids[0]);
  else toast('notice.near');
}
const movement = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'q', 'z', 'shift'];
function keyDown(e) {
  audio.unlock();
  if (suspended() || e.altKey || e.ctrlKey || e.metaKey) return;
  const key = e.key.toLowerCase();
  if (key === 'escape' && $('#more').ariaExpanded === 'true') {
    setDrawer(false);
    return;
  }
  if (key === ' ' && e.target.matches('button')) return;
  if (key !== 'tab' && key !== 'enter' && document.activeElement?.matches('#stage button'))
    document.activeElement.blur();
  if (movement.includes(key)) {
    e.preventDefault();
    keys.add(key);
    return;
  }
  if (e.repeat) return;
  const act = { m: 'call', f: 'scent', c: 'swap', t: 'groom', n: 'nap', escape: 'stop' }[key];
  if (act) command(act);
  else if (key === ' ') {
    e.preventDefault();
    if (game.hunt) command('pounce');
    else togglePause();
  } else if (key === 'e') nearest();
  else if (key === '?') openPanel('help');
  else if (key === 'j') openPanel('journal');
  else if (dev && ['1', '2', '3'].includes(key)) setSpeed([1, 3, 8][Number(key) - 1]);
}
window.addEventListener('keydown', keyDown);
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('pointerdown', () => audio.unlock(), true);
window.addEventListener('blur', () => keys.clear());
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => {
  audioState();
  save();
  last = performance.now();
});

function simulate(dt) {
  const held = (...names) => (names.some((k) => keys.has(k)) ? 1 : 0);
  const dx = held('arrowright', 'd') - held('arrowleft', 'q', 'a');
  const dy = held('arrowdown', 's') - held('arrowup', 'z', 'w');
  if (dx || dy) game.direct(dx, dy, dt, keys.has('shift'));
  game.tick(dt);
}
let last = performance.now();
function frame(now) {
  const elapsed = Math.max(0, (now - last) / 1000);
  const dt = Math.min(elapsed, 0.1);
  last = now;
  if ($('#wild').open) {
    if (!document.hidden) frameWild(elapsed);
  } else if (game.courtVisit && modal.open && !document.hidden) {
    const visit = game.courtVisit;
    game.tick(dt);
    courtArt.paint(visit);
  } else if (!suspended() && !game.courtVisit) {
    let todo = dt * (game.hunt ? Math.min(speed, 1) : speed);
    while (todo > 0 && !game.ended && !modal.open) {
      const step = Math.min(todo, 1 / 60);
      simulate(step);
      todo -= step;
    }
    followCat();
    if (speed || !lastRoom) paint(game, speed ? dt : 0);
    if (now - lastHUD > 55 || !lastHUD) {
      refreshSpots();
      renderHUD();
      audio.scene(game.cat.room, game.hour);
      lastHUD = now;
    }
    if (game.hunt) $('#meter i').style.left = game.aim * 100 + '%';
    if (now - lastSave > 2700) {
      save();
      lastSave = now;
    }
  }
  requestAnimationFrame(frame);
}

buildHud();
setupDrawer();
setupTitle(canContinue);
setupWild();
if (game.state.evening) startPlaying();
$('#title .languages').addEventListener('click', chooseLanguage);
$('#content').addEventListener('click', chooseLanguage);
requestAnimationFrame(frame);
