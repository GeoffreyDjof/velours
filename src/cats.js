(() => {
  'use strict';

  const { sin, cos, PI, max } = Math;
  const coats = {
    miso: {
      ink: '#67331f',
      light: '#ffcb75',
      fur: '#f3993e',
      shade: '#cf5727',
      stripe: '#bb4d21',
      iris: '#87aa5a',
      irisLight: '#eaf898',
      ear: '#ffac84',
      blush: '#f78050',
      whisker: '#683b2e',
    },
    plume: {
      ink: '#242029',
      light: '#736977',
      fur: '#474556',
      shade: '#2e293b',
      stripe: '#2c2b38',
      iris: '#ffa936',
      irisLight: '#fff183',
      ear: '#db8584',
      blush: '#af6871',
      whisker: '#fff6db',
    },
  };

  const eyeInk = '#2c1c22';
  const milk = '#fff6db';
  const paths = new Map();
  function curve(d) {
    if (!paths.has(d)) paths.set(d, new Path2D(d));
    return paths.get(d);
  }

  class Cat {
    constructor(ctx, skin, t, pose, phase) {
      this.ctx = ctx;
      this.p = coats[skin];
      this.tabby = skin === 'miso';
      this.t = t + (this.tabby ? 0 : 1.83);
      this.pose = pose;
      this.phase = phase;
      this.breath = sin(this.t * 3);
      ctx.lineJoin = ctx.lineCap = 'round';
    }

    blend(top, bottom, ...colors) {
      const g = this.ctx.createLinearGradient(0, top, 0, bottom);
      colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
      return g;
    }

    paint(path, fill, width = 0, stroke = this.p.ink) {
      const ctx = this.ctx;
      if (typeof path === 'string') path = curve(path);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill(path);
      }
      if (width) {
        ctx.lineWidth = width;
        ctx.strokeStyle = stroke;
        ctx.stroke(path);
      }
    }

    oval(x, y, rx, ry, fill, width = 0, stroke) {
      const o = new Path2D();
      o.ellipse(x, y, rx, ry, 0, 0, 2 * PI);
      this.paint(o, fill, width, stroke);
    }

    ear(side, turn, back) {
      const { ctx, p, t, pose } = this;
      const twitch = max(0, sin(2.4 * t + side)) ** 16 * sin(19 * t);
      ctx.save();
      ctx.translate(side * (pose === 'portrait' ? 16 : 17), -13);
      ctx.scale(side * (1 - 0.1 * turn * side), pose === 'portrait' ? 0.82 : 1);
      const fold = pose === 'sleep' || pose === 'sprint' ? 0.38 : pose === 'stalk' ? 0.22 : 0;
      ctx.rotate(pose === 'portrait' ? -0.035 + 0.05 * twitch : 0.16 * twitch + fold);
      this.paint('M-10 -3 C-8 -10 3 -23 7 -23 C11 -23 12 -5 8 9Z', this.blend(-23, 8, p.light, p.fur), 2);
      if (!back) {
        this.paint('M-6 -5 Q-1 -14 6 -19 Q9 -10 6 3Z', this.blend(-19, 3, p.ear, '#d95851'));
        this.paint('M6 -11 Q1 -7 1 -3 L2 -8 L-4 -1 L5 3Z', this.tabby ? '#ffe4b2' : '#f6c2b7');
      } else this.paint('M7 -17 Q10 -10 8 -4 L1 -7Z', p.fur);
      this.paint('M1 -18 Q5 -23 7 -22 Q9 -21 9 -14 Q7 -19 6 -19Z', '#ffecb78c');
      ctx.restore();
    }

    eye(side, turn, open) {
      const { ctx, pose, p, t } = this;
      ctx.save();
      ctx.translate(side * 11.6 + turn * 6.4, 2.4 - side * turn * 0.9);
      ctx.scale(side * (1 - 0.13 * side * turn), 1);
      ctx.rotate(-0.09);
      if (open < 0.17) {
        const happy = ['rub', 'groom', 'roll', 'knead', 'wash'].includes(pose);
        this.paint(happy ? 'M-5 2 Q0 -4 6 0' : 'M-5 0 Q0 5 6 0', null, 2.1, eyeInk);
      } else {
        const size = pose === 'surprise' ? 1.32 : ['watch', 'chatter', 'play', 'stalk'].includes(pose) ? 1.13 : 1;
        ctx.scale(size, open * size);
        this.oval(0, 0, 5.85, 7.1, this.blend(-5.4, 7, '#3a3123', p.iris, p.irisLight), 1.5, eyeInk);
        const focus = Math.tanh(6 * sin(t * 1.4)) * 0.4;
        const dx = (turn * 1.1 + focus) * side;
        const dy =
          pose === 'watch' || pose === 'chatter' ? -1.15 : pose === 'sniff' || pose === 'eat' ? 0.6 : -0.5;
        this.oval(dx, dy, 3.65 * size, 6.1, eyeInk);
        this.paint('M-6 0 Q-5 -9 3 -7 Q6 -6 7.5 -6 Q6 -4 5 -4 Q1 -9 -6 0', eyeInk);
        this.oval(dx - side * 1.7, dy - 2.6, 1.72, 1.86, '#fffefa');
        this.oval(dx + side * 2.1, dy + 2.1, 0.8, 0.85, '#fff9da');
      }
      ctx.restore();
    }

    muzzle(turn) {
      const { ctx, pose, t, p } = this;
      const lick =
        pose === 'wash'
          ? max(0, sin(t * 8)) * 1.7
          : pose === 'groom' || pose === 'eat'
            ? max(0, sin(t * 12))
            : 0;
      ctx.save();
      ctx.translate(9 * turn, 9.2);
      this.oval(-4.4, 2, 7.3, 5.65, milk);
      this.oval(4.4, 2, 7.3, 5.65, milk);
      if (pose === 'meow' || pose === 'chatter') {
        const h = pose === 'meow' ? 3.2 + 1.2 * sin(t * 7) : 1.75 + sin(t * 37);
        this.oval(0, 3.2 + h * 0.5, 3.4, h, eyeInk);
        this.oval(0, 3.2 + h, 2.2, h * 0.38, '#ff9597');
      } else if (lick > 0) {
        this.oval(0, 3.7, 2.8, 1.1 + lick * 4.7, '#fa8487', 1, eyeInk);
      }
      this.paint('M0 0 L0 2 Q-2.7 5.4 -5 3 M0 2 Q2.5 5.4 5 3', null, 1.15, eyeInk);
      this.paint(
        'M-3 -1.5 Q-3 -3.5 0 -3.1 Q3 -3.5 3 -1.5 Q3 -0.3 0 1.1 Q-3 -0.3 -3 -1.5Z',
        '#ee8076',
        0.9,
        eyeInk
      );
      this.oval(-1.1, -2.05, 0.97, 0.48, '#ffe6d8');
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side * (1 - side * turn * 0.25), 1);
        this.oval(6.7, -0.25, 0.65, 0.65, '#b37b5f');
        this.oval(8.7, 1.4, 0.56, 0.56, '#b37b5f');
        this.oval(6.4, 2.6, 0.56, 0.56, '#b37b5f');
        ctx.rotate(0.025 * sin(t * 5 + side));
        if (pose === 'portrait') ctx.scale(0.86, 0.92);
        this.paint('M12 0 Q24 -4 35 -2 M12 2 Q23 2 32 6 M12 4 Q20 6 24 11', null, 0.98, p.whisker);
        ctx.restore();
      }
      this.onNose?.(ctx);
      ctx.restore();
    }

    head(x, y, angle, turn, back = false) {
      const { ctx, t, p, pose } = this;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      this.ear(1, turn, back);
      this.ear(-1, turn, back);
      const shape =
        'M-26 -4 C-23 -29 21 -31 26 -6 Q27 0 30 3 L27 4 L30 8 L26 8 C25 17 10 22 0 22 C-12 22 -24 17 -26 9 L-30 9 L-27 4 L-31 4 Q-27 0 -26 -4Z';
      this.paint(shape, this.blend(-23, 20, p.light, p.fur, p.fur, p.shade));
      ctx.save();
      ctx.clip(curve(shape));
      if (this.tabby) {
        ctx.save();
        ctx.translate(turn * 5, 0);
        this.paint(
          'M-5 -26 Q-3 -10 0 -8 Q3 -14 4 -26 M-15 -25 Q-12 -13 -6 -11 L-9 -26 M8 -25 L6 -12 Q12 -15 14 -25',
          p.stripe
        );
        ctx.restore();
      }
      this.paint('M-26 -11 C-16 -23 -1 -26 13 -20 Q-4 -23 -15 -15 L-13 -19 Q-21 -15 -26 -8', '#fff4bd75');
      this.paint('M-19 -13 L-17 -15 M-16 -12 L-12 -16 M-20 -9 L-19 -10', null, 0.85, '#fff5cb88');
      if (!back) {
        ctx.save();
        ctx.translate(turn * 9, 0);
        const bib = this.tabby
          ? 'M-32 10 Q-22 8 -13 10 Q-4 9 0 3 Q7 9 13 10 L34 9 L30 24 L-31 24Z'
          : 'M-32 10 Q-25 9 -16 11 C-3 15 -5 -4 -1 -10 Q1 -12 3 -4 C6 13 11 11 16 11 L36 7 L30 25 L-30 25Z';
        this.paint(bib, this.blend(12, 24, milk, '#efbe98'));
        ctx.restore();
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.scale(side, 1);
          if (this.tabby) this.paint('M30 -7 Q21 -4 20 1 L30 -1Z M31 2 L20 5 Q26 8 31 7Z', p.stripe);
          ctx.translate(turn * side * 5.6, 0);
          this.oval(16.1, 9.1, 4.6, 2.4, p.blush);
          this.paint('M9 -8 Q10 -12 16 -9 Q11 -8 9 -8', this.tabby ? '#ffeda6' : '#cda996');
          ctx.restore();
        }
      } else {
        this.paint(
          'M-32 -6 Q-21 1 -10 2 L-31 1 M-31 5 Q-20 8 -14 6 L-25 11 M25 -8 Q20 -2 14 -1 L29 -2 M27 1 L16 6 Q23 8 30 5',
          p.stripe
        );
        this.paint('M-31 15 Q-16 7 -8 12 L-7 9 L2 14 Q18 18 29 9 L30 26 L-26 26Z', '#321a231c');
      }
      ctx.restore();
      this.paint(
        'M-26 -8 Q-27 0 -31 4 L-27 4 L-30 9 L-26 9 C-24 17 -12 22 0 22 C10 22 25 17 26 8 L30 8 L27 4 L30 3 Q27 0 26 -8 M-11 -20 Q0 -24.5 11 -20.6',
        null,
        1.9
      );
      if (!back) {
        const blink = Math.max(0, 1 - 1.55 * max(0, cos(t * 1.72 + 2.56)) ** 145);
        const open = ['groom', 'rub', 'sleep', 'roll', 'knead', 'wash'].includes(pose) ? 0 : blink;
        this.eye(-1, turn, open);
        this.eye(1, turn, open);
        this.muzzle(turn);
      }
      this.onHead?.();
      ctx.restore();
    }

    tail(x, y, style) {
      const { t, p } = this;
      const path = new Path2D();
      path.moveTo(x, y);
      const swish = this.pose === 'sprint' ? sin(this.phase) : sin(t * 3);
      if (style === 'seat') {
        path.bezierCurveTo(-44, 1, -60, -3, -62 + 4 * swish, -18 - swish * 8);
      } else if (style === 'curl') {
        path.bezierCurveTo(-34, 0, 0, 4, 17 + swish * 2, -4 - swish * 2);
      } else if (style === 'low') {
        path.bezierCurveTo(x - 15, y - 10, x - 29, y + 6, x - 39, y - 7 + swish * 7);
      } else {
        path.bezierCurveTo(x - 27, y - 5, x - 14 + swish * 7, y - 47, x - 32 + swish * 6, y - 42 - swish * 3);
      }
      if (this.tailOutline) this.paint(path, null, 18.5, milk);
      this.paint(path, null, 15.4);
      const tip = style === 'curl' ? y - 10 : y - 36;
      this.paint(path, null, 11.5, this.blend(tip, y + 32, p.light, p.fur, p.shade));
      if (this.tabby) {
        this.ctx.save();
        this.ctx.setLineDash([6, 8]);
        this.ctx.lineCap = 'butt';
        this.paint(path, null, 11.6, p.stripe);
        this.ctx.restore();
      }
      this.ctx.save();
      this.ctx.translate(0, -3.5);
      this.paint(path, null, 2.3, '#ffe6ad2a');
      this.ctx.restore();
    }

    paw(x, y, far = false, rotation = 0) {
      const { ctx } = this;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      this.paint(
        'M-7 -6 C-6 -12 3 -11 5 -9 C12 -9 12 -1 7 0 Q1 1 -5 0 Q-8 -1 -7 -6Z',
        far ? '#dfab85' : milk,
        1.7
      );
      this.paint('M2 0 Q1 -2 2 -4 M6 0 Q5 -2 6 -4', null, 1.1, '#ac745c');
      ctx.restore();
    }

    leg(x, y, footX, footY, rear, far) {
      const { p, ctx } = this;
      const bend = max(0, 35 - (footY - y)) * 0.19;
      const kneeX = x + (footX - x) * 0.42 + (rear ? 4.5 + bend : -2.5 - bend);
      const kneeY = y + (footY - y) * 0.43;
      const hockX = footX + (rear ? -6 : -2);
      const hockY = footY - 10;
      const upper = new Path2D();
      upper.moveTo(x, y);
      upper.quadraticCurveTo((x + kneeX) / 2 + (rear ? 2 : 0), y + 5, kneeX, kneeY);
      const lower = new Path2D();
      lower.moveTo(kneeX, kneeY);
      lower.quadraticCurveTo(hockX - (rear ? 2 : 0), hockY, footX, footY - 6.5);
      const tone = far ? p.shade : this.blend(y, footY, p.fur, p.fur, p.shade);
      const thickness = rear ? 19 : 15;
      this.paint(upper, null, thickness + 3.5);
      this.paint(lower, null, 15.5);
      this.paint(upper, null, thickness, tone);
      this.paint(lower, null, 12, tone);
      if (rear && !far) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-Math.atan2(kneeX - x, kneeY - y));
        this.paint('M-10 -1 Q-7 -10 1 -9 Q-5 -7 -8 0 L-8 -3Z', '#ffecb857');
        this.paint('M-9 0 Q-7 5 1 4 Q-4 8 -9 5Z M-9 7 Q-5 11 -2 10 Q-6 13 -9 10Z', p.stripe);
        ctx.restore();
      }
      const angle = this.pose === 'jump' ? (rear ? -0.46 : 0.27) * sin(PI * this.phase) : 0;
      this.paw(footX + 1, footY, far, angle);
    }

    scratch(far, reach) {
      const { p, ctx } = this;
      const x = far ? 46 : 39;
      const y = -46 + (far ? 13 : -13) * reach;
      const arm = new Path2D();
      arm.moveTo(far ? 14 : 1, -42);
      arm.quadraticCurveTo(x * 0.4, -26 + (y + 46) * 0.5, x - 5, y + 3);
      this.paint(arm, null, 16.8);
      this.paint(arm, null, 13.2, far ? p.shade : this.blend(y - 3, y + 17, p.fur, p.shade));
      this.paw(x - 4, y - 2, far, -0.75);
      ctx.save();
      ctx.translate(x, y);
      this.paint('M0 -7 Q4 -8 6 -4 L2 -5 M0 -3 Q5 -3 6 0 L2 -1', milk, 1.15);
      ctx.restore();
    }

    raisedPaw(side) {
      const { ctx, p } = this;
      ctx.save();
      ctx.translate(3, -33);
      ctx.scale(side, 1);
      const foreleg = 'M13 8Q46 1 43-34';
      this.paint(foreleg, null, 17);
      this.paint(foreleg, null, 13, p.fur);
      this.oval(43, -36, 10, 11, milk, 1.8);
      this.oval(43, -33, 5, 4, '#ee8d80');
      for (const toe of [-1, 0, 1]) this.oval(43 + toe * 4.7, -41 + toe ** 2, 1.9, 2.4, '#ee8d80');
      ctx.restore();
    }

    seated(look) {
      const { ctx, t, p, pose, breath } = this;
      const groom = pose === 'groom';
      const scratch = pose === 'scratch';
      const reach = sin(t * 10);
      this.tail(-24, -15, 'seat');
      this.paw(-10, -5, true);
      if (pose === 'raised') this.raisedPaw(1);
      else if (scratch) this.scratch(true, reach);
      else this.leg(15, -39, 19, -4, false, true);
      ctx.save();
      ctx.scale(1, 1 + breath * 0.014);
      const body =
        'M-32 -11 C-39 -35 -26 -35 -17 -53 C-10 -68 17 -70 23 -48 L27 -34 L23 -36 Q25 -11 6 -6 L-8 -4 Q-25 2 -32 -11Z';
      this.paint(body, this.blend(-56, -4, p.light, p.fur, p.shade), 2);
      ctx.save();
      ctx.clip(curve(body));
      this.paint(
        'M-8 -50 Q-11 -41 -4 -29 L-6 -33 Q-5 -19 13 -10 L33 -13 L28 -53Z',
        this.blend(-51, -12, '#d1986b', milk, '#efbc90')
      );
      this.paint(
        'M-7 -33 L-1 -27 L-2 -31 L1 -23 L-5 -28Z M20 -28 L16 -21 L18 -22 L12 -17 L15 -24Z',
        '#eca87466'
      );
      if (this.tabby) {
        this.paint('M-23 -45 Q-22 -35 -13 -32 L-29 -35 M-28 -35 Q-23 -29 -17 -28 L-31 -28', p.stripe);
      }
      ctx.restore();
      this.paint(
        'M-32 -10 C-38 -32 -11 -37 -8 -15 Q-8 -11 -12 -9 C-3 -10 -3 0 -12 0 L-23 0 Q-31 -2 -32 -10',
        this.blend(-29, 0, p.fur, p.shade),
        1.8
      );
      if (this.tabby)
        this.paint(
          'M-32 -19 Q-27 -12 -20 -14 Q-27 -9 -32 -13Z M-28 -25 Q-25 -20 -20 -21 Q-24 -17 -31 -21Z',
          p.stripe
        );
      this.paint('M-31 -22 Q-25 -31 -16 -26 Q-23 -26 -27 -22 L-26 -24Z', '#ffe29b70');
      this.paw(-12, 0);
      if (groom) {
        this.paint(
          'M-13 -37 Q-17 -22 -4 -24 Q5 -25 12 -35 L6 -42 Q-3 -34 -8 -43',
          this.blend(-43, -23, p.fur, p.shade),
          1.8
        );
      } else if (pose === 'raised') {
        this.raisedPaw(-1);
      } else if (scratch) {
        this.scratch(false, reach);
      } else {
        this.paint(
          'M-7 -32 Q-9 -18 -4 -5 L8 -5 Q6 -13 8 -24 Q-4 -28 -7 -32',
          this.blend(-33, -5, p.fur, p.shade)
        );
        this.paint('M-7 -32 Q-9 -18 -4 -5 L8 -5 Q6 -13 8 -24', null, 1.8);
        if (this.tabby) this.paint('M-7 -23 Q0 -17 7 -20 L7 -16 Q-1 -15 -7 -19Z', p.stripe);
        this.paw(2, 0);
      }
      ctx.restore();
      const tilt = sin(t * 1.65) ** 9 * 0.105;
      const watch = ['watch', 'meow', 'chatter'].includes(pose);
      const angle = groom ? 0.43 + reach * 0.19 : watch ? -0.21 + tilt : tilt;
      const x = groom ? 8 : scratch ? 6 + reach ** 2 * 2 : 7 + tilt * 8;
      const y = groom ? -58 + 2.5 * sin(t * 12) : -62 + breath * 0.6;
      const turn = watch || scratch ? 1 : 0.48 + 0.24 * sin(t * 1.25);
      const bob = pose === 'chatter' ? 0.8 * sin(t * 37) : pose === 'meow' ? 1.1 * sin(t * 7) : 0;
      this.head(x, y - bob - (pose === 'surprise' ? 5 : 0), angle, look === 'front' ? 0 : turn, look === 'back');
      if (groom) this.paw(10, -31 + reach * 2, false, -0.2);
    }

    sleep() {
      const { ctx, p, breath } = this;
      ctx.save();
      ctx.scale(1, 1 + breath * 0.024);
      const shape = 'M-46 -16 C-52 -38 -28 -55 -8 -53 C12 -52 34 -43 34 -21 Q23 0 -14 -1 Q-42 -1 -46 -16Z';
      this.paint(shape, this.blend(-54, -5, p.light, p.fur, p.shade), 2);
      if (this.tabby) {
        ctx.save();
        ctx.clip(curve(shape));
        this.paint(
          'M-46 -41 Q-41 -27 -32 -24 L-49 -30 M-37 -49 Q-35 -37 -24 -34 Q-29 -41 -27 -53 M-24 -55 Q-21 -45 -13 -42 L-15 -57',
          p.stripe
        );
        ctx.restore();
      }
      this.paw(32, -2);
      this.paw(19, -1.5);
      ctx.save();
      ctx.translate(17, -24);
      ctx.scale(0.95, 0.88);
      this.head(0, 0, 0.17, 0.1);
      ctx.restore();
      this.tail(-40, -21, 'curl');
      ctx.restore();
    }

    roll() {
      const { ctx, t, p } = this;
      const twist = sin(t * 3);
      ctx.save();
      ctx.translate(-7, -21);
      ctx.rotate(0.06 * twist);
      this.tail(-27, 4, 'low');
      for (const side of [-1, 1]) {
        const wave = sin(t * 5 + side);
        this.leg(19 * side, 0, (25 + wave * 4) * side, -20 + wave * 4, side < 0, true);
      }
      this.oval(0, 0, 38, 21, this.blend(-20, 20, p.light, p.fur, p.shade), 2);
      if (this.tabby) {
        this.paint(
          'M-29 1 Q-26 13 -15 16 L-18 2 M-10 5 Q-11 13 -6 20 Q-2 17 -2 5 M4 3 Q5 19 10 18 L14 3',
          p.stripe
        );
      }
      this.oval(2, -6 + twist * 3, 29, 13, this.blend(-12, 14, milk, '#efbc90'));
      this.head(41, -6, 0.77 + 0.31 * twist, 0.3);
      for (const side of [-1, 1]) {
        const wave = sin(t * 5 - side);
        const x = side * (13 + wave * 3);
        const y = -13 + side * twist * 7;
        const limb = new Path2D();
        limb.moveTo(20 * side, 4);
        limb.quadraticCurveTo(side * 26, -16, x, y);
        this.paint(limb, null, 17);
        this.paint(limb, null, 13.4, this.blend(y - 3, 10, p.light, p.fur, p.shade));
        this.oval(x, y, 7.6, 8.5, milk, 1.8);
        this.oval(x, y + 2, 4, 3.2, '#ec9289');
        for (const toe of [-1, 0, 1]) {
          this.oval(x + 3.8 * toe, y - 4 + toe * toe, 1.55, 1.8, '#ec9289');
        }
      }
      ctx.restore();
    }

    standing(look) {
      const { ctx, p, pose, phase, t, breath } = this;
      const jump = pose === 'jump';
      const sprint = pose === 'sprint';
      const stalk = pose === 'stalk';
      const rub = pose === 'rub';
      const play = pose === 'play';
      const sniff = pose === 'sniff';
      const eat = pose === 'eat';
      const knead = pose === 'knead';
      const wash = pose === 'wash';
      const action = sin(t * 7);
      const walking = pose === 'walk' || stalk;
      const extension = jump ? sin(phase * PI) : sprint ? cos(phase) : 0;
      const stretch = 1 + extension * 0.12;
      const bounce = walking
        ? 1.45 * cos(phase * 2)
        : sprint
          ? 2 * cos(phase * 2) + 3 * sin(phase)
          : breath * 0.68;
      const back = (stalk ? -24 : -36) - bounce + (jump ? 8 - 7 * extension : 0);
      const drop = eat || sniff ? 8 : play || knead ? 6 + 3 * action : rub ? -3 : sprint ? 6 * sin(phase) : 0;
      const foot = (rear, far) => {
        const d = rear ? -1 : 1;
        const x = d * 21 * stretch + (far ? 3 : -3);
        const y = back + (rear ? 0 : drop) + 1;
        let fx = x;
        let fy = far ? -4 : 0;
        if (walking) {
          const cycle = phase + (far ? PI : 0) + (rear ? 1.48 : 0);
          fx += cos(cycle) * (stalk ? 9 : 15);
          fy += Math.min(0, sin(cycle)) * (stalk ? 5 : 10);
        } else if (sprint) {
          // Au galop les pattes avant touchent le sol, puis les postérieures prennent le relais.
          const cycle = phase + (far ? 0.24 : -0.24) + (rear ? PI : 0);
          fx += cos(cycle) * 17 + max(0, extension) * d * 6 + (far ? 4 : -1);
          fy -= 10 * max(0, 0.5 - sin(cycle)) + 4 * max(0, extension);
        } else if (jump) {
          fx += d * (rear ? 27 : 33) * extension + (far ? 4 : -3);
          fy -= extension * (rear ? 11 : 12);
        } else if (!rear && !far && play) {
          fx += 29 + 10 * action;
          fy -= 6 + 5.5 * sin(t * 7 + 1.5);
        } else if (!rear && knead) {
          const press = action * (far ? 1 : -1);
          fx += 11 + 5 * press;
          fy -= 4.5 - 4.5 * press;
        }
        this.leg(x, y, fx, fy, rear, far);
      };

      if (jump) {
        ctx.translate(0, back);
        ctx.rotate(-0.32 * sin(phase * PI * 2));
        ctx.translate(0, -back);
      }
      this.tail(-31 * stretch, back - 3, jump || sprint || stalk ? 'low' : 'up');
      foot(true, true);
      foot(false, true);
      ctx.save();
      ctx.translate(0, back);
      ctx.transform(stretch, drop / 50, 0, 1, 0, drop * 0.5);
      const body =
        'M-35 5 C-46 -16 -26 -24 -9 -18 Q4 -15 20 -19 C37 -23 44 6 29 14 L25 13 C16 22 -21 17 -35 5Z';
      this.paint(body, this.blend(-20, 16, p.light, p.fur, p.fur, p.shade), 2);
      ctx.save();
      ctx.clip(curve(body));
      if (this.tabby) {
        this.paint(
          'M-34 -21 Q-31 -7 -21 -7 L-26 -21 M-17 -22 Q-17 -9 -9 -5 Q-11 -14 -9 -22 M-6 -22 Q-5 -10 2 -9 L3 -21 M8 -21 Q6 -8 16 -3 L14 -25',
          p.stripe
        );
      }
      this.paint(
        'M-35 -11 Q-27 -22 -13 -18 Q-24 -18 -27 -14 L-27 -16Z M-23 -12 L-19 -15 L-21 -12Z',
        '#fff1be80'
      );
      this.paint(
        'M-22 14 Q-2 14 12 9 Q23 6 20 -10 L42 -11 L42 23 L-27 21Z',
        this.blend(0, 21, milk, '#e8a976')
      );
      ctx.restore();
      ctx.restore();
      foot(true, false);
      foot(false, false);
      let hx = 30 * stretch;
      let hy = back - 12 + drop;
      let turn = 0.94;
      let angle = 0;
      if (eat || sniff) {
        hx += 9 + (sniff ? 4 * sin(t * 4) : 0);
        hy = -24 + 1.6 * sin(t * (eat ? 11 : 5));
        angle = 0.48;
      } else if (rub) {
        hx += 7 * sin(t * 3);
        hy += 5 * sin(t * 3 + 0.8);
        angle = -0.32 * cos(t * 3);
        turn = 0.45;
      } else if (knead) {
        hx += 4;
        hy += 3;
        angle = 0.28;
      } else if (wash) {
        hx += 9 + 2.5 * sin(t * 8);
        hy += 4 * sin(t * 8);
        angle = -0.61 + 0.17 * cos(t * 8);
      } else if (stalk || play) {
        hy += 4;
        angle = 0.13;
      } else if (jump) {
        angle = (phase - 0.5) * 0.5 + 0.12 * sin(phase * PI * 2);
      } else if (sprint) {
        angle = sin(phase) * 0.1;
        hx += 4;
        hy += 5;
      }
      this.head(hx, hy, angle, look === 'front' ? 0 : turn, look === 'back');
    }
  }

  window.drawCat = (ctx, { skin = 'miso', pose = 'idle', t = 0, phase = 0, dir = 1, look, onNose, onHead, tailOutline }) => {
    ctx.save();
    ctx.scale(dir, 1);
    const cat = new Cat(ctx, skin, t, pose, phase);
    cat.onNose = onNose;
    cat.onHead = onHead;
    cat.tailOutline = tailOutline;
    if (pose === 'sleep') cat.sleep();
    else if (pose === 'roll') cat.roll();
    else if (['idle', 'groom', 'watch', 'scratch', 'raised', 'meow', 'chatter', 'surprise'].includes(pose)) cat.seated(look);
    else cat.standing(look);
    ctx.restore();
  };

  window.drawPortrait = (ctx, skin = 'miso', t = 0) => {
    ctx.save();
    ctx.scale(1.4, 1.4);
    new Cat(ctx, skin, t, 'portrait', 0).head(0, 8, 0, 0);
    ctx.restore();
  };
})();
