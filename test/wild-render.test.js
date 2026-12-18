'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

let browser, page;
before(async () => {
  browser = await chromium.launch();
  page = await browser.newPage({ offline: true, viewport: { width: 1000, height: 1000 } });
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await page.goto(pathToFileURL('index.html').href);
  await page.evaluate(() => {
    window.begin = (id, wild = true) => {
      startWild(id, wild, 18);
      wildSession.intro = 2;
      return wildSession.round;
    };
    window.advance = (r, seconds) => {
      for (let i = 0; i < Math.round(60 * seconds); i++) r.tick(1 / 60);
    };
    window.wildCtx = document.querySelector('#wild canvas').getContext('2d');
    window.bounds = (draw, y = 0, height = 1000) => {
      wildCtx.clearRect(0, 0, 1000, 1000);
      draw();
      const pixels = wildCtx.getImageData(0, y, 1000, height).data;
      let left = 1000, right = 0, bottom = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (!pixels[i + 3]) continue;
        left = Math.min(left, i / 4 % 1000);
        right = Math.max(right, i / 4 % 1000);
        bottom = y + Math.floor(i / 4000);
      }
      return [left, right, bottom];
    };
    // Observer les appels sans remplacer le dessin du jeu.
    window.trace = (obj, method, draw) => {
      const original = obj[method], calls = [];
      obj[method] = function (...args) {
        const { a, b, d, e, f } = wildCtx.getTransform();
        calls.push({ args, a, b, d, x: e, y: f, stroke: wildCtx.strokeStyle, width: wildCtx.lineWidth });
        return original.apply(this, args);
      };
      try { draw(); } finally { obj[method] = original; }
      return calls;
    };
  });
});
after(async () => browser?.close());

test('ballon · la première flèche reprend le glissé, y compris aux deux bords', async () => {
  const targets = await page.evaluate(() => {
    const r = begin('balloon'), result = [];
    for (const [x, key] of [[800, 'ArrowLeft'], [-300, 'ArrowRight'], [1300, 'ArrowLeft']]) {
      wildInput('down', 500, 300);
      wildInput('move', x, 300);
      wildInput('up', x, 300);
      wildCtx.canvas.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      result.push([r.target, wildSession.cursor]);
    }
    return result;
  });
  assert.deepEqual(targets, [[745, 745], [197, 197], [803, 803]]);
});

test('chaussettes · à l’intro et au rappel, la main vise une chaussette visible', async () => {
  const distances = await page.evaluate(() => {
    const r = begin('socks');
    return [1, 2].map((intro) => {
      wildSession.intro = intro;
      if (intro === 2) advance(r, 4.2);
      let socks;
      const circles = trace(DreamArt.prototype, 'oval', () => { socks = trace(window, 'flyingSock', drawWild); });
      const tip = circles.find(({ args }) => args[2] === 42 && args[3] === 42);
      return Math.min(...socks.map(({ args }) => Math.hypot(args[1] - tip.x, args[2] - tip.y)));
    });
  });
  assert.ok(distances.every((d) => d < 1), distances.join());
});

test('chaussettes · patte dans la colonne et halo sur la seule prise possible à moins de 180', async () => {
  const marks = await page.evaluate(() => {
    const r = begin('socks');
    advance(r, 3);
    r.socks = [310, 465, 525].map((x, i) => ({ ...r.socks[i], x, y: 250 + i * 120 }));
    function cursor(x) {
      wildInput('move', x, 500, 'key');
      const ovals = trace(DreamArt.prototype, 'oval', drawWild);
      const paw = ovals.find((o) => o.args[2] === 45 && o.args[3] === 45);
      const halos = ovals.filter(({ args }) => args[0] > 0 && args[2] >= 100 && args[2] === args[3]);
      return [paw.x, ...halos.map(({ args }) => args.slice(0, 2))];
    }
    const marks = [cursor(705), cursor(480)];
    wildInput('down', 480, 500, 'key');
    marks.push(r.socks.map((s) => s.x));
    return marks;
  });
  assert.deepEqual(marks, [[705], [480, [465, 370]], [310, 525]]);
});

test('chaussettes · la boîte de la pile ensevelie laisse libres les deux boutons', async () => {
  const [left, right, bottom] = await page.evaluate(() => {
    const r = begin('socks');
    advance(r, 32.5);
    return bounds(() => r.drawCrown(new DreamArt(wildCtx), r.washer.x, r.washer.y, 487));
  });
  assert.ok(right > left && bottom > 700);
  assert.ok(left >= 340 && right <= 660, [left, right, bottom].join());
});

test('chaussettes · le dixième flop ne déplace ni ne retourne les huit voisines', async () => {
  const [before, after] = await page.evaluate(() => {
    const r = begin('socks', false);
    const floor = () => trace(window, 'foldedSock', drawWild).slice(0, 9)
      .map(({ args: [, x, y, color, mirror] }) => [x, y, color, mirror % 2]);
    while (r.floor.length < 9 && !r.ending) r.tick(1 / 60);
    const first = r.floor[0], old = floor();
    while (r.floor[0] === first && !r.ending) r.tick(1 / 60);
    return [old.slice(1), floor().slice(0, 8)];
  });
  assert.equal(after.length, 8);
  assert.deepEqual(after, before);
});

test('chaussettes · la géante garde sa taille pendant la prise et sur la pile', async () => {
  const [flight, catchSize, width] = await page.evaluate(() => {
    const r = begin('socks');
    advance(r, 0.6);
    const scale = () => trace(window, 'flyingSock', drawWild).at(-1).args[5];
    const start = scale();
    r.input('down', r.socks[0].x, r.socks[0].y, 'pointer');
    const caught = scale();
    advance(r, 0.4);
    const strokes = trace(wildCtx, 'stroke', drawWild);
    return [start, caught, Math.max(...strokes.filter((s) => s.stroke === '#462d58').map((s) => Math.abs(s.a)))];
  });
  assert.ok(flight > 1.4 && flight === catchSize && width > 1.4);
});

test('chaussettes · mouvement réduit sans bond, secousse ni rotation', async () => {
  const frames = await page.evaluate(() => {
    const r = begin('socks');
    r.reduced = true;
    return [0.6, 0.65, 29].map((dt) => {
      advance(r, dt);
      let socks, strokes;
      const [machine] = trace(window, 'washerArt', () => {
        socks = trace(window, 'flyingSock', () => { strokes = trace(wildCtx, 'stroke', drawWild); });
      });
      const angles = socks.map(({ args }) => args[4]);
      for (const s of strokes) if (s.stroke === '#462d58') angles.push(s.b);
      return [machine.args.slice(1), angles];
    });
  });
  for (const [washer, turns] of frames) {
    assert.deepEqual(washer, [220, 765, 0, 0, 0]);
    assert.ok(turns.length && turns.every((a) => a === 0));
  }
});

test('chaussettes · un liseré clair détache la queue de Plume du salon', async () => {
  const rim = await page.evaluate(() => {
    const r = begin('socks');
    r.skin = 'plume';
    advance(r, 32.4);
    const strokes = trace(wildCtx, 'stroke', () => r.drawPile(new DreamArt(wildCtx), 487));
    return strokes.some((s) => s.width > 15.4 && s.stroke.startsWith('#fff'));
  });
  assert.ok(rim);
});

test('chaussettes · salon redessiné seulement au changement de taille ou de version', async () => {
  const counts = await page.evaluate(() => {
    const r = begin('socks');
    const frames = () => trace(window, 'laundryRoom', () => { drawWild(); drawWild(); }).length;
    const warm = frames();
    wildCtx.canvas.width += 10;
    const resized = frames();
    r.wild = false;
    const changed = frames();
    resizeWild();
    return [warm, resized, changed];
  });
  assert.deepEqual(counts, [0, 1, 1]);
});

test('ballon fou · Miso se dégonfle, les deux chats atterrissent et Plume reste plate une demi-seconde', async () => {
  const [start, flight, flat, still, end] = await page.evaluate(() => {
    const r = begin('balloon');
    return [30, 0.75, 0.8, 0.4, 0.5].map((dt) => {
      advance(r, dt);
      return trace(window, 'drawCat', drawWild).map(({ args, a, b, d, x, y }) =>
        ({ skin: args[1].skin, width: Math.hypot(a, b), height: d, x, y }));
    });
  });
  const miso = (frame) => frame.find((c) => c.skin === 'miso');
  const plume = (frame) => frame.find((c) => c.skin === 'plume');
  assert.ok(miso(start) && miso(flight) && miso(flight).width < miso(start).width);
  for (const frame of [flat, still]) {
    assert.ok(Math.abs(plume(frame).width - 3.2) < 0.1 && Math.abs(plume(frame).height - 1) < 0.1);
  }
  assert.ok(plume(end).height > 2 && miso(end).y > 760 && Math.abs(miso(end).x - plume(end).x) > 160);
});

test('ballon · les plumes passent derrière Plume', async () => {
  const layers = await page.evaluate(() => {
    const r = begin('balloon', false);
    advance(r, 31.7);
    return trace(wildCtx, 'stroke', drawWild).map((s) => s.stroke);
  });
  assert.ok(layers.includes('#b69bbe') && layers.lastIndexOf('#b69bbe') < layers.indexOf('#242029'));
});

test('ballon · la gerbe du cerf-volant vieillit, même à la transition vers la finale', async () => {
  const ages = await page.evaluate(() => {
    const r = begin('balloon', false);
    advance(r, 29.7);
    r.kites = [{ x: r.x, y: r.y, vx: 357 }];
    return [0.05, 0.2, 0.1, 0.6].map((dt) => {
      advance(r, dt);
      const burst = trace(DreamArt.prototype, 'burst', drawWild)
        .find(({ args }) => args[0] === 0 && args[1] === 0);
      return burst?.args[2] ?? null;
    });
  });
  assert.ok(ages[0] >= 0 && ages[1] > ages[0] && ages[2] > ages[1], ages.join());
  assert.ok(ages[3] === null || ages[3] >= 0.85);
});

test('ballon · en portrait les bulles entrent par le bord du canevas et en paysage les cerfs-volants le traversent', async () => {
  const result = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('2d');
    return [false, true].map((wild) => {
      const r = begin('balloon', wild);
      g.canvas.width = 100;
      g.canvas.height = 220;
      g.setTransform(0.1, 0, 0, 0.1, 0, 60);
      r.draw(g);
      r.tick(1 / 60);
      const [bubble] = trace(window, 'fishBubble', () => r.draw(g));
      const y = bubble.args[2];
      g.canvas.width = 220;
      g.canvas.height = 100;
      g.setTransform(0.1, 0, 0, 0.1, 60, 0);
      r.draw(g);
      while (!r.kites.length && !r.ending) r.tick(1 / 60);
      const kite = r.kites[0], dir = Math.sign(kite.vx);
      function distance() {
        const [drawn] = trace(window, 'paperKite', () => r.draw(g));
        return (drawn.args[1].x - 500) * dir;
      }
      const entry = -distance();
      let exit = 0;
      while (r.kites.includes(kite) && !r.ending) {
        if ((kite.x - 500) * dir > 500) exit = distance();
        r.tick(1 / 60);
      }
      return [wild ? y > 1665 : y < -665, entry, exit];
    });
  });
  for (const [outside, entry, exit] of result) assert.ok(outside && entry > 1200 && exit > 1250, result.join());
});

test('ballon fou · les toits sont réellement retournés et la piste de la lune reste sombre et continue', async () => {
  const [normal, flipped, red] = await page.evaluate(() => {
    function orientation(wild) {
      const r = begin('balloon', wild);
      advance(r, 0.1);
      return trace(window, 'balloonRoofs', () => r.draw(wildCtx))[0].d;
    }
    const a = orientation(false), b = orientation(true);
    const pixels = wildCtx.getImageData(222, 60, 556, 10).data;
    return [a, b, Math.max(...pixels.filter((_, i) => i % 4 === 0))];
  });
  assert.ok(normal > 0 && flipped < 0);
  assert.ok(red < 130, String(red));
});

test('les derniers objets restent dessinés au premier instant du gag', async () => {
  const visible = await page.evaluate(() => {
    const s = begin('socks');
    advance(s, 30);
    const socks = trace(window, 'flyingSock', drawWild);
    const b = begin('balloon');
    advance(b, 30);
    b.bubbles.push({ x: 200, y: 435 });
    b.kites.push({ x: 740, y: 510, vx: -357 });
    return [socks.length, trace(window, 'fishBubble', drawWild).length, trace(window, 'paperKite', drawWild).length];
  });
  assert.ok(visible.every((count) => count > 0), visible.join());
});

test('fin du gag · plus aucune gerbe active avant les étoiles', async () => {
  const effects = await page.evaluate(() => ['socks', 'balloon'].map((id) => {
    const r = begin(id);
    advance(r, 32.45);
    return trace(DreamArt.prototype, 'burst', drawWild)
      .filter(({ args }) => args[2] >= 0 && args[2] < burstDuration).length;
  }));
  assert.deepEqual(effects, [0, 0]);
});

test('ballon fou · au réveil, les boutons en portrait laissent les deux chats visibles', async () => {
  const bounds = await page.evaluate(() => {
    const r = begin('balloon');
    advance(r, 32.45);
    const art = new DreamArt(wildCtx);
    art.cloud = () => {};
    return window.bounds(() => r.drawLanding(art, 0), 768, 164);
  });
  assert.ok(bounds[0] >= 340 && bounds[1] <= 660 && bounds[1] > bounds[0], bounds.join());
});

test('chaussettes ordinaires · la cible de démonstration reste à côté du chat', async () => {
  const distance = await page.evaluate(() => {
    begin('socks', false);
    wildSession.intro = 1;
    const [cat] = trace(window, 'drawCat', drawWild);
    const [sock] = trace(window, 'flyingSock', drawWild);
    return Math.abs(sock.args[1] - cat.x);
  });
  assert.ok(distance > 185, String(distance));
});

test('ballon · mêmes gestes et graine, même score en carré, portrait et paysage', async () => {
  const scores = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('2d');
    return [false, true].map((wild) => [[1000, 1000], [1000, 2200], [2200, 1000]].map(([w, h]) => {
      const r = begin('balloon', wild);
      g.canvas.width = w;
      g.canvas.height = h;
      g.translate((w - 1000) / 2, (h - 1000) / 2);
      r.draw(g);
      for (let i = 0; i < 60; i++) {
        r.input('move', [185, 413, 805][i % 3]);
        advance(r, 0.5);
      }
      return r.score;
    }));
  });
  for (const [square, portrait, landscape] of scores) {
    assert.deepEqual([portrait, landscape], [square, square]);
  }
});

test('boum · en mouvement réduit les étincelles de la frappe pâlissent sur place', async () => {
  const frames = await page.evaluate(() => {
    const r = begin('disco', false);
    r.reduced = true;
    advance(r, 1.25);
    r.input('down', 500, 801, 'pointer');
    return [0.1, 0.7].map((age) => {
      r.elapsed = r.tapped + age;
      const stars = [];
      const sparkle = DreamArt.prototype.sparkle;
      DreamArt.prototype.sparkle = function (x, y, size, color) {
        if (color === '#ffda54') stars.push({ x, y, size, alpha: this.g.globalAlpha });
        sparkle.call(this, x, y, size, color);
      };
      try { drawWild(); } finally { DreamArt.prototype.sparkle = sparkle; }
      return stars;
    });
  });
  const [early, late] = frames;
  assert.equal(early.length, 4);
  assert.deepEqual(late.map(({ x, y, size }) => [x, y, size]), early.map(({ x, y, size }) => [x, y, size]));
  assert.ok(late.every(({ alpha }, i) => alpha > 0 && alpha < early[i].alpha));
});

test('Jacques a dit · en finale réduite les deux chats changent de hauteur sans glisser', async () => {
  const frames = await page.evaluate(() => {
    const r = begin('simon');
    r.reduced = r.ending = true;
    return [1.15, 1.95, 2.04, 2.4].map((time) => {
      r.finale = time;
      return trace(window, 'drawCat', drawWild).map(({ x, y }) => [x, y]);
    });
  });
  assert.equal(frames[0].length, 2);
  assert.deepEqual(frames[0], frames[1]);
  assert.deepEqual(frames[2], frames[3]);
  assert.ok(frames[2].every(([, y], i) => y > frames[1][i][1]));
});

test('la souris sans bouton guide le ballon seul et laisse la fusée au repos', async () => {
  await page.evaluate(() => { begin('balloon'); });
  await page.mouse.move(800, 520);
  const target = await page.evaluate(() => wildSession.round.target);
  await page.evaluate(() => { begin('rocket'); });
  await page.mouse.move(250, 520);
  const rocket = await page.evaluate(() => [wildSession.cursor, wildSession.round.held]);
  assert.equal(target, 800);
  assert.deepEqual(rocket, [500, false]);
});

test('méli-mélo · la souris sans bouton traverse le rideau du ballon', async () => {
  await page.evaluate(() => advance(begin('medley'), 2 * 8.2 + 7.2));
  await page.mouse.move(735, 520);
  const target = await page.evaluate(() => {
    advance(wildSession.round, 1);
    return wildSession.round.part.target;
  });
  assert.equal(target, 735);
});

test('GIF du rêve · la caméra ne saute pas entre deux images', async (t) => {
  const gif = readFileSync('press/velours-reve-10s.gif');
  const { gaps, duration } = await page.evaluate(async (data) => {
    const decoder = new ImageDecoder({ type: 'image/gif', data: Uint8Array.fromBase64(data) });
    await decoder.tracks.ready;
    const width = 160, height = 90;
    const g = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.filter = 'grayscale(1)';
    const gaps = [];
    let previous, duration = 0;
    for (let frameIndex = 0; frameIndex < decoder.tracks.selectedTrack.frameCount; frameIndex++) {
      const { image } = await decoder.decode({ frameIndex });
      g.drawImage(image, 0, 0, width, height);
      duration += image.duration;
      image.close();
      const pixels = g.getImageData(0, 0, width, height).data;
      if (previous) {
        let sum = 0;
        for (let i = 0; i < pixels.length; i += 4) sum += Math.abs(pixels[i] - previous[i]);
        gaps.push(sum / (width * height));
      }
      previous = pixels;
    }
    decoder.close();
    return { gaps, duration };
  }, gif.toString('base64'));
  assert.equal(duration, 10_000_000);
  const max = Math.max(...gaps);
  const p95 = gaps.toSorted((a, b) => a - b)[Math.ceil(gaps.length * 0.95) - 1];
  t.diagnostic(`Image ${gaps.indexOf(max) + 1}, écart maximal ${max.toFixed(3)}, P95 ${p95.toFixed(3)}`);
  assert.ok(max < 1.3 * p95, 'Le pic dépasse de 30 % les mouvements rapides du GIF');
});

test('le nuage suit la date malgré un ancien tirage et repropose le même rêve fou', async () => {
  const { expected, played } = await page.evaluate(() => {
    $('#wild').close();
    startPlaying();
    Object.assign(game.state, { week: 2, weekDay: 3, evening: true });
    const expected = tonightDream(game.state);
    const old = expected.id === 'stack' ? 'rocket' : 'stack';
    game.state.applied[eventKey(game.state, 'wild-' + old)] = true;
    openPanel('moon');
    const played = [];
    for (let i = 0; i < 2; i++) {
      $('[data-act=dream]').click();
      played.push({ id: wildSession.dream.id, wild: wildSession.round.wild });
      wakeWild();
    }
    return { expected, played };
  });
  assert.equal(expected.wild, true);
  assert.deepEqual(played, [expected, expected]);
});
