(() => {
  const ink = '#4b3027';
  const ivory = '#fff5d3';
  const paths = new Map();

  function paint(ctx, geometry, fill, stroke, width = 1.2) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(geometry);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke(geometry);
    }
  }

  function path(ctx, d, fill, stroke, width) {
    if (!paths.has(d)) paths.set(d, new Path2D(d));
    paint(ctx, paths.get(d), fill, stroke, width);
  }

  function oval(ctx, x, y, rx, ry, fill, stroke, width, angle = 0) {
    const geometry = new Path2D();
    geometry.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    paint(ctx, geometry, fill, stroke, width);
  }

  function gradient(ctx, x1, y1, x2, y2, ...colors) {
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }

  function rollOver(ctx, age) {
    const f = Math.max(0, Math.min(1, age / 0.32, (2 - age) / 0.28));
    const turn = f * f * (3 - 2 * f);
    ctx.translate(0, -17 * Math.sin(Math.PI * turn));
    ctx.rotate(Math.PI * turn + 0.09 * turn * Math.sin(13 * age));
    return turn;
  }

  function mousePaws(ctx, t, turn) {
    for (const [x, side] of [[4, -1], [16, 1], [-3, -1], [21, 1]]) {
      ctx.save();
      ctx.translate(x, 8);
      ctx.rotate(-side * 0.25 + 0.25 * Math.sin(12 * t + x));
      const length = turn * (x === 4 || x === 16 ? 16 : 10);
      oval(ctx, 0, length / 2, 3.3, length / 2 + 1, '#c2b5ae', ink);
      oval(ctx, 0, length, 4, 4.5, '#fff0d6', ink);
      oval(ctx, 0, length + 0.4, 2.4, 2.5, '#ec8684');
      ctx.restore();
    }
  }

  function mouse(ctx, t, { action, roll }) {
    const turn = roll == null ? 0 : rollOver(ctx, roll);
    if (action) {
      ctx.translate(0, -3 * Math.abs(Math.sin(t * 15)));
      ctx.rotate(0.13 * Math.sin(t * 21));
    }
    ctx.save();
    ctx.translate(-7, 3);
    const beat = t % 3;
    const wag = beat < 0.8 ? Math.sin(beat * Math.PI / 0.8) * Math.sin(beat * Math.PI * 5) : 0;
    ctx.rotate(action ? 0.32 * Math.sin(t * 16) : 0.36 * wag);
    const string = 'M0 0 C-15 -1 -14 15 -31 10 C-46 5 -40 -9 -35 -6 Q-31 -4 -35 -1';
    path(ctx, string, null, ink, 4);
    path(ctx, string, null, '#ffc981', 2);
    ctx.setLineDash([1, 2.4]);
    path(ctx, string, null, '#ac5e40', 1.2);
    ctx.restore();
    path(
      ctx,
      'M-8 3 Q-24 5 -33 -7 L-29 -6 Q-37 -11 -37 -19 Q-11 -20 -8 3Z',
      gradient(ctx, -35, -20, -15, 3, '#ffb095', '#ee4168', '#a02648'),
      ink
    );
    path(ctx, 'M-9 3 Q-20 -5 -34 -16 M-20 -5 l-2 -6 M-23 -8 l-6 0', null, '#ffe4ba', 1);
    path(ctx, 'M-8 1 Q-26 -9 -20 -21 Q-10 -19 -9 -11 L-11 -12 Q-7 -8 -8 1Z', '#ef7a43', ink);
    path(ctx, 'M-9 2 L-18 -16', null, ivory, 1);
    oval(ctx, 22, -9, 6, 8, '#b8aca9', ink);
    path(
      ctx,
      'M-10 5 C-9 -12 7 -16 19 -10 Q24 -8 34 3 Q38 8 24 11 C12 16 -12 15 -10 5Z',
      gradient(ctx, 4, -10, 0, 14, '#fff3d4', '#b6b0ad', '#83787b', '#57474a'),
      ink,
      1.6
    );
    path(ctx, 'M5 10 Q22 11 31 1 L35 5 Q28 14 5 10', '#fce3cc');
    ctx.setLineDash([2.4, 3]);
    path(ctx, 'M-8 3 Q7 -3 25 -2', null, '#654f52', 1.5);
    path(ctx, 'M-7 4 Q7 -2 23 -1', null, ivory, 0.9);
    ctx.setLineDash([]);
    oval(ctx, 11, -9, 7.3, 9.5, '#dcd4cb', ink, 1.3, -0.5);
    oval(ctx, 12, -9, 4.3, 6, '#e98680', '#b56861', 0.8, -0.5);
    oval(ctx, 23, 0, 2.7, 2.9, '#281e20');
    oval(ctx, 24, -1, 1, 1, ivory);
    oval(ctx, 34, 4, 3, 2.8, '#e34d64', ink);
    path(ctx, 'M30 6 l-4 8 M28 5 l-7 5 M31 7 l1 6', null, '#443330', 0.9);
    if (turn > 0.25) mousePaws(ctx, t, turn);
  }

  function water(ctx, t, action) {
    path(
      ctx,
      'M-44 -10 L-49 8 C-51 33 51 33 49 8 L44 -10Z',
      gradient(ctx, -48, 0, 49, 0, '#285268', '#3f8596', '#66bfc4', '#96d4d0', '#3f8795'),
      ink,
      1.5
    );
    path(ctx, 'M-49 9 C-47 29 47 29 49 9 Q47 26 0 26 Q-46 26 -49 9', '#263c4b93');
    path(ctx, 'M-49 7 C-43 27 43 27 49 7', null, '#f2d896', 1.3);
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.3;
      ctx.save();
      ctx.translate(Math.sin(a) * 47, Math.cos(a) * 16 - 2);
      ctx.rotate(-a * 0.46);
      ctx.scale(Math.cos(a), 1);
      oval(ctx, 0, 0, 1.5, 1.5, ivory);
      oval(ctx, -4.5, -0.5, 1.3, 3.2, ivory, null, 0, -0.8);
      oval(ctx, 4.5, -0.5, 1.3, 3.2, ivory, null, 0, 0.8);
      ctx.restore();
    }
    oval(ctx, 0, -10, 44.6, 16, ivory, ink, 1.3);
    oval(ctx, 0, -10, 40.8, 13.2, gradient(ctx, 0, -23, 0, -9, '#175568', '#72c1c9'), '#846b4d', 1);
    oval(ctx, 0, -7, 39.4, 10.1, gradient(ctx, 0, -16, 0, 3, '#59abbb', '#a4e7e5', '#55b6cf'));
    for (let i = 0; i < 2; i++) {
      const wave = (t * (action ? 2.5 : 0.48) + i * 0.5) % 1;
      oval(
        ctx,
        -3,
        -7,
        3 + 30 * wave,
        1 + 8 * wave,
        null,
        'rgba(255,255,255,' + (1 - wave) * (action ? 1 : 0.45) + ')',
        1.3
      );
    }
    ctx.translate(1.7 * Math.sin(t * 2), 0.5 * Math.sin(t * 4));
    path(ctx, 'M-34 -8 q4 -4 13 -4 M-29 -6 l4 -1 M12 -1 q15 -1 20 -5 M16 -12 l5 0', null, '#fffbea', 1.7);
    ctx.translate(24, -10);
    const glint = 1 + Math.sin(t * 3) * 0.45;
    ctx.scale(glint, glint);
    path(ctx, 'M0 -5 Q0 0 4 0 Q0 0 0 5 Q0 0 -4 0 Q0 0 0 -5Z', 'white');
  }

  function butterfly(ctx, t, { roll }) {
    const turn = roll == null ? 0 : rollOver(ctx, roll);
    const beat = t * 18 + Math.sin(t * 5);
    const spread = 0.62 + 0.38 * Math.sin(beat);
    ctx.rotate(0.25 * Math.sin(t * 4));
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * (spread + (1 - spread) * turn), 1);
      ctx.rotate(Math.cos(beat) * 0.17);
      path(ctx, 'M0 -1 C20 -11 23 14 13 16 C6 19 1 11 0 -1Z', '#412627', ink);
      path(ctx, 'M1 0 C12 -6 21 5 13 12 Q6 17 1 0Z', '#f78b2a');
      path(ctx, 'M2 0 Q10 5 11 13 M2 0 Q10 1 16 6 M2 0 L6 11', null, '#602e1b', 1);
      path(ctx, 'M1 1 C2 -7 17 -24 25 -20 Q30 -13 21 -1 Q17 4 1 1Z', '#442829', '#372327');
      path(
        ctx,
        'M1 0 Q8 -13 20 -17 Q18 -12 22 -10 Q18 2 1 0',
        gradient(ctx, 18, -16, 8, 1, '#ffc83d', '#ff8b23', '#db4e15')
      );
      path(ctx, 'M1 0 L19 -11 M5 -2 Q10 -4 17 -3 M10 -6 Q14 -12 11 -14 M16 -8 L21 -7', null, '#582724', 1);
      oval(ctx, 22, -14, 1.7, 2.3, ivory);
      for (const [x, y] of [
        [21, -19],
        [25, -11],
        [23, -6],
        [21, -3],
        [18, 0],
        [17, 9],
        [14, 13],
        [11, 15],
      ]) {
        oval(ctx, x, y, 0.85, 0.85, ivory);
      }
      path(ctx, 'M0 -5 Q3 -14 7 -16', null, ink, 1);
      ctx.restore();
    }
    oval(ctx, 0, 1, 1.7, 9, ink);
    oval(ctx, 0, -6, 2.1, 2.3, ink);
    if (turn > 0.25) {
      for (const side of [-1, 1]) {
        for (const y of [-3, 1, 5]) {
          ctx.save();
          ctx.translate(0, y);
          ctx.scale(side, 1);
          ctx.rotate(0.22 * Math.sin(16 * t + y));
          path(ctx, 'M0 0l6 3 2 11', null, ink, 2);
          oval(ctx, 8, 14, 1.7, 1.9, '#ffe095', ink);
          ctx.restore();
        }
      }
    }
  }

  function sparrow(ctx, t, flying) {
    const flap = Math.sin(t * 26);
    const breath = Math.sin(t * 4) * 0.45;
    if (!flying) {
      const legs = 'M-3 10 L-6 20 L0 21 M10 10 L7 20 L14 21 M-6 20 l-4 1 M7 20 l-4 1';
      path(ctx, legs, null, ink, 2.3);
      path(ctx, legs, null, '#e49057', 1.1);
    } else {
      ctx.rotate(0.28);
      ctx.save();
      ctx.translate(4, -6);
      ctx.rotate(flap * 1.1);
      path(ctx, 'M-8 0 Q-10 -19 6 -35 Q11 -24 10 -6 L5 3Z', '#886349', ink);
      ctx.restore();
    }
    ctx.translate(0, breath);
    ctx.save();
    ctx.translate(-13, 5);
    ctx.rotate(flying ? 0.15 : Math.max(0, Math.cos(2.4 * t)) ** 15 * 0.3);
    path(ctx, 'M2 -5 Q-11 0 -24 2 L-22 5 L-23 7 Q-13 9 2 4Z', '#704436', ink);
    path(ctx, 'M-20 4 L-6 2 M-18 6 L-9 5', null, '#c39264', 1);
    ctx.restore();
    path(
      ctx,
      'M-20 7 Q-12 -10 2 -12 Q18 -16 24 -5 Q28 13 10 16 Q-7 17 -20 7Z',
      gradient(ctx, 8, -7, 1, 17, '#ffefc7', '#ffe8c7', '#b58a6a'),
      ink,
      1.5
    );
    ctx.save();
    ctx.translate(13, -10);
    const tilt = flying ? -0.24 : Math.max(0, Math.cos(t * 2.8)) ** 12 * 0.35;
    ctx.rotate(tilt);
    path(
      ctx,
      'M-14 3 C-12 -18 13 -17 14 -1 Q13 3 10 5 L4 12 L1 8 Q-9 7 -14 3',
      gradient(ctx, 0, -13, -6, 3, '#cea677', '#a85328', '#763823'),
      ink
    );
    path(ctx, 'M-12 0 Q-6 -9 12 -5 L11 4 L3 9 Q-8 8 -12 0', '#ffedca');
    path(ctx, 'M-7 -1 Q3 -6 12 -3 Q15 4 7 11 L5 7 L1 9 L2 2 Q-4 3 -7 -1', '#442620');
    oval(ctx, -4, 4, 3, 1.5, '#db8a53');
    path(ctx, 'M12 -3 L21 1 L11 4Z', '#dc8f48', ink, 1.1);
    path(ctx, 'M12 0 L20 1', null, '#71402e', 0.9);
    const blink = Math.cos(t * 2.1) > 0.992 ? 0.13 : 1;
    oval(ctx, 5, -2, 3, 3 * blink, '#22171a', '#fbd092', 0.8);
    if (blink === 1) oval(ctx, 6, -3, 1.1, 1.1, 'white');
    ctx.restore();
    ctx.translate(3, -5);
    if (flying) {
      ctx.rotate(0.54 + 1.34 * flap);
      ctx.scale(1.48, 1.12);
    }
    path(
      ctx,
      'M3 5 Q-1 -9 -17 1 L-30 10 L-24 10 L-26 13 Q-1 14 3 5',
      gradient(ctx, -9, -1, -6, 13, '#d2803e', '#904527', '#563530'),
      ink,
      1.4
    );
    path(ctx, 'M-24 11 L-12 7 M-21 12 L-9 9 M-3 1 l-4 2 M-9 2 l-4 2', null, '#dfaa72', 1.2);
    path(ctx, 'M-16 2 Q-14 7 -7 9 M-10 0 Q-7 4 -3 5', null, '#ffe5ae', 1.7);
  }

  function pigeon(ctx, t, { wet, wave, tuck = 0, peek }) {
    const edge = '#2c334a';
    const legs = 'M-6 10L-7 21l6 1m-6 -1l-4 1 M7 11L6 21l7 1m-7 -1l-4 1';
    path(ctx, legs, null, '#732e47', 3.2);
    path(ctx, legs, null, '#ff93a3', 1.8);
    ctx.translate(0, 0.5 * Math.sin(t * 4));
    path(ctx, 'M-8 0L-40 7L-38 12L-14 11Z', '#495471', edge);
    path(ctx, 'M-35 7l2 5h4l-2 -6Z', edge);
    if (wet) ctx.scale(1.09, 1);
    path(ctx, 'M-24 6Q-14 -12 5 -11L19 -15C36 7 12 30 -24 6Z',
      gradient(ctx, 22, -11, 0, 18, '#e1eaef', '#a8bbce', '#627697'), edge, 1.4);
    if (wet) {
      path(ctx, 'M-20 1l-3 -7 7 3 -2 -6 15 3 M20 -9l7 6 -4 1 4 5 -6 4',
        '#a8bbce', edge);
    }
    ctx.save();
    if (peek) ctx.scale(-1, 1);
    ctx.translate(12 - 11 * tuck, -12 + 4 * tuck + (wet ? 3 : 0));
    ctx.rotate(1.7 * tuck + 0.26 * Math.max(0, Math.cos(t * 2.7)) ** 9);
    ctx.scale(1 - 0.26 * tuck, 1 - 0.26 * tuck);
    path(ctx, 'M-12 8C-5 0 -12 -15 3 -15Q15 -15 13 -4L10 0L13 11Q-2 15 -12 8Z',
      gradient(ctx, 0, -13, -4, 12, '#7f99b9', '#42567c', '#348c89', '#755383'), edge);
    path(ctx, 'M-6 5q6 5 13 1M-3 9l4 1', null, '#a0e3c9', 1.1);
    path(ctx, 'M12 -8Q19 -7 21 -3L11 -3Z', '#d2a3a0', edge);
    oval(ctx, 12, -7, 2.6, 1.6, ivory);
    const blink = Math.cos(t * 2.1) > 0.992;
    oval(ctx, 5, -7, 3.1, blink ? 0.4 : 3.1, '#20192c', '#ffbc68', 1.1);
    if (!blink) oval(ctx, 6, -8, 1.1, 1.1, 'white');
    ctx.restore();
    if (wave) {
      ctx.translate(3, -4);
      ctx.rotate(0.97 + 0.72 * Math.sin(t * 8));
      ctx.scale(1.23, 1);
      ctx.translate(-3, 4);
    } else if (tuck) {
      ctx.translate(6 * tuck, -5 * tuck);
      ctx.rotate(0.27 * tuck);
      ctx.scale(1 + 0.1 * tuck, 1 + 0.45 * tuck);
    }
    path(ctx, 'M-31 9Q-14 -14 2 -5C10 2 6 13 -16 11L-26 12L-24 10Z',
      gradient(ctx, 0, -7, -5, 12, '#d4e0ea', '#9cacc6', '#627798'), edge, 1.4);
    path(ctx, 'M-19 1l3 9h4l-4 -11Z M-12 -3l4 13 4 -1 -4 -13Z', '#3b4966');
    path(ctx, 'M-3 -3l3 1M-1 1l3 1M-22 6l-4 2', null, '#f2f4ff', 1);
  }

  function cushion(ctx, t, blue) {
    const piping = blue ? '#24595e' : '#93402a';
    path(ctx, 'M-73 1Q-82 -17 -63 -12Q-10 -25 62 -13Q83 -19 73 0Q82 22 58 16Q0 24 -57 16Q-80 22 -73 1Z',
      gradient(ctx, 0, -20, 0, 19, ...(blue ? ['#a8e1d7', '#479895', '#226063'] :
        ['#ffda88', '#e79150', '#a74528'])), piping, 2);
    path(ctx, 'M-72 3Q0 17 72 3', null, '#ffe4aa', 1.8);
    for (const x of [-45, -16, 16, 45]) oval(ctx, x, -4, 3, 1.6, piping);
  }

  function feather(ctx, t, { nose = 0 }) {
    ctx.rotate(-0.49 + 1.13 * nose);
    const shape = 'M-18 0 Q-23 -7 -9 -9 L-10 -7 L-5 -10 Q13 -13 28 1 Q21 6 9 7 L6 5 L7 7 Q-10 10 -13 5 L-16 6Z';
    if (nose) path(ctx, shape, null, ivory, 4.5);
    path(
      ctx,
      shape,
      gradient(ctx, 0, -10, 0, 8, '#f1ebda', '#9c9d9f', '#4b526b'),
      '#594133'
    );
    path(ctx, 'M2 -10 L8 0 L2 8 L-4 8 L2 0 L-4 -10Z M13 -7 L17 0 L13 7 L9 7 L13 0 L8 -9Z', '#363750');
    path(ctx, 'M-23 -5 Q-18 -6 -11 1 L-19 -1 L-11 3 Q-16 8 -23 6 L-18 3Z', '#eee2cf');
    path(ctx, 'M-28 3 Q-7 -1 23 1', null, '#88674e', 2.1);
    path(ctx, 'M-28 2 Q-7 -2 23 1', null, ivory, 1.5);
    path(ctx, 'M-10 -6 L-5 -2 M5 -7 L8 -3 M12 -3 L14 -1 M-11 5 L-7 2', null, '#ffeed485', 0.9);
  }

  const props = { mouse, water, butterfly, sparrow, pigeon, cushion, feather };
  window.drawProp = (ctx, type, t, action = false) => {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    props[type](ctx, t, action);
    ctx.restore();
  };
})();
