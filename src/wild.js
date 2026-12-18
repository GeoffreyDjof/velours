'use strict';

const wildDreams = {};
const wildFrameLimit = 0.25;
const wildIntroSeconds = 2, wildFinaleSeconds = 2.45;
const burstDuration = 0.85;

function registerWild(id, gesture, stars, create, preview) {
  const name = 'wild.' + id + '.name';
  const verb = 'wild.' + id + '.verb';
  wildDreams[id] = { id, name, verb, gesture, stars, create, preview };
}

// Mulberry32. Le calendrier et chaque nouvelle partie ont leur propre tirage.
function wildRng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ seed >>> 15, seed | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}

function tonightDream({ week, weekDay }) {
  const wild = week > 1;
  let id = WILD_IDS[weekDay - 1];
  if (wild && weekDay !== 7) {
    // Refaire le même mélange chaque soir, même si le livre a changé.
    const choices = WILD_IDS.filter((key) => key !== 'medley');
    const rng = wildRng(week);
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [choices[i], choices[j]] = [choices[j], choices[i]];
    }
    id = choices[weekDay - 1];
  }
  return { id: wildDreams[id] ? id : 'stack', wild };
}

function wildStars(dream, score) {
  return Math.max(1, dream.stars.filter((n) => n <= score).length);
}

class WildRound {
  elapsed = 0;
  duration = 30;
  score = 0;
  ending = false;
  finale = 0;
  done = false;

  constructor({ rng, wild, skin, other, pace = 1, reduced = false }) {
    Object.assign(this, { rng, wild, skin, other, pace, reduced });
  }

  backdrop(g, paint) {
    const { width, height } = g.canvas;
    const cache = this.background;
    if (!cache || cache.width !== width || cache.height !== height || this.backgroundWild !== this.wild) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const background = canvas.getContext('2d');
      background.setTransform(g.getTransform());
      paint(new DreamArt(background));
      this.background = canvas;
      this.backgroundWild = this.wild;
    }
    g.save();
    g.resetTransform();
    g.drawImage(this.background, 0, 0);
    g.restore();
  }

  tick(dt) {
    dt = Math.min(dt, wildFrameLimit);
    while (dt > 1e-8 && !this.done) {
      const left = this.ending ? wildFinaleSeconds - this.finale : this.duration - this.elapsed;
      const step = Math.min(dt, 1 / 30, left);
      dt -= step;
      if (this.ending) {
        this.finale += step;
        this.finish(step);
        this.done = this.finale >= wildFinaleSeconds - 1e-8;
      } else {
        this.elapsed += step;
        this.play(step);
        if (this.elapsed >= this.duration - 1e-8) {
          this.elapsed = this.duration;
          this.ending = true;
        }
      }
    }
    return dt;
  }
}

// Tracés communs aux décors, aux vignettes et à la remise des étoiles.
const dreamPaths = new Map();
class DreamArt {
  constructor(g, reduced = false) {
    this.g = g;
    this.reduced = reduced;
    g.lineJoin = g.lineCap = 'round';
  }

  bounds() {
    const { a, d, e, f } = this.g.getTransform();
    const { width, height } = this.g.canvas;
    return { left: -e / a, right: (width - e) / a, top: -f / d, bottom: (height - f) / d };
  }

  path(d, fill, stroke, width = 5) {
    if (!dreamPaths.has(d)) dreamPaths.set(d, new Path2D(d));
    const p = dreamPaths.get(d);
    const g = this.g;
    if (fill) {
      g.fillStyle = fill;
      g.fill(p);
    }
    if (stroke) {
      g.lineWidth = width;
      g.strokeStyle = stroke;
      g.stroke(p);
    }
  }

  oval(x, y, w, h, color) {
    const g = this.g;
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  }

  fade(top, bottom, ...colors) {
    const gradient = this.g.createLinearGradient(0, top, 0, bottom);
    colors.forEach((c, i) => gradient.addColorStop(i / (colors.length - 1), c));
    return gradient;
  }

  cloud(x, y, s, color, shadow) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    this.path('M-150 18Q-186-11-151-35Q-141-43-119-43C-119-90-68-99-48-82C-17-156 74-128 73-64Q121-76 131-26C178-36 192 22 141 26Q-11 38-150 18Z', color);
    if (shadow) this.path('M-161 1Q-140 15-111 4Q-75 22-29 4Q13 27 57 1Q86 11 109-5Q146 11 168-8Q184 27 126 28Q-11 38-146 19Z', shadow);
    g.restore();
  }

  sparkle(x, y, size, color = '#fff6b8') {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.scale(size / 10, size / 10);
    this.path('M0-12Q2-2 10 0Q2 2 0 12Q-2 2-10 0Q-2-2 0-12Z', color);
    g.restore();
  }

  paw(x, y, scale, lit) {
    const { g } = this;
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    const color = lit ? '#fff399' : '#ffe9d9';
    this.path('M-80 46C-91 15-38-34 0-34S91 15 80 46C68 85 28 59 0 59S-68 85-80 46Z',
      color, '#753964', 7);
    for (const dx of [-92, -34, 34, 92]) {
      const dy = Math.abs(dx) === 92 ? -47 : -90;
      this.oval(dx, dy, 29, 37, '#753964');
      this.oval(dx, dy, 23, 31, color);
    }
    g.restore();
  }

  star(x, y, r) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.scale(r / 50, r / 50);
    this.path('M-6-44Q0-56 7-44L18-22L42-18Q55-16 46-5L28 12L32 37Q33 49 21 43L0 32L-23 44Q-35 48-32 35L-28 12L-46-6Q-55-17-41-19L-18-22Z',
      this.fade(-46, 40, '#fffbb0', '#ffdb4f', '#ff9e38'), '#994c42', 4);
    this.path('M-34-11L-13-15L-3-34', null, '#ffffdb', 6);
    g.restore();
  }

  burst(x, y, age, feathers = false) {
    if (age < 0 || age >= burstDuration) return;
    const g = this.g;
    g.save();
    g.globalAlpha *= Math.min(1, (burstDuration - age) * 3);
    const time = this.reduced ? 0 : age;
    for (let i = 0; i < (feathers ? 17 : 8); i++) {
      const a = i * 2.4, r = (30 + time * 195) * (1 + i % 3 / 3);
      const dx = x + Math.cos(a) * r, dy = y + Math.sin(a) * r - 230 * time + 285 * time * time;
      if (feathers) {
        g.save();
        g.translate(dx, dy);
        g.rotate(a + time * 4);
        this.path('M0 21Q-20-4 4-24Q13-17 10-5L6 0L10-1Q9 11 0 21Z', '#fff9e2', '#b69bbe', 2);
        this.path('M0 25L2-10', null, '#dbbfd2', 2);
        g.restore();
      } else this.sparkle(dx, dy, 18 - 12 * time, i % 2 ? '#fffbe6' : '#ffda54');
    }
    g.restore();
  }
}

function eveningReplay() {
  return game.applied('wild-' + tonightDream(game.state).id);
}

function wildBook({ seen, best }) {
  const tiles = WILD_IDS.map((id) => {
    const dream = wildDreams[id];
    if (!seen.includes(id) || !dream)
      return '<button class="sleeping-cloud" aria-label="' + t('wild.sleeping') + '">' +
        icon('cloud') + '<i></i></button>';
    const stars = best[id]?.stars ?? 0;
    return '<button data-wild="' + id + '"><canvas width="360" height="360"></canvas><b>' +
      t(dream.name) + '</b><span aria-label="' + '★'.repeat(stars) + '">' + icon('star').repeat(stars) +
      '</span></button>';
  });
  return '<h1>' + t('wild.book') + '</h1><div class="wild-grid">' + tiles.join('') + '</div>';
}

function showWildBook() {
  for (const tile of document.querySelectorAll('.sleeping-cloud')) {
    tile.onclick = () => {
      const zzz = tile.querySelector('i');
      if (zzz.textContent) return;
      zzz.textContent = 'zzz';
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const motion = still ? { opacity: [1, 0.8, 1] } : { rotate: ['0deg', '-6deg', '4deg', '-2deg', '0deg'] };
      tile.animate(motion, { duration: 850, easing: 'ease-in-out' }).onfinish = () => { zzz.textContent = ''; };
    };
  }
  for (const tile of document.querySelectorAll('[data-wild]')) {
    const id = tile.dataset.wild;
    const canvas = tile.querySelector('canvas'), g = canvas.getContext('2d');
    g.scale(canvas.width / 1000, canvas.height / 1000);
    wildDreams[id].preview(new DreamArt(g));
    tile.onclick = () => startWild(id, game.state.week > 1);
  }
}

// Depuis le titre, ne rien réécrire d’autre dans la partie en attente.
function saveWild() {
  if (!$('#stage').inert) return save();
  try {
    const stored = JSON.parse(localStorage.getItem(saveKey));
    if (stored) {
      stored.wild = game.state.wild;
      localStorage.setItem(saveKey, JSON.stringify(stored));
    }
  } catch {
    canSave = false;
  }
}

let wildSession;

function createWildSession(life, id, wild, seed, reduced = false) {
  const dream = wildDreams[id];
  const round = dream.create({ rng: wildRng(seed), wild, skin: life.cat.skin, other: life.other.skin, reduced });
  const book = life.state.wild;
  book.seen = [...book.seen.filter((key) => key !== id), id];
  return { dream, round, intro: 0, reward: 0, chimed: 0, cursor: 500, keyHold: false };
}

function startWild(id, wild, seed = crypto.getRandomValues(new Uint32Array(1))[0]) {
  const dialog = $('#wild'), canvas = $('#wild canvas');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  wildSession = createWildSession(game, id, wild, seed, reduced);
  saveWild();
  $('#wildResult').hidden = true;
  canvas.ariaLabel = t(wildSession.dream.verb);
  if (!dialog.open) dialog.showModal();
  canvas.focus({ preventScroll: true });
  last = performance.now();
  audioState();
  resizeWild();
}

function wakeWild() {
  $('#wild').close();
  wildSession = null;
  if (modal.classList.contains('moon')) {
    touchReadyAt = performance.now() + 600;
    $('[data-act=dream]').ariaLabel = t('wild.again');
    $('[data-act=sun]').focus({ preventScroll: true });
  } else if ($('#stage').inert) modal.close();
  else openPanel('wildbook');
  last = performance.now();
  audioState();
}

function wildResult(dream, score, previous) {
  const stars = wildStars(dream, score);
  const record = score > (previous?.score ?? 0);
  return { stars, record, best: !previous || record ? { stars, score } : previous };
}

function recordWild(session, book) {
  const { dream, round } = session;
  const result = wildResult(dream, round.score, book.best[dream.id]);
  session.stars = result.stars;
  session.record = result.record;
  book.best[dream.id] = result.best;
}

function advanceWild(s, book, dt) {
  dt = Math.min(dt, wildFrameLimit);
  if (s.intro < wildIntroSeconds) {
    const time = s.intro + dt;
    s.intro = time >= wildIntroSeconds - 1e-8 ? wildIntroSeconds : time;
    dt = time - s.intro;
  }
  if (dt > 1e-8 && !s.round.done) {
    dt = s.round.tick(dt);
    if (s.round.ending && !s.stars) recordWild(s, book);
  }
  return dt;
}

function frameWild(dt) {
  const s = wildSession, scored = s.stars;
  dt = advanceWild(s, game.state.wild, dt);
  if (!scored && s.stars) saveWild();
  if (s.round.done) {
    // Laisser mourir la dernière gerbe sans rejouer la physique ni les sons de la finale.
    if (s.reward >= 0.32 + (s.stars - 1) * 0.36 + burstDuration && !$('#wildResult').hidden) return;
    s.round.finale += dt;
    s.reward += dt;
    if (s.chimed < s.stars && s.reward >= 0.32 + s.chimed * 0.36) {
      s.chimed++;
      audio.effect('star');
    }
    if (s.reward >= 1.22 && $('#wildResult').hidden) {
      $('#wildResult').hidden = false;
      $('#wildResult button').focus({ preventScroll: true });
    }
  }
  drawWild();
}

function resizeWild() {
  if (!wildSession) return;
  const canvas = $('#wild canvas');
  const { width, height } = canvas.getBoundingClientRect();
  const dpr = Math.min(2, devicePixelRatio);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const size = Math.min(width, height), scale = size / 1000;
  const left = (width - size) / 2, top = (height - size) / 2;
  wildSession.square = { left, top, size, scale };
  canvas.getContext('2d').setTransform(scale * dpr, 0, 0, scale * dpr, left * dpr, top * dpr);
  drawWild();
}

function wildTouch(type, gesture) {
  return type === 'down' || (type === 'move' && gesture === 'drag');
}

function wildInput(type, x, y, source = 'pointer') {
  const s = wildSession;
  if (!s || s.intro < 0.6 || s.round.ending || document.hidden) return false;
  if (type !== 'up') s.cursor = clamp(x, ...(s.round.cursorRange ?? [0, 1000]));
  if (wildTouch(type, s.round.gesture ?? s.dream.gesture)) s.touched = true;
  s.round.input(type, source === 'key' ? s.cursor : x, y, source);
  return true;
}

function setupWild() {
  const dialog = $('#wild'), canvas = $('#wild canvas');
  const result = $('#wildResult');
  $('#wildWake').onclick = wakeWild;
  result.lastElementChild.onclick = wakeWild;
  result.firstElementChild.onclick = () => startWild(wildSession.dream.id, wildSession.round.wild);
  dialog.oncancel = (e) => {
    e.preventDefault();
    wakeWild();
  };
  function pointer(e, type) {
    const s = wildSession;
    if (!s || !e.isPrimary) return;
    if (type === 'down') {
      canvas.setPointerCapture(e.pointerId);
      s.pointer = e.pointerId;
    }
    const hover = type === 'move' && e.pointerType === 'mouse' && !e.buttons &&
      s.pointer == null && (s.round.gesture ?? s.dream.gesture) === 'drag';
    if (e.pointerId !== s.pointer && !hover) return;
    if (type === 'up') s.pointer = null;
    const { left, top, scale } = s.square;
    const box = canvas.getBoundingClientRect();
    wildInput(type, (e.clientX - box.left - left) / scale, (e.clientY - box.top - top) / scale);
  }
  canvas.onpointerdown = (e) => pointer(e, 'down');
  canvas.onpointermove = (e) => pointer(e, 'move');
  canvas.onpointerup = canvas.onpointercancel = (e) => pointer(e, 'up');
  dialog.onkeydown = (e) => {
    const s = wildSession;
    if (e.key === 'Escape') {
      e.preventDefault();
      wakeWild();
    } else if (e.target === canvas && !s.round.ending && e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) s.keyHold = wildInput('down', s.cursor, 500, 'key');
    } else if ((s.round.gesture ?? s.dream.gesture) === 'sequence' && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const left = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
      wildInput(left ? 'left' : 'right', s.cursor + (left ? -55 : 55), 500, 'key');
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      wildInput('move', s.cursor + (e.key === 'ArrowLeft' ? -55 : 55), 500, 'key');
    }
  };
  dialog.onkeyup = (e) => {
    if (e.key === ' ' && wildSession?.keyHold) release();
  };
  window.addEventListener('resize', resizeWild);
  function release() {
    if (!wildSession) return;
    wildSession.keyHold = false;
    wildSession.round.input('up', wildSession.cursor, 500, 'key');
  }
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
}

function drawWild() {
  const s = wildSession, g = $('#wild canvas').getContext('2d');
  g.save();
  s.round.draw(g, s.intro < wildIntroSeconds);
  const art = new DreamArt(g, s.round.reduced);
  if (s.intro < wildIntroSeconds) wildIntro(art, s);
  else if (!s.round.ending) {
    wildMoon(art, s.round.elapsed / s.round.duration);
    if (!s.touched && s.dream.gesture !== 'mix' && s.round.elapsed >= 4 - 1e-8) {
      g.globalAlpha = 0.48;
      wildHand(art, s.dream.gesture, s.round.elapsed, s.round.reduced, s.round.hint);
    }
  } else if (s.reward) wildReward(art, s);
  g.restore();
}

function wildText(g, text, y, size) {
  g.font = '700 ' + size + 'px ' + 'Fraunces';
  g.textAlign = 'center';
  g.strokeStyle = '#4c325a';
  g.lineWidth = size * 0.15;
  g.strokeText(text, 500, y, 850);
  g.fillStyle = '#fff6db';
  g.fillText(text, 500, y, 850);
}

function wildIntro(art, { dream, intro, round }) {
  const { g } = art;
  g.globalAlpha = Math.min(1, (wildIntroSeconds - intro) * 4);
  wildText(g, t(dream.verb), round.verbY ?? 483, 127);
  wildHand(art, round.gesture ?? dream.gesture, intro, round.reduced, round.hint);
}

function wildHand(art, gesture, intro, reduced, hint = { x: 485, y: 588 }) {
  const { g } = art, hold = gesture === 'hold', drag = gesture === 'drag';
  if (gesture === 'sequence' || gesture === 'rhythm') {
    const sequence = gesture === 'sequence';
    const beat = intro / (sequence ? 0.7 : 0.625);
    const lift = reduced ? 0 : (1 + Math.cos(beat * 2 * Math.PI)) / 2;
    const side = Math.floor(beat) % 2 ? 1 : -1;
    g.translate(485, 637);
    if (sequence) {
      for (const dir of [-1, 1]) {
        art.oval(dir * 116, 0, 94, 94, '#56315d');
        art.oval(dir * 116, 0, 85, 85, dir === side ? '#fff18e' : '#a9dbeb');
        art.sparkle(dir * 116, -6, 48, dir < 0 ? '#e27561' : '#5c599d');
      }
      art.path('M-15 0H15M0-15L15 0L0 15', null, '#fff3ce', 9);
      g.translate(reduced ? -116 : -116 * clamp(1.65 * Math.sin(beat * Math.PI), -1, 1), 0);
    } else {
      art.oval(0, -22, 126, 126, '#54325c');
      art.oval(0, -22, 115, 115, beat % 1 > 0.28 && beat % 1 < 0.72 ? '#febd55' : '#b9709f');
      art.paw(0, 0, 0.77, lift < 0.4);
    }
    g.translate(24 * lift, 72 * lift);
    return wildFinger(art);
  }
  const phase = hold ? Math.min(1, intro / 1.65) : intro % 0.87 / 0.87;
  const lift = reduced || drag ? 0 : hold ? Math.max(0, 1 - 4 * phase) : (1 + Math.cos(phase * Math.PI * 2)) / 2;
  g.translate(hint.x, hint.y);
  g.strokeStyle = '#ffdb69';
  g.lineWidth = 12;
  if (drag) {
    for (const dir of [-1, 1]) {
      g.save();
      g.scale(dir, 1);
      const lit = !reduced || dir === (intro % 1.6 < 0.8 ? 1 : -1);
      art.path('M123-13H231V-45L288 0L231 45V13H123Z', lit ? '#ffdb69' : '#c1bad5', '#513661', 7);
      g.restore();
    }
    if (!reduced) g.translate(-181 * Math.cos(intro * Math.PI / 0.8), 0);
  } else if (reduced && !hold) {
    for (const r of [62, 89]) {
      g.beginPath();
      g.arc(0, 0, r, 0.85 * Math.PI, 2.15 * Math.PI);
      g.stroke();
    }
  } else {
    g.beginPath();
    g.arc(0, 0, 49 + (1 - lift) * 27, -Math.PI / 2, Math.PI * (hold && !reduced ? phase * 2 - 0.5 : 1.5));
    g.stroke();
  }
  art.oval(0, 0, 42, 42, '#fff3ba');
  g.translate(48 * lift, 47 * lift);
  wildFinger(art);
}

function wildFinger(art) {
  const { g } = art;
  g.rotate(-0.33);
  art.path('M-18 83V11C-18-19 20-19 20 11V54Q43 38 57 63Q81 52 92 77Q118 70 123 98L122 153Q113 206 57 208Q13 209-15 177L-72 106C-90 77-59 61-40 83L-18 104Z',
    '#fff9e8', '#613e51', 9);
  art.path('M20 53V84M57 63V92M92 78V102', null, '#a86964', 7);
  art.path('M8 188Q79 215 117 168L113 212Q74 243 5 219Z', '#89dad0', '#613e51', 9);
}

function wildMoon(art, progress) {
  const { g } = art;
  g.save();
  g.translate(222, 65);
  art.path('M0 0H556', null, '#48396855', 14);
  for (let x = 0; x <= 556; x += 27) art.oval(x, 0, 4, 4, '#fff4d1');
  g.translate(progress * 556, 0);
  art.path('M36 10A38 38 0 1 1-13-36Q-25 16 36 10Z', '#ffdb69', '#553454', 5);
  art.sparkle(20, -22, 14);
  g.restore();
}

function wildReward(art, { stars, reward, record, round }) {
  const { g } = art;
  if (record) {
    g.save();
    g.translate(500, 140);
    art.path('M-73-48L-34-16L0-66L34-16L73-48L55 29Q0 41-55 29Z',
      art.fade(-60, 33, '#fffa90', '#ffaf3d'), '#72394a', 8);
    art.path('M-54 9H54', null, '#ba5738', 6);
    art.oval(0, -17, 12, 14, '#eb5166');
    for (const x of [-73, 0, 73]) art.oval(x, x ? -48 : -66, 10, 10, '#fff799');
    g.restore();
    wildText(g, t('wild.best'), 278, 86);
    for (const x of [214, 786]) art.sparkle(x, 204, 32);
  }
  for (let i = 0; i < stars; i++) {
    const f = clamp((reward - i * 0.36) / 0.32, 0, 1);
    if (!f) continue;
    const x = 500 + (i - (stars - 1) / 2) * 211;
    const y = 425 + Math.abs(x - 500) * 0.19;
    art.star(x, y - (round.reduced ? 0 : 505 * (1 - f) ** 2), 96);
    art.burst(x, y, reward - i * 0.36 - 0.32);
  }
}

// Le maître en pyjama danse au salon et imite aussi les poses de Biscotte.
function dreamDancer(art, x, y, scale, sway, pose) {
  const { g } = art, ink = '#673c2a', skin = '#ffcb99', blue = '#327e76', cream = '#fff3ce';
  const path = art.path.bind(art);
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.rotate(pose === 0 ? Math.PI : pose === 2 ? -0.65 : sway * 0.13);
  for (const dir of [-1, 1]) {
    g.save();
    g.scale(dir, 1);
    g.rotate((pose === 2 ? 0.6 : dir * sway * 0.18) - 0.26);
    path('M0 16L35 11L43 106H6Z', blue, ink);
    path('M16 33L22 99M29 36L35 99', null, '#8adecb', 6);
    path('M5 99H44V111Q83 108 73 135H7Z', cream, ink);
    path('M12 111H35M40 116V130M52 116V130', null, blue, 6);
    g.restore();
    g.save();
    g.scale(dir, 1);
    g.translate(29, -39);
    g.rotate(pose === 3 ? -1.12 : pose === 2 ? -0.84 : dir * sway * 0.93);
    path('M58-10Q68-36 74-15Q98-25 91 0Q82 17 58 11Z', skin, ink);
    path('M-7-13L61-19L63 15L-6 19Z', blue, ink);
    path('M3-6L53-10M3 9L54 4', null, '#9de3cd', 6);
    g.restore();
  }
  path('M-44 36L-40-39Q-31-68 0-67Q32-69 39-41L45 36Q0 47-44 36Z', blue, ink);
  path('M-27-43L-31 31M-13-34L-15 33M15-34L16 33M28-43L31 31', null, '#97dec6', 8);
  path('M-32-53L-18-22L0-33L16-22L32-53', cream, ink, 4);
  for (const dy of [-13, 6, 25]) art.oval(0, dy, 4, 4, cream);
  g.translate(0, -89);
  g.rotate(-0.2 * sway);
  path('M-47 1Q-66-9-53 14L-43 19C-28 68 33 55 42 17Q65 9 50-2L44-32L-39-45Z', skin, ink);
  path('M-45 5Q-69-27-49-33Q-57-57-23-54Q-12-75 7-56Q33-71 40-47Q65-40 44 6L34-21Q10-13-2-28Q-20-10-37-19Z', '#824534', ink);
  path('M-33-42Q-21-51-13-43M3-46L10-43', null, '#c5794b', 6);
  path('M-31 0Q-25-10-16 0M11 0Q19-10 26 0M-5 0L-10 9L-3 11M-15 19Q-3 31 16 16', null, ink, 4.5);
  for (const dx of [-30, 30]) art.oval(dx, 13, 9, 5, '#f59675');
  if (pose === 1) path('M-9 24Q1 50 12 21Z', '#f8747b', ink, 3);
  g.restore();
}

function dreamBanana(art, x, y, scale) {
  const { g } = art;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  art.path('M-93-36Q-5 48 78-49L83-70L96-65L90-40C88 64-61 91-98-30Z',
    art.fade(-40, 42, '#fff691', '#ffd333', '#f19b39'), '#83422c', 6);
  art.path('M-78-11Q3 64 77-24', null, '#fff6a6', 7);
  art.path('M-97-34L-91-28M84-68L94-65', null, '#734335', 9);
  g.restore();
}
