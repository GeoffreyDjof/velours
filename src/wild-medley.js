'use strict';

const flashTime = 7, curtainTime = 1.2;
const medleyGoals = { stack: 2, rocket: 5, socks: 5, balloon: 6, disco: 6, simon: 2 };

function medleyGoal(id) {
  return medleyGoals[id] ?? 1;
}

class DreamMedley extends WildRound {
  index = 0;
  curtain = 0;
  snores = 0;
  results = [];

  constructor(options) {
    super(options);
    const ids = WILD_IDS.filter((id) => id !== 'medley' && wildDreams[id]);
    this.list = Array.from({ length: this.wild ? 6 : 5 }, (_, i) => ids[i % ids.length]);
    this.duration = this.list.length * flashTime + (this.list.length - 1) * curtainTime;
    this.prepare();
    this.start();
  }

  get hint() { return this.part.hint; }
  get cursorRange() { return this.part.cursorRange; }

  // Garder le décor sortant jusqu’à la fermeture et annoncer dès maintenant le geste suivant.
  prepare() {
    this.outgoing = this.part;
    this.dream = wildDreams[this.list[this.index]];
    this.gesture = this.dream.gesture;
    const { rng, skin, other, wild, reduced, pace } = this;
    this.part = this.dream.create({ rng, skin, other, wild, reduced, pace });
    this.touched = false;
  }

  start() {
    this.outgoing = null;
    this.left = flashTime;
    this.part.duration = Infinity;
    if (this.pending) {
      this.input(...this.pending);
      this.pending = null;
    }
  }

  input(type, x, y, source) {
    if (this.ending) return;
    if (this.outgoing) {
      if (type === 'up') {
        if (this.gesture === 'drag' && this.pending) this.pending[0] = 'move';
        else this.pending = null;
      } else if (type === 'move' && this.gesture === 'drag') this.pending = [type, x, y, source];
      else if (type === 'down' || (this.pending && type === 'move')) this.pending = ['down', x, y, source];
      return;
    }
    if (wildTouch(type, this.gesture)) this.touched = true;
    this.part.input(type, x, y, source);
  }

  play(dt) {
    // Répartir un pas à cheval sur le rideau sans écourter l'éclair suivant.
    if (this.curtain) {
      const covered = Math.min(this.curtain, dt);
      this.curtain -= covered;
      dt -= covered;
      if (this.outgoing && this.curtain <= curtainTime / 2 + 1e-8) this.start();
      if (this.curtain < 1e-8) this.curtain = 0;
      if (dt < 1e-8) return;
    }
    const step = Math.min(this.left, dt);
    this.part.tick(step);
    this.left -= step;
    if (this.left > 1e-8) return;
    const won = this.part.score >= medleyGoal(this.dream.id);
    this.results.push(won);
    if (won) {
      this.score++;
      this.pace = Math.min(1.4, Math.round((this.pace + 0.1) * 10) / 10);
      audio.effect('ding');
    }
    if (this.index === this.list.length - 1) return;
    this.index++;
    this.curtain = curtainTime - (dt - step);
    this.prepare();
    audio.effect('whoosh');
  }

  finish() {
    if (this.finale >= this.snores * 0.64) {
      audio.effect('snore', this.snores % 2 ? this.other : this.skin);
      this.snores++;
    }
  }

  draw(g) {
    const art = new DreamArt(g, this.reduced);
    if (this.ending) {
      medleyNight(art, this);
      if (!this.done) this.boxes(art);
      return;
    }
    if (this.curtain) return this.clouds(art);
    this.part.draw(g);
    if (!this.touched && this.part.elapsed >= 4 - 1e-8) {
      g.save();
      g.globalAlpha = 0.48;
      wildHand(art, this.gesture, this.part.elapsed, this.reduced, this.hint);
      g.restore();
    }
  }

  boxes(art) {
    const { g } = art;
    for (let i = 0; i < this.list.length; i++) {
      const x = 500 + (i - (this.list.length - 1) / 2) * 124;
      const won = this.results[i];
      g.beginPath();
      g.roundRect(x - 51, 175, 102, 102, 26);
      g.fillStyle = won ? '#774268' : '#443568';
      g.strokeStyle = won ? '#ffdc7a' : '#dfc9ed';
      g.lineWidth = 7;
      g.fill();
      g.stroke();
      if (won) art.star(x, 226, 42);
      else if (won === false) art.oval(x, 226, 12, 12, '#c19ac7');
    }
  }

  clouds(art) {
    const { g } = art, age = curtainTime - this.curtain;
    const { left, right, top, bottom } = art.bounds();
    const f = Math.min(1, Math.min(age, this.curtain) / 0.42);
    const cover = f * f * (3 - 2 * f);
    if (cover < 1) (this.outgoing ?? this.part).draw(g);
    g.save();
    g.globalAlpha = cover;
    g.fillStyle = art.fade(-500, 1400, '#4b457a', '#b08ccd', '#ffd6bd');
    g.fillRect(left - 1, top - 1, right - left + 2, bottom - top + 2);
    const gap = this.reduced ? 0 : (1 - cover) * (bottom - top) / 2;
    for (let i = -4; i <= 4; i++) {
      const x = 500 + i * 570;
      if (x + 550 < left || x - 700 > right) continue;
      art.cloud(x, 58 - gap, 2.45, '#ffe7de', '#f9c4c6');
      art.cloud(x - 250, 85 - gap, 1.95, '#fff3de', '#ffcfd4');
      art.cloud(x + 75, 1100 + gap, 2.63, '#ffe2d4', '#edacc0');
      art.cloud(x - 250, 1200 + gap, 2.52, '#fff6dc', '#f9d1c6');
      art.sparkle(x + 219, 524, 21);
      art.sparkle(x - 241, 694, 14);
    }
    this.boxes(art);
    wildText(g, t(this.dream.verb), 447, 127);
    wildHand(art, this.gesture, age, this.reduced, this.hint);
    g.restore();
  }
}

function medleyNight(art, { skin, other, list, reduced, finale }) {
  const { g } = art, time = reduced ? 0 : finale;
  g.fillStyle = art.fade(-380, 1280, '#151839', '#53488a', '#bd86b2', '#ffd9be');
  g.fillRect(-4000, -4000, 9000, 9000);
  for (let i = 0; i < 114; i++) {
    art.sparkle(i * 347 % 2600 - 800, i * 173 % 1670 - 650, 6 + i % 11, '#fff0bd9e');
  }
  for (let i = 0; i < 36; i++) {
    const x = (i * 573) % 2440 - 720, y = (i * 199 + time * 129) % 1740 - 672;
    g.save();
    g.translate(x + 19 * Math.sin(time + i), y);
    g.rotate(Math.sin(i * 3 + time) * 0.48);
    medleyToy(art, list[i % list.length]);
    g.restore();
  }
  for (let i = -3; i <= 3; i++) {
    art.cloud(i * 671 + 180, 953, 2.55, '#f4c9d8', '#dda9cf');
    art.cloud(i * 671 + 500, 1019, 2.49, '#fff2db', '#f2c8ce');
    art.cloud(i * 671 + 150, 1284, 3.04, '#ffe7d7', '#f5c5d5');
  }
  for (const dir of [-1, 1]) {
    const puff = (time + (dir < 0 ? 0 : 0.64)) % 1.28 / 1.28;
    g.save();
    g.translate(500 + dir * 146, 745);
    g.scale(-2.54 * dir, 2.54);
    drawCat(g, { skin: dir < 0 ? skin : other, pose: 'sleep', t: time });
    g.restore();
    g.save();
    g.globalAlpha = 1 - puff;
    g.translate(500 + dir * (284 + puff * 34), 631 - puff * 108);
    g.scale(1 + puff, 1 + puff);
    art.path('M-16-16H16L-16 16H16', null, '#fff8d5', 9);
    g.restore();
  }
}

// Des miniatures autonomes pour ne jamais charger le décor d’un autre rêve.
function medleyToy(art, id) {
  const ink = '#57345b';
  if (id === 'stack') {
    art.path('M-47-10Q-62-38-31-24Q0-32 31-24Q62-38 47-10V10Q62 38 31 24Q0 32-31 24Q-62 38-47 10Z',
      '#f482a2', ink, 4);
    art.sparkle(0, 0, 12);
  } else if (id === 'rocket') {
    art.path('M-47 0Q-16-35 22-10L45-21V21L22 10Q-16 35-47 0Z', '#a8ebee', ink, 4);
    art.oval(-23, -3, 5, 5, ink);
  } else if (id === 'socks') {
    art.path('M-11-40H28V17Q27 39 5 39H-30Q-61 16-29 5L-11 4Z', '#7fe0bf', ink, 4);
    art.path('M-10-28H26M-10-13H26', null, '#fff7b2', 7);
  } else if (id === 'balloon') {
    art.oval(0, 0, 38, 38, '#b7ebff99');
    art.path('M-27-6Q-25-24-9-26M22 17L15 23', null, '#fffefa', 7);
  } else if (id === 'disco') {
    art.oval(0, 0, 39, 39, '#a8c1f3');
    art.path('M-34-12H34M-34 12H34M-14-35V35M14-35V35', null, '#845aa9', 5);
    art.sparkle(-21, -22, 18);
  } else if (id === 'simon') dreamBanana(art, 0, 0, 0.46);
  else art.star(0, 0, 35);
}

function medleyPreview(art) {
  const { g } = art;
  g.save();
  g.translate(500, 500);
  g.scale(1.43, 1.43);
  g.translate(-500, -530);
  medleyNight(art, { skin: 'miso', other: 'plume', list: WILD_IDS.filter((id) => id !== 'medley' && wildDreams[id]), finale: 0 });
  g.restore();
}

registerWild('medley', 'mix', [1, 3, 5], (options) => new DreamMedley(options), medleyPreview);
