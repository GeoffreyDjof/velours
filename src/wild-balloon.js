'use strict';

const kiteMargin = 210, bubbleMargin = 85;

// Prolonger seulement les portions sans contact dans les marges de l’écran.
// Les trajectoires dans la zone de jeu restent identiques après une rotation.
function flightPosition(value, extra, radius, inset = 0) {
  const offset = value - clamp(value, inset, 1000 - inset);
  const f = Math.min(1, Math.abs(offset) / (radius + inset));
  return value + Math.sign(offset) * extra * f * f * (3 - 2 * f);
}

class BalloonCat extends WildRound {
  cursorRange = [142, 858];
  x = 500;
  y = 650;
  target = 500;
  scroll = 0;
  spin = 0;
  bubbles = [];
  kites = [];
  fish = [];
  nextBubble = 0;
  nextKite = 1.65;
  lane = 500;

  constructor(options) {
    super(options);
    this.pace = options.pace ?? 1;
    if (this.wild) {
      this.verbY = 114;
      this.y = 510;
      this.miso = { x: 500, y: 240 };
    }
  }

  input(type, x) {
    if (!this.ending && type !== 'up') this.target = clamp(x, ...this.cursorRange);
  }

  fly(dt) {
    this.spin = Math.max(0, this.spin - dt);
    const dx = this.spin > 0.44 ? this.bounce * 475 * dt : (this.target - this.x) * (1 - Math.exp(-9 * dt));
    this.x = clamp(this.x + clamp(dx, -760 * dt, 760 * dt), ...this.cursorRange);
    if (this.miso) this.miso.x += (this.x - this.miso.x) * (1 - Math.exp(-3.2 * dt));
  }

  spawn() {
    const time = this.elapsed * this.pace;
    const y = this.wild ? 1000 + bubbleMargin : -bubbleMargin;
    const travel = Math.abs(y - this.y) / 328;
    if (time >= this.nextBubble && this.nextBubble + travel < this.duration * this.pace) {
      // Alterner les côtés, avec assez de temps pour traverser même après un rebond.
      const left = this.lane === 500 ? this.rng() < 0.5 : this.lane > 500;
      this.lane = 500 + (left ? -1 : 1) * (135 + this.rng() * 178);
      this.bubbles.push({ x: this.lane, y });
      this.nextBubble += 0.96;
    }
    if (time >= this.nextKite) {
      const dir = this.rng() < 0.5 ? 1 : -1;
      this.kites.push({ x: dir > 0 ? -kiteMargin : 1000 + kiteMargin, y: 494 + 296 * this.rng(), vx: 357 * dir });
      this.nextKite += 3.4 + this.rng() * 1.2;
    }
  }

  play(dt) {
    dt *= this.pace;
    this.scroll += (this.wild ? -1 : 1) * 328 * dt;
    this.fly(dt);
    this.spawn();
    this.moveObjects(dt);
  }

  moveObjects(dt) {
    // Au dégonflage, accélérer vers les bords sans nouveau contact ni point.
    const dy = (this.wild ? -1 : 1) * (328 + this.finale * (1000 + 2 * bubbleMargin)) * dt;
    const exit = this.finale * (1000 + 2 * kiteMargin);
    for (const fish of this.fish) fish.age += dt;
    this.fish = this.fish.filter((f) => f.age < burstDuration);
    this.bubbles = this.bubbles.filter((b) => {
      b.y += dy;
      if (this.wild ? b.y < -bubbleMargin : b.y > 1000 + bubbleMargin) return false;
      const touches = (cat) => Math.hypot(cat.x - b.x, cat.y - b.y) < 111;
      if (this.ending || (!touches(this) && !(this.miso && touches(this.miso)))) return true;
      this.score++;
      this.fish.push({ ...b, age: 0 });
      audio.effect('pop');
      return false;
    });
    for (const k of this.kites) {
      k.x += (k.vx + Math.sign(k.vx) * exit) * dt;
      if (k.hit) {
        k.age += dt;
        k.y -= 248 * dt;
      } else if (!this.ending && Math.hypot(this.x - k.x, this.y - k.y) < 134) {
        k.hit = true;
        k.age = 0;
        this.bounce = this.x < 260 ? 1 : this.x > 740 ? -1 : Math.sign(k.vx);
        this.spin = 0.68;
        audio.effect('boing');
      }
    }
    this.kites = this.kites.filter((k) => k.vx > 0 ? k.x < 1000 + kiteMargin : k.x > -kiteMargin);
  }

  finish(dt) {
    this.moveObjects(dt);
    if (!this.deflating) {
      this.deflating = true;
      this.startX = this.x;
      this.startY = this.y;
      if (this.miso) this.miso.startX = this.miso.x;
      this.spin = 0;
      audio.effect('pfffrrt');
    }
    const f = Math.min(1, this.finale / 1.5);
    const zig = this.reduced ? 0 : Math.sin(f * Math.PI);
    const wave = zig * Math.sin(5 * Math.PI * f), drift = (1 - f) ** 3;
    const endX = this.miso ? 415 : 500;
    this.x = endX + (this.startX - endX) * drift + (this.miso ? 180 : 247) * wave;
    this.y = this.startY + (857 - this.startY) * f - zig * ((this.miso ? 163 : 305) + 106 * Math.sin(4 * Math.PI * f));
    if (this.miso) {
      this.miso.x = 587 + (this.miso.startX - 587) * drift + 155 * wave;
      this.miso.y = 240 + 617 * f * f - 120 * zig;
    }
    if (!this.landed && f === 1) {
      this.landed = true;
      audio.effect('pouf');
    }
  }

  draw(g) {
    const view = g.getTransform();
    const extraX = view.e / view.a, extraY = view.f / view.d;
    const art = new DreamArt(g, this.reduced);
    const time = this.reduced ? 0 : this.elapsed * this.pace + this.finale;
    balloonSky(art, this.reduced ? 0 : this.scroll, this.wild);
    for (const k of this.kites) paperKite(art, { ...k, x: flightPosition(k.x, extraX, 185) }, time);
    for (const b of this.bubbles) fishBubble(art, b.x, flightPosition(b.y, extraY, 65, 120), time);
    if (this.ending) this.drawLanding(art, time);
    else {
      if (this.miso) this.drawMiso(art, time, 0, 0);
      const turn = this.reduced ? 0 : this.spin / 0.68 * Math.PI * 2;
      inflatedCat(art, this.x, this.y, 'plume', time, turn, 1);
    }
    this.drawFish(art);
    if (this.wild && this.elapsed && !this.ending) art.path('M210 65H790', null, '#302558cb', 40);
  }

  drawMiso(art, time, f, turn) {
    const m = this.miso, { g } = art;
    if (f < 0.25) {
      g.save();
      g.globalAlpha = 1 - 4 * f;
      g.beginPath();
      g.moveTo(m.x, m.y + 71);
      g.bezierCurveTo(m.x + 38, m.y + 171, this.x - 55, this.y - 143, this.x, this.y - 77);
      g.strokeStyle = '#784361';
      g.lineWidth = 6;
      g.stroke();
      g.strokeStyle = '#ffe494';
      g.lineWidth = 3;
      g.stroke();
      g.restore();
    }
    inflatedCat(art, m.x, m.y - 35 * f, 'miso', time, turn, 0.81 - 0.47 * f);
  }

  drawFish(art) {
    const { g } = art;
    for (const f of this.fish) {
      art.burst(f.x, f.y, f.age);
      if (f.age > 0.6) continue;
      const u = f.age / 0.6;
      g.save();
      g.globalAlpha = Math.min(1, (1 - u) * 4);
      const leap = this.reduced ? 0 : Math.sin(Math.PI * u);
      g.translate(f.x + (f.x < 500 ? 1 : -1) * 112 * leap, f.y - 177 * leap);
      if (!this.reduced) g.rotate(u * 2 * Math.PI);
      goldfish(art);
      g.restore();
    }
  }

  drawLanding(art, time) {
    const { g } = art, t = this.finale;
    const f = Math.min(1, t / 1.5);
    const flat = clamp((t - 2) / 0.45, 0, 1);
    g.save();
    g.globalAlpha = Math.min(1, t * 1.5);
    art.cloud(500, 989, 1.87, '#fff8e4', '#e6bfdd');
    g.restore();
    if (!this.landed) {
      const turn = this.reduced ? 0 : 1.13 * Math.sin(5 * f * Math.PI);
      if (this.miso) this.drawMiso(art, time, f, -turn);
      if (!this.reduced) {
        for (let i = 1; i <= 5; i++) {
          const u = (t * 3 + i / 5) % 1;
          art.oval(this.x - Math.sin(turn) * (90 + u * 81), this.y + Math.cos(turn) * (90 + u * 81),
            21 * (1 - u), 17 * (1 - u), '#fff4dbab');
        }
      }
      inflatedCat(art, this.x, this.y - 35 * f, 'plume', time, turn, 1 - 0.58 * f);
    } else {
      const spring = this.reduced ? 0 : 0.16 * Math.sin(Math.PI * flat);
      art.burst(this.x, 831, t - 1.5, !this.reduced);
      if (this.miso) {
        g.save();
        g.translate(this.miso.x, 851);
        g.scale(2.07, 2.07);
        drawCat(g, { skin: 'miso', pose: 'surprise', look: 'front', t: time });
        g.restore();
      }
      const size = this.miso ? 2.2 : 2.66;
      g.save();
      g.translate(this.x + 7, 851);
      g.scale(3.2 + (size - 3.2) * flat - spring, 1 + (size - 1) * flat + spring);
      drawCat(g, { skin: 'plume', dir: this.miso ? -1 : 1, pose: 'surprise', look: 'front', t: time });
      g.restore();
    }
  }
}

function inflatedCat(art, x, y, skin, time, turn, scale) {
  const { g } = art, tabby = skin === 'miso';
  const ink = tabby ? '#74361c' : '#242035';
  const fur = tabby ? ['#ffcc7a', '#f59336', '#c55726'] : ['#827790', '#494459', '#2e293b'];
  g.save();
  g.translate(x, y);
  if (turn) g.rotate(turn);
  g.scale(scale, scale);
  const ball = 'M-104 4C-107-139 108-138 104 4C112 156-112 156-104 4Z';
  art.path(ball, art.fade(-104, 115, ...fur), ink, 6);
  g.save();
  g.beginPath();
  g.ellipse(0, -65, 103, 105, 0, 0, 2 * Math.PI);
  g.clip();
  g.translate(-16, 95);
  g.scale(2.31, 2.31);
  drawCat(g, { skin, pose: 'idle', t: time, look: 'front' });
  g.restore();
  art.path('M-97-23Q-86-52-65-57L-57-17Q-1 22 58-19L70-54Q90-44 97-23L87 41H-87Z', fur[1]);
  art.path('M-74 49Q-65 3-17 1Q0-8 22 3Q75 16 73 59C70 122-81 123-74 49Z',
    art.fade(22, 107, '#fff8df', '#f3c1a8'));
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    g.translate(0, Math.sin(time * 4) * 4);
    art.path('M76 5Q112-8 118 15Q124 39 85 34Q70 31 76 5Z', '#fff5db', ink, 5);
    art.path('M113 20L103 19M111 28L101 26', null, '#dc9f8c', 3);
    art.path('M32 89Q56 72 69 91Q78 111 53 119Q28 125 32 89Z', '#fff5db', ink, 5);
    art.oval(49, 101, 9, 7, '#ec8e8d');
    for (let i = 0; i < 3; i++) art.oval(42 + i * 8, 92 - i % 2 * 4, 3, 3, '#ec8e8d');
    g.restore();
  }
  art.path('M-93-21Q-91-46-72-60M-93-5V1', null, '#fff5da92', 9);
  art.path('M-38 20Q-11 38 29 24', null, '#df677c', 11);
  art.star(0, 34, 17);
  art.oval(-29, 58, 18, 8, '#fffdeca6');
  g.restore();
}

function goldfish(art) {
  const ink = '#833646';
  art.path('M21 0Q35-22 49-19Q52-7 45 0Q53 12 49 18Q34 22 21 0Z', '#ff9774', ink, 4);
  art.path('M-40-3Q-24-36 13-16L31 0Q12 26-18 20Q-42 17-40-3Z',
    art.fade(-23, 16, '#ffcb44', '#ff8431', '#ed5461'), ink, 4);
  art.path('M-7-17Q5-3-7 16', null, '#fff0bd', 7);
  art.oval(-24, -4, 6, 7, ink);
  art.oval(-26, -6, 2, 2, '#fff');
  art.path('M-36 6Q-29 12-24 6', null, ink, 3);
}

function fishBubble(art, x, y, time) {
  const { g } = art;
  g.save();
  g.translate(x, y);
  art.oval(0, 0, 65, 65, '#555988');
  art.oval(0, 0, 61, 61, art.fade(-63, 63, '#fff8ef', '#80f0fc', '#8e9ae9', '#fac7fa'));
  art.oval(0, 0, 55, 55, '#cdfbffa1');
  art.path('M-46-18Q-40-39-18-45M-5-49L2-49M29 40L38 32', null, '#fff', 9);
  g.rotate(0.13 * Math.sin(time * 4));
  goldfish(art);
  g.restore();
}

function paperKite(art, { x, y, vx, hit, age }, time) {
  const { g } = art;
  g.save();
  g.translate(x, y);
  if (vx < 0) g.scale(-1, 1);
  g.rotate(0.66 + 0.17 * Math.sin(time * 5));
  art.path('M0 64C24 109-62 122-15 184', null, '#6d365a', 5);
  art.path('M-21 94L15 119V90L-21 122ZM-41 139L-5 161V133L-41 166Z', '#ffcc60', '#8a3452', 4);
  art.path('M0-76L69-23L0 77L-69-23Z', '#ed4271', '#71255c', 7);
  art.path('M-64-23L0-71V-23H64L0 71V-23Z', '#ffd288');
  art.path('M-65-23H65M0-72V72', null, '#852a54', 4);
  if (hit) art.burst(0, 0, age);
  g.restore();
}

function balloonSky(art, scroll, wild) {
  const { g } = art;
  g.save();
  if (wild) {
    g.translate(0, 1000);
    g.scale(1, -1);
  }
  const altitude = Math.abs(scroll);
  g.fillStyle = art.fade(-725, 1380, '#353486', '#737dc8', '#70bcdb', '#f7bcc7', '#ffdbac');
  g.fillRect(-4000, -4000, 9000, 9000);
  for (let i = 0; i < 114; i++) {
    const x = i * 713 % 3200 - 1100, y = (i * 331 + altitude * 0.18) % 3100 - 1050;
    if (i % 4) art.oval(x, y, 3, 3, '#fff5db80');
    else art.sparkle(x, y, 6 + i % 12, '#fff9dae6');
  }
  for (let i = 0; i < 32; i++) {
    const x = i * 929 % 3600 - 1300;
    const y = (i * 449 + altitude * 0.34) % 3200 - 1050;
    art.cloud(x, y, 0.87 + i % 4 * 0.37, '#ffedf54a', '#fdf6e633');
  }
  if (altitude < 4400) balloonRoofs(art, altitude * 0.38);
  for (let i = 0; i < 13; i++) {
    const x = i * 811 % 3000 - 1000;
    const y = (i * 631 + altitude * 0.74) % 3500 - 1220;
    art.cloud(x, y, 0.89 + i % 3 * 0.42, '#fff6e9bf', '#ffc8d39e');
  }
  g.restore();
}

function balloonRoofs(art, offset) {
  const { g } = art;
  g.save();
  g.translate(0, offset);
  art.path('M69 952Q167 813 186 543H180V525H192L197 478L204 525H216V543H210Q227 810 331 952H277C258 829 141 829 123 952Z',
    '#514978');
  art.path('M145 731H251M112 839H284', null, '#514978', 15);
  for (let i = -7; i <= 10; i++) {
    g.save();
    g.translate(i * 248, 872 + 32 * (i % 3));
    art.path('M-3 72L18 0H224L252 72V2010H-3Z', '#a47fa2');
    art.path('M-12 73L17 0H47V-53H42V-64H82V-53H77V0H226L258 73Z', '#564877');
    art.path('M-5 75H250M23 1H44M83 1H220', null, '#ecc2b9', 7);
    art.path('M102 57V10L135-12L166 10V57Z', '#ecb6af', '#504574', 6);
    g.fillStyle = '#584778';
    g.fillRect(118, 15, 32, 41);
    for (let j = 0; j < 3; j++) {
      g.fillStyle = '#735785';
      g.fillRect(26 + j * 77, 132, 43, 74);
      g.fillRect(26 + j * 77, 287, 43, 74);
      g.fillStyle = '#fabc9c';
      g.fillRect(26 + j * 77, 132, 18, 74);
    }
    g.restore();
  }
  g.restore();
}

function balloonPreview(art) {
  balloonSky(art, 0, false);
  inflatedCat(art, 475, 552, 'plume', 0, 0.13, 2.76);
  art.g.save();
  art.g.translate(783, 178);
  art.g.scale(2.1, 2.1);
  fishBubble(art, 0, 0, 0);
  art.g.restore();
}

registerWild('balloon', 'drag', [1, 9, 24], (options) => new BalloonCat(options), balloonPreview);
