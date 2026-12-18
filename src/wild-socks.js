'use strict';

class SockStorm extends WildRound {
  socks = [];
  floor = [];
  caught = [];
  pile = [0];
  next = 0;
  count = 0;
  landed = 0;

  constructor(options) {
    super(options);
    this.pace = options.pace ?? 1;
    this.flight = this.wild ? 3.3 : 2.7;
    this.scale = this.wild ? 1.49 : 1;
  }

  get time() { return this.elapsed * this.pace; }

  get hint() {
    // Pendant le rappel, viser la chaussette la plus haute.
    const highest = this.socks.reduce((top, s) => !top || s.y < top.y ? s : top, null);
    return highest ?? { x: this.wild ? 735 : 433, y: 612 };
  }

  get washer() {
    if (!this.wild || this.reduced) return { x: 220, y: 765 };
    const hop = this.time / 1.7;
    const f = clamp((hop % 1 - 0.53) / 0.47, 0, 1);
    const dir = Math.floor(hop) % 2 ? -1 : 1;
    const jump = Math.max(0, 1 - this.finale * 2);
    return { x: 208 + (292 - dir * (0.5 - f) * 584) * jump, y: 765 - 378 * Math.sin(Math.PI * f) * jump };
  }

  launch() {
    const { x, y } = this.washer;
    const gold = ++this.count % 5 === 0;
    const peak = 177 + this.rng() * 182;
    const lane = [170, 430, 685][this.count % 3] + this.rng() * 131;
    const end = clamp(2 * lane - x, 107, 893);
    this.socks.push({ x, y, startX: x, startY: y, peak, lane, end, age: 0, gold,
      color: gold ? 4 : Math.floor(this.rng() * 4) });
    this.next += this.wild ? 0.97 : 0.96;
    audio.effect('rumble');
  }

  nearest(x, y, key) {
    let closest, radius = key ? 180 : this.wild ? 111 : 96;
    for (const s of this.socks) {
      const d = key ? Math.abs(x - s.x) : Math.hypot(x - s.x, y - s.y);
      if (d < radius) {
        closest = s;
        radius = d;
      }
    }
    return closest;
  }

  input(type, x, y, source) {
    if (this.ending || type === 'up') return;
    const key = source === 'key';
    this.paw = key ? x : undefined;
    if (type !== 'down') return;
    const closest = this.nearest(x, y, key);
    if (!closest) return;
    this.socks.splice(this.socks.indexOf(closest), 1);
    this.score += closest.gold ? 3 : 1;
    this.caught.push({ ...closest, age: 0 });
    audio.effect('pop');
    if (closest.gold) audio.effect('ding');
  }

  play(dt) {
    dt *= this.pace;
    // Laisser à chaque chaussette le temps d’atteindre son sommet avant le hoquet.
    if (this.time >= this.next && this.next + this.flight / 2 < this.duration * this.pace &&
        this.socks.length < (this.wild ? 5 : 3)) this.launch();
    this.moveSocks(dt);
  }

  moveSocks(dt) {
    for (const s of this.socks) {
      s.age += dt;
      const f = Math.min(1, s.age / this.flight);
      s.x = f < 0.5 ? s.startX + (s.lane - s.startX) * f * 2 : s.lane + (s.end - s.lane) * (2 * f - 1);
      s.y = s.peak + ((f < 0.5 ? s.startY : 896) - s.peak) * (2 * f - 1) ** 2;
      if (f === 1) {
        s.y = 906 + this.landed % 3 * 16;
        s.mirror = this.landed++ % 2;
        this.floor.push(s);
        if (this.floor.length > 9) this.floor.shift();
        audio.effect('flop');
      }
    }
    this.socks = this.socks.filter((s) => s.age < this.flight);
    for (const s of this.caught) s.age += dt;
    while (this.caught[0]?.age >= 0.36) this.pile.push(this.caught.shift().color);
  }

  finish(dt) {
    this.moveSocks(dt);
    if (!this.hic) {
      this.hic = true;
      audio.effect('hic');
    }
    if (!this.crowned && this.finale >= 1.08) {
      this.crowned = true;
      audio.effect('ding');
    }
    if (!this.buried && this.finale >= 2.02) {
      this.buried = true;
      audio.effect('pouf');
    }
  }

  draw(g) {
    const art = new DreamArt(g, this.reduced), t = this.finale;
    this.backdrop(g, laundryRoom);
    for (const s of this.floor) foldedSock(art, s.x, s.y, s.color, s.mirror, 0.78);
    const { x, y } = this.washer;
    const hic = this.reduced ? 0 : Math.sin(Math.PI * Math.min(1, t / 0.5));
    const shake = this.reduced || this.ending ? 0 : Math.sin(66 * this.time);
    washerArt(art, x, y - 93 * hic, shake, hic, this.reduced ? 0 : this.time);
    const head = this.wild ? 487 : 710;
    this.drawPile(art, head);
    if (!this.elapsed) {
      const { x, y } = this.hint;
      flyingSock(art, x, y, 1, 0, this.scale);
    }
    const target = !this.ending && this.paw !== undefined && this.nearest(this.paw, 0, true);
    if (target) art.oval(target.x, target.y, 115 * this.scale, 115 * this.scale, '#fff493a8');
    for (const s of this.socks) {
      const turn = this.reduced ? 0 : (s.age / this.flight - 0.5) * 3;
      flyingSock(art, s.x, s.y, s.color, turn, this.scale);
    }
    for (const s of this.caught) {
      const f = s.age / 0.36;
      art.burst(s.x, s.y, s.age);
      if (!this.reduced) flyingSock(art, s.x + (head - s.x) * f,
        s.y + (this.level - s.y) * f - 91 * Math.sin(f * Math.PI), s.color, f * 3, this.wild ? this.scale : 1 - 0.36 * f);
    }
    if (this.ending) return this.drawCrown(art, x, y, head);
    if (this.paw !== undefined) sockPaw(art, clamp(this.paw, 48, 952));
  }

  get spacing() { return Math.min(38 * this.scale, 390 / this.pile.length); }
  get level() { return 682 - this.spacing * this.pile.length; }

  drawPile(art, head) {
    const { g } = art, t = this.finale;
    const fall = clamp((t - 1.42) / 0.6, 0, 1);
    const x = head + (500 - head) * fall;
    const time = this.reduced ? 0 : this.time + t;
    art.oval(x, 917, 173, 28, '#27194e60');
    g.save();
    if (this.buried) {
      // Relever la queue au-dessus du bouton de réveil.
      g.translate(x + 113, 811);
      g.rotate(-0.74 + 0.18 * Math.sin(time * 5));
      g.scale(4.8, 4.8);
      g.translate(-38, 6);
      g.beginPath();
      g.rect(38, -40, 35, 55);
      g.clip();
    } else {
      g.translate(x + 19, 910);
      g.scale(2.74, 2.74);
    }
    drawCat(g, { skin: this.skin, dir: -1, pose: this.crowned ? 'surprise' : 'idle', t: time, look: 'front',
      tailOutline: this.buried && this.skin === 'plume' });
    g.restore();
    if (this.buried) {
      art.burst(x, 815, (t - 2.02) * 2);
      return;
    }
    g.save();
    g.translate(x, 685 + 198 * fall ** 2);
    if (!this.reduced) g.rotate(0.048 * Math.sin(time * 3.1) - 0.96 * fall);
    for (const [i, color] of this.pile.entries()) {
      foldedSock(art, Math.sin(i * 5) * 13, -(i + 0.5) * this.spacing, color, i, this.spacing / 38, this.scale);
    }
    g.restore();
  }

  drawCrown(art, x, y, head) {
    const t = this.finale, f = clamp((t - 0.23) / 0.85, 0, 1);
    if (!f) return;
    const fall = clamp((t - 1.42) / 0.6, 0, 1);
    const cx = head + (500 - head) * fall;
    if (fall) {
      // Même à zéro point, le dernier hoquet suffit à recouvrir le chat.
      for (let i = 0; i < 13; i++) {
        const row = Math.floor(i / 3), dx = (i % 3 - 1) * (54 - row * 9);
        const color = this.pile[i % this.pile.length];
        foldedSock(art, cx + dx * fall, 681 + (234 - row * 45) * fall,
          i < this.pile.length ? color : i % 4, i, fall * 1.45);
      }
    }
    const top = this.level - 72;
    const py = y + (top - y) * f - (this.reduced ? 0 : 282 * Math.sin(f * Math.PI));
    const px = x + (cx - x) * f;
    flyingSock(art, px, py + (673 - py) * fall, 4, this.reduced ? 0 : -5 * (1 - f) + 0.88 * fall, 1.12);
    if (this.crowned) art.burst(cx, top, t - 1.08);
  }
}

const laundryColors = [
  ['#ff7488', '#bc385f', '#fff1be'], ['#54e6cf', '#148b9c', '#fff5db'],
  ['#b2a1ff', '#7451c6', '#ffd6ea'], ['#71c7ff', '#3654b9', '#fbffd7'],
  ['#ffe664', '#ee8d17', '#fffbd0'],
];

function flyingSock(art, x, y, color, angle, scale) {
  const { g } = art, gold = color === 4;
  const [light, dark, trim] = laundryColors[color];
  const ink = gold ? '#aa4f28' : '#452950';
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(scale, scale);
  if (gold) {
    art.oval(0, 0, 98, 98, '#ffdb5444');
    art.oval(0, 0, 82, 82, '#ffdf7966');
    art.sparkle(-77, -42, 23);
    art.sparkle(71, 48, 19);
  }
  const sock = 'M-15-58H49V38Q49 77 9 77H-44C-89 76-89 16-48 13L-15 10Z';
  art.path(sock, art.fade(-40, 81, light, light, dark), '#fff4df', 12);
  art.path(sock, null, ink, 5);
  art.path('M-47 13Q-18 40-42 77C-89 76-89 16-47 13ZM49 36Q13 30 9 77Q49 77 49 36Z', trim, ink, 4);
  art.path('M-14-36H48M-14-20H48', null, trim, 8);
  art.path('M-12-75H45Q57-75 56-62V-50H-22V-65Q-22-75-12-75Z', trim, ink);
  art.path('M-10-66V-58M4-66V-58M18-66V-58M32-66V-58M46-66V-58', null, dark, 4);
  art.path('M-63 39Q-62 29-52 27M-6-6V6', null, '#ffffffb0', 6);
  if (gold) art.star(16, 13, 27);
  else art.path('M17 29C-13 9 8-7 17 6C27-7 46 8 17 29Z', trim);
  g.restore();
}

function foldedSock(art, x, y, color, i, height, width = 1) {
  const { g } = art, [light, dark, trim] = laundryColors[color];
  g.save();
  g.translate(x, y);
  g.scale(i % 2 ? -width : width, height);
  art.path('M-70 22C-111 21-111-21-76-24Q-17-35 42-22C91-29 108 19 63 23Q8 31-70 22Z',
    art.fade(-26, 26, light, light, dark), '#462d58', 5);
  art.path('M-64-21Q-79-1-60 19M-43-23Q-56 2-41 22', null, trim, 9);
  art.path('M29-13Q70-25 71 0Q72 16 42 13Q20 11 35 1L52 0', null, dark, 5);
  g.restore();
}

function sockPaw(art, x) {
  const { g } = art;
  g.save();
  g.translate(x, 947);
  art.oval(0, 0, 45, 45, '#473259');
  art.oval(0, 0, 39, 39, '#fff3d4');
  for (const side of [-1, 1]) {
    art.oval(side * 22, -9, 6, 9, '#e56978');
    art.oval(side * 8, -20, 6, 9, '#e56978');
  }
  art.path('M-20 12Q0-17 20 12Q26 28 0 22Q-27 28-20 12Z', '#e56978');
  g.restore();
}

function washerArt(art, x, y, shake, hic, time) {
  const g = art.g, ink = '#342751';
  art.oval(x, 910, 164, 24, '#30205866');
  g.save();
  g.translate(x + 5 * shake, y);
  g.rotate(0.023 * shake);
  g.scale(1 - hic * 0.12, 1 + hic * 0.19);
  art.path('M-119 120V144H-77V120M77 120V144H119V120', '#574175', ink, 8);
  art.path('M-144-154Q-144-184-112-184H112Q144-184 144-154V103Q144 134 114 134H-114Q-144 134-144 103Z',
    art.fade(-180, 130, '#fff7dd', '#c4f1ef', '#78a4d5'), ink, 8);
  art.path('M-141-122H141M-102-146H-51', null, '#526b9b', 8);
  art.path('M-127 85V-93Q-127-106-114-106H-72', null, '#ffffffaa', 9);
  for (const [dx, c] of [[7, '#63ded0'], [42, '#ff7384'], [100, '#fff1b1']]) {
    const size = dx === 100 ? 22 : 11;
    art.oval(dx, -152, size, size, ink);
    art.oval(dx, -152, size - 5, size - 5, c);
  }
  art.path('M100-152L108-161', null, ink, 5);
  art.oval(0, 0, 112, 112, '#526595');
  art.oval(0, -3, 105, 105, '#fff3d8');
  art.oval(0, 0, 91, 91, '#282954');
  g.rotate(time * 2.7);
  art.path('M-71 28Q-23 74 40 14Q67-8 39-41Q85-32 73 17C64 92-46 98-71 28Z', '#7264c0');
  art.path('M-60-29Q-35-82 24-63M-65-5V1', null, '#96ecf4', 12);
  for (const [dx, dy, r] of [[-25, 38, 19], [6, 52, 12], [34, 30, 8], [-12, 9, 7]]) {
    art.oval(dx, dy, r, r, '#bee8ff');
    art.oval(dx - 3, dy - 4, r / 3, r / 3, '#fff');
  }
  g.restore();
}

function laundryRoom(art) {
  const { g } = art;
  g.fillStyle = art.fade(-640, 800, '#19183f', '#383372', '#73579a', '#b27ab2');
  g.fillRect(-4000, -4000, 9000, 9000);
  for (let x = -1600; x <= 2600; x += 105) {
    g.fillStyle = '#e6b6ff0b';
    g.fillRect(x, -2000, 46, 2900);
    for (let y = -740; y < 800; y += 180) art.sparkle(x + 23, y, 10, '#ffc5ed35');
  }
  // Fenêtre cintrée, ciel mauve et doubles rideaux du salon.
  const window = 'M77 629V160C77-422 923-422 923 160V629Z';
  art.path(window, art.fade(-260, 610, '#252264', '#4048a1', '#877acc', '#e0a4c5'), '#272456', 45);
  art.path(window, null, '#a693ca', 17);
  for (let i = 0; i < 57; i++) {
    const x = 119 + i * 233 % 764, y = 60 + (i * 319 % 495) - 215 * Math.sin(x * Math.PI / 1000);
    if (i % 4) art.oval(x, y, 3, 3, '#fff5e0a1');
    else art.sparkle(x, y, 7 + i % 8);
  }
  art.path('M90 183H910M500-255V618', null, '#beb0eb70', 13);
  art.path('M50 620H950', null, '#53417e', 32);
  art.path('M50 613H950', null, '#bda2d6', 13);
  for (const side of [1, -1]) {
    g.save();
    if (side < 0) { g.translate(1000, 0); g.scale(-1, 1); }
    art.path('M-120-326H412Q362 147 50 346Q133 485 144 721Q-4 780-163 726Q-44 438-53 340Z',
      art.fade(-260, 713, '#4d3785', '#63459d', '#302e71'), '#302558', 9);
    art.path('M-71 729Q-36 464 1 338Q103 513 86 722M-9 304Q167 140 215-306M56 293Q270 109 327-260',
      null, '#957ccd64', 18);
    art.path('M-50 330L71 355M-46 312L65 338', null, '#ecb46c', 13);
    art.oval(68, 357, 16, 19, '#ffda89');
    art.path('M64 374Q29 427 45 457L89 448Q91 412 64 374Z', '#e6a275');
    art.path('M-538 818V650Q-561 542-480 555L-466 461Q-443 394-297 426Q-178 390-151 465L-135 550Q-57 519-68 646L-79 818Z',
      art.fade(418, 824, '#8861a3', '#553875', '#38285b'), '#372759', 10);
    art.path('M-475 562Q-417 597-438 670H-161Q-180 578-137 553M-421 689H-174', null, '#c186bd', 10);
    art.path('M-336 615L-287 483L-144 520L-184 657Z', '#bb70a5', '#583669', 7);
    art.sparkle(-241, 572, 42, '#f4b599');
    g.restore();
  }
  for (let i = -4; i <= 4; i++) {
    const x = 500 + i * 251, y = -436 + Math.abs(i % 3) * 80;
    g.fillStyle = '#ffdb9970';
    g.fillRect(x, -1900, 4, y + 1900);
    art.star(x, y, i % 2 ? 31 : 46);
  }
  g.fillStyle = art.fade(817, 1610, '#604084', '#48366f', '#231d4b');
  g.fillRect(-4000, 814, 9000, 3000);
  for (const y of [818, 882, 980, 1114, 1308, 1561]) {
    g.fillStyle = '#2c1f524f';
    g.fillRect(-4000, y, 9000, 7);
  }
  art.oval(500, 1018, 835, 218, '#332459');
  art.oval(500, 1008, 824, 210, '#9960a3');
  art.oval(500, 1008, 761, 187, '#e592af');
  art.oval(500, 1008, 742, 175, '#795197');
  for (let i = -6; i <= 6; i++) art.sparkle(500 + i * 91, 1131 - i * i * 1.52, 16, '#dfa0ca');
}

function socksPreview(art) {
  laundryRoom(art);
  washerArt(art, 355, 694, 0, 0, 0);
  flyingSock(art, 621, 458, 0, 0.46, 3.16);
  flyingSock(art, 270, 307, 1, -0.57, 1.64);
}

registerWild('socks', 'tap', [1, 13, 26], (options) => new SockStorm(options), socksPreview);
