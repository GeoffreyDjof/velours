'use strict';

const raceArt = (() => {
  const cream = '#fff6db';
  const ink = '#74341e';
  const red = '#d9342f';
  const gold = '#ffcb43';

  function stroke(path, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }

  function paw(t) {
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.translate(4, -143 + 6 * sin(t * 7));
    ctx.rotate(-0.3);
    ellipse(0, 0, 29, 29, '#312d39', cream, 3);
    for (const [x, y] of [[-16, -3], [-6, -12], [6, -12], [16, -3]])
      ellipse(x, y, 4.7, 6.4, '#ffffff');
    ctx.fillStyle = '#ffffff';
    ctx.fill(new Path2D('M-14 10Q0 -13 14 10Q19 22 5 17Q0 15 -5 17Q-19 22 -14 10Z'));
    ctx.restore();
  }

  function pennant(number, wave, day) {
    const cloth = new Path2D();
    cloth.moveTo(-30, -94);
    cloth.bezierCurveTo(3, -107, 29, -70 + wave, 60, -74 + wave);
    cloth.quadraticCurveTo(24, -45 + wave, -11, -35);
    cloth.closePath();
    const idle = day && !number;
    if (idle) ctx.fillStyle = gold;
    else {
      const fabric = ctx.createLinearGradient(-18, -95, 4, -41);
      fabric.addColorStop(0, number ? '#ff6041' : '#fff8cbbd');
      fabric.addColorStop(1, number ? '#c9212b' : '#ffba4278');
      ctx.fillStyle = fabric;
    }
    ctx.fill(cloth);
    if (idle) stroke(cloth, cream, 9);
    if (!number) ctx.setLineDash([6, 9]);
    if (!idle) stroke(cloth, cream, 8);
    stroke(cloth, number ? ink : red, idle ? 5 : 4);
    ctx.setLineDash([]);
    if (!number) return;
    ctx.save();
    ctx.clip(cloth);
    ctx.fillStyle = gold;
    ctx.fill(new Path2D('M22 -97Q44 -75 20 -35L75 -28V-95Z'));
    ctx.restore();
    ctx.fillStyle = cream;
    ctx.textAlign = 'center';
    ctx.font = '900 ' + (number === 1 ? 47 : 43) + 'px Nunito';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#9b2524';
    ctx.strokeText(number, 1, -54);
    ctx.fillText(number, 1, -54);
  }

  function flag(r, id, index) {
    const { x, y } = r.flags[id];
    const number = r.order.indexOf(id) + 1;
    const t = r.game.time;
    const age = t - r.plantedAt - index * r.plantStep;
    if (age < 0) return;
    const invite = id === 'box' && r.offer;
    const calling = invite || r.pulse;
    const wind = r.started !== null;
    const cheer = number && r.cheerAt !== null;
    const pulse = (1 + sin(t * 7)) / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.lineJoin = ctx.lineCap = 'round';
    const day = daytime(r.game.hour);
    if (!day) ctx.globalAlpha = 0.24;
    if (calling) {
      ctx.shadowColor = '#ffdf46';
      ctx.shadowBlur = 14;
      ellipse(0, -48, 61 + pulse * 8, 61 + pulse * 8, '#ffdb494a', cream, 3);
      const size = 1 + 0.15 * pulse;
      ctx.scale(size, size);
    }
    ellipse(0, 2, 29, 7, '#49231252');
    if (age < 0.35) {
      const f = age / 0.35;
      ctx.translate(0, -110 * (1 - f) ** 3);
      ctx.rotate(-0.34 * (1 - f));
    }
    if (cheer) ctx.rotate(0.18 * sin((t - r.cheerAt) * 18));
    else if (wind) ctx.rotate(0.06 * sin(t * 13 + index));
    const pole = new Path2D('M0 0L-31 -101');
    if (!number) ctx.setLineDash([8, 9]);
    stroke(pole, cream, 10);
    stroke(pole, ink, 6);
    stroke(pole, '#ffca5e', 2);
    ctx.setLineDash([]);
    let wave = wind ? 9 * sin(t * 16 + index) : 0;
    if (cheer) wave = 17 * sin((t - r.cheerAt) * 18);
    else if (!wind && !number && day && t % 3 < 0.5) wave = 9 * sin(t % 3 * tau * 2);
    pennant(number, wave, day);
    ellipse(-31, -102, 7, 7, gold, ink, 3);
    ellipse(-33, -104, 2.3, 2.3, cream);
    ellipse(0, 0, 11, 5, gold, ink, 2.5);
    if (invite) paw(t);
    ctx.restore();
  }

  function line(from, to, i, fraction, solid) {
    const path = new Path2D();
    path.moveTo(from.x, from.y);
    for (let j = 1; j <= 48; j++) {
      const p = racePoint(from, to, fraction * j / 48, i);
      path.lineTo(p.x, p.y);
    }
    ctx.setLineDash(solid ? [] : [7, 15]);
    stroke(path, '#69291cd6', 11);
    stroke(path, solid ? gold : cream, 6);
    ctx.setLineDash([]);
  }

  function route(r) {
    ctx.save();
    ctx.lineCap = 'round';
    let from = r.running ? r.origin : r.game.cat;
    for (const [i, id] of r.order.entries()) {
      const to = r.flags[id];
      const f = clamp(r.progress - i, 0, 1);
      if (f < 1) line(from, to, i, 1, false);
      if (f > 0) line(from, to, i, f, true);
      from = to;
    }
    if (r.running && r.progress < 0.32) {
      const { x, y } = r.origin;
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(r.side.y - y, r.side.x - x));
      for (let j = -4; j < 17; j++) {
        ctx.fillStyle = j % 2 ? '#744333' : cream;
        ctx.fillRect(j * 12, 0, 12, 10);
        ctx.fillStyle = j % 2 ? cream : '#744333';
        ctx.fillRect(j * 12, 10, 12, 10);
      }
    }
    ctx.restore();
  }

  function floor(r) {
    if (!r.visible && !r.morningInvite) return;
    if (r.order.length) route(r);
    const p = r.cushion ?? r.flags.sofa;
    ctx.save();
    ctx.translate(p.x, p.y + 13);
    const slide = r.slide;
    if (slide) {
      const dx = -slide.dir;
      for (let i = 0; i < 3; i++) {
        const y = -14 - i * 12;
        stroke(new Path2D('M' + (dx * 91) + ' ' + y + 'h' + (dx * (30 + i * 12))), cream, 4);
      }
      ctx.rotate(0.19 * slide.dir * sin(Math.PI * slide.f));
    }
    ellipse(0, 7, 94, 19, '#39162048');
    prop('cushion', 0, 0, 1.15, 0, true);
    ctx.restore();
    Object.keys(r.flags).forEach((id, i) => flag(r, id, i));
  }

  function confetti(r) {
    const f = (r.game.time - r.cheerAt) / 1.2;
    if (f >= 1) return;
    const colors = [red, gold, '#3fa7d6'];
    for (let i = 0; i < 24; i++) {
      const c = r.runners[i % r.runners.length];
      const size = 11 + (i * 7) % 6;
      const spread = (i * 17 % 24 - 11.5) * (4 + 12 * f);
      const height = 100 + i * 31 % 90;
      ctx.save();
      ctx.translate(c.x + spread + 10 * sin(i + f * 7), c.y - 113 - height * 4 * f * (1 - f) + 52 * f * f);
      ctx.rotate(i + (i % 2 ? 8 : -7) * f);
      ctx.globalAlpha = clamp((1 - f) * 6, 0, 1);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = cream;
      ctx.strokeRect(-size / 2, -4.5, size, 9);
      ctx.fillStyle = colors[i % 3];
      ctx.fillRect(-size / 2, -4.5, size, 9);
      ctx.restore();
    }
  }

  function dizzy({ c, dir, age, f }) {
    ctx.save();
    ctx.translate(c.x + dir * (f < 1 ? 46 : 12), c.y - (f < 1 ? 157 : 184));
    ctx.rotate(dir * age * 9);
    ctx.lineCap = 'round';
    const spiral = new Path2D('M0 0C-4 -9 12 -9 12 1C12 18 -15 21 -20 2C-26 -21 6 -33 25 -15');
    stroke(spiral, cream, 10);
    stroke(spiral, ink, 5);
    particle(27, -16, 8, gold);
    ctx.restore();
  }

  function front(r) {
    if (!r.visible) return;
    if (r.cheerAt !== null) confetti(r);
    if (r.slide) dizzy(r.slide);
    if (r.jump) {
      const { out, f } = r.jump;
      for (let i = 0; i < 5; i++) {
        const x = 1380 + 46 * i;
        particle(x, 484 - (i % 2 ? 38 : 8) - 25 * f, (out ? 10 : 6) * sin(Math.PI * f), cream);
      }
    }
  }

  function cat(r, c, draw) {
    if (r.slide?.c !== c && r.jump?.c !== c) return draw();
    ctx.save();
    if (r.slide?.c === c) {
      const { dir, f } = r.slide;
      ctx.translate(c.x, c.y);
      ctx.rotate(-dir * 0.45 * sin(Math.PI * f));
      ctx.translate(-c.x, -c.y);
    }
    if (r.jump?.c === c) {
      const { out, f } = r.jump;
      const depth = out ? 1 - f : f;
      // Sous le rabat du vrai carton, seules les oreilles dépassent un instant.
      if (depth > 0.35) ctx.clip(new Path2D('M0 0H1672V941H1599V486L1477 511L1380 493V941H0Z'));
      ctx.translate(0, 80 * depth ** 3);
    }
    draw();
    ctx.restore();
  }

  return { floor, front, cat };
})();
