'use strict';

const pageCount = new Set([...Object.keys(memories), ...rendezvous.map((r) => r.id)]).size;

function memoryTitle(id) {
  const key = memories[id]?.[1] ?? rendezvous.find((r) => r.id === id)?.titre;
  return key && t(key);
}

function moment(id, skin) {
  const page = rendezvous.find((r) => r.id === id);
  const icon = { court: 'redBall', politesse: 'heart' }[id] ?? page?.icon ?? memories[id]?.[0] ?? places[id]?.icon ??
    { track: 'nose', groom: 'groom', nap: 'sleep', sleep: 'sleep' }[id];
  const room = id === 'court' ? 'cour' :
    ['trail', 'night', 'vigie', 'au-sec', 'recensement'].includes(id) ? 'terrasse' : roomFor(id);
  return { id, skin, icon, room };
}

function dayMoments(state) {
  const { week, weekDay, cats, album, surprises, applied } = state;
  const candidates = [];
  for (const [id, page] of Object.entries(album).reverse()) {
    if (page?.week !== week || page.day !== weekDay) continue;
    if (!Object.hasOwn(memories, id) && !rendezvous.some((r) => r.id === id)) continue;
    const cat = cats.find((c) => page.skin ? c.skin === page.skin : c.name === page.name);
    candidates.push(moment(id, (cat ?? cats[state.active]).skin));
  }
  const id = surprises[weekDay - 1];
  if (id && applied[eventKey(state, id)] && !candidates.some((m) => m.id === id))
    candidates.push(moment(id, state.surpriseSkin ?? cats[state.active].skin));
  if (applied[eventKey(state, 'rest')] && !candidates.some((m) => ['politesse', 'cuddle'].includes(m.id)))
    candidates.push(moment('politesse', cats[state.active].skin));
  for (const c of cats) {
    for (const wish of c.done) if (Object.hasOwn(wishes, wish)) candidates.push(moment(wish, c.skin));
  }
  // Chercher l’autre chat à tous les niveaux de priorité avant de recourir aux lits.
  const first = candidates[0] ?? moment('sleep', cats[0].skin);
  const second = candidates.find((m) => m.skin !== first.skin) ??
    candidates.find((m) => m.icon !== first.icon || m.room !== first.room) ??
    moment('sleep', cats.find((c) => c.skin !== first.skin).skin);
  const pair = [first, second];
  for (const m of pair) {
    if (m.id === 'sleep') m.bed = m.skin === 'miso' ? 'sofa' : 'box';
    m.duo = ['politesse', 'cuddle', 'wash', 'relais'].includes(m.id) ||
      (['chase', 'race'].includes(m.id) && !!applied[eventKey(state, 'play')]);
  }
  if (first.skin === second.skin && !second.duo) second.witness = true;
  return pair;
}

function nextWish(game) {
  return game.dreams.find((id) =>
    !game.cat.done.includes(id) &&
    (id !== 'butterfly' || game.butterflyAvailable) &&
    (daytime(game.hour) || !['bird', 'sun'].includes(id)) &&
    (id !== 'track' || game.trail)
  );
}

function visitAction(game, id, verb, icon) {
  return {
    id, verb, icon,
    run() {
      game.scent = id === 'track';
      game.go(game.cat, id);
    },
  };
}

function careAction(game, need) {
  const refuge = game.cat.room === 'salon' ? 'den' : 'bench';
  const [id, verb, glyph] = {
    food: ['meal', 'care.food', 'fish'],
    water: ['water', 'care.water', 'drop'],
    energy: ['nap', 'care.energy', 'sleep'],
    play: [game.pet, 'care.play', 'ball'],
    calm: [refuge, 'place.den', 'house'],
  }[need];
  return visitAction(game, id, t(verb), glyph);
}

function invitation(game) {
  const rest = [game.cat, game.other].some((c) =>
    c.stats.calm < 40 || c.stats.energy < 40 || c.pose === 'sleep'
  );
  const id = rest ? 'rest' : 'chase';
  return {
    id,
    verb: t(rest ? 'invite.rest' : 'invite.play', { name: game.other.name }),
    icon: rest ? 'sleep' : game.race.available ? 'flag' : 'ball',
    run: () => game.social(id),
  };
}

// Le rendez-vous peut offrir plusieurs choix (par exemple les deux gestes de J1).
function suggest(game) {
  if (canGesture(game) && game.humanTouched && atHuman(game.cat) && !game.scent && !game.hunt &&
      !game.cat.task && !game.partner) return humanChoices(game);
  const choices = game.rendezvous();
  const bedtime = (game.hour >= 20.5 || game.hour < 7) && game.canSleep?.();
  if (game.hunt) {
    const pounce = { id: 'pounce', verb: t('hunt.jump'), icon: 'paw', run: () => game.pounce() };
    if (game.weekDay === 6 && !daytime(game.hour)) choices.push(pounce);
    else choices.unshift(pounce);
  } else {
    const need = game.lowest(game.cat);
    if (game.cat.stats[need] < 30) choices.push(careAction(game, need));
    const target = game.state.helpTarget;
    const needsHelp = game.other.stats[game.lowest(game.other)] < 30;
    if (needsHelp && (!game.applied('help') || target?.skin === game.other.skin)) {
      choices.push({
        id: 'help-cat', verb: t('invite.help', { name: game.other.name }), icon: 'swap',
        run() {
          recordHelp(game);
          game.swap();
        },
      });
    }
    if (game.other.room === game.cat.room && !game.rescuing(game.other)) choices.push(invitation(game));
  }
  if (bedtime) {
    choices.splice(2);
    choices.push({
      id: 'bedtime', verb: t('sleep'), icon: 'bed',
      run: () => game.sleepUntilMorning(),
    });
  }
  if (game.hunt) return choices;
  const wish = nextWish(game);
  if (wish && !choices.some((a) => a.id === wish)) {
    const glyph = places[wish]?.icon ?? { track: 'nose', groom: 'groom', nap: 'sleep' }[wish];
    choices.push(visitAction(game, wish, t(wishes[wish]), glyph));
  }
  if (!choices.length) choices.push(visitAction(game, 'groom', t(wishes.groom), 'groom'));
  return choices.slice(0, 3);
}

function line(glyph, title, body, act = '') {
  const tag = act ? 'button' : 'div';
  return (
    '<' +
    tag +
    ' class="line" data-act="' +
    act +
    '">' +
    icon(glyph) +
    '<span><b>' +
    title +
    '</b><small>' +
    body +
    '</small></span></' +
    tag +
    '>'
  );
}

function backupWarning() {
  return pendingBackup === null ? '' : line('book', t('settings.previous'), t('settings.noCopy'));
}

function appointmentPages(album) {
  const pages = rendezvous.map(({ id, jour, titre }) =>
    '<li' + (album[id] ? ' class="found"' : '') + '><b>' + tHtml('dayShort', { day: jour }) + '</b>' +
    t(album[id] ? titre : 'unknown') + '</li>'
  );
  const stories = rendezvous.filter(({ id }) => album[id]).map(({ id }) => signedStory(id, album[id]));
  return '<h2>' + t('rendezvous') + '</h2><ol id="rendezvous">' + pages.join('') + '</ol>' + stories.join('');
}

function credits() {
  return '<h1>' + t('credits') + '</h1>' +
    line('paw', t('credits.design'), t('credits.designer')) +
    line('feather', t('credits.fonts'), t('credits.license')) +
    '<p>' + t('credits.tower') + '</p>';
}

function coverCat(skin, dir) {
  const g = $('#' + skin).getContext('2d');
  g.translate(280, 413);
  g.scale(3.55 * dir, 3.55);
  const shadow = g.createRadialGradient(-7, 0, 0, -7, 0, 62);
  shadow.addColorStop(0, '#331b0ab0');
  shadow.addColorStop(1, '#331b0a00');
  g.save();
  g.scale(1, 0.26);
  g.fillStyle = shadow;
  g.fillRect(-75, -65, 140, 130);
  g.restore();
  drawCat(g, { skin, t: dir === 1 ? 0.9 : 2, look: 'front' });
}

function setupTitle(canContinue) {
  $('#cover').src = sprites.salon.src;
  coverCat('miso', 1);
  coverCat('plume', -1);
  $('#continue').hidden = !canContinue;
  $('#continue').onclick = startPlaying;
  $('#new').onclick = canContinue ? () => openPanel('reset') : startNewGame;
  $('#dreamBook').hidden = !game.state.wild.seen.length;
  $('#dreamBook').onclick = () => openPanel('wildbook');
  $('#credits').onclick = () => openPanel('credits');
}

function huntHint() {
  $('#hunt span').textContent = ' · ' + t(mobile ? 'hunt.touch' : 'hunt.keyboard');
}

function translateUI() {
  document.documentElement.lang = language;
  document.title = t('title');
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-label]'))
    el.ariaLabel = t(el.dataset.label, { speed: el.dataset.speed });
  for (const button of document.querySelectorAll('[data-lang]'))
    button.setAttribute('aria-pressed', button.dataset.lang === language);
  $('#scene').ariaLabel = t('room.' + game.cat.room);
  huntHint();
  updateSound();
}

function chooseLanguage(event) {
  const lang = event.target.dataset.lang;
  if (!lang) return;
  setLanguage(lang);
  translateUI();
  if ($('#stage').inert) return;

  // Les réglages suspendent la boucle de jeu. Actualiser aussi les éléments derrière la fenêtre.
  if (!$('#toast').hidden) renderToast();
  worldKey = hudKey = '';
  delete $('#wishes').dataset.wish;
  refreshSpots();
  renderHUD();
  $('#content').innerHTML = settingsPanel();
  $('#content [data-lang="' + lang + '"]').focus({ preventScroll: true });
}

function clickScene(e) {
  if (game.cat.steps[0]?.caught) return;
  if (game.hunt) {
    command('pounce');
    return;
  }
  const rect = e.currentTarget.getBoundingClientRect();
  const x = ((e.clientX - rect.left) * W) / rect.width,
    y = ((e.clientY - rect.top) * H) / rect.height;
  interact(() => game.walk(game.cat, x, y, e.detail >= 2 ? 'sprint' : 'walk'));
}

function setDrawer(open) {
  const more = $('#more');
  if (more.ariaExpanded === String(open)) return;
  more.ariaExpanded = String(open);
  $('#hint').hidden = true;
  if (!open && $('#drawer').contains(document.activeElement)) more.focus({ preventScroll: true });
}

function setupDrawer() {
  const more = $('#more');
  more.onclick = () => setDrawer(more.ariaExpanded !== 'true');
  $('#shade').onclick = () => setDrawer(false);
  $('#stage').addEventListener('focusin', (e) => {
    if (!e.target.closest('#drawer, #more')) setDrawer(false);
  });
}

function longPress(button, show) {
  let timer, held = false;
  button.addEventListener('pointerdown', (event) => {
    held = false;
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    timer = setTimeout(() => {
      if (!button.isConnected) return;
      held = true;
      show();
    }, 500);
  });
  function release() {
    clearTimeout(timer);
    timer = undefined;
    if (held) $('#hint').hidden = true;
  }
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('contextmenu', (e) => {
    if (timer || e.pointerType === 'touch') e.preventDefault();
  });
  // Le clic synthétique suit pointerup. Une nouvelle pression ou le clavier reste utilisable.
  button.addEventListener('click', (e) => {
    if (held && e.detail) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
}

function startNewGame() {
  game.state.welcome = 0;
  startPlaying();
}

function startPlaying() {
  $('#title').hidden = true;
  $('#stage').inert = false;
  last = performance.now();
  audioState();
  if (game.atWake) frameMorning();
  if (game.ended || game.state.evening) {
    paint(game, 0);
    refreshSpots();
    openPanel(game.state.evening ? 'moon' : 'epilogue');
    renderHUD();
  }
  if (pendingBackup !== null) toast('settings.previous');
  else if (backupSaved) toast('settings.backup');
  save();
}

const welcome = ['welcome.move', 'welcome.thought', 'welcome.journal'];

function welcomeTip() {
  const index = game.state.welcome;
  if (!welcome[index] || game.time < index * 8 || game.hunt || !$('#toast').hidden) return;
  toast(mobile && !index ? 'welcome.touch' : welcome[index], {}, 4);
  game.state.welcome++;
  save();
}

// Seul un indice réellement affiché compte. Le garder à l’écran jusqu’à la bascule ou au soin.
function recordHelp(game) {
  game.applyOnce('help', () => {
    game.state.helpTarget = { skin: game.other.skin, need: game.lowest(game.other) };
  });
}

function renderActions() {
  const bar = $('#actions');
  if (bar.hidden) return;
  const choices = suggest(game);
  if (choices.some((a) => a.id === 'help-cat')) recordHelp(game);
  const focused = document.activeElement.dataset.action;
  // Conserver les boutons et leur focus entre deux rafraîchissements du HUD.
  choices.forEach((action, i) => {
    let b = bar.children[i];
    if (!b) {
      b = document.createElement('button');
      b.className = 'paper';
      bar.append(b);
    }
    if (b.dataset.action !== action.id || b.ariaLabel !== action.verb || b.dataset.icon !== action.icon) {
      b.dataset.icon = action.icon;
      b.dataset.action = action.id;
      b.ariaLabel = action.verb;
      b.innerHTML = icon(action.icon);
      b.append(action.verb);
    }
    b.classList.toggle('halo', action.id === 'pounce' && game.state.misses[game.hunt.id] !== undefined);
    b.onclick = () => interact(action.run);
  });
  while (bar.children.length > choices.length) bar.lastChild.remove();
  if (focused && document.activeElement.dataset.action !== focused) {
    const index = choices.findIndex((a) => a.id === focused);
    bar.children[Math.max(0, index)].focus();
  }
  const wish = nextWish(game);
  highlightWish(mobile || choices.some((a) => a.id === wish) ? wish : null);
}

function highlightWish(id) {
  const list = $('#wishes');
  const current = $('#spots .halo') || $('#commands .halo');
  $('#dreams').hidden = !id;
  if (!id) {
    current?.classList.remove('halo');
    return;
  }
  if (list.dataset.wish !== id) {
    const button = document.createElement('button');
    button.innerHTML = '<i></i>' + t(wishes[id]);
    button.onclick = () => command(id);
    list.replaceChildren(button);
    list.dataset.wish = id;
  }
  let target;
  if (id === 'groom' || id === 'nap') target = $('[data-command="' + id + '"]');
  else if (id === 'track') target = $('#spots .trace') || $('[data-command="scent"]');
  else {
    const spot = roomFor(id) === game.cat.room ? id : game.cat.room === 'salon' ? 'out' : 'in';
    target = $('[data-spot="' + spot + '"]');
  }
  if (current !== target) {
    current?.classList.remove('halo');
    target?.classList.add('halo');
  }
}
