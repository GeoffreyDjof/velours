'use strict';

const $ = (selector) => document.querySelector(selector);
const ctx = $('#scene').getContext('2d');
const sprites = {};
for (const room in scenes) {
  for (const light of ['', '-nuit']) {
    const img = new Image();
    img.src = window.veloursArt?.[room + light] || 'art/' + room + light + '.webp';
    sprites[room + light] = img;
  }
}
const tau = Math.PI * 2;
const { sin, cos } = Math;
const sparks = [];
let lastRoom;

function portrait(canvas, skin) {
  const g = canvas.getContext('2d');
  const size = canvas.width;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, size, size);
  g.translate(size / 2, size / 2);
  g.scale(size / 110, size / 110);
  drawPortrait(g, skin, 1.3);
}

function ellipse(x, y, rx, ry, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function particle(x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.fillStyle = color;
  ctx.fill(new Path2D('M0 -1.3Q.1 -.1 1 0Q.1 .1 0 1.3Q-.1 .1 -1 0Q-.1 -.1 0 -1.3Z'));
  ctx.restore();
}

function celebrate(c, amount = 13) {
  for (let i = 0; i < amount; i++) {
    const a = (tau * i) / amount,
      s = 50 + Math.random() * 88;
    sparks.push({
      x: c.x,
      y: c.y - 55,
      dx: s * cos(a),
      dy: s * sin(a) - 50,
      age: 0,
      r: 3 + 7 * Math.random(),
    });
  }
}

function prop(id, x, y, scale, t, active = false, dir = 1, g = ctx) {
  g.save();
  g.translate(x, y);
  g.scale(dir * scale, scale);
  drawProp(g, id, t, active);
  g.restore();
}

function lightRoom(game, room) {
  if (lastRoom !== room) {
    lastRoom = room;
    $('#daylight').src = sprites[room].src;
    $('#nightfall').src = sprites[room + '-nuit'].src;
    $('#scene').ariaLabel = t('room.' + room);
    document.body.style.setProperty('--background', 'url("' + sprites[room].src + '")');
    sparks.length = 0;
  }
  const shade = clamp(Math.max(7 - game.hour, game.hour - 19) / 1.8, 0, 1);
  $('#nightfall').style.opacity = shade;
  $('#dusk').style.opacity = sin(shade * Math.PI);
  return shade;
}

function atmosphere(t, outside, shade) {
  const towerX = outside ? 1078 : 1260;
  for (let i = 1; i <= 53; i++) {
    const x = (i * 179 + 19 * sin(0.35 * t + i * 24)) % W;
    const y = 95 + ((i * 73 + 1200 - ((t * (3 + (i % 9))) % 600)) % 600);
    // Garder la silhouette de nuit à l'écart des poussières et du halo des lucioles.
    if (shade > 0 && y < 180 && Math.abs(x - towerX) < 50) continue;
    const alpha =
      (0.5 + 0.5 * sin(t + i * 4)) * (0.15 + 0.45 * (outside ? 1 : 1 - Math.abs(x - 1070) / 1280));
    ctx.globalAlpha = alpha;
    if (outside && shade > 0.7) {
      ctx.shadowColor = '#fcff75';
      ctx.shadowBlur = 10;
      ellipse(x, y, 2, 2, '#ffffb2');
      ctx.shadowBlur = 0;
    } else ellipse(x, y, (i % 3) + 1, (i % 3) + 1, '#fffada');
  }
  ctx.globalAlpha = 1;
}

function showTrail(game, t) {
  ctx.fillStyle = '#182f55a3';
  ctx.fillRect(0, 0, W, H);
  const c = game.cat;
  const ribbons = [];
  if (game.trail) ribbons.push([...game.trail.slice(0, 2), '#ffdf76']);
  for (const [id, m] of Object.entries(game.state.marks)) {
    if (roomFor(id) === c.room)
      ribbons.push([...(places[id].pin || places[id].dest), m.skin === c.skin ? '#8bffcc' : '#f6bfff']);
  }
  for (const [x, y, tint] of ribbons) {
    const halo = ctx.createRadialGradient(x, y, 10, x, y, 125);
    halo.addColorStop(0, tint + 'a0');
    halo.addColorStop(1, tint + '00');
    ellipse(x, y, 125, 125, halo);
    ctx.shadowColor = tint;
    ctx.shadowBlur = 9;
    for (let j = 0; j < 3; j++) {
      ctx.beginPath();
      for (let i = 0; i <= 70; i++) {
        const f = i / 70;
        const u = (x - c.x) * f + c.x;
        const v = (y - c.y + 42) * f + c.y - 42;
        const a = sin(f * Math.PI);
        const px = u + sin(t * 2 + f * 10 + j) * a * 27;
        const py = v + cos(t * 3 + f * 14 + j) * a * 22 - a * 60;
        ctx.lineTo(px, py);
        if (i % 8 === 0 && j === 0) particle(px, py, 4 + 3 * sin(t * 5 + i), tint);
      }
      ctx.strokeStyle = tint + (j === 0 ? 'dc' : '78');
      ctx.lineWidth = j === 0 ? 3 : 1.6;
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
  if (game.trail && c.progress[c.room] === 2 && (c.room === 'salon' || game.butterflyAvailable))
    prop(c.room === 'salon' ? 'feather' : 'butterfly', game.trail[0], game.trail[1] + 33, 1.2, t);
}

function catSize(c) {
  if (c.stand === 'den') return 0.83;
  if (c.stand === 'perch') return 1.02;
  return clamp(0.84 + c.y * 0.00089, 1.08, 1.53) * (c.skin === 'plume' ? 0.95 : 1);
}

function paintCat(c, active, time, prints = false) {
  const size = catSize(c);
  const leap = c.pose === 'jump' ? sin(Math.PI * c.phase) : 0;
  const hidden = c.stand === 'box' && c.pose !== 'jump';
  const low = ['sleep', 'roll', 'stalk'].includes(c.pose);
  ctx.save();
  if (hidden) {
    ctx.clip(new Path2D('M1358 316H1599V486L1477 511L1380 493Z'));
  }
  ctx.translate(c.x, c.y);
  ctx.scale(size, size);
  if (active && !c.stand && leap === 0) {
    // Le cercle de sélection passe sous les empreintes encore fraîches.
    ctx.save();
    if (prints) ctx.globalCompositeOperation = 'destination-over';
    ellipse(0, 0, 61, 17, '#feeaa634', '#fff5c9db', 2.4);
    ellipse(0, 0, 56, 14, null, '#fdda8363', 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1 - leap * 0.7;
  ellipse(0, 0, 52, 10, '#37190642');
  ellipse(1, 0, 37, 7, '#3b1b1152');
  ctx.globalAlpha = 1;
  ctx.translate(0, -leap * 69);
  drawCat(ctx, c);
  ctx.restore();
  if (c.pose === 'sleep') {
    const snore = t('snore');
    for (let i = 0; i < 3; i++) {
      const f = (time * 0.45 + i / 3) % 1;
      ctx.font = '900 ' + (17 + 15 * f) + 'px Nunito';
      ctx.globalAlpha = sin(f * Math.PI);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#4a302c';
      ctx.fillStyle = '#fff7e2';
      ctx.strokeText(snore, c.x + 50 * size + 23 * f, c.y - 48 * size - 80 * f);
      ctx.fillText(snore, c.x + 50 * size + 23 * f, c.y - 48 * size - 80 * f);
    }
    ctx.globalAlpha = 1;
  }
  if (!active) return;
  const y = c.y - (c.onHead ? 124 : low ? 69 : 108) * size - leap * 83;
  ctx.save();
  ctx.translate(c.x, Math.max(24, y - 10 + 4 * sin(time * 3)));

  ctx.lineWidth = 3.3;
  const pointer = new Path2D('M-16 -14Q-19 -19 -13 -18L0 -14L13 -18Q19 -19 16 -14L3 1Q0 5 -3 1Z');
  ctx.shadowColor = '#46230c99';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#21876d';
  ctx.fill(pointer);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#fffbe6';
  ctx.stroke(pointer);
  ctx.restore();
}

function wingShadow(age) {
  const f = age / 1.5;
  ctx.save();
  ctx.translate(1440 - 1630 * f, 440 + 220 * f);
  ctx.rotate(-0.15);
  ctx.scale(1.35, 0.6 + 0.34 * sin(13 * age));
  ctx.globalAlpha = 0.43 * Math.min(1, f * 7);
  ctx.fillStyle = '#211c32';
  ctx.shadowBlur = 15;
  ctx.shadowColor = '#1f162a';
  ctx.fill(new Path2D('M-97 -8l17 -6q13 -18 38 -5Q-16 -96 111 -154L82 -117L98 -123L57 -73L72 -76L20 -19L95 -8L99 13L20 13Q69 55 95 120L70 103L78 123Q11 97 -39 23Q-81 19 -80 -3Z'));
  ctx.restore();
}

function fallingFeather(game, age) {
  const { x, y } = featherPosition(game);
  const toss = game.state.feather.toss;
  const f = toss ? Math.min(1, (age - toss.at) / 3) : Math.min(1, age / rendezvous[1].duration);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.7 * sin(f * tau * (toss ? 2 : 7)));
  prop('feather', 0, 0, 1.55, age);
  particle(28, -24, 5 + 4 * sin(age * 4), '#fffbe2');
  ctx.restore();
}

function noseFeather(game) {
  const toss = game.state.feather.toss;
  const f = toss ? clamp((sceneAge(game) - toss.at) / 0.8, 0, 1) : 1;
  // Le repère du museau suit déjà le regard, la respiration et le sens du chat.
  const from = ctx.getTransform().inverse().transformPoint(toss);
  const x = from.x * (1 - f) + 21 * f;
  const y = from.y * (1 - f) + 14 * f - 65 * sin(Math.PI * f);
  prop('feather', x, y, 0.86, game.time, { nose: f });
}

function pigeonPosition(outside) {
  const scale = outside ? 1.94 : 0.92;
  return { x: outside ? 862 : 1215, y: 223 - 22 * scale, scale };
}

function neighbours(g, outside, count, t, pose = {}, jump = 0) {
  const { x, y, scale } = pigeonPosition(outside);
  const gap = count === 2 ? 35 * scale : 0;
  prop('pigeon', x - gap, y - jump * scale, scale, t, pose, 1, g);
  if (count === 2) prop('pigeon', x + gap, y + scale, scale * 0.95, t + 1.8, {}, -1, g);
}

function cushions(g) {
  prop('cushion', 652, 356, 1, 0, true, 1, g);
  prop('cushion', 808, 356, 1, 0, false, 1, g);
}

function paintNeighbour(game, outside, t) {
  const { scene } = rendezvous[game.weekDay - 1];
  const age = sceneAge(game);
  const started = age >= 0;
  if (scene === 'shadow') {
    if (!outside && started && age < 1.5) wingShadow(age);
    return;
  }
  if ((scene === 'feather' || scene === 'thunder') && !started) return;
  const pair = scene === 'pair' && started;
  let jump = 0;
  if (scene === 'bell' && started && age < 0.6) jump = 17 * sin(Math.PI * age / 0.6);
  if (scene === 'thunder' && age < 0.9) jump = 33 * (1 - age / 0.9) ** 2;
  const feather = game.state.feather;
  const pose = { wet: game.raining, wave: feather?.variant === 'follow' && !feather.nose };
  if (feather?.variant === 'hide') {
    pose.peek = feather.touches > 0;
    pose.tuck = clamp(pose.peek ? 1 - (age - feather.peekAt) / 0.35 : age / 0.7, 0, 1);
  }
  neighbours(ctx, outside, pair ? 2 : 1, t, pose, jump);
  if (!outside && pair) cushions(ctx);
  if (feather && !feather.nose && !game.state.appointmentDone) fallingFeather(game, age);
}

function puddles(t, raining) {
  if (raining) {
    ctx.fillStyle = '#17345e77';
    ctx.fillRect(0, 0, W, H);
  }
  for (const [x, y, r] of [[462, 650, 122], [1150, 726, 163], [890, 530, 80], [713, 821, 116]]) {
    ellipse(x, y, r, r * 0.18, '#7dabc879', '#d2edf494', 1.6);
    ellipse(x - r * 0.6, y + 10, r * 0.57, r * 0.11, '#8eb8d178');
    if (!raining) continue;
    for (let i = 0; i < 6; i++) {
      const f = (t * 1.3 + i * 0.63 + r) % 1;
      ctx.globalAlpha = 1 - f;
      ellipse(x + r * 0.7 * cos(i * 5), y + r * 0.1 * sin(i * 5), 27 * f, 7 * f, null, '#d6f1ff', 2);
    }
    ctx.globalAlpha = 1;
  }
}

function rain(t) {
  ctx.beginPath();
  for (let i = 0; i < 510; i++) {
    const y = (73 * i + t * (820 + (i % 5) * 114)) % H;
    const x = (137 * i + W - y * 0.18) % W;
    if (y < 180 && Math.abs(x - 1078) < 55) continue;
    const h = 16 + (i % 4) * 7;
    ctx.moveTo(x, y);
    ctx.lineTo(x - h * 0.18, y + h);
  }
  ctx.strokeStyle = '#d9f3ff91';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function windowDrops(t) {
  // Limites des vitres entre les montants et les rideaux des deux battants ouverts.
  const panes = [
    [994, 1006, 100, 300], [1022, 1035, 20, 330],
    [1368, 1376, 0, 344], [1399, 1406, 154, 255],
  ];
  for (let i = 0; i < panes.length * 24; i++) {
    const [left, right, start, end] = panes[Math.floor(i / 24)];
    const x = left + (right - left) * (1 + sin(i * 3)) / 2;
    const y = 19 + (i * 53 + t * (1 + (i % 7) ** 2 / 3)) % 330;
    const r = 1.1 + (i % 4) * 0.52;
    const top = y - r * (2 + i % 5);
    if (top < start || y > end) continue;
    if ((y > 81 && top < 98) || (y > 168 && top < 183) || (y > 249 && top < 272)) continue;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.bezierCurveTo(x, y - r, x - r, y - r, x - r, y);
    ctx.arc(x, y, r, Math.PI, 0, true);
    ctx.bezierCurveTo(x + r, y - r, x + r * 0.25, y - r, x, top);
    ctx.fillStyle = '#bde0ef7b';
    ctx.fill();
    ctx.strokeStyle = '#19364a99';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ellipse(x - 0.35 * r, y - r * 0.65, r * 0.32, r * 0.68, '#f4ffffed');
  }
}

function paintFinale(canvas) {
  const g = canvas.getContext('2d');
  // Recadrer la scène sur le canapé et la porte-fenêtre sans déplacer les chats sauvegardés.
  g.translate(-455, -42);
  g.drawImage(sprites.salon, 0, 0, W, H);
  neighbours(g, false, 2, 1);
  cushions(g);
  for (const [skin, x, scale] of [['miso', 652, 1.55], ['plume', 808, 1.44]]) {
    g.save();
    g.translate(x, 351);
    g.scale(scale, scale);
    drawCat(g, { skin, pose: 'watch', t: 1.2 });
    g.restore();
  }
}

function paint(game, dt, room = game.cat.room) {
  ctx.clearRect(0, 0, W, H);
  const t = game.time;
  const outside = room === 'terrasse';
  const shade = lightRoom(game, room);
  const visible = game.state.cats.filter((c) => c.room === room).sort((a, b) => a.y - b.y);
  const doing = (id) => visible.some((c) => c.task?.id === id);
  const wet = game.weekDay === 3 && sceneAge(game) >= -1e-8;
  const rainy = game.raining;
  if (!rainy) atmosphere(t, outside, shade);
  if (wet && outside) puddles(t, rainy);
  paintNeighbour(game, outside, t);
  if (outside) {
    if (shade < 0.8 && game.weekDay !== 6 && !rainy) {
      const f = t % 25;
      const flying = f > 18;
      const a = flying ? (f - 18) / 7 : 0;
      prop(
        'sparrow',
        (game.weekDay === 7 ? 583 : 966) + Math.sin(a * tau) * 570,
        205 - a * 65 - 108 * sin(a * Math.PI) + sin(t * 8) * 2,
        0.9,
        t,
        flying,
        cos(a * tau) < 0 ? -1 : 1
      );
    }
    if (game.butterflyAvailable) {
      const roll = game.rollAge('butterfly');
      const missedAt = game.state.misses.butterfly;
      const flight = missedAt === undefined ? t : t - Math.min(2, game.state.activeSeconds - missedAt);
      const a = game.hunt?.id === 'butterfly' ? 14 : 44;
      const x = 1020 + a * cos(flight * 1.35);
      const y = 551 + 22 * sin(flight * 2.7);
      const landing = roll === null ? 0 : Math.min(1, roll / 0.32, (2 - roll) / 0.28);
      ellipse(x, 605, 21, 6, '#49291432');
      prop('butterfly', x, y + (598 - y) * landing, 1.12, t, { roll });
    }
    particle(1580, 359, 5 + 5 * sin(t * 3), '#fff');
  } else {
    humanArt.paint(game, false);
    courtArt.salon(game);
    raceArt.floor(game.race);
    ellipse(1451, 691, 56, 13, '#4e251c50');
    prop('water', 1451, 670, 1, t, doing('water'));
    // Au pouf, tourner le jouet vers le chat dans sa cible, queue et plumes à l'écart du chapeau.
    const spot = game.state.mouse;
    const beside = Math.abs(spot - places.human.dest[0]) < 100 && visible.some(atHuman);
    const dir = beside && spot > places.human.dest[0] ? -1 : 1;
    const x = spot - (beside ? 28 * dir : 0);
    const roll = game.rollAge('mouse');
    const y = 665 + (doing('mouse') ? sin(t * 18) * 5 : 0);
    ellipse(x, y + 14, beside ? 32 : 42, 10, '#2918105e');
    prop('mouse', x, y, beside ? 0.93 : 1.24, t, { action: roll === null && (!!game.hunt || doing('mouse')), roll }, dir);
    if (!game.hunt && !doing('mouse')) particle(x + dir * 35, y - 26, 5 + 4 * sin(t * 3), '#fffbe2');
  }
  if (wet && !outside) windowDrops(Math.min(sceneAge(game), rendezvous[2].duration));
  if (game.scent && room === game.cat.room) {
    if (!outside) humanArt.paint(game, true);
    showTrail(game, t);
  }
  if (game.target && room === game.cat.room) {
    const { x, y } = game.target;
    ellipse(x, y, 20 + 6 * sin(8 * t), 8 + 3 * sin(8 * t), null, '#fff6d8', 3);
  }
  for (const c of visible) {
    const nose = !game.state.appointmentDone && game.state.feather?.nose === c.skin;
    const onHead = game.state.human.hat === c.skin ? humanArt.onHead : undefined;
    raceArt.cat(game.race, c, () => paintCat({ ...c, t, onHead, onNose: nose ? () => noseFeather(game) : undefined },
      c === game.cat, t, !outside && game.prints.length > 0));
  }
  if (!outside && (!game.scent || room !== game.cat.room)) humanArt.paint(game, true);
  humanArt.fallen(game);
  raceArt.front(game.race);
  if (rainy && outside) rain(t);
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    p.age += dt;
    if (p.age > 1) {
      sparks.splice(i, 1);
      continue;
    }
    const k = p.age;
    particle(
      p.x + p.dx * k,
      p.y + p.dy * k + 46 * k * k,
      p.r * sin(k * Math.PI),
      i % 2 ? '#ffcd57' : '#fffad9'
    );
  }
}
