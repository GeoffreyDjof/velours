'use strict';

class LaserParty extends WildRound {
  verbY = 220;
  beats = 0;
  judged = 0;
  hit = 0;
  meowed = -1;
  figure = -1;

  constructor(options) {
    super(options);
    this.beat = 60 / ((this.wild ? 108 : 96) * this.pace);
    this.pads = this.wild ? [252, 748] : [500];
  }

  play() {
    while (this.elapsed + 1e-8 >= (this.beats + 1) * this.beat) {
      this.beats++;
      audio.effect(this.beats % 2 ? 'hat' : 'beat');
    }
  }

  input(type, x, y, source) {
    if (type !== 'down' || this.ending) return;
    const period = this.beat * 2;
    // Le premier toucher de la demi-période avant ou après la pose décide de son sort.
    const n = Math.round(this.elapsed / period + 1e-8);
    if (n <= this.judged) return;
    this.judged = n;
    const delta = Math.abs(this.elapsed - n * period);
    const side = !this.wild || source === 'key' || (x < 500) === (n % 2 === 1);
    if (!side || delta >= 0.32 - 1e-8) {
      if (this.elapsed >= this.meowed + 1 - 1e-8) {
        this.meowed = this.elapsed;
        audio.effect('meow', this.skin);
      }
      return;
    }
    this.hit = n;
    this.tapped = this.elapsed;
    this.perfect = delta < 0.18 - 1e-8;
    this.score += this.perfect ? 2 : 1;
    if (this.perfect) this.figure = this.elapsed;
    audio.effect(this.perfect ? 'ding' : 'pop');
  }

  finish(dt) {
    if (this.finale <= dt) audio.effect('whoosh');
    if (this.finale >= 1.24 && this.finale - dt < 1.24) audio.effect('ding');
    if (this.finale >= 2.05 && this.finale - dt < 2.05) audio.effect('pouf');
  }

  draw(g, intro = false) {
    const art = new DreamArt(g, this.reduced);
    const time = this.reduced ? 0 : this.elapsed + this.finale;
    const sway = Math.sin(time / this.beat * Math.PI);
    this.backdrop(g, discoBackdrop);
    const clear = this.reduced ? Number(this.done) : clamp((this.finale - 2.05) / 0.4, 0, 1);
    const title = this.reduced ? Number(intro) : Math.max(0, 1 - this.elapsed / 0.45);
    discoRoom(art, time, Math.max(title, clear));
    if (this.ending) return this.slide(art, clear);
    art.oval(500, 568, 118, 20, '#271d505e');
    dreamDancer(art, 500 + 16 * sway, 440, 0.94, sway);
    for (const dir of [-1, 1]) {
      const leap = clamp((this.elapsed - this.figure) / 0.55, 0, 1);
      const turn = this.reduced || leap >= 1 || (this.hit % 2 ? 1 : -1) === dir ? 0 : Math.sin(leap * Math.PI);
      const x = 500 + dir * 314;
      art.oval(x, 615, 132, 22, '#26194659');
      g.save();
      g.translate(x, 609 - 22 * sway ** 2 - 88 * turn);
      g.scale(-2.2 * dir, 2.2);
      g.rotate(sway * 0.16 - turn * 0.54);
      drawCat(g, { skin: dir < 0 ? this.skin : this.other, t: time, look: 'front',
        pose: turn ? 'jump' : 'play', phase: leap });
      g.restore();
    }
    this.pads.forEach((x, i) => this.laser(art, x, i));
  }

  laser(art, center, i) {
    // Une pose par paire de temps. Chaque point revient sur sa propre patte.
    const count = this.pads.length, step = this.elapsed / (2 * this.beat);
    const phase = step < i + 1 ? (step / (i + 1) - 1) / 2 : (step - i - 1) / count;
    const wave = Math.sin(phase * Math.PI);
    const light = 1 - Math.abs(wave);
    const height = 1 - light ** 2;
    const x = center + (this.wild ? 174 : 240) * wave * (i ? -1 : 1);
    const y = 801 - (this.reduced ? 0 : height * 145);
    const { g } = art;
    art.oval(center, 785, 174, 158, '#32205ac9');
    art.oval(center, 781, 163, 147, '#aa578f');
    g.save();
    g.globalAlpha = light ** 3;
    art.oval(center, 781, 163, 147, '#ffbe58');
    g.restore();
    art.paw(center, 810, 1.2, light > 0.7);
    art.oval(x, 816, 44 + 44 * light, 16 + 13 * light, '#210f3ced');
    art.oval(x, y, 55, 55, '#ff244744');
    art.oval(x, y, 36, 36, '#fffcde');
    art.oval(x, y, 30, 30, '#ff1234');
    art.oval(x - 6, y - 7, 11, 11, '#fff0d9');
    if (this.hit && (this.hit - 1) % count === i) {
      const age = this.elapsed - this.tapped;
      if (this.perfect) art.burst(center, 780, age);
      else if (age < 0.45) art.sparkle(center + 99, 751, 25);
    }
  }

  slide(art, clear) {
    const { g } = art, t = this.finale;
    const slide = this.reduced ? 1 : clamp(t / 1.24, 0, 1);
    const x = slide < 0.7 ? 500 - 390 * Math.cos(Math.PI * slide / 0.7) :
      695 + 195 * Math.cos(Math.PI * (slide - 0.7) / 0.3);
    art.oval(x, 783 + 58 * clear, 130, 23, '#271d505e');
    dreamDancer(art, x, 653 + 58 * clear, 0.94, slide * 2 - 1);
    for (const dir of [-1, 1]) {
      const fall = this.reduced ? Number(t > 1.8) : clamp((t - 1.53) / 0.52, 0, 1);
      const mimic = this.reduced ? 0 : Math.sin(clamp((t - 0.5) / 1.18, 0, 1) * Math.PI);
      const cx = 500 + dir * (272 - 91 * mimic);
      art.oval(cx, 745, 139, 20, '#26194659');
      g.save();
      g.translate(cx, 737 - 25 * mimic - 16 * fall);
      g.scale(-1.92 * dir, 1.92);
      g.rotate(-0.4 * mimic - Math.sin(Math.PI * fall) * 0.86);
      drawCat(g, { skin: dir < 0 ? this.skin : this.other, pose: fall < 0.8 ? 'play' : 'roll', t });
      g.restore();
      art.burst(cx, 710, t - 2.05);
    }
  }
}

function discoBall(art, time) {
  const { g } = art;
  art.oval(0, 0, 83, 83, '#fee4b8');
  g.save();
  g.beginPath();
  g.arc(0, 0, 78, 0, Math.PI * 2);
  g.clip();
  g.rotate(0.18 * time);
  g.fillStyle = art.fade(-78, 78, '#aff5fc', '#9180d9', '#673c92');
  g.fillRect(-80, -80, 160, 160);
  const tiles = ['#d3edff', '#81ceee', '#ef92c9', '#a28eee', '#ffe6ad'];
  for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) {
    g.globalAlpha = 0.64 + 0.24 * Math.sin(time * 4 + i + j * 2);
    g.fillStyle = tiles[(i * 3 + j + 20) % tiles.length];
    g.fillRect(i * 20 + 1, j * 20 + 1, 17, 17);
  }
  g.restore();
  art.sparkle(-50, -42, 23 + 6 * Math.sin(5 * time), '#fff');
  art.sparkle(63, 34, 17 + 5 * Math.cos(5 * time));
}

function discoBackdrop(art) {
  const { left, right } = art.bounds();
  const { g } = art;
  g.fillStyle = art.fade(-590, 520, '#181837', '#402a6e', '#914680');
  g.fillRect(-4000, -4000, 9000, 9000);
  for (let i = -4; i <= 4; i++) {
    const x = 500 + i * 780;
    if (x + 393 < left || x - 393 > right) continue;
    g.save();
    g.translate(x, 0);
    art.path('M-390-136Q0 140 390-136', null, '#d89999', 5);
    for (let k = -5; k <= 5; k++) {
      const y = 3 - 3.2 * k ** 2;
      art.oval(k * 60, y, 20, 20, '#ffdda12e');
      art.oval(k * 60, y, 10, 10, k % 2 ? '#f6b6ce' : '#ffe59a');
    }
    if (i === 0) {
      art.path('M-258 476V346Q-284 233 0 249Q284 233 258 346V476Z', '#ae547e', '#502858', 10);
      art.path('M-220 399Q-153 419 0 399Q153 419 220 399M0 258V399', null, '#79365f', 8);
      for (const x of [-249, 249]) {
        art.oval(x, 411, 52, 85, '#693461');
        art.oval(x, 395, 45, 70, '#da7693');
      }
    } else {
      art.path('M-115 474V168Q-115 142-88 142H88Q115 142 115 168V474Z', '#47335c', '#281f49', 11);
      for (const [y, r] of [[219, 52], [370, 88]]) {
        art.oval(0, y, r, r, '#eb96b5');
        art.oval(0, y, r - 6, r - 6, '#2c2348');
        art.oval(0, y, r * 0.64, r * 0.64, '#695487');
        art.oval(0, y, r * 0.39, r * 0.39, '#352451');
        art.sparkle(0, y, r * 0.23);
      }
    }
    g.restore();
  }
  art.path('M500 210L-670 558H-144ZM500 210L1670 558H1144Z', '#ffdb8d26');
  art.path('M500 210L-54 600H335ZM500 210L1054 600H665Z', '#87fffe32');
  g.fillStyle = art.fade(474, 1640, '#51275b', '#523973', '#211b45');
  g.fillRect(-4000, 474, 9000, 4000);
}

function discoRoom(art, time, clear = 0) {
  const { g } = art, bounds = art.bounds();
  g.save();
  g.translate(500 + 337 * clear, 199);
  art.path('M0-1100V0', null, '#ffd392', 6);
  discoBall(art, time);
  g.restore();
  for (let i = 0; i < 80; i++) {
    const x = i * 631 % 2800 - 900, y = i * 117 % 990 - 569;
    if (x < bounds.left - 15 || x > bounds.right + 15 || y < bounds.top - 15) continue;
    art.sparkle(x, y, 9 + 3 * Math.sin(time * 4 + i), '#ffebb4b0');
  }
  discoFloor(art, time, bounds);
}

function discoFloor(art, time, { left, right, bottom }) {
  const { g } = art;
  const colors = ['#6fb9d8', '#fb87ab', '#947dda', '#ffc28d', '#87dcca'];
  g.save();
  for (let row = 0; row < 11; row++) {
    const y = 480 + row * (60 + 9 * row), w = 119 + row * 22, h = 69 + row * 18;
    if (y > bottom) break;
    const first = Math.max(-12, Math.floor((left - 500) / w));
    const end = Math.min(12, Math.ceil((right - 500) / w));
    for (let col = first; col < end; col++) {
      g.globalAlpha = 0.5 + 0.12 * Math.sin(3.2 * time + row + col);
      g.fillStyle = colors[(col + row * 2 + 15) % 5];
      g.beginPath();
      g.moveTo(504 + col * w, y);
      g.lineTo(496 + (col + 1) * w, y);
      g.lineTo(496 + (col + 1) * (w + 22), y + h - 7);
      g.lineTo(504 + col * (w + 22), y + h - 7);
      g.fill();
    }
  }
  g.restore();
}

function discoPreview(art) {
  const { g } = art;
  discoBackdrop(art);
  discoRoom(art, 0);
  g.save();
  g.translate(500, 380);
  g.scale(3.3, 3.3);
  discoBall(art, 0);
  g.restore();
  art.paw(500, 810, 1.35, true);
  art.oval(500, 810, 44, 44, '#ff1234');
  art.oval(493, 798, 17, 17, '#fff0d9');
}

registerWild('disco', 'rhythm', [1, 28, 36], (options) => new LaserParty(options), discoPreview);
