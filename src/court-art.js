'use strict';

const courtArt = (() => {
  const ink = '#673727';
  const rim = '#885039';
  const tau = 2 * Math.PI;
  const { sin, cos } = Math;
  let g;

  function shape(p, fill, line, width = 3) {
    if (fill) {
      g.fillStyle = fill;
      g.fill(p);
    }
    if (line) {
      g.strokeStyle = line;
      g.lineWidth = width;
      g.stroke(p);
    }
  }

  function path(d, ...colors) {
    shape(new Path2D(d), ...colors);
  }

  function oval(x, y, rx, ry, ...colors) {
    const p = new Path2D();
    p.ellipse(x, y, rx, ry, 0, 0, tau);
    shape(p, ...colors);
  }

  function box(x, y, w, h, radius, ...colors) {
    const p = new Path2D();
    p.roundRect(x, y, w, h, radius);
    shape(p, ...colors);
  }

  function shade(top, bottom, ...stops) {
    const fill = g.createLinearGradient(0, top, 0, bottom);
    stops.forEach((color, i) => fill.addColorStop(i / (stops.length - 1), color));
    return fill;
  }

  function ball(x, y, radius, turn = 0, squash = 1) {
    g.save();
    g.translate(x, y);
    g.scale(radius / 30, radius * squash / 30);
    oval(0, 0, 30, 30, shade(-30, 27, '#ff926b', '#f34a43', '#c62234'), '#832933', 3.4);
    g.save();
    g.rotate(turn);
    path('M-29 -6 Q-9 10 5 9 Q17 7 28 -9 M-20 21 Q-10 14 5 9 Q3 -12 12 -27',
      null, '#b02a35', 2);
    path('M-28 -4 Q-9 12 4 11 Q18 9 28 -6', null, '#ffc58f', 1.5);
    g.restore();
    oval(-9, -15, 8, 4.5, '#ffead0');
    oval(-18, -9, 2.4, 2.4, '#fff8d7');
    g.restore();
  }

  function nose(x, y, scale) {
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    path('M-46 -9 C-46 -29 -19 -30 0 -29 C19 -31 46 -28 46 -9 Q46 8 15 26 Q0 35 -15 26 Q-46 9 -46 -9Z',
      shade(-31, 24, '#92604f', '#573632', '#3f2928'), '#462420', 3.6);
    for (const dir of [-1, 1]) {
      g.save();
      g.scale(dir, 1);
      path('M12 14 Q9 1 21 -4 Q34 -8 35 1 Q29 0 28 5 Q26 14 12 14', '#321e20');
      path('M14 15 Q24 17 30 7', null, '#955f53', 2.2);
      g.restore();
    }
    path('M-33 -12 Q-24 -22 -9 -20', null, '#f2cfae', 6);
    oval(1, -19, 3, 2.8, '#fff4d8');
    g.restore();
  }

  function mist(game, day) {
    const back = game.courtReturn;
    const f = back?.mist ? unit((game.time - back.start) / 1.5) : 1;
    g.save();
    g.translate(1040, 404);
    g.globalAlpha = (day ? 1 : 0.54) * Math.min(1, f * 1.4);
    const size = 0.35 + 0.65 * (1 - (1 - f) ** 2);
    g.scale(size, size);
    const cloud = g.createRadialGradient(0, -3, 5, 0, 0, 56);
    cloud.addColorStop(0, '#fffefa');
    cloud.addColorStop(0.61, '#f4fcfff2');
    cloud.addColorStop(0.82, '#f5ffffa2');
    cloud.addColorStop(1, '#f6ffff00');
    path('M-48 -5 Q-55 -24 -37 -27 Q-37 -42 -20 -37 Q-8 -50 9 -40 Q21 -45 24 -34 Q41 -41 44 -24 Q59 -14 46 3 Q53 17 34 19 Q35 38 21 33 Q15 48 -3 39 Q-26 46 -27 29 Q-44 32 -41 14 Q-56 12 -48 -5Z',
      cloud, '#f7ffff9c', 2);
    g.globalAlpha *= unit((f - 0.14) * 2);
    path('M-39 -10 C-38 -28 -15 -25 0 -24 C17 -26 39 -27 39 -10 Q40 1 27 9 L9 23 Q0 30 -9 23 L-27 9 Q-40 1 -39 -10Z',
      shade(-24, 25, '#6a5852', '#3e302c'), '#fffef3', 2.5);
    for (const x of [-11, 11]) oval(x, 8, 5, 4, '#211818', '#91756a', 1.1);
    path('M0 7 V24', null, '#291b19', 3);
    path('M-26 -13 Q-20 -18 -10 -17', null, '#fffefa', 5);
    oval(0, -17, 3, 2, '#fffefa');
    g.globalAlpha *= unit((f - 0.53) * 3);
    for (const [x, y, r] of [[-21, 29, 4], [16, 35, 3]]) {
      oval(x, y * f, r, r * 1.5, '#8fb6bc', '#fcffff', 2);
      oval(x - 1, y * f - 2, 1.3, 1.8, '#fff');
    }
    g.restore();
  }

  function print(p, age, border) {
    g.save();
    g.globalAlpha = 1 - (age / 20) ** 2;
    g.translate(p.x, p.y);
    g.scale(1.13, 1.08);
    g.rotate(p.angle + Math.PI / 2);
    const paw = new Path2D('M-10 6 Q-5 -3 0 -3 Q5 -3 10 6 Q14 16 4 13 Q0 11 -4 13 Q-14 16 -10 6Z');
    for (const x of [-12, -4.4, 4.4, 12]) {
      const y = Math.abs(x) > 10 ? -4 : -11;
      paw.moveTo(x + 3.5, y);
      paw.ellipse(x, y, 3.5, 5, 0, 0, tau);
    }
    // Tracer le liseré derrière les doigts pour conserver tout le coussinet sombre.
    shape(paw, null, '#fffde4', border);
    shape(paw, '#0b2132');
    oval(-4, 5, 2.4, 1.2, '#c6efe7');
    g.restore();
  }

  function salonBall(game) {
    if (!ballDay(game) || game.courtVisit) return null;
    const roll = ballRoll(game);
    if (roll < 1) {
      const f = (1 - roll) ** 2;
      return { x: 480 - 518 * f, y: 757 - 202 * f, lift: 0 };
    }
    if (game.courtRun?.entry === 'ball') {
      const lead = Math.min(48, (game.time - game.chaseStart) * 90);
      const f = game.cat.steps[0] === game.courtRun ? unit((550 - game.cat.x) / 460) : 0;
      return { x: (480 - lead) * (1 - f) - 25 * f, y: 757 - 104 * f, lift: 0 };
    }
    const hop = unit((game.time % 3.5 - 2.98) / 0.52);
    const lift = 18 * 4 * hop * (1 - hop);
    return { x: 480, y: 757 - lift, lift };
  }

  function salon(game) {
    g = ctx;
    g.save();
    g.lineCap = g.lineJoin = 'round';
    if (game.prints.length) {
      const border = Math.max(7, 4 * H / g.canvas.clientHeight);
      for (const p of game.prints) print(p, game.time - p.at, border);
    }
    if (game.state.court.visits && !game.courtVisit?.first) mist(game, daytime(game.hour));
    const toy = salonBall(game);
    if (toy) {
      const { x, y, lift } = toy;
      oval(x, y + lift + 26, 34 - lift * 0.4, 8, '#54231666');
      ball(x, y, 29, (x - 480) / 29 + 0.55);
      if (x === 480) particle(x + 24, y - 25, 6 + 3 * sin(game.time * 4), '#fff9cb');
    }
    g.restore();
  }

  // Les pavés s'élargissent vers le premier plan. La patine ne dépend pas du tirage du jeu.
  function paving(w, h) {
    box(0, 256, w, h, 0, '#ae846a');
    const stone = ['#e9bd8f', '#edc9a0', '#e4b692', '#dcae89', '#f0d2a4', '#dcb092'];
    let y = 266;
    for (let row = 0; y < h; row++) {
      const height = 29 + row * 7;
      const width = 64 + row * 10;
      let x = -width * (row % 2 ? 0.6 : 0.18);
      for (let col = 0; x < w; col++) {
        const seed = col * 37 + row * 253;
        const span = width * (1 + sin(seed) * 0.18);
        const r = height * 0.22;
        box(x, y, span - 2, height - 2, r, '#bc8b6a');
        box(x, y, span - 2, height - 6, r, '#ffe2b7');
        box(x + 2, y + 3, span - 5, height - 9, r, stone[(seed + col * row) % 6]);
        for (let i = 0; i < 6; i++) {
          const px = x + span * (0.5 + 0.38 * sin(seed + 47 * i));
          const py = y + height * (0.44 + 0.24 * cos(seed + i));
          oval(px, py, i + 0.6, 0.8 + i * 0.24, i % 2 ? '#fff2ce55' : '#96645c29');
        }
        x += span;
      }
      y += height;
    }
    box(0, 266, w, h, 0, shade(274, h, '#84525275', '#fff2ae25', '#a3543321'));
    path('M0 292 H425 L85 935 H0Z M650 288 H1100 L750 748 H411Z', '#fff3ba45');
    for (let i = 0; i < 90; i++) {
      const x = w * (0.5 + 0.53 * cos(i * 19));
      const y = h - (0.5 + sin(i) * 0.48) * 194;
      if (x < w * 0.23 || x > w * 0.87) oval(x, y, 5 + i % 20, 3 + i % 11, '#744c5421');
    }
  }

  function walls(w) {
    box(0, 0, w, 300, 0, shade(0, 260, '#ffdea2', '#ebaf7c', '#ce835d'));
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < w / 103 + 1; j++) {
        const x = 103 * j - (i % 2 ? 35 : 62);
        box(x, i * 45, 99, 42, 4, '#fff3c42e', '#935a352e', 1.5);
        box(x + 6, i * 45 + 4, 69, 3, 1, '#fff2cc5e');
      }
    }
    box(0, 260, w, 48, 0, '#aa7963', rim);
    box(0, 254, w, 10, 0, '#eab888', rim, 2);
    box(0, 305, w, 11, 0, '#79483c3b');
  }

  function door(x, w, y) {
    g.save();
    g.translate(x, y);
    g.scale(w / 260, 1);
    box(-18, -320, 296, 319, 5, '#d39b69', rim, 4);
    box(-9, -318, 278, 315, 4, '#81503d', ink);
    box(0, -315, 260, 308, 4, '#b76742', ink, 4);
    const glass = shade(-293, -32, '#80bcb8', '#d9e8cb', '#ffe4a3');
    for (const dx of [22, 139]) {
      box(dx - 5, -290, 109, 245, 4, '#efac6d', '#754329', 2);
      box(dx, -290, 99, 239, 0, glass, ink);
      for (let i = 0; i < 4; i++) {
        box(dx + 2, -105 + i * 13, 95, 10, 1, '#aa725349');
        box(dx + 2, -106 + i * 13, 95, 3, 1, '#fff4bd75');
      }
      g.save();
      g.translate(dx, 0);
      path('M1 -220 L98 -314 V-251 L1 -155Z M1 -131 L98 -227 V-209 L1 -113Z', '#fff8d98c');
      g.restore();
      box(dx - 4, -204, 107, 12, 1, '#af603e', rim);
    }
    box(19, -35, 223, 15, 3, '#d99155', ink, 2);
    box(234, -184, 20, 62, 9, '#e7aa56', ink);
    oval(242, -167, 14, 14, '#f2b548', ink);
    oval(237, -172, 5, 4, '#ffefad');
    oval(244, -136, 3, 6, ink);
    box(-30, -10, 320, 37, 5, '#b68567', rim);
    box(-30, -10, 320, 16, 5, '#f5d6a5', rim, 2);
    g.restore();
  }

  function gate(x, w) {
    g.save();
    g.translate(x, 0);
    for (const px of [-24, w - 3]) {
      box(px, -5, 27, 317, 2, '#c3875e', rim, 2);
      for (let i = 0; i < 6; i++) box(px, i * 51, 26, 48, 3, '#eeb786', rim, 1.5);
    }
    box(0, -10, w, 333, 0, shade(220, 328, '#392932', '#705143'), '#613c34', 4);
    box(-9, 318, w + 18, 19, 9, '#69453d4a');
    const n = Math.round(w / 110) * 2;
    const slat = w / n;
    for (let i = 0; i < n; i++) {
      const left = i * slat;
      box(left, -20, slat, 245, 3, shade(0, 223, '#57968a', '#39776f', '#28534e'), '#344b43', 2.8);
      box(left + 3, -9, 4, 222, 2, '#a3cf9d5e');
      box(left + slat - 6, 0, 5, 212, 2, '#35373052');
      box(left + 12, 15, slat - 24, 178, 15, '#24635865', '#254941', 2);
      box(left + 14, 17, slat - 28, 174, 13, null, '#d1e4a948', 1.8);
    }
    for (const y of [6, 197]) {
      box(-3, y, w + 6, 27, 4, '#35675e', '#3e4136', 3.5);
      box(0, y + 2, w, 5, 2, '#84b796');
      for (let i = 0; i < n; i++) {
        const cx = (i + 0.5) * slat;
        oval(cx, y + 15, 5, 5, '#d79b53', '#47352c', 1.8);
        oval(cx - 1, y + 13, 2.6, 1.8, '#ffeab5');
      }
    }
    box(w / 2 - 7, -5, 14, 231, 2, '#26554f', '#293c34');
    for (const side of [-1, 1]) {
      g.save();
      g.translate(side < 0 ? w : 0, 0);
      g.scale(side * Math.min(1, w / 480), 1);
      const iron = 'M0 44 Q63 49 70 93 C78 146 12 141 26 104 Q35 88 47 102 M65 78 Q113 23 146 55 Q156 73 135 75';
      path(iron, null, '#2b3935', 11);
      path(iron, null, '#829677', 4);
      oval(49, 102, 6, 6, '#dcb469', '#57432e', 2);
      g.restore();
    }
    g.restore();
  }

  function sprig(x, y, scale, angle) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.scale(scale, scale);
    path('M0 0 Q-6 -46 7 -85', null, '#586138', 3);
    for (let i = 0; i < 5; i++) {
      g.save();
      g.translate(i * i * 0.32 - 2, -i * 15 - 9);
      g.scale(i % 2 ? 1 : -1, 1);
      path('M0 0 Q-9 -24 -34 -19 Q-32 6 0 0Z', i % 3 ? '#80a44d' : '#b0c85c', '#576236', 1.8);
      path('M-3 -2 L-23 -14', null, '#d7df79', 2);
      g.restore();
    }
    g.restore();
  }

  function flowers(x, y, s) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    oval(0, 1, 63, 13, '#79413254');
    path('M-47 -78 L-36 -6 Q0 8 36 -6 L47 -78Z', shade(-76, 4, '#ac4b33', '#ed8553', '#cb5433'), rim);
    box(-53, -89, 106, 25, 6, '#f3975d', rim);
    box(-49, -86, 93, 5, 2, '#ffd28c');
    for (let j = -2; j <= 2; j++) sprig(j * 12, -86, 0.84, j * 0.48);
    for (let i = 0; i < 8; i++) {
      const cx = 53 * cos(i * 2.4);
      const cy = -156 + 35 * sin(i * 4);
      for (let j = 0; j < 5; j++) {
        oval(cx + 9 * cos(j * tau / 5), cy + 9 * sin(j * tau / 5), 7, 7,
          i % 2 ? '#fff6db' : '#ff9075', '#ae593c', 1);
      }
      oval(cx, cy, 5.5, 5.5, '#ffc743', '#b26b27', 1.3);
    }
    g.restore();
  }

  function mat(x, y, s) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    const edge = 'M-130 -54 Q-128 -60 -119 -60 H119 Q128 -60 130 -54 L158 48 Q162 59 150 59 H-150 Q-162 59 -158 48Z';
    g.translate(0, 9);
    path(edge, '#884635', '#653627', 4);
    g.translate(0, -9);
    path(edge, '#ed9864', '#733e29', 3);
    g.save();
    g.scale(0.9, 0.77);
    path(edge, '#e6ab65', '#9d4c32', 5);
    g.restore();
    for (let j = -3; j <= 3; j++) {
      for (let i = -10; i <= 10; i++) {
        const px = (11.8 + j * 0.35) * i;
        box(px, j * 11 - 3, 8, 4, 2, (i + j) % 2 ? '#9a492954' : '#ffe8969c');
      }
    }
    for (const c of [-1, 1]) {
      g.save();
      g.translate(34 * c, -6 * c);
      g.rotate(c * 0.24);
      oval(0, 9, 17, 11, '#8b452ed9');
      for (const k of [-17, -6, 6, 17]) oval(k, Math.abs(k) > 10 ? -5 : -13, 4.8, 6, '#8b452ed9');
      g.restore();
    }
    g.restore();
  }

  function puddle(x, y, s) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    const pool = 'M-189 -9 C-224 -39 -188 -57 -104 -56 C-83 -89 -15 -73 30 -69 C84 -86 143 -70 147 -45 C245 -44 242 4 200 16 C221 61 139 68 89 58 C53 92 -58 86 -93 66 C-164 79 -225 51 -189 28 Q-256 4 -189 -9Z';
    path(pool, shade(-75, 76, '#417f9b', '#64bfc8', '#a7e4dc'), '#926956', 6);
    path(pool, null, '#ddf7e6', 3.4);
    g.save();
    g.clip(new Path2D(pool));
    path('M-133 -68 L-178 70 H-90 L-46 -72Z M-21 -69 L-57 79 H-36 L1 -69Z M90 -71 L17 88 H56 L134 -67Z',
      '#fffbe254');
    for (let j = 0; j < 21; j++) {
      box(188 * cos(j * 72), 70 * sin(j * 53), 12 + j, 2 + j % 4, 2, '#e9ffef8a');
    }
    g.restore();
    path('M-177 29 Q-188 56 -108 56 M96 46 Q150 56 182 34 M-7 69 Q38 72 57 60',
      null, '#faffdc', 5);
    for (const [px, py, r] of [[-225, 47, 13], [-161, 86, 8], [174, -68, 11], [207, -56, 6]]) {
      oval(px, py, r, 0.47 * r, '#82cddd', '#e3ffe9', 2);
    }
    g.restore();
  }

  const wide = {
    w: 1120, h: 640, door: [354, 499], mat: [208, 389], puddle: [630, 546], gate: [558, 362],
    dog: 816, scale: 2.45, pool: [760, 526, 1], rug: [192, 387, 1], corner: [983, 395, 0.66],
  };
  const tall = {
    w: 490, h: 880, door: [312, 602], mat: [159, 531], puddle: [213, 748], gate: [157, 363],
    dog: 335, scale: 2, pool: [293, 730, 0.78], rug: [127, 519, 0.74], corner: [374, 373, 0.54],
  };

  function background(layout) {
    const { w, h, pool, rug } = layout;
    const portrait = layout === tall;
    paving(w, h);
    walls(w);
    if (portrait) {
      door(18, 137, 281);
      gate(193, 278);
    } else {
      door(44, 252, 280);
      gate(443, 578);
      flowers(369, 333, 0.84);
    }
    for (let i = 0; i < 7; i++) {
      sprig(w - i * 19, -6, 1.5 - i * 0.14, 3.34 - i * 0.18);
      sprig(i * 16, -12, 1.12 - i * 0.09, 2.7 + i * 0.1);
    }
    mat(...rug);
    puddle(...pool);
    flowers(w - 18, portrait ? 572 : 349, portrait ? 0.72 : 0.94);
    for (const side of [-1, 1]) {
      const x = side === 1 ? 0 : w;
      for (let i = 0; i < 4; i++) sprig(x + side * i * 9, h + 18, 1.32 - i * 0.09, side * i * 0.35);
    }
    const leaves = portrait ? [[62, 654], [143, 831], [376, 619], [289, 426]]
      : [[178, 526], [277, 579], [491, 450], [994, 573], [962, 436]];
    for (const [x, y] of leaves) {
      g.save();
      g.translate(x, y);
      g.rotate(sin(x));
      path('M-16 0 Q2 -19 20 -3 Q7 11 -16 0Z', '#a6b75d', '#717143', 1.6);
      path('M-21 2 L11 -2', null, '#717143', 1.5);
      g.restore();
    }
  }

  function paw(x, y) {
    g.save();
    g.translate(x, y);
    oval(0, -2, 55, 15, '#62342254');
    path('M-33 -134 Q-23 -72 -39 -52 C-58 -30 -55 0 -29 -1 Q-17 8 0 4 Q17 11 31 1 Q55 -1 49 -29 Q46 -45 32 -55 Q25 -72 40 -134Z',
      shade(-100, 4, '#a95832', '#e89a52', '#ffcd82'), ink, 4);
    path('M-45 -34 Q-29 -48 -9 -34 Q8 -44 20 -34 Q34 -44 45 -23 Q52 -6 30 -1 Q16 8 0 2 Q-13 6 -29 -3 Q-51 -3 -45 -34Z',
      '#ffe5ae');
    path('M-27 -1 Q-34 -12 -26 -23 M0 3 Q-6 -10 0 -21 M30 0 Q37 -8 30 -20',
      null, rim, 3.3);
    path('M-21 -48 L-11 -56 L-7 -50 L2 -57', null, '#ffdb91', 4);
    g.restore();
  }

  function dog(x, y, s, age, cheek, push) {
    g.save();
    g.clip(new Path2D('M0 224H1120V640H0Z'));
    g.translate(x, y);
    g.scale(s, s);
    const breath = 2.3 * sin(age * 3);
    const stretch = Math.min(1, age * 3.8);
    g.translate(0, (stretch - 1) * 114);
    paw(-135, 8);
    paw(135, 6);
    oval(-3, -6, 111, 21, '#58322a54');
    g.translate(-cheek * 12 - push * 14, breath - 17 + cheek * 22 + push * 13);
    path('M-80 -141 Q-66 -104 -93 -63 C-124 -15 -73 13 -33 0 Q0 25 33 0 C73 13 124 -15 93 -63 Q66 -104 80 -141Z',
      shade(-114, -15, '#bd6b37', '#efad5d', '#ffd391'), ink, 4.5);
    path('M0 -63 Q-19 -84 -61 -65 C-112 -49 -102 12 -44 0 Q-16 1 0 -18 Q16 1 44 0 C102 12 112 -49 61 -65 Q19 -84 0 -63Z',
      '#ffe8b7');
    path('M-40 -16 Q-26 -1 0 -16 Q26 -1 40 -16 Q15 25 -15 12 Q-35 5 -40 -16Z', '#68392e');
    path('M-21 -7 C-23 23 19 24 20 -7 Q0 -11 -21 -7Z', '#fb897a', ink, 2.6);
    path('M0 -7 V4', null, '#bf544f', 2);
    path('M0 -48 L0 -20 Q-18 2 -48 -12 M0 -20 Q18 2 48 -12', null, ink, 3.5);
    for (const d of [-1, 1]) {
      for (const [u, v] of [[48, -42], [67, -34], [46, -26]]) oval(u * d, v, 3, 3, '#ae7145');
    }
    nose(0, -57 + 1.7 * sin(10 * age), 1.15);
    g.restore();
  }

  function flatBalloon() {
    const skin = 'M-89 -4 Q-94 -24 -70 -43 Q-65 -62 -38 -59 L-24 -48 L-27 -65 Q-4 -79 24 -65 Q57 -71 68 -47 L60 -37 Q85 -39 89 -9 Q96 11 76 25 L87 29 Q80 52 50 54 Q36 70 9 66 L-4 55 L-8 69 Q-40 73 -59 53 L-54 42 L-72 47 Q-96 30 -85 9Z';
    path(skin, shade(-70, 65, '#ffb379', '#ff7153', '#cb3e37'), '#81332c', 5);
    g.clip(new Path2D(skin));
    path('M-91 -19 Q-76 -1 -43 1 L-54 10 Q-6 28 41 8 L76 -9 L91 -26 L94 -2 L74 9 L42 28 Q-7 46 -49 27 L-40 20 Q-67 25 -90 4Z',
      '#ffe4a3', '#b35437', 2.5);
    path('M-43 -68 L-24 -48 L-31 -66 L34 -75 Q10 -43 21 -20 L13 -25 Q5 -3 20 24 L12 21 L27 71 L-46 78 Q-24 47 -31 26 L-21 32 Q-15 13 -28 0 L-20 1 Q-22 -26 -43 -68Z',
      '#ffbb50', '#b35437', 2.5);
    // Les plis rabattent les bandes avec un côté à l'ombre et l'autre à la lumière.
    path('M-39 -61 Q-16 -42 -8 -20 L-25 -65 M68 -48 Q39 -39 17 -19 L63 -35 M92 12 Q59 16 42 28 L85 32 M11 71 Q-4 43 -14 33 L-7 70 M-71 49 Q-43 43 -29 26 L-62 55',
      '#9c3d30b5', '#983a2d', 2.5);
    path('M-25 -57 Q-14 -44 -8 -24 M55 -46 Q34 -39 19 -22 M78 35 Q64 31 49 32 M14 62 Q2 41 -8 34 M-68 41 Q-53 40 -38 28',
      null, '#ffdc93', 4);
    path('M-82 29 Q-63 66 -32 59 Q-10 50 6 59 Q31 65 50 49 Q71 48 88 31 V80 H-82Z', '#782a2538');
    path('M-72 -24 Q-67 -38 -54 -40 M-3 -57 Q7 -60 13 -57', null, '#ffefd4', 7);
    oval(56, -16, 8, 7, '#cd6641', '#84332a', 2.5);
    path('M52 -16 L59 -18', null, '#582e24', 3.5);
  }

  function balloon(x, y, s, f, age) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    oval(0, 4 * f, 88, 14 + 23 * f, '#65322a57');
    g.scale(1 + 0.04 * f, 1 - 0.46 * f);
    g.translate(0, -78 * (1 - f));
    g.rotate((1 - f) * 0.055 * sin(age * 9));
    if (f >= 0.6) {
      flatBalloon();
      g.restore();
      return;
    }
    const skin = 'M-87 0 Q-84 -62 -57 -71 Q-4 -80 53 -71 Q88 -68 88 0 C88 109 -88 100 -87 0Z';
    path(skin, shade(-78, 82, '#ffb379', '#ff7153', '#cb3e37'), '#81332c', 5);
    g.clip(new Path2D(skin));
    path('M-86 -10 Q4 49 87 -11 L87 7 Q2 68 -86 9Z', '#ffe4a3', '#b35437', 2.2);
    path('M-57 -70 Q-9 -16 -37 70 Q-2 86 31 71 Q13 -20 53 -71Z', '#ffbb50', '#b35437', 2);
    path('M-68 -29 Q-63 -49 -54 -51', null, '#ffefd4', 9);
    if (f > 0) {
      g.globalAlpha = f;
      path('M-85 -10L-42 6 -60 -26 M-61 50L-35 22 -36 52 M-26 -69L-8 -34 13 -67 M73 -37L34 -10 64 -17 M84 16L55 18 62 32 M22 73L13 46 2 65',
        '#a03f35a8', '#9c3d30', 3.5);
      path('M-84 -6L-48 9 M-57 53L-41 38 M-10 -29L6 -54 M72 -30L50 -15 M27 70L19 49',
        null, '#ffdca2', 4);
      g.globalAlpha = 1;
    }
    oval(-2, 27 - 26 * f, 21, 21, '#ffe4a3', '#b35437');
    g.restore();
  }

  const unit = (n) => clamp(n, 0, 1);
  function atGate(v, layout) {
    const { dog: x, scale, corner } = layout;
    const s = scale / 2.45;
    const t = v.age;
    const cheek = v.gesture === 'cheek' || (!v.gesture && !v.stuck && v.offer === 'cheek');
    const play = v.gesture === 'ball';
    const offer = !v.gesture && !v.stuck && v.offer === 'ball';
    const push = play || offer ? Math.max(0, 1 - Math.abs(t - 0.55) * (offer ? 3.5 : 5)) : 0;
    dog(x, 329, s, v.gesture ? t + 1 : t, cheek ? unit(t * 3) : 0, push);
    if (v.stuck || v.pop) {
      const flat = v.pop ? unit((t - 0.13) / 0.51) : 0;
      const slide = v.pop ? unit((t - 0.6) / 0.74) : 0;
      if (v.popping) {
        // Seule la pointe suit le ballon qui s'affaisse puis glisse vers son coin.
        const tilt = layout === tall ? -28 + 10 * flat + 31 * slide : -43 + 15 * flat + 60 * slide;
        $('#squeak').style.setProperty('--tilt', tilt + 'deg');
      }
      // La traverse comprime le haut du ballon. Il ne glisse vers nous qu'une fois à plat.
      const bx = x - 92 * s;
      const by = 224 + 129 * s;
      g.save();
      g.clip(new Path2D('M0 224H1120V640H0Z'));
      const pulse = v.stuck ? 0.035 * (1 - cos(t * tau / 1.6)) : 0;
      balloon(bx + (corner[0] - bx) * slide, by + (corner[1] - by) * slide + flat * (1 - slide) * 54,
        s * (1 + pulse) + (corner[2] - s) * slide, flat, t);
      if (flat < 0.08) {
        g.translate(bx, 224);
        g.scale(s, s);
        path('M-87 1 H86', null, '#572a2299', 7);
        path('M-93 26 L-104 18 M-95 37 H-115 M92 27 L105 15 M96 38 L112 36',
          null, '#fff3b1', 4);
      }
      g.restore();
    }
    if (v.stuck || v.pop || cheek) return;
    const f = play ? Math.max(0, 1 - Math.abs(t - 0.54) / 0.4)
      : offer ? 1 - unit((t - 0.55) / 0.62) : 0;
    const near = layout.gate[0] + 55 * scale;
    const bx = near + (x - 20 * s - near) * f - (offer ? 15 * s * push : 0);
    const by = 366 - f * 52 * s;
    oval(bx, by, 22 * s, 6 * s, '#58362e68');
    ball(bx, by - s * (17 + sin(Math.PI * f) * 10), 18 * s, f * 4);
  }

  function splash(x, y, s, t) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    for (let i = 0; i < 3; i++) {
      const f = (t + i * 0.37) % 1;
      g.globalAlpha = 1 - f;
      oval(0, 0, 27 + f * 114, 7 + f * 27, null, '#faffec', 3.4);
    }
    for (let i = 0; i < 19; i++) {
      const f = (t * 1.12 + (i % 4) * 0.05) % 1;
      const h = 47 + (i * 43) % 118;
      g.globalAlpha = Math.min(1, (1 - f) * 5);
      const px = (i % 2 ? 1 : -1) * (12 + f * (64 + i * 8));
      const py = -4 * f * (1 - f) * h;
      oval(px, py, 3 + i % 4, 5 + i % 6, '#77d4e5', '#eefff6', 2);
      oval(px - 1, py - 2, 1.4, 2.3, '#fffde9');
    }
    g.restore();
  }

  function wetWhiskers() {
    for (const d of [-1, 1]) {
      for (const [x, y] of [[23, 12], [29, 6]]) oval(x * d, y, 1.8, 2.4, '#72d0eb', '#edfff8', 0.7);
    }
  }

  function cat(v, layout) {
    const { place, from, age, gesture, game } = v;
    const s = layout.scale;
    const f = gesture || place === 'door' ? 1 : unit(age / 0.38);
    const leap = 4 * f * (1 - f);
    const [sx, sy] = layout[from];
    let [x, y] = layout[place];
    let pose = 'idle';
    if (place === 'gate') {
      if (gesture === 'cheek') {
        pose = 'sleep';
        x = layout.dog - 79 * s;
      } else if (gesture === 'ball' && age < 0.77) pose = 'play';
      else pose = 'watch';
    } else if (place === 'mat') pose = 'knead';
    else if (place === 'puddle') pose = 'play';
    const dir = f < 1 && sx > x ? -1 : 1;
    x = sx + (x - sx) * f;
    y = sy + (y - sy) * f;
    const wet = game.wetSteps[game.cat.skin] > 0;
    if (place === 'puddle' && f === 1) splash(x + 48 * s, y, s / 2.45, age - 0.38);
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    oval(0, 0, 50 - leap * 15, 9, '#60332645');
    g.translate(0, -leap * (from === place ? 19 : 38));
    drawCat(g, { skin: game.cat.skin, pose: f < 1 ? 'jump' : pose, phase: f, dir, t: age,
      onNose: wet ? wetWhiskers : undefined });
    g.restore();
  }

  let cache;
  function paint(v) {
    const canvas = $('#court');
    const layout = matchMedia('(max-aspect-ratio: 1/1)').matches ? tall : wide;
    const { w, h, corner } = layout;
    if (!cache || cache.width !== w * 2) {
      cache = document.createElement('canvas');
      cache.width = 2 * w;
      cache.height = 2 * h;
      g = cache.getContext('2d');
      g.scale(2, 2);
      g.lineJoin = g.lineCap = 'round';
      background(layout);
    }
    if (canvas.width !== cache.width) {
      canvas.width = cache.width;
      canvas.height = cache.height;
    }
    g = canvas.getContext('2d');
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.lineJoin = g.lineCap = 'round';
    g.drawImage(cache, 0, 0, w, h);
    $('#squeak').hidden = !v.popping;
    if (v.place === 'gate') atGate(v, layout);
    else {
      const x = layout.dog - 24;
      oval(x, 328, 39, 8, '#49242488');
      ball(x, 301, 32, 0.55);
    }
    if (v.flat && !v.pop) balloon(...corner, 1, v.age);
    cat(v, layout);
  }

  return { salon, salonBall, paint };
})();
