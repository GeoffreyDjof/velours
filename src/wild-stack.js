'use strict';

class CushionTower extends WildRound {
  camera = 0;
  lean = 0;
  impact = -1;
  collapsing = false;

  constructor(options) {
    super(options);
    this.width = this.wild ? 318 : 250;
    this.kinds = this.wild ? ['cheese', 'sock', 'dog'] : ['pink', 'box', 'croissant', 'bowl', 'yarn'];
    this.pile = [{ kind: 'pink', x: 500, y: 930, height: 97, width: this.width }];
    this.next(true);
  }

  get top() { return this.pile.at(-1); }
  get level() { return this.top.y - this.top.height; }

  next(first = false) {
    const kind = this.kinds.shift();
    this.kinds.push(kind);
    const height = { pink: 97, box: 137, croissant: 106, bowl: 173, yarn: 163, cheese: 155, sock: 160, dog: 164 }[kind];
    this.item = { kind, height, width: this.width, x: 500, y: 310 };
    this.phase = first ? 0 : (this.rng() < 0.5 ? -1 : 1) * (1.1 + this.rng() * 0.7);
    this.swing(0);
  }

  swing(dt) {
    this.phase += dt * (this.wild ? 2.65 : 1.88);
    this.item.x = 500 + (350 - (this.width - 250) / 2) * Math.sin(this.phase);
  }

  input(type) {
    if (type !== 'down' || this.ending || this.item.drop !== undefined) return;
    this.item.drop = 0;
    audio.effect('whoosh');
  }

  play(dt) {
    dt *= this.pace;
    const item = this.item;
    this.camera += (Math.max(0, 617 - this.level) - this.camera) * (1 - Math.exp(-10 * dt));
    if (item.drop === undefined) return this.swing(dt);
    if (item.slip) {
      item.slip += dt;
      item.x += Math.sign(item.x - this.top.x) * dt * 290;
      item.y += dt * 2350 * item.slip;
      if (item.slip >= 0.55) this.next();
      return;
    }
    item.drop += dt;
    item.y = 310 + 1650 * item.drop ** 2;
    if (item.y < this.level + this.camera) return;
    item.y = this.level + this.camera;
    const dx = item.x - this.top.x;
    if (Math.abs(dx) > this.top.width * 0.6) {
      item.slip = 0.001;
      audio.effect('pouf');
      return;
    }
    item.y = this.level;
    this.pile.push(item);
    this.score++;
    this.lean = clamp(this.lean + dx / 3000, -0.07, 0.07);
    this.impact = this.elapsed;
    this.perfect = Math.abs(dx) < 24;
    audio.effect(this.perfect ? 'ding' : 'land');
    this.next();
  }

  finish() {
    this.collapsing = this.finale >= 1.4;
    if (this.finale >= 2.12 && !this.landed) {
      this.landed = true;
      audio.effect('pouf');
    }
  }

  draw(g) {
    const art = new DreamArt(g, this.reduced);
    cushionSky(art, this.camera);
    if (this.reduced && this.ending) return this.drawLanding(art);
    const t = this.finale;
    const zoom = Math.min(1, 600 / (930 - this.level));
    const reveal = Math.min(1, t * 3, Math.max(0, (2.12 - t) / 0.52));
    const scale = 1 - (1 - zoom) * reveal;
    g.save();
    g.translate(500, 930 + this.camera * Math.max(0, 1 - t * 3));
    g.scale(scale, scale);
    g.translate(-500, -930);
    art.cloud(500, 1018, 2.25, '#fff3de', '#f4c3ce');
    const view = g.getTransform();
    const bottom = (g.canvas.height - view.f) / view.d;
    const age = this.elapsed - this.impact;
    const tilt = this.ending ? 0 : this.lean * (0.65 + 0.35 * Math.cos(age * 5));
    for (const [i, block] of this.pile.entries()) {
      if (block.y - block.height > bottom + 25) continue;
      g.save();
      const fall = i ? Math.max(0, t - 1.4 - i / this.pile.length * 0.15) : 0;
      g.translate(block.x + (i % 2 ? 1 : -1) * 950 * fall, block.y + fall ** 2 * (2000 - block.y));
      g.rotate((i % 2 ? 1 : -1) * fall * 3 + tilt * Math.min(1, i / 3));
      if (block === this.top && !this.ending) {
        const bounce = Math.exp(-9 * age) * Math.sin(24 * age) * 0.24;
        g.scale(1 + bounce, 1 - bounce);
      }
      towerBlock(art, block, this.elapsed);
      g.restore();
    }
    if (!this.ending && this.perfect) art.burst(this.top.x, this.level, age);
    this.drawClimber(art);
    g.restore();
    if (!this.ending) this.drawItem(art);
    else if (this.landed) art.burst(500, 817, t - 2.12, true);
  }

  drawLanding(art) {
    const { g } = art, base = this.pile[0];
    const fade = Math.min(1, this.finale / 1.4);
    const land = clamp((this.finale - 1.4) / 0.72, 0, 1);
    g.save();
    if (fade < 1) {
      g.globalAlpha = 1 - fade;
      for (const block of this.pile) {
        if (block === base) continue;
        g.save();
        g.translate(block.x, block.y + this.camera + 80 * fade);
        towerBlock(art, block, this.elapsed);
        g.restore();
      }
    }
    g.globalAlpha = this.camera ? land : 1;
    art.cloud(500, 1018, 2.25, '#fff3de', '#f4c3ce');
    g.translate(base.x, base.y);
    towerBlock(art, base, this.elapsed);
    g.globalAlpha = land;
    g.translate(0, -base.height - 42 * (1 - land));
    g.scale(1.95, 1.95);
    drawCat(g, { skin: this.skin, pose: 'watch', look: 'front', t: this.elapsed });
    g.restore();
  }

  drawItem(art) {
    const { g } = art, item = this.item;
    g.save();
    g.translate(item.x, item.y);
    if (item.drop === undefined) {
      for (let y = 33; y < this.level + this.camera - item.y - 20; y += 33) art.oval(0, y, 4, 6, '#fffaf3ba');
      g.rotate(Math.sin(this.phase) * 0.09);
    } else if (item.slip) g.rotate(Math.sign(item.x - this.top.x) * item.slip * 4);
    towerBlock(art, item, this.elapsed);
    if (item.slip) art.burst(0, -40, item.slip);
    g.restore();
  }

  drawClimber(art) {
    const { g } = art, t = this.finale;
    const climb = Math.min(1, t / 0.99) * this.pile.length;
    const step = Math.floor(climb);
    const last = this.pile[step - 1], next = this.pile[step] ?? this.top;
    const x = last?.x ?? 203, y = last ? last.y - last.height : 927;
    const f = climb - step, drop = clamp((t - 1.4) / 0.72, 0, 1);
    const jump = Math.sin(f * Math.PI);
    const pose = this.landed ? 'surprise' : this.collapsing || jump ? 'jump' : 'watch';
    g.save();
    g.translate(x + (next.x - x) * f + (500 - x) * drop,
      y + (next.y - next.height - y) * f - 62 * jump + (833 - y) * drop ** 2 - 85 * Math.sin(drop * Math.PI));
    g.scale(1.95, 1.95);
    drawCat(g, { skin: this.skin, pose, t: this.elapsed + t, phase: f || drop, look: t >= 1 ? 'front' : undefined });
    if (t >= 1 && t < 1.4) {
      art.sparkle(63, -87, 11);
      art.sparkle(-52, -94, 8);
    }
    g.restore();
  }
}

function cushionSky(art, camera) {
  const { g } = art;
  g.fillStyle = art.fade(-500, 1500, '#24224f', '#59539d', '#a881c1', '#ffbcad', '#f9d1c1');
  g.fillRect(-4000, -4000, 9000, 9000);
  for (let i = 0; i < 160; i++) {
    const x = i * 433 % 3200 - 1100, y = (i * 197 + camera * 0.09) % 3100 - 1050;
    if (i % 4) art.oval(x, y, 3, 3, '#fff4db93');
    else art.sparkle(x, y, 7 + i % 11, '#fff6cba8');
  }
  for (let i = -3; i <= 3; i++) {
    const x = 500 + 890 * i;
    art.cloud(x - 476, 553 + i % 2 * 120, 1.63, '#ffe4df51');
    art.cloud(x + 411, 733 + i % 2 * 72, 1.18, '#ffe4df77');
    art.cloud(x - 210, 1209, 2.9, '#ffe6d4', '#f7c5c6');
    art.cloud(x + 210, 1350, 3.2, '#fff4e2', '#f9d9d4');
    for (const dx of [-373, 324]) {
      const y = dx < 0 ? 54 : -177;
      g.fillStyle = '#ffdb9970';
      g.fillRect(x + dx, -1800, 4, y + 1800);
      art.star(x + dx, y, 34);
    }
  }
}

function towerBlock(art, { kind, width, height }, time) {
  const { g } = art, ink = '#673950';
  const path = art.path.bind(art), oval = art.oval.bind(art);
  g.save();
  g.scale(width / 250, height / 120);
  if (kind === 'pink') {
    path('M-117-88Q-140-132-81-109Q-5-128 84-109Q143-137 117-88Q131-64 118-29Q143 18 82-3Q0 10-83-3Q-142 18-118-30Q-132-64-117-88Z',
      art.fade(-120, 0, '#ffbfc3', '#fb839e', '#d5527a'), ink, 6);
    path('M-117-44Q-61-21 0-33Q61-21 117-44M-91-87L-106-99M91-87L106-99', null, '#b94f73', 4);
    path('M-68-87Q-41-100-8-92', null, '#ffe3cf', 8);
    for (const x of [-55, 55]) oval(x, -56, 7, 5, '#b2476b');
    art.sparkle(0, -58, 18, '#ffda89');
  } else if (kind === 'box') {
    path('M-114-112L116-117L111-4L-109-1Z', art.fade(-120, 0, '#ffcd82', '#d0874c'), '#693b33', 5);
    path('M-18-110H18V-58L5-65L-7-58L-18-64Z', '#fff0bd');
    path('M-119-114L1-109L120-117M-114-81L-108-13H107', null, '#9b563a', 5);
    path('M60-35V-67M48-53L60-67L72-53M42-26H80', null, '#784435', 6);
  } else if (kind === 'croissant') {
    path('M-122-14Q-122-90-61-91Q-55-121 0-116Q55-121 61-91Q122-90 122-14Q120 9 102-8L66-32Q34-25 0-43Q-31-25-66-32L-102-8Q-120 9-122-14Z',
      art.fade(-113, 0, '#ffdf82', '#df7531', '#ffcb68'), '#86402f', 6);
    path('M-65-87Q-60-53-37-35M65-87Q60-53 37-35M-93-72L-77-28M93-72L77-28', null, '#a45127', 6);
    path('M-39-85Q-11-106 26-89M-83-66L-79-59M83-66L79-59', null, '#fff196', 9);
  } else if (kind === 'bowl') {
    path('M-78-109C-142-78-128-21-66-3H66C128-21 142-78 78-109Z', '#d2f8ff', ink, 5);
    path('M-106-76Q-60-66 0-78T106-76Q121-29 63-8H-63Q-121-29-106-76Z', '#5bcaca');
    path('M-80-109H80', null, ink, 17);
    path('M-80-109H80', null, '#ddf7ff', 9);
    path('M-40-45L-73-64L-66-46L-73-29Z', '#ffc444', '#a64036', 3);
    oval(0, -45, 50, 23, '#fe6939');
    oval(23, -49, 8, 6, ink);
    for (let i = 0; i < 3; i++) oval(61 + 8 * Math.cos(time * 4 + i), -50 - (time * 26 + 15 * i) % 44, 5, 4, '#fff');
    path('M-92-54Q-89-37-73-29', null, '#ffffffae', 7);
  } else if (kind === 'yarn') {
    oval(-9, -60, 101, 61, ink);
    oval(-9, -60, 96, 57, '#71d9bf');
    path('M-77-101Q23-82 68-29M-94-87Q-12-71 48-18M-103-72Q-18-48 28-8M-70-16Q-72-38-25-92M-48-9Q-53-35-9-83M-12-116Q29-110 83-58M22-112Q53-104 79-80M49-20Q75-6 114-12', null, '#337b81', 6);
    path('M-83-79L-47-67M-23-110Q4-104 38-79', null, '#bdffde', 5);
  } else if (kind === 'cheese') {
    path('M-119-67L70-116Q121-106 119-68V-3H-119Z', '#ffb635', ink);
    path('M-119-67L70-116Q121-106 119-68Z', '#ffed81', ink);
    for (const [x, y, r] of [[-71,-38,17],[-12,-22,9],[39,-48,11],[87,-30,17],[53,-91,9]]) oval(x, y, r, r, '#e1882f');
  } else if (kind === 'sock') {
    path('M11-110H114V-40Q115-1 75-2H-83Q-129-4-118-44Q-109-72-68-59L11-65Z', '#70cbc6', ink);
    path('M4-115H121V-90H4ZM-83-58Q-54-36-80-2Q-134-3-116-47ZM113-45Q61-45 67-3Q120 0 113-45Z', '#ffecb6', ink);
    path('M17-76H110', null, '#fff1b7', 8);
  } else {
    path('M-109-21Q-142-99-68-95Q0-143 68-95Q142-99 109-21Q95-5 75-18Q0 13-75-18Q-95-5-109-21Z', '#eea458', ink);
    path('M-80-89Q-58-55-85-16Q-133-2-118-63ZM80-89Q58-55 85-16Q133-2 118-63Z', '#ae5a35', ink);
    oval(0, -30, 65, 29, '#ffe9be');
    path('M-59-62Q-44-45-29-62M29-62Q44-45 59-62', null, ink);
    path('M-29-37Q-38-57 0-55Q38-57 29-37Q0-5-29-37', '#503039', ink);
    oval(-11, -46, 8, 4, '#efb894');
  }
  g.restore();
}

function stackPreview(art) {
  cushionSky(art, 0);
  const g = art.g;
  for (const [kind, x, y, height] of [['pink', 490, 935, 200], ['box', 549, 735, 265], ['croissant', 462, 472, 205]]) {
    g.save();
    g.translate(x, y);
    g.rotate((x - 500) / 520);
    towerBlock(art, { kind, width: 525, height }, 0);
    g.restore();
  }
}

registerWild('stack', 'tap', [1, 6, 11], (options) => new CushionTower(options), stackPreview);
