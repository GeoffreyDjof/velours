'use strict';

class CardboardRocket extends WildRound {
  verbY = 340;
  x = 263;
  y = 510;
  ceiling = 233;
  roof = 755;
  velocity = 0;
  held = false;
  nextWhoosh = 0;
  nextPuff = 0;
  squash = 0;
  spin = 0;
  targets = [];
  bursts = [];
  nextFish = 0;
  nextBird = 2.45;
  shoal = 0;

  input(type) {
    if (this.ending || type === 'move') return;
    if (type === 'down' && !this.held && this.elapsed >= this.nextWhoosh - 1e-8) {
      audio.effect('whoosh');
      this.nextWhoosh = this.elapsed + 1;
    }
    this.held = type === 'down';
  }

  fly(dt) {
    const speed = this.held ? -385 : 265;
    this.velocity += (speed - this.velocity) * (1 - Math.exp(-6 * dt));
    this.y += dt * this.velocity;
    this.squash = Math.max(0, this.squash - dt * 0.6);
    if (this.y < this.ceiling || this.y > this.roof) {
      this.y = clamp(this.y, this.ceiling, this.roof);
      this.squash = Math.max(this.squash, Math.min(0.13, Math.abs(this.velocity) / 2200));
      if (this.y === this.ceiling && this.elapsed >= this.nextPuff - 1e-8) {
        audio.effect('pouf');
        this.nextPuff = this.elapsed + 0.5;
      }
      this.velocity *= -0.64;
    }
    this.spin = Math.max(0, this.spin - dt);
  }

  spawn() {
    if (this.elapsed * this.pace >= this.nextFish) {
      if (this.shoal % 4 === 0) this.lane = 310 + this.rng() * 350;
      this.shoal++;
      const kind = this.wild && this.shoal % 5 === 0 ? 'star' : 'fish';
      const y = this.lane + Math.sin(this.shoal * 1.34) * 62;
      this.targets.push({ kind, x: 940, y });
      this.nextFish += 0.73;
    }
    if (this.elapsed * this.pace >= this.nextBird) {
      this.targets.push({ kind: 'pigeon', x: 923, y: 260 + this.rng() * 442 });
      this.nextBird += 3.8 + this.rng() * 1.7;
    }
  }

  contact(target) {
    const bird = target.kind === 'pigeon';
    this.bursts.push({ x: target.x, y: target.y, age: 0, bird });
    if (bird) {
      audio.effect('boing');
      this.spin = 0.68;
      target.flee = true;
    } else {
      this.score += target.kind === 'star' ? 3 : 1;
      audio.effect('pop');
      target.taken = true;
    }
  }

  play(dt) {
    dt *= this.pace;
    this.fly(dt);
    this.spawn();
    for (const effect of this.bursts) effect.age += dt;
    this.bursts = this.bursts.filter((b) => b.age < burstDuration);
    for (const target of this.targets) {
      if (target.flee) {
        target.x += dt * 470;
        target.y -= dt * 145;
        continue;
      }
      target.x -= dt * (target.kind === 'pigeon' ? 356 : 305);
      if (target.kind === 'star') target.y += dt * 12;
      const dx = target.x - this.x, dy = target.y - this.y;
      const hit = target.kind === 'fish' ? Math.hypot(dx, dy) < 88 : Math.hypot(dx / 1.25, dy) < 112;
      if (hit) this.contact(target);
    }
    this.targets = this.targets.filter((p) => !p.taken && p.x >= 76 && p.x <= 940);
  }

  finish(dt) {
    this.held = false;
    this.squash = 0;
    this.spin = 0;
    this.velocity = 0;
    this.x += (500 - this.x) * (1 - Math.exp(-4 * dt));
    this.y += (667 - this.y) * (1 - Math.exp(-4 * dt));
    if (this.finale >= 1.72 && !this.hic) {
      this.hic = true;
      audio.effect('hic');
    }
  }

  draw(g) {
    const art = new DreamArt(g, this.reduced);
    rocketSky(art, this.reduced ? 0 : this.elapsed, this.wild, this.ceiling);
    if (!this.ending) {
      for (const p of this.targets) {
        g.save();
        g.globalAlpha = Math.min(1, (p.x - 76) / 55, (940 - p.x) / 55);
        if (p.kind === 'pigeon') drawShades(art, p, this.elapsed);
        else if (p.kind === 'star') {
          g.save();
          g.translate(p.x, p.y);
          art.path('M-16-29L156-57L15 25Z', '#ffdd6977');
          art.path('M0-12L145-41L8 16Z', '#fff6b8');
          art.star(0, 0, 47);
          g.restore();
        } else sardine(art, p.x, p.y);
        g.restore();
      }
      for (const b of this.bursts) art.burst(b.x, b.y, b.age, b.bird);
    } else {
      const t = this.finale;
      art.cloud(500 + 760 * Math.max(0, 1 - t * 1.55) ** 2, 920, 1.52, '#fff6de', '#f8cadd');
    }
    const hic = this.hic ? Math.max(0, 1 - (this.finale - 1.72) / 0.42) : 0;
    g.save();
    g.translate(this.x, this.y - 42 * Math.sin(hic * Math.PI));
    g.rotate(this.velocity / 2200 + (this.reduced ? 0 : this.spin / 0.68 * Math.PI * 2));
    g.scale(1 + this.squash * 0.6, 1 - this.squash);
    cardboard(art, this.reduced ? 0 : this.elapsed, this.wild, this.held, this.ending);
    if (hic) art.path('M95-95L115-119M106-75L140-81M71-119L78-139', null, '#fff8c4', 9);
    g.restore();
  }
}

function rocketSky(art, time, night, ceiling) {
  const { g } = art;
  const width = g.canvas.width / g.getTransform().a;
  g.fillStyle = night ? art.fade(-410, 940, '#101632', '#353373', '#735894', '#ed95a0') :
    art.fade(-500, 930, '#305d99', '#68b8d5', '#ffdcc0', '#f99b84');
  g.fillRect(-4000, -4000, 9000, 9000);
  if (night) {
    for (let i = 0; i < 215; i++) {
      const x = (i * 533 + 3500 - time * 8) % 3100 - 1050, y = i * 271 % 1850 - 980;
      if (i % 5) art.oval(x, y, 3, 3, '#ffe7b9b3');
      else art.sparkle(x, y, 7 + i % 12);
    }
  }
  for (let i = -3; i <= 4; i++) {
    const x = 800 * i - time * 21;
    art.cloud(x + 190, 130 + i % 3 * 98, 1.7, night ? '#c2b9ec24' : '#fff9e058');
    art.cloud(x + 465, 683 - i % 2 * 122, 1.25, night ? '#eccbee30' : '#fff6e679');
    art.cloud(x + 600, -228, 1.35, night ? '#ba9ae836' : '#fff6e65c');
  }
  if (ceiling !== undefined) {
    // La limite porte sur le centre du carton. Le bas des nuages effleure les oreilles.
    const count = Math.ceil(width / 510);
    for (let i = -count; i <= count; i++) {
      art.cloud(500 + i * 255, ceiling - 130 - 7 * (i % 2), 0.97,
        night ? '#827dc2' : '#fff3da', night ? '#b9afe5' : '#f8cadd');
    }
  }
  // Espacer les silhouettes d'au moins une largeur d'écran et deux demi-bases.
  const spacing = Math.max(2600, width + 300);
  for (let x = 730 - time * 46; x < 500 + width / 2 + 147; x += spacing) {
    g.save();
    g.translate(x, 896);
    art.path('M-147 0Q-93-75-73-138H-81V-156H-67L-47-234H-56V-248H-43Q-16-360-12-473H-19V-488H-6L-3-530H3L6-488H19V-473H12Q16-360 43-248H56V-234H47L67-156H81V-138H73Q93-75 147 0H93C67-145-67-145-93 0Z', night ? '#282449' : '#544467');
    g.restore();
  }
  for (let layer = 0; layer < 2; layer++) {
    const stride = layer ? 245 : 190;
    const shift = time * (layer ? 146 : 82) % (stride * 4);
    for (let i = -10; i < 21; i++) {
      const x = i * stride - shift, y = (layer ? 929 : 823) + Math.abs(i % 4) * 21;
      const roof = night ? (layer ? '#191930' : '#35325a') : (layer ? '#373352' : '#695675');
      g.save();
      g.translate(x, y);
      g.scale(stride / 200, 1);
      art.path('M-10 62L18 0H54V-37H48V-49H85V-37H79V0H179L210 62V2500H-10Z', roof);
      art.path('M-10 65H210M26 3H44M95 3H166', null, night ? '#8a6c9244' : '#d58a9166', 7);
      for (let j = 0; j < 3; j++) {
        g.fillStyle = night ? '#282138' : '#483b5d';
        g.fillRect(22 + j * 59, 108, 27, 46);
        g.fillRect(22 + j * 59, 202, 27, 46);
      }
      g.restore();
    }
  }
}

function sardine(art, x, y) {
  const { g } = art;
  g.save();
  g.translate(x, y);
  art.oval(0, 0, 57, 55, '#fff7b846');
  art.star(0, 0, 47);
  art.path('M-49 1Q-24-31 16-9L39-22L36 0L39 21L16 10Q-25 32-49 1Z', '#fff9dd', '#654054', 5);
  art.path('M-37-4Q-20-24 13-7L19-2Q-8-7-37 1Z', '#5bc1c7');
  art.path('M-9-13Q0 0-9 13', null, '#654054', 4);
  art.oval(-26, 0, 5, 5, '#503653');
  g.restore();
}

function drawShades(art, { x, y, flee }, time) {
  const g = art.g, ink = '#382e52';
  g.save();
  g.translate(x, y);
  if (flee) g.scale(-1, 1);
  art.path('M-48-23Q-42-66-7-49Q6-41 4-24L46-3L72-21L63 9Q30 54-22 39Q-57 30-48-23Z', '#9c98c5', ink);
  art.path('M-38-4Q-15 13 3-9', null, '#48a4a8', 12);
  art.path('M-45-21L-69-9L-43-5Z', '#ffac3a', ink, 4);
  art.path('M-58-38L1-31M-55-37Q-61-8-33-19L-29-34Q-27-6-4-16L1-31Z', '#24233e', '#24233e', 6);
  art.path('M-16-25L-12-28M-48-29L-44-31', null, '#fef6e3', 4);
  g.rotate(-0.25 + 0.56 * Math.sin(time * 10));
  art.path('M0 5Q15-36 66-45L56-27L65-28Q58-9 37 0L48 0Q25 37 0 5Z', '#bab8d8', ink);
  art.path('M19-20L34-2M32-27L45-13', null, '#747099', 6);
  g.restore();
  if (flee) {
    g.save();
    g.translate(x, y);
    art.path('M-46-76L-37-61M-24-80L-27-65M-60-59L-48-55', null, '#ee6856', 7);
    g.restore();
  }
}

function cardboard(art, time, wild, held, landed) {
  const { g } = art, ink = '#6f3827';
  const path = art.path.bind(art);
  if (!landed) {
    g.save();
    g.translate(-93, 26);
    g.scale((held ? 1.2 : 0.69) + 0.07 * Math.sin(time * 12), 1);
    path('M7-20Q-22-43-68-26L-47-15L-117 4L-52 15L-71 29Q-22 40 7 19Z', '#ff8045', '#c34540', 4);
    path('M3-10L-41-17L-31-7L-84 3L-30 9L-45 18L4 13Z', '#fff9a3');
    g.restore();
  }
  path('M-93 16L-133-33L-74-22H69L114 3L80 50Z', '#b86b3d', ink);
  if (wild) {
    g.save();
    g.translate(-51, -66);
    drawPortrait(g, 'plume', time);
    g.restore();
  }
  g.save();
  g.translate(wild ? 31 : 9, -66);
  g.scale(1.24, 1.24);
  drawPortrait(g, 'miso', time);
  g.restore();
  path('M-96-21L81-13L69 74L-85 67Z', art.fade(-15, 75, '#ffdc94', '#e38a4a'), ink, 6);
  path('M80-12L129 26L70 74Z', '#f2834b', ink, 6);
  path('M-64-17L-38-17L-41 33L-52 25L-62 32Z', '#fff3bf');
  path('M-101-28L85-20L81-3L-99-9Z', '#f6bc71', ink, 5);
  path('M-84 26L-137 89L-54 70L-41 45Z', '#d68549', ink);
  path('M-111 73L-74 36M98 8L90 41', null, '#ffcf7e', 5);
  art.star(22, 32, 29);
  for (const x of [-24, 50]) {
    art.oval(x, -13, 16, 11, ink);
    art.oval(x, -15, 13, 9, '#fff2cd');
  }
}

function rocketPreview(art) {
  rocketSky(art, 0, false);
  const g = art.g;
  g.save();
  g.translate(485, 519);
  g.rotate(-0.19);
  g.scale(2.42, 2.42);
  cardboard(art, 0, false, false, false);
  g.restore();
}

registerWild('rocket', 'hold', [1, 12, 22], (options) => new CardboardRocket(options), rocketPreview);
