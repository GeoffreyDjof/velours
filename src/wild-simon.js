'use strict';

const poseButtons = [155, 385, 615, 845];
const poseColors = ['#9de2ed', '#ffa79c', '#ffe389', '#bbdf9e'];

class SimonSays extends WildRound {
  verbY = 214;
  phase = 'show';
  age = 0;
  cursor = 0;
  shown = null;
  pose = null;
  selected = 0;

  constructor(options) {
    super(options);
    this.next(this.wild ? 3 : 2);
  }

  next(length) {
    this.sequence = Array.from({ length }, () => Math.floor(this.rng() * 4));
  }

  play(dt) {
    this.age += dt * this.pace;
    if (this.phase === 'copy') return;
    if (this.phase === 'sneeze' || this.phase === 'success') {
      const pause = this.phase === 'sneeze' ? 0.8 : 0.6;
      if (this.age < pause - 1e-8) return;
      if (this.phase === 'success') this.next(Math.min(this.sequence.length + 1, this.wild ? 6 : 5));
      this.age -= pause;
      this.phase = 'show';
      this.pose = null;
      this.cursor = 0;
    }
    const index = Math.floor((this.age + 1e-8) / 0.7);
    if (index >= this.sequence.length) {
      this.phase = 'copy';
      audio.effect('ding');
      this.shown = null;
      this.age = 0;
      return;
    }
    // Une courte respiration sépare aussi deux poses identiques.
    const pose = this.age - index * 0.7 < 0.61 ? this.sequence[index] : null;
    if (pose !== null && pose !== this.shown) audio.effect('note' + (pose + 1));
    this.shown = pose;
    this.demonstration = index;
  }

  input(type, x, y, source) {
    if (this.ending || this.phase !== 'copy') return;
    if (source === 'key' && (type === 'left' || type === 'right')) {
      this.keyboard = true;
      this.selected = (this.selected + (type === 'left' ? 3 : 1)) % 4;
      return;
    }
    if (type !== 'down') return;
    if (source === 'key') this.keyboard = true;
    else {
      const index = poseButtons.findIndex((cx) => Math.abs(x - cx) <= 107 && Math.abs(y - 818) <= 107);
      if (index === -1) return;
      this.keyboard = false;
      this.selected = index;
    }
    this.pose = this.selected;
    this.age = 0;
    audio.effect('note' + (this.pose + 1));
    if (this.pose !== this.sequence[this.cursor]) {
      this.phase = 'sneeze';
      audio.effect('atchoum');
    } else if (++this.cursor === this.sequence.length) {
      this.score += this.sequence.length;
      this.phase = 'success';
      audio.effect('star');
    }
  }

  finish(dt) {
    if (this.finale >= 0.75 && this.finale - dt < 0.75) audio.effect('atchoum');
    if (this.finale >= 2.04 && this.finale - dt < 2.04) audio.effect('pouf');
  }

  draw(g, intro = false) {
    const art = new DreamArt(g, this.reduced);
    this.backdrop(g, simonStage);
    if (this.ending) return this.banana(art);
    const time = this.reduced ? 0 : this.elapsed;
    const show = this.phase === 'show';
    const sneeze = this.phase === 'sneeze' ? this.age : -1;
    const join = this.wild && show && this.shown !== null && this.demonstration % 2 === 1;
    const x = this.wild ? 215 : 270;
    if (!intro) {
      g.save();
      g.translate(x - 500, 0);
      wildText(g, t('dog.name'), 194, 58);
      g.restore();
    }
    art.oval(x, 567, 172, 20, '#54244844');
    simonDog(art, x, 415, this.wild ? 0.86 : 1.05, this.shown, time, sneeze, this.reduced);
    if (join) {
      dreamDancer(art, 511, 419, 0.79, 0.45, this.shown);
      if (this.shown === 2) dreamBanana(art, 511, 482, 1.06);
    }
    const cx = this.wild ? 805 : 744;
    art.oval(cx, 566, 136, 19, '#54244844');
    copyCat(art, cx, 427, 2.49, this.skin, this.pose, time);
    if (this.phase === 'success') art.burst(cx, 416, this.age);
    if (!intro) this.cues(art, show);
    if (this.phase === 'copy' && !this.cursor && this.age < 0.48) art.paw(cx, 204, 0.62, true);
    const active = show ? this.shown : this.age < 0.33 ? this.pose : null;
    for (const [i, x] of poseButtons.entries()) {
      simonButton(art, x, i, this.skin, active === i, this.phase === 'copy' && this.keyboard && this.selected === i);
    }
  }

  cues(art, show) {
    const { g } = art;
    g.save();
    g.translate(500, 180);
    if (show) {
      art.path('M-65 0Q0-80 65 0Q0 80-65 0Z', '#fff8dd', '#563663', 7);
      art.oval(0, 0, 29, 29, '#3ba3a0');
      art.oval(0, 0, 18, 19, '#36244b');
      art.oval(-8, -8, 7, 7, '#fff');
    } else if (this.phase === 'copy') {
      g.translate(0, -32);
      g.scale(0.52, 0.52);
      g.rotate(-0.3);
      wildFinger(art);
    } else if (this.phase === 'success') art.star(0, 0, 62);
    g.restore();
    for (let i = 0; i < this.sequence.length; i++) {
      const x = 500 + (i - (this.sequence.length - 1) / 2) * 66;
      const filled = show ? this.demonstration === i : i < this.cursor;
      art.oval(x, 636, 23, 23, '#643b66');
      art.oval(x, 636, 17, 17, filled ? '#ffe879' : '#aa7fa7');
      if (filled) art.sparkle(x, 636, 11, '#fff');
    }
  }

  banana(art) {
    const { g } = art, t = this.finale, time = this.reduced ? 0 : t;
    const flight = this.reduced ? Number(t >= 2.04) : clamp((t - 1.03) / 1.01, 0, 1);
    const up = this.reduced ? 0 : Math.sin(flight * Math.PI);
    const pose = t < 1.03 ? 2 : null;
    const settle = this.reduced ? Number(t > 2) : clamp((t - 1.64) / 0.51, 0, 1);
    simonDog(art, 500, 546 + 109 * settle, 0.82, pose, time, t - 0.75, this.reduced);
    if (this.wild && t < 1.1) {
      dreamDancer(art, 500, 270, 0.91, 0.25, 2);
      dreamBanana(art, 500, 357, 1.33);
    }
    art.path('M111 762Q75 698 177 715Q500 679 823 715Q925 698 889 762Q960 853 801 843Q500 879 199 843Q40 853 111 762Z',
      art.fade(713, 852, '#ffd4ad', '#f28291', '#ac487a'), '#633050', 9);
    art.path('M126 792Q500 853 874 792', null, '#ffc7a6', 8);
    for (const dir of [-1, 1]) {
      const x = 500 + dir * (287 + 47 * up);
      g.save();
      g.translate(x, 590 - 340 * up + 70 * flight);
      g.rotate(dir * 0.47 * up);
      copyCat(art, 0, 0, 2.07, dir < 0 ? this.skin : this.other, pose, time);
      g.restore();
      art.burst(x, 715, t - 2.04, true);
    }
  }
}

function simonStage(art) {
  const { g } = art, { left, right } = art.bounds();
  g.fillStyle = art.fade(-540, 1480, '#32205b', '#8161ac', '#ffa7a4', '#452563');
  g.fillRect(-4000, -4000, 9000, 9000);
  for (let i = -4; i <= 4; i++) {
    const x = 500 + 670 * i;
    if (x + 540 < left || x - 780 > right) continue;
    art.cloud(x, 371 - i % 2 * 157, 2.1, '#ffe4d631');
    art.cloud(x - 335, 589, 2.4, '#ffd6bd', '#f0999e');
    art.cloud(x, 1094, 2.45, '#a46091', '#7a4279');
    art.cloud(x + 95, 1285, 2.42, '#74467c', '#553461');
    art.cloud(x - 280, -155, 2.8, '#d58eb66b');
    for (let j = 0; j < 11; j++) art.sparkle(x - 320 + j * 61, (j * 337) % 836 - 525, 10 + j % 4 * 3);
  }
  art.path('M-1000 616Q500 536 2000 616V964H-1000Z', art.fade(594, 972, '#ffdfab', '#c97381'));
  art.oval(500, 640, 274, 47, '#c36974');
}

function simonButton(art, x, pose, skin, lit, selected) {
  const { g } = art;
  g.save();
  g.translate(x, 818);
  if (selected) {
    art.path('M-25-152L0-121L25-152Z', '#fffad4', '#50315a', 7);
  }
  const box = 'M-70-104H70Q104-104 104-70V69Q104 104 70 104H-70Q-104 104-104 69V-70Q-104-104-70-104Z';
  g.translate(0, 10);
  art.path(box, '#713a5e', '#512947', 6);
  g.translate(0, -10);
  art.path(box, lit ? '#fffbd1' : poseColors[pose], selected || lit ? '#ffeb59' : '#56305c', lit ? 16 : 8);
  art.path('M-86-44V-65Q-86-85-59-85H-34', null, '#ffffffae', 9);
  copyCat(art, 0, 5, 1.55, skin, pose, 0);
  if (lit) for (const dir of [-1, 1]) art.sparkle(84 * dir, -84, 31);
  g.restore();
}

function copyCat(art, x, y, size, skin, pose, time) {
  const { g } = art;
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  g.rotate(pose === 0 ? Math.PI : pose === 2 ? -0.55 : 0);
  g.translate(-3, 49);
  const onNose = pose === 1 ? () => {
    art.path('M-6 4Q-8 22 1 22Q9 21 7 4Z', '#fc797c', '#642d36', 1.5);
    art.path('M0 5V13', null, '#b93b54', 1.2);
  } : undefined;
  const stance = pose === 0 ? 'surprise' : pose === 3 ? 'raised' : 'idle';
  drawCat(g, { skin, pose: stance, t: time, look: 'front', onNose });
  g.restore();
  if (pose === 2) dreamBanana(art, x, y + size * 31, size * 0.54);
}

// Même truffe, babines et grosses pattes que derrière le portail de la cour.
function simonDog(art, x, y, scale, pose, time, sneeze = -1, reduced = false) {
  const { g } = art, ink = '#673727';
  const path = art.path.bind(art), oval = art.oval.bind(art);
  const puff = sneeze - 0.28;
  const closed = sneeze >= 0 && sneeze < 0.57;
  const nod = closed && !reduced ? Math.sin(11 * puff) : 0;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.rotate(pose === 0 ? Math.PI : pose === 2 ? -0.54 : 0);
  for (const dir of [-1, 1]) {
    g.save();
    g.translate(dir * 135, 125);
    if (pose === 3) {
      g.translate(13 * dir, -222);
      g.scale(1, -1);
    }
    path('M-33-134Q-23-72-39-52C-58-30-55 0-29-1Q-17 8 0 4Q17 11 31 1Q55-1 49-29Q46-45 32-55Q25-72 40-134Z',
      art.fade(-100, 4, '#a95832', '#e89a52', '#ffcd82'), ink, 4);
    path('M-45-34Q-29-48-9-34Q8-44 20-34Q34-44 45-23Q52-6 30-1Q16 8 0 2Q-13 6-29-3Q-51-3-45-34Z', '#ffe5ae');
    path('M-27-1Q-34-12-26-23M0 3Q-6-10 0-21M30 0Q37-8 30-20', null, '#885039', 3.3);
    if (pose === 3) oval(0, -42, 23, 16, '#ae5a44');
    g.restore();
  }
  g.translate(0, 81 + 2.3 * Math.sin(time * 3) + nod * 33);
  for (const d of [-1, 1]) {
    g.save();
    g.scale(d, 1);
    g.rotate(nod * -0.36);
    path('M58-192Q161-210 139-95Q118-17 80-82Z', '#ad5a37', ink, 5);
    g.restore();
  }
  path('M-80-141C-101-269 101-269 80-141Q66-104 93-63C124-15 73 13 33 0Q0 25-33 0C-73 13-124-15-93-63Q-66-104-80-141Z',
    art.fade(-158, -15, '#bd6b37', '#efad5d', '#ffd391'), ink, 4.5);
  path('M0-63Q-19-84-61-65C-112-49-102 12-44 0Q-16 1 0-18Q16 1 44 0C102 12 112-49 61-65Q19-84 0-63Z', '#ffe8b7');
  path('M-40-16Q-26-1 0-16Q26-1 40-16Q15 25-15 12Q-35 5-40-16Z', '#68392e');
  path(pose === 1 ? 'M-25-7C-43 110 43 112 26-7Z' : 'M-21-7C-23 23 19 24 20-7Q0-11-21-7Z',
    '#fb897a', ink, 2.6);
  path(pose === 1 ? 'M0-7V46' : 'M0-7V4', null, '#bf544f', 3);
  path('M0-48V-20Q-18 2-48-12M0-20Q18 2 48-12', null, ink, 3.5);
  for (const d of [-1, 1]) {
    for (const [u, v] of [[48, -42], [67, -34], [46, -26]]) oval(u * d, v, 3, 3, '#ae7145');
    const dx = 42 * d;
    if (closed) {
      g.save();
      g.translate(dx, -118);
      path('M-16 0Q0-21 16 0', null, ink, 7);
      g.restore();
    } else {
      oval(dx, -120, 19, 26, '#fff3d4');
      oval(dx, -116, 15, 21, '#422426');
      oval(dx - 5, -127, 6, 6, '#fff');
    }
  }
  g.translate(0, -57 + 1.7 * Math.sin(10 * time));
  g.scale(1.15, 1.15);
  path('M-46-9C-46-29-19-30 0-29C19-31 46-28 46-9Q46 8 15 26Q0 35-15 26Q-46 9-46-9Z',
    art.fade(-31, 24, '#92604f', '#573632', '#3f2928'), '#462420', 3.6);
  for (const d of [-1, 1]) oval(d * 22, 6, 10, 8, '#321e20');
  path('M-33-12Q-24-22-9-20', null, '#f2cfae', 6);
  if (puff >= 0 && puff < 0.52) {
    g.globalAlpha *= Math.min(1, (0.52 - puff) * 4);
    art.cloud(47 + (reduced ? 0 : puff * 160), 73, 0.45, '#fff9ee', '#dad7ef');
    art.sparkle(99, 14, 20);
  }
  g.restore();
  if (pose === 2) dreamBanana(art, x, y + 79 * scale, 1.62 * scale);
}

function simonPreview(art) {
  simonStage(art);
  simonDog(art, 500, 497, 2.21, 1, 0);
  for (let i = 0; i < 4; i++) art.oval(305 + i * 130, 940, 47, 47, poseColors[i]);
}

registerWild('simon', 'sequence', [1, 6, 14], (options) => new SimonSays(options), simonPreview);
