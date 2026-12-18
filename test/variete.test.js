'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser.close());

async function openGame(t, viewport = { width: 390, height: 844 }) {
  const page = await browser.newPage({ viewport, hasTouch: true, offline: true, locale: 'fr-FR' });
  t.after(() => page.close());
  page.setDefaultTimeout(10000);
  await page.addInitScript(() => { Math.random = () => 0.4; });
  await page.goto(pathToFileURL('index.html').href);
  await page.evaluate(async () => {
    await document.fonts.ready;
    startPlaying();
    setSpeed(0);
    resize();
  });
  return page;
}

test('réveil en portrait : centrer le duo s’il tient et garder la vue sinon', async (t) => {
  const page = await openGame(t);
  const midpoints = await page.evaluate(() => {
    const view = $('#view');
    const center = () => (view.scrollLeft + view.clientWidth / 2) * W / view.scrollWidth;
    game.state.mouseBag = [360, 610];
    game.wake();
    followCat();
    const first = center();
    game.cat.x = 1300;
    followCat(true);
    const before = center();
    game.wake();
    followCat();
    return [first, before, center()];
  });
  assert.ok(Math.abs(midpoints[0] - (815 + 610) / 2) < 2, String(midpoints));
  assert.equal(midpoints[1], midpoints[2]);
});

test('la pastille indique aussi une souris rognée, puis disparaît au recentrage, au flair et à la chasse', async (t) => {
  const page = await openGame(t);
  for (const x of [360, 610, 1230]) {
    await page.evaluate((x) => {
      game.state.mouse = x;
      followCat(true);
      refreshSpots();
    }, x);
    const badge = page.locator('#edge');
    assert.ok(await badge.isVisible(), String(x));
    const box = await badge.boundingBox();
    assert.ok(box && box.width >= 45 && box.height >= 45, String(x));
    assert.ok(x === 1230 ? box.x > 320 : box.x < 20);
    assert.equal(await badge.getAttribute('aria-label'), await page.locator('[data-spot=mouse]').getAttribute('aria-label'));
    await badge.tap();
    await page.waitForFunction((x) => {
      const v = $('#view');
      return Math.abs(x * v.scrollWidth / W - v.scrollLeft - v.clientWidth / 2) < 2;
    }, x);
    await badge.waitFor({ state: 'hidden' });
  }
  for (const mode of ['scent', 'hunt']) {
    await page.evaluate((mode) => {
      game.scent = mode === 'scent';
      if (mode === 'hunt') game.begin(game.cat, 'mouse');
      $('#view').scrollLeft = 0;
      refreshSpots();
    }, mode);
    assert.ok(await page.locator('#edge').isHidden());
  }
});

async function featherScene(page, variant) {
  await page.evaluate((variant) => {
    game.state.weekDay = 2;
    game.state.j1 = variant;
    game.state.minutes = 1440 + morning + 124 * dayRate;
    game.cat.stats.play = 20;
    game.cat.idle = 3;
    game.tick(0.01);
    refreshSpots();
    renderHUD();
    paint(game, 0);
  }, variant);
}

test('J2 : la patte mène au pigeon caché, le toucher ne lance pas la sortie', async (t) => {
  const page = await openGame(t);
  await featherScene(page, 'hide');
  const pigeon = page.locator('.pigeon-hit');
  assert.ok(await pigeon.isVisible());
  assert.equal(await page.locator('#edge').getAttribute('aria-label'), await pigeon.getAttribute('aria-label'));
  await page.locator('#edge').tap();
  await page.waitForFunction(() => Math.abs($('.pigeon-hit').getBoundingClientRect().left +
    $('.pigeon-hit').getBoundingClientRect().width / 2 - innerWidth / 2) < 2);
  const scene = await page.locator('#scene').boundingBox();
  const tap = () => page.touchscreen.tap(scene.x + 1215 * scene.width / 1672, scene.y + 203 * scene.height / 941);
  await tap();
  await page.evaluate(() => { game.tick(1); refreshSpots(); });
  await tap();
  assert.deepEqual(await page.evaluate(() => {
    game.tick(2);
    return [game.state.feather.touches, game.state.feather.nose, game.cat.room, game.cat.steps.length];
  }), [2, 'miso', 'salon', 0]);
  await page.evaluate(() => { game.state.appointmentDone = true; refreshSpots(); });
  assert.ok(await pigeon.isHidden());
});

test('J2 sur la terrasse : la cible suit le pigeon et disparaît à la fin de la scène', async (t) => {
  const page = await openGame(t);
  await page.evaluate(() => { game.cat.room = 'terrasse'; });
  await featherScene(page, 'hide');
  const center = await page.evaluate(() => {
    const b = $('.pigeon-hit');
    return [b.offsetLeft + b.offsetWidth / 2, b.offsetTop + b.offsetHeight / 2];
  });
  assert.ok(Math.abs(center[0] - 862) <= 1 && Math.abs(center[1] - 180) <= 1);
  await page.evaluate(() => { game.state.minutes = 1440 + morning + 180 * dayRate; refreshSpots(); });
  assert.ok(await page.locator('.pigeon-hit').isHidden());
});

// Conserver la cible et la distance du défilement sans dépendre de l'animation du navigateur.
async function tapEdge(page) {
  await page.evaluate(() => {
    const view = $('#view');
    view.scrollTo = ({ left }) => { view.scrollLeft = left; };
  });
  await page.locator('#edge').tap();
  await page.evaluate(() => {
    delete $('#view').scrollTo;
    refreshSpots();
  });
}

test('J2 : la plume prime sur la souris, reste tactile et ne cède pas l’appui à la pensée', async (t) => {
  const page = await openGame(t);
  await featherScene(page, 'follow');
  assert.ok(await page.locator('#thought').isHidden());
  assert.ok(await page.locator('.pigeon-hit').isHidden());
  const feather = page.locator('.feather-hit');
  assert.equal(await page.locator('#edge').getAttribute('aria-label'), await feather.getAttribute('aria-label'));
  const box = await feather.boundingBox();
  assert.ok(box.width >= 45 && box.height >= 45);
  await tapEdge(page);
  assert.equal(await page.locator('#edge').getAttribute('aria-label'), 'Suivre la balle dans la cour');
  await feather.tap();
  assert.equal(await page.evaluate(() => game.state.feather.touches), 1);
  await page.evaluate(() => { game.state.appointmentDone = true; refreshSpots(); renderHUD(); });
  assert.ok(await page.locator('#thought').isVisible());
});

test('resize conserve la plume à taille égale et reconstruit sa cible tactile à la rotation', async (t) => {
  const page = await openGame(t);
  await featherScene(page, 'follow');
  const feather = await page.evaluateHandle(() => $('.feather-hit'));
  assert.ok(await page.evaluate((before) => {
    resize();
    return $('.feather-hit') === before;
  }, feather));

  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction((before) => !before.isConnected, feather);
  const box = await page.locator('.feather-hit').boundingBox();
  assert.ok(box.width >= 45 && box.width < 46 && box.height >= 45 && box.height < 46);
});

test('la cible de la plume suit son dessin sans déborder des 80 × 64 du décor', async (t) => {
  const page = await openGame(t, { width: 1280, height: 720 });
  await featherScene(page, 'follow');
  assert.ok(await page.locator('#edge').isHidden());
  const rect = await page.evaluate(() => {
    const b = $('.feather-hit');
    const { x, y } = featherPosition(game);
    return [b.offsetWidth, b.offsetHeight, Math.round(b.offsetLeft + 40 - x), Math.round(b.offsetTop + 32 - y)];
  });
  assert.deepEqual(rect, [80, 64, 0, 0]);
});

test('le pigeon cesse de battre de l’aile dès que la plume est sur le nez', async (t) => {
  const page = await openGame(t);
  await featherScene(page, 'follow');
  const waves = await page.evaluate(() => {
    const draw = window.drawProp;
    const waves = [];
    window.drawProp = (g, id, time, pose) => {
      if (id === 'pigeon') waves.push(pose.wave);
      draw(g, id, time, pose);
    };
    paint(game, 0);
    for (let i = 0; i < 3; i++) game.touchFeather();
    paint(game, 0);
    window.drawProp = draw;
    return waves;
  });
  assert.deepEqual(waves, [true, false]);
});

test('sur le museau de Plume, la plume laisse l’œil dégagé et reste bordée de clair', async (t) => {
  const page = await openGame(t);
  await featherScene(page, 'follow');
  const pixels = await page.evaluate(() => {
    game.swap();
    for (let i = 0; i < 3; i++) game.touchFeather();
    game.tick(1);
    ctx.save();
    ctx.fillStyle = '#171724';
    ctx.fillRect(0, 0, 160, 160);
    ctx.translate(50, 80);
    ctx.scale(2, 2);
    noseFeather(game);
    ctx.restore();
    const light = (x, y, w, h) => ctx.getImageData(x, y, w, h).data.filter((v, i) => i % 4 === 0 && v > 220).length;
    return [light(62, 44, 18, 31), light(52, 74, 100, 65)];
  });
  assert.equal(pixels[0], 0, 'œil');
  assert.ok(pixels[1] > 600, 'liseré sur la truffe');
  await page.evaluate(() => { delete game.state.feather.toss; paint(game, 0); });
});

test('après un raté, le halo accompagne le prochain bond et disparaît à la prise', async (t) => {
  const page = await openGame(t);
  const halos = await page.evaluate(() => {
    game.begin(game.cat, 'mouse');
    const halo = () => {
      renderHUD();
      return !!$('#actions .halo');
    };
    const before = halo();
    game.pounce();
    game.tick(3);
    const after = halo();
    game.pounce();
    return [before, after, halo()];
  });
  assert.deepEqual(halos, [false, true, false]);
});

test('pendant la roulade, le papillon a les ailes ouvertes au niveau de son ombre', async (t) => {
  const page = await openGame(t);
  const [height, spread] = await page.evaluate(() => {
    game.cat.room = 'terrasse';
    game.begin(game.cat, 'butterfly');
    game.pounce();
    game.tick(1);
    const draw = window.drawProp;
    let height;
    window.drawProp = (g, id, time, pose) => {
      if (id === 'butterfly') height = g.getTransform().f;
      draw(g, id, time, pose);
    };
    paint(game, 0);
    window.drawProp = draw;
    ctx.clearRect(0, 0, 100, 100);
    ctx.save();
    ctx.translate(50, 50);
    draw(ctx, 'butterfly', 1, { roll: 1 });
    ctx.restore();
    const cols = new Set();
    ctx.getImageData(0, 0, 100, 100).data.forEach((v, i) => {
      if (i % 4 === 3 && v > 100) cols.add(Math.floor(i / 4) % 100);
    });
    return [height, cols.size];
  });
  assert.ok(height >= 585 && height <= 605, String(height));
  assert.ok(spread >= 48, String(spread));
});

test('390 × 844 : la pastille mène au maître et l’orteil rejoue la farce sans repasser par le panneau', async (t) => {
  const page = await openGame(t);
  await page.evaluate(() => {
    game.state.weekDay = 3;
    game.state.minutes = 2880 + morning;
    game.state.mouse = 360;
    refreshSpots();
    renderHUD();
    paint(game, 0);
  });
  const edge = page.locator('#edge');
  const human = page.locator('[data-spot=human]');
  assert.equal(await edge.getAttribute('aria-label'), 'Aller voir le maître');
  await tapEdge(page);
  assert.equal(await edge.getAttribute('aria-label'), 'Suivre la balle dans la cour');
  const b = await human.boundingBox();
  assert.ok(b.x >= 0 && b.x + b.width <= 391);
  await human.tap();
  const advance = (dt) => page.evaluate((dt) => {
    setSpeed(0);
    game.tick(dt);
    followCat();
    refreshSpots();
    renderHUD();
    paint(game, 0);
    return [game.state.human.hat, !!game.state.human.ball, game.cat.task?.id, $('#toast').textContent];
  }, dt);
  await advance(2);
  assert.equal(await page.locator('[data-action=humanCheek]').textContent(), 'La joue');
  await page.locator('[data-action=humanPaw]').tap();
  assert.deepEqual((await advance(4)).slice(0, 2), ['miso', true]);
  const toe = page.locator('.toe-hit');
  const box = await toe.boundingBox();
  assert.ok(box.width >= 45 && box.height >= 45 && box.x >= 0 && box.x + box.width <= 390);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  assert.deepEqual(await advance(1.2), [null, true, 'humanPaw', 'Atchoum\u00a0!']);
  assert.ok((await human.boundingBox()).x + b.width <= 391, 'le journal rentre à nouveau dans le cadre');
  assert.deepEqual((await advance(3)).slice(0, 2), ['miso', true]);
  await page.locator('.paper-hit').tap();
  assert.deepEqual((await advance(3)).slice(0, 2), [null, true]);
});

async function atPouf(page, day = 3) {
  await page.evaluate((day) => {
    game.state.weekDay = day;
    game.state.minutes = (day - 1) * 1440 + morning;
    game.state.mouse = 360;
    game.go(game.cat, 'human');
    game.tick(2);
    followCat(true);
    refreshSpots();
    renderHUD();
  }, day);
}

test('pendant toute la farce, un seul journal ouvert reste tenu en haut, même au lancer', async (t) => {
  const page = await openGame(t);
  await atPouf(page);
  const gaps = await page.evaluate(() => {
    suggest(game)[1].run();
    const gaps = [];
    // Examiner les tracés envoyés au canevas, avant toute rasterisation.
    const fill = ctx.fill;
    let pages, hand;
    ctx.fill = function (path) {
      if (path && this.fillStyle === '#ffefc6') pages.push(this.getTransform());
      if (path && this.fillStyle === '#ffcb99' && this.isPointInPath(path, 1640, 850)) hand = true;
      return fill.apply(this, arguments);
    };
    for (let frame = 0; frame < 228; frame++) {
      pages = [];
      hand = false;
      humanArt.paint(game, false);
      humanArt.paint(game, true);
      if (pages.length !== 1 || pages[0].e < 1500 || pages[0].f > 850 || !hand) gaps.push(frame);
      game.tick(1 / 60);
    }
    return gaps;
  });
  assert.equal(gaps.length, 0, 'Premières images sans journal tenu · ' + gaps.slice(0, 5));
});

test('la pastille quitte le maître dès le premier appui et laisse le pouf tranquille après le lancer', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(() => {
    game.state.weekDay = 3;
    game.state.minutes = 2880 + morning;
    game.state.mouse = 360;
    const edge = $('#edge');
    const view = $('#view');
    view.scrollLeft = 0;
    refreshSpots();
    const before = !edge.hidden && edge.ariaLabel;
    game.go(game.cat, 'human');
    refreshSpots();
    const touched = edge.hidden;
    game.tick(2);
    suggest(game)[1].run();
    const framed = view.scrollLeft;
    game.tick(4);
    refreshSpots();
    const after = [view.scrollLeft === framed, edge.hidden];
    game.walk(game.cat, 1000, 720);
    game.tick(1);
    refreshSpots();
    const ball = !edge.hidden && edge.ariaLabel;
    $('.court-ball').click();
    game.cancel();
    refreshSpots();
    return [before, touched, ...after, ball, !edge.hidden && edge.ariaLabel];
  });
  assert.deepEqual(result, ['Aller voir le maître', true, true, true,
    'Suivre la balle dans la cour', 'Bondir sur la souris']);
});

test('l’orteil pulse dès le premier geste, puis les cibles se retirent avant le fondu', async (t) => {
  const page = await openGame(t);
  await atPouf(page);
  const result = await page.evaluate(() => {
    const pulse = () => $('.toe-hit').getAnimations({ subtree: true }).some((a) =>
      a.effect.getTiming().iterations === Infinity);
    const before = pulse();
    suggest(game)[0].run();
    refreshSpots();
    const ready = pulse();
    const at = (seconds) => {
      game.state.minutes = 2880 + morning + seconds * dayRate;
      refreshSpots();
      return [!!$('.toe-hit'), !!$('[data-spot=human]'), $('#hud').classList.contains('visiting')];
    };
    return [before, ready, at(106.2), at(106.21), at(109), at(110)];
  });
  assert.deepEqual(result, [false, true, [true, true, true], [false, false, true],
    [false, false, true], [false, false, false]]);
});

test('le pouf tient dans la scène et le journal finit son fondu à 110 s', async (t) => {
  const page = await openGame(t);
  await atPouf(page);
  const { bottom, opacity } = await page.evaluate(() => {
    let bottom = 0;
    const ellipse = ctx.ellipse;
    ctx.ellipse = function (x, y, rx, ry) {
      bottom = Math.max(bottom, this.getTransform().transformPoint({ x, y: y + ry }).y);
      return ellipse.apply(this, arguments);
    };
    const opacity = [];
    const fill = ctx.fill;
    ctx.fill = function () {
      if (this.fillStyle === '#ffefc6') opacity[opacity.length - 1] = this.globalAlpha;
      return fill.apply(this, arguments);
    };
    for (const seconds of [108, 109.4, 110]) {
      game.state.minutes = 2880 + morning + seconds * dayRate;
      opacity.push(0);
      humanArt.paint(game, false);
    }
    return { bottom, opacity };
  });
  assert.ok(bottom > 900 && bottom <= 941 && opacity[0] === 1 && Math.abs(opacity[1] - 0.5) < 0.01 &&
    opacity[2] === 0, JSON.stringify({ bottom, opacity }));
});

test('la chatouille atteint le ventre des deux chats sans toucher leur museau', async (t) => {
  const page = await openGame(t);
  await atPouf(page, 6);
  for (const skin of ['miso', 'plume']) {
    const result = await page.evaluate((skin) => {
      game.cat.skin = skin;
      delete game.state.applied[eventKey(game.state, 'human')];
      game.toeReady = false;
      game.begin(game.cat, 'humanCheek');
      const { x, y } = game.cat;
      const covered = (a, b, w, h) => ctx.getImageData(a, b, w, h).data.some((v, j) => j % 4 === 3 && v);
      let nose = 0, belly = 0;
      for (let i = 0; i < 40; i++) {
        ctx.clearRect(0, 0, W, H);
        humanArt.paint(game, true);
        if (covered(x - 15, y - 116, 59, 40)) nose++;
        if (covered(x, y - 47, 30, 30)) belly++;
        game.tick(0.02);
      }
      return { nose, belly };
    }, skin);
    assert.ok(result.nose === 0 && result.belly >= 24, skin + ' · ' + JSON.stringify(result));
  }
});

test('entre deux salves du J6 le journal remue encore, et le voile de Flairer couvre les deux mains', async (t) => {
  const page = await openGame(t);
  await atPouf(page, 6);
  const result = await page.evaluate(() => {
    const positions = new Set();
    const fill = ctx.fill;
    ctx.fill = function () {
      if (this.fillStyle === '#ffefc6') positions.add(this.getTransform().e);
      return fill.apply(this, arguments);
    };
    for (let i = 0; i < 10; i++) {
      game.tick(0.04);
      humanArt.paint(game, false);
    }
    const red = (scent) => {
      game.scent = scent;
      paint(game, 0);
      return [1438, 1541, 1642].map((x) => ctx.getImageData(x, 850, 1, 1).data[0]);
    };
    return [positions.size, red(false), red(true)];
  });
  assert.ok(result[0] > 5 && result[2].every((v, i) => v < result[1][i] * 0.7), String(result));
});

test('une bouffée au-dessus du journal signale l’éternuement même en sourdine', async (t) => {
  const page = await openGame(t);
  await atPouf(page);
  const result = await page.evaluate(() => {
    audio.mute(true);
    suggest(game)[1].run();
    const puff = (dt) => {
      game.tick(dt);
      ctx.clearRect(0, 0, W, H);
      humanArt.paint(game, false);
      humanArt.paint(game, true);
      return ctx.getImageData(1585, 644, 85, 79).data.some((v, i) => i % 4 === 3 && v > 150);
    };
    return [puff(0.3), puff(0.98), puff(1)];
  });
  assert.deepEqual(result, [false, true, false]);
});

test('le premier Atchoum attend la fin de la notice du souvenir', async (t) => {
  const page = await openGame(t);
  await atPouf(page);
  await page.clock.install();
  await page.evaluate(() => {
    suggest(game)[1].run();
    game.tick(1.2);
  });
  assert.match(await page.locator('#toast').innerText(), /Nouveau souvenir/);
  await page.clock.fastForward(3200);
  assert.equal(await page.locator('#toast').innerText(), 'Atchoum\u00a0!');
  assert.ok(await page.locator('#toast').isVisible());
});

test('la page du carnet affiche le récit du premier geste dans les deux langues', async (t) => {
  const page = await openGame(t);
  await atPouf(page);
  for (const [gesture, key] of [[1, 'memory.human.paw'], [0, 'memory.human.cheek']]) {
    await page.evaluate((gesture) => {
      game.state.human.firstGesture = null;
      delete game.state.album.human;
      suggest(game)[gesture].run();
      game.tick(8);
    }, gesture);
    for (const lang of ['fr', 'en']) {
      const expected = await page.evaluate(([lang, key]) => {
        setLanguage(lang);
        openPanel('journal');
        return t(key);
      }, [lang, key]);
      assert.ok((await page.locator('.collection .page.found').innerText()).includes(expected), expected);
      await page.evaluate(() => modal.close());
    }
  }
});

test('les cibles agrandies du salon restent disjointes aux quatre cachettes sur écran court', async (t) => {
  const page = await openGame(t, { width: 568, height: 320 });
  const conflicts = await page.evaluate(() => {
    game.state.weekDay = 3;
    game.state.minutes = 2880 + morning;
    game.go(game.cat, 'human');
    game.tick(2);
    suggest(game)[1].run();
    game.tick(4);
    const errors = [];
    for (const x of mouseSpots) {
      game.state.mouse = x;
      for (let i = 0; i < 3; i++) {
        refreshSpots();
        const zones = [$('[data-spot=human]'), $('.toe-hit'), $('.paper-hit')];
        for (const b of zones) {
          const a = b.getBoundingClientRect();
          for (const spot of document.querySelectorAll('.spot,.toe-hit,.paper-hit')) {
            if (spot === b) continue;
            const r = spot.getBoundingClientRect();
            if (a.right > r.left && r.right > a.left && a.bottom > r.top && r.bottom > a.top)
              errors.push([x, b.className, spot.dataset.spot || spot.className]);
          }
        }
        game.rng = () => i ? 0.99999 : 0;
        game.go(game.cat, 'paperBall');
        game.tick(3);
      }
    }
    return errors;
  });
  assert.deepEqual(conflicts, []);
});

test('le son de la farce respecte la sourdine, le sous-titre reste bilingue', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(() => {
    const samples = [];
    audio.unlock();
    audio.pause(false);
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      samples.push(this.buffer);
      return start.apply(this, args);
    };
    audio.mute(true);
    audio.effect('sneeze');
    const silent = samples.length;
    audio.mute(false);
    audio.effect('sneeze');
    AudioBufferSourceNode.prototype.start = start;
    const wave = samples[0].getChannelData(0);
    const peak = (a, b) => Math.max(...wave.slice(a * samples[0].sampleRate, b * samples[0].sampleRate).map(Math.abs));
    onEvent('notice', 'human.sneeze');
    const fr = $('#toast').textContent;
    setLanguage('en');
    renderToast();
    return [silent, samples.length, peak(0, 0.37), peak(0.4, 0.5), fr, $('#toast').textContent];
  });
  assert.equal(result[0], 0);
  assert.equal(result[1], 1);
  assert.ok(result[2] > 0 && result[3] > result[2]);
  assert.deepEqual(result.slice(4), ['Atchoum\u00a0!', 'Achoo!']);
});

test('la feuille en vol laisse la gamelle dégagée', async (t) => {
  const page = await openGame(t);
  const overlaps = await page.evaluate(() => {
    game.state.weekDay = 3;
    game.state.minutes = 2880 + morning;
    game.go(game.cat, 'human');
    game.tick(2);
    suggest(game)[1].run();
    game.tick(1);
    let count = 0;
    for (let i = 0; i < 24; i++) {
      game.tick(0.05);
      ctx.clearRect(0, 0, W, H);
      humanArt.paint(game, true);
      const pixels = ctx.getImageData(...places.water.hit).data;
      if (pixels.some((v, i) => i % 4 === 3 && v > 50)) count++;
    }
    return count;
  });
  assert.equal(overlaps, 0);
});

test('au pouf, même coiffé, le chat ne cache la souris dans aucune des deux cachettes voisines', async (t) => {
  const page = await openGame(t);
  await atPouf(page);
  const collisions = await page.evaluate(() => {
    const collisions = [];
    // Isoler la souris avec la taille et la position réellement choisies par le rendu.
    const mouse = document.createElement('canvas');
    mouse.width = W;
    mouse.height = H;
    const g = mouse.getContext('2d', { willReadFrequently: true });
    const draw = drawProp;
    window.drawProp = (context, id, ...args) => {
      if (id === 'mouse') {
        g.setTransform(context.getTransform());
        draw(g, id, ...args);
      }
      draw(context, id, ...args);
    };
    const area = [980, 600, 360, 110];
    for (const x of [1090, 1230]) for (const hat of [null, 'miso']) {
      game.state.mouse = x;
      game.state.human.hat = hat;
      g.reset();
      paint(game, 0);
      const toy = g.getImageData(...area).data;
      ctx.clearRect(0, 0, W, H);
      paintCat({ ...game.cat, t: game.time, onHead: hat ? humanArt.onHead : undefined }, true, game.time);
      const cat = ctx.getImageData(...area).data;
      if (!toy.some((v) => v) || toy.some((v, i) => i % 4 === 3 && v > 100 && cat[i] > 100))
        collisions.push([x, hat]);
    }
    return collisions;
  });
  assert.deepEqual(collisions, []);
});

test('390 × 844 : la pastille mène à la balle, la flaque ramène six empreintes au salon', async (t) => {
  const page = await openGame(t);
  await page.evaluate(() => {
    game.state.weekDay = 2;
    game.state.minutes = 1440 + morning + 12;
    game.state.mouse = 1230;
    game.cat.x = 1330;
    followCat(true);
    refreshSpots();
    paint(game, 0);
  });
  const edge = page.locator('#edge');
  const ball = page.locator('.court-ball');
  assert.ok(await ball.count());
  assert.equal(await edge.getAttribute('aria-label'), await ball.getAttribute('aria-label'));
  await tapEdge(page);
  assert.equal(await edge.getAttribute('aria-label'), 'Bondir sur la souris');
  await ball.tap();
  assert.equal(await page.evaluate(() => game.cat.steps.at(-1)?.mode), 'sprint');
  await page.evaluate(() => game.tick(3));
  assert.ok(await page.locator('#modal.court canvas').isVisible());
  const minutes = await page.evaluate(() => game.state.minutes);
  await page.locator('[data-court=puddle]').tap();
  await page.evaluate(() => game.tick(5));
  assert.equal(await page.evaluate(() => game.state.minutes), minutes);
  await page.evaluate(() => setSpeed(0));
  await page.locator('[data-court=in]').tap();
  await page.waitForFunction(() => !modal.open && !game.courtVisit);
  assert.deepEqual(await page.evaluate(() => {
    const view = $('#view');
    const start = game.cat.x;
    const left = view.scrollLeft;
    const trail = [];
    for (let i = 0; i < 18; i++) {
      game.tick(0.1);
      followCat();
      if (view.scrollLeft !== left) return 'caméra mobile';
      trail.push(game.prints.length);
    }
    game.tick(1);
    return [game.cat.room, start, game.cat.x, trail.includes(3), game.prints.length,
      game.state.court.visits, !!$('.court-ball')];
  }), ['salon', 90, 270, true, 6, 0, true]);
});

test('fanions, balle et truffe laissent chaque lieu, chaque souris, l’orteil et la boulette accessibles', async (t) => {
  const page = await openGame(t);
  for (const [width, height] of [[390, 844], [844, 390], [568, 320], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    const errors = await page.evaluate(() => {
      resize();
      const errors = [];
      for (const day of [3, 6]) {
        game.state.weekDay = day;
        game.state.minutes = (day - 1) * 1440 + morning;
        game.toeReady = true;
        for (const visits of [0, 1]) {
          game.state.court = { visits, favorite: null };
          for (const x of mouseSpots) {
            game.state.mouse = x;
            for (const [left, top, w, h] of paperZones) {
              for (const d of [0, 1]) {
                game.state.human.ball = { x: left + (w - 1) * d, y: top + (h - 1) * d };
                refreshSpots();
                const flags = [...document.querySelectorAll('.flag-hit')];
                if (flags.length !== (day === 6 ? 3 : 0)) return ['fanions', day, flags.length];
                const targets = [$(visits ? '.court-nose' : '.court-ball'), ...flags];
                const zones = document.querySelectorAll('.spot,.toe-hit,.paper-hit,.upper-glass,[data-spot=out] .door');
                for (const button of targets) {
                  const a = button?.getBoundingClientRect();
                  const min = !mobile && flags.includes(button) ? 84 : 45;
                  if (!a || a.width < min || a.height < min) return ['cible absente ou trop petite', button?.className, a?.width, a?.height];
                  for (const b of [...zones, ...targets]) {
                    if (button === b) continue;
                    const r = b.getBoundingClientRect();
                    if (a.right > r.left && r.right > a.left && a.bottom > r.top && r.bottom > a.top)
                      errors.push([x, visits, button.dataset.flag, b.dataset.spot || b.className]);
                  }
                }
              }
            }
          }
        }
        game.state.minutes = (day - 1) * 1440 + nightfall;
        refreshSpots();
        if ($('.court-nose,.court-ball,.flag-hit')) errors.push('nuit');
      }
      return errors;
    });
    assert.deepEqual(errors, [], width + ' × ' + height + ' ' + JSON.stringify(errors));
  }
});

test('les trois rebonds descendent vers le grave, les sons de la cour respectent la sourdine', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(() => {
    audio.unlock();
    audio.pause(false);
    const heard = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (at) {
      heard.push([at, this.playbackRate.value]);
      return start.call(this, at);
    };
    const sounds = ['stairs', 'splash', 'snuffle', 'squeak'];
    audio.mute(true);
    sounds.forEach((s) => audio.effect(s));
    const silent = heard.length;
    audio.mute(false);
    const groups = sounds.map((s) => {
      audio.effect(s);
      return heard.splice(0);
    });
    AudioBufferSourceNode.prototype.start = start;
    return { silent, groups };
  });
  assert.equal(result.silent, 0);
  const [stairs, ...others] = result.groups;
  assert.equal(stairs.length, 3);
  assert.ok(others.every((group) => group.length));
  for (const i of [1, 2]) {
    assert.ok(stairs[i][0] > stairs[i - 1][0]);
    assert.ok(stairs[i][1] < stairs[i - 1][1]);
  }
});

test('à 1280 × 720, la fiche du chat ne masque ni la balle ni les premières empreintes', async (t) => {
  const page = await openGame(t, { width: 1280, height: 720 });
  const result = await page.evaluate(() => {
    game.state.weekDay = 2;
    game.state.minutes = 1440 + morning + 12;
    refreshSpots();
    renderHUD();
    const scene = $('#scene').getBoundingClientRect();
    const point = (x, y) => [scene.left + scene.width * x / W, scene.top + scene.height * y / H];
    const visible = [454, 480, 506].every((x) =>
      document.elementFromPoint(...point(x, 757)) === $('.court-ball'));
    $('.court-ball').click();
    game.tick(3);
    const profile = $('#profile').getBoundingClientRect();
    const [x, y] = point(game.cat.x, game.cat.y);
    return { visible, feet: x > profile.right || y + 14 < profile.top };
  });
  assert.deepEqual(result, { visible: true, feet: true });
});

test('la truffe ouvre le matin du maître, le ballon ne se dégonfle qu’au geste et le carnet reste unique', async (t) => {
  const page = await openGame(t);
  await page.evaluate(() => {
    game.state.weekDay = 3;
    game.state.minutes = 2880 + morning;
    game.state.court = { visits: 2, favorite: 'cheek' };
    game.state.album.court = { name: 'Plume', skin: 'plume', week: 1, day: 2 };
    game.cat.x = 1144;
    followCat(true);
    refreshSpots();
    paint(game, 0);
  });
  await page.locator('.court-nose').tap();
  await page.evaluate(() => game.tick(4));
  await page.locator('[data-court=gate]').tap();
  assert.ok(await page.locator('[data-court=ball]').isVisible());
  assert.equal(await page.locator('[data-court=cheek]').count(), 0);
  assert.equal(await page.evaluate(() => game.state.court.visits), 2);
  await page.locator('[data-court=ball]').tap();
  await page.locator('#squeak').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#squeak').textContent(), 'Pouic\u00a0!');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem(saveKey)).court.visits), 3);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !modal.open && !game.courtVisit);
  for (const [lang, text] of [['fr', 'Il m’a donné une crêpe.'], ['en', 'He gave me a pancake.']]) {
    const pages = await page.evaluate((lang) => {
      setLanguage(lang);
      openPanel('journal');
      const found = Array.from(document.querySelectorAll('.collection .found'), (p) => p.textContent);
      const reel = epilogue();
      modal.close();
      return { found, reel };
    }, lang);
    assert.equal(pages.found.length, 1);
    assert.ok(pages.found[0].includes('Biscotte') && pages.found[0].includes(text));
    assert.ok(pages.reel.includes(text));
  }
});

test('la truffe reste une entrée de jour au flair, comme la porte de la terrasse', async (t) => {
  const page = await openGame(t);
  await page.evaluate(() => {
    game.state.weekDay = 3;
    game.state.minutes = 2880 + morning;
    game.state.court.visits = 1;
    game.scent = true;
    followCat(true);
    refreshSpots();
  });
  assert.equal(await page.locator('.court-nose').count(), 1);
  await page.locator('.court-nose').tap();
  assert.equal(await page.evaluate(() => game.scent), false);
  await page.evaluate(() => game.tick(3));
  assert.ok(await page.locator('#modal.court').isVisible());
});

test('après la proposition de la joue, toucher la balle renvoyée continue le jeu de balle', async (t) => {
  const page = await openGame(t, { width: 1280, height: 720 });
  await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    game.state.court = { favorite: 'cheek', visits: 1 };
    game.cat.stats.play = 10;
    openPanel('court');
  });
  await page.locator('[data-court=gate]').tap();
  const choices = page.locator('[data-court=ball],[data-court=cheek]');
  assert.equal(await choices.first().getAttribute('data-court'), 'cheek');
  await page.locator('[data-court=ball]').tap();
  await page.evaluate(() => { game.courtVisit.age = 1.5; courtArt.paint(game.courtVisit); });
  const canvas = await page.locator('#court').boundingBox();
  await page.touchscreen.tap(canvas.x + 693 * canvas.width / 1120, canvas.y + 349 * canvas.height / 640);
  assert.deepEqual(await page.evaluate(() => [game.state.court.favorite, game.cat.stats.play]), ['ball', 26]);
});

test('les icônes de la cour gardent chacune leur cible dans les deux orientations', async (t) => {
  const page = await openGame(t);
  await page.evaluate(() => {
    game.state.weekDay = 2;
    game.state.minutes = 1440 + morning;
    openPanel('court');
    $('[data-court=gate]').click();
  });
  for (const [width, height] of [[390, 844], [320, 568], [568, 320], [700, 700], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    const blocked = await page.evaluate(() => {
      const bad = [];
      for (const b of document.querySelectorAll('[data-court]')) {
        const icon = b.firstChild;
        const { x, y, width, height } = icon.getBoundingClientRect();
        const hit = document.elementFromPoint(x + width / 2, y + height / 2);
        // Le translate animé du panneau peut donner 44,999992 px pour une icône de 45 px.
        if (!b.contains(hit) || icon.offsetWidth < 45 || icon.offsetHeight < 45) bad.push(b.dataset.court);
      }
      return bad;
    });
    assert.deepEqual(blocked, [], width + ' × ' + height + ' ' + blocked);
  }
});

test('la pastille passe de la balle à la souris puis se cache quand les deux sont visibles', async (t) => {
  const page = await openGame(t);
  const labels = await page.evaluate(() => {
    game.state.weekDay = 2;
    game.state.minutes = 1440 + morning;
    const view = $('#view');
    function edge(x, mouse) {
      game.state.mouse = mouse;
      view.scrollLeft = x * view.scrollWidth / W;
      refreshSpots();
      return $('#edge').hidden ? null : $('#edge').ariaLabel;
    }
    return [edge(1040, 360), edge(100, 1230), edge(100, 360)];
  });
  assert.deepEqual(labels, ['Suivre la balle dans la cour', 'Bondir sur la souris', null]);
});

test('la page de Biscotte est sauvée au geste, le souvenir annoncé seulement à la sortie', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(async () => {
    game.state.weekDay = 2;
    game.state.minutes = 1440 + morning;
    $('#toast').hidden = true;
    openPanel('court');
    $('[data-court=gate]').click();
    $('[data-court=ball]').click();
    const saved = JSON.parse(localStorage.getItem(saveKey)).album.court;
    const quiet = $('#toast').hidden;
    await new Promise((resolve) => {
      modal.addEventListener('close', resolve, { once: true });
      modal.close();
    });
    return [saved.day, quiet, !$('#toast').hidden && $('#toast').textContent];
  });
  assert.deepEqual(result, [2, true, 'Nouveau souvenir · Biscotte']);
});

test('premier retour mouillé en portrait, la vitre et le souffle précèdent les six pas', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(async () => {
    game.state.weekDay = 2;
    game.state.minutes = 1440 + morning;
    runToCourt(game);
    game.tick(3);
    const v = game.courtVisit;
    v.go('puddle');
    v.go('gate');
    v.exchange('ball');
    const sounds = [];
    const emit = game.emit;
    game.emit = (type, id, detail) => {
      if (type === 'sound') sounds.push(id);
      emit(type, id, detail);
    };
    await new Promise((resolve) => {
      modal.addEventListener('close', resolve, { once: true });
      modal.close();
    });
    const view = $('#view');
    const onGlass = () => {
      const r = $('.court-nose').getBoundingClientRect();
      return r.left > 0 && r.right < view.clientWidth;
    };
    const first = onGlass();
    game.tick(1.4);
    followCat();
    const still = onGlass() && !game.prints.length && game.cat.x === 90;
    game.tick(1.1);
    followCat();
    const left = view.scrollLeft;
    game.tick(2);
    followCat();
    return [first, still, left, game.prints.length, sounds.filter((s) => s === 'snuffle').length];
  });
  assert.deepEqual(result, [true, true, 0, 6, 1]);
});

test('la cible de buée reste à gauche de Terrasse et son halo s’éteint à la visite du jour', async (t) => {
  const page = await openGame(t);
  for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    for (const lang of ['fr', 'en']) {
      const result = await page.evaluate((lang) => {
        setLanguage(lang);
        game.state.weekDay = 3;
        game.state.minutes = 2880 + morning;
        game.state.court.visits = 1;
        game.state.applied = {};
        worldKey = '';
        resize();
        refreshSpots();
        const nose = $('.court-nose').getBoundingClientRect();
        const door = $('[data-spot=out] .door').getBoundingClientRect();
        const pulses = () => $('.court-nose').getAnimations({ subtree: true }).length > 0;
        const before = pulses();
        game.state.applied['w1-d3-court'] = true;
        refreshSpots();
        return [nose.width >= 54, nose.height >= 54, nose.right < door.left,
          nose.top + nose.height / 2 > door.top + door.height / 2, before, pulses()];
      }, lang);
      assert.deepEqual(result, [true, true, true, true, true, false], width + ' ' + lang);
    }
  }
});

test('le ballon appelle le coup de patte, puis la bulle pointe vers le ballon', async (t) => {
  const page = await openGame(t);
  for (const [width, height] of [[390, 844], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    const result = await page.evaluate(() => {
      game.state.weekDay = 4;
      game.state.court.visits = 2;
      game.state.applied = {};
      openPanel('court');
      $('[data-court=gate]').click();
      const pulse = $('[data-court=ball] i').getAnimations().some((a) =>
        a.effect.getTiming().iterations === Infinity);
      $('[data-court=ball]').click();
      game.tick(0.15);
      courtArt.paint(game.courtVisit);
      const canvas = $('#court').getBoundingClientRect();
      const bubble = $('#squeak').getBoundingClientRect();
      const x = (bubble.left + bubble.width / 2 - canvas.left) / canvas.width;
      const y = (bubble.bottom - canvas.top) / canvas.height;
      const wide = innerWidth > innerHeight;
      const ballX = wide ? 0.646 : 0.53;
      // La pointe est le coin inférieur droit du carré incliné.
      const tip = () => new DOMMatrix(getComputedStyle($('#squeak'), '::after').transform)
        .transformPoint({ x: 1, y: 1 }).x;
      const first = tip();
      game.tick(1.15);
      courtArt.paint(game.courtVisit);
      return [pulse, !$('#squeak').hidden, x > ballX && x < ballX + 0.08,
        y > (wide ? 0.28 : 0.18) && y < 224 / (wide ? 640 : 880), first < 0 && tip() > 0];
    });
    assert.deepEqual(result, [true, true, true, true, true], String(width));
  }
});

test('la balle rouge et la truffe brune suivent Biscotte du salon au portail et au carnet', async (t) => {
  const page = await openGame(t);
  const icons = await page.evaluate(() => {
    game.state.weekDay = 2;
    game.state.minutes = 1440 + morning;
    game.cat.x = 1330;
    followCat(true);
    refreshSpots();
    renderHUD();
    const glyph = (selector) => $(selector)?.querySelector('svg')?.innerHTML;
    const floor = glyph('.court-ball');
    const edge = glyph('#edge');
    const yarn = glyph('#needs .need:nth-child(4)');
    const cat = glyph('[data-command=scent]');
    openPanel('court');
    const gate = glyph('[data-court=gate]');
    $('[data-court=gate]').click();
    const ball = glyph('[data-court=ball]');
    $('[data-court=ball]').click();
    openPanel('journal');
    const page = [...document.querySelectorAll('.collection .found')].find((p) => p.textContent.includes('Biscotte'));
    return [!!floor && floor !== yarn, edge === floor, ball === floor,
      !!gate && gate !== cat, page.querySelector('svg').innerHTML === gate];
  });
  assert.deepEqual(icons, [true, true, true, true, true]);
});

test('le cercle du chat laisse lisibles les six coussinets au retour de la cour', async (t) => {
  const page = await openGame(t);
  const dark = await page.evaluate(() => {
    game.state.weekDay = 2;
    game.state.minutes = 1440 + morning;
    runToCourt(game);
    game.tick(3);
    const v = game.courtVisit;
    v.go('puddle');
    v.leave();
    game.tick(1.98);
    paint(game, 0);
    return game.prints.map(({ x, y }) => {
      const area = ctx.getImageData(x - 11, y - 4, 9, 8).data;
      return area.filter((v, i) => i % 4 === 1 && v < 70 && area[i + 2] > 220).length;
    });
  });
  assert.equal(dark.length, 6);
  assert.ok(dark.every((pixels) => pixels >= 48), String(dark));
});

test('en portrait le ballon plat laisse 20 px avant les fleurs et le bord droit', async (t) => {
  const page = await openGame(t);
  const clear = await page.evaluate(() => {
    openPanel('court');
    const canvas = $('#court');
    const ctx = canvas.getContext('2d');
    const margin = Math.ceil(20 * canvas.width / canvas.clientWidth);
    // Les premiers pétales commencent à y = 425 dans le dessin à l’échelle 1.
    const flowers = () => ctx.getImageData(600, 425 * 2 - margin, canvas.width - 600, margin).data;
    const edge = () => ctx.getImageData(canvas.width - margin, 0, margin, canvas.height).data;
    const before = [flowers(), edge()];
    game.state.court.visits = 3;
    courtArt.paint(game.courtVisit);
    return [flowers(), edge()].map((area, i) => area.every((v, j) => v === before[i][j]));
  });
  assert.deepEqual(clear, [true, true]);
});

test('en portrait le ballon plat reste derrière le chat quand il revient par la porte', async (t) => {
  const page = await openGame(t);
  const same = await page.evaluate(() => {
    openPanel('court');
    const canvas = $('#court').getContext('2d');
    const face = () => canvas.getImageData(624, 840, 94, 56).data;
    const before = face();
    game.state.court.visits = 3;
    courtArt.paint(game.courtVisit);
    const after = face();
    return before.every((v, i) => v === after[i]);
  });
  assert.ok(same);
});

test('en paysage mobile le liseré des empreintes conserve deux pixels de chaque côté', async (t) => {
  const page = await openGame(t, { width: 844, height: 390 });
  const border = await page.evaluate(() => {
    const widths = [];
    game.prints.push({ x: 510, y: 680, at: game.time, angle: 0 });
    const stroke = ctx.stroke;
    ctx.stroke = function (...args) {
      const m = ctx.getTransform();
      widths.push(this.lineWidth / 2 * Math.hypot(m.a, m.b) * this.canvas.clientHeight / H);
      stroke.apply(this, args);
    };
    courtArt.salon(game);
    return widths[0];
  });
  assert.ok(border >= 2, String(border));
});

for (const [width, height] of [[1280, 720], [390, 844]]) {
  test(width + ' × ' + height + ' : du réveil du J4 à la fête, puis une nouvelle course', async (t) => {
    const page = await openGame(t, { width, height });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const result = await page.evaluate(() => {
      function frameAt(dt) {
        game.tick(dt);
        refreshSpots();
        paint(game, dt);
        renderHUD();
      }
      game.state.weekDay = 3;
      game.state.minutes = 2880 + nightfall;
      game.sleepUntilMorning();
      $('[data-act=sun]').click();
      frameAt(1.6);
      const flag = (id) => $('[data-flag="' + id + '"]');
      const view = $('#view');
      const center = (b) => {
        const r = b.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      };
      function tap(b) {
        const hit = document.elementFromPoint(...center(b));
        if (!b.contains(hit)) throw new Error('Cible masquée · ' + b.outerHTML + ' · ' + hit?.outerHTML);
        b.click();
        frameAt(0);
      }
      const initial = [...document.querySelectorAll('.flag-hit')].map((b) => b.ariaLabel);
      view.scrollLeft = game.race.flags.sofa.x * view.scrollWidth / W - view.clientWidth / 2;
      frameAt(0);
      tap(flag('sofa'));
      let edge;
      if (mobile) {
        edge = [$('#edge').dataset.glyph, $('#edge').ariaLabel];
        // Reproduire la destination du glissement sans attendre une animation CSS.
        const scroll = view.scrollTo.bind(view);
        view.scrollTo = ({ left }) => scroll({ left, behavior: 'instant' });
        tap($('#edge'));
      }
      tap(flag('scratch'));
      const order = [...game.race.order];
      const seen = new Set();
      for (let i = 0; i < 130 && game.race.running; i++) {
        frameAt(0.1);
        followCat();
        if (game.race.slide) seen.add('slide');
        if (game.state.cats.every((c) => c.pose === 'play')) seen.add('party');
        if (game.cat.pose === 'sprint') seen.add('sprint');
      }
      const reset = [...document.querySelectorAll('.flag-hit')].map((b) => b.ariaPressed);
      setLanguage('en');
      worldKey = '';
      frameAt(0);
      flag('scratch').click();
      frameAt(0);
      const label = flag('box').ariaLabel;
      flag('box').click();
      frameAt(2.5);
      save();
      setSpeed(0);
      return { initial, order, edge, seen: [...seen], reset, label, count: game.state.race.count };
    });
    assert.deepEqual(result.initial, ['Fanion du griffoir', 'Fanion du canapé', 'Fanion du carton']);
    if (width === 390) assert.deepEqual(result.edge, ['flag', 'Fanion du griffoir']);
    assert.deepEqual(result.order, ['sofa', 'scratch']);
    assert.deepEqual(result.seen, ['sprint', 'slide', 'party']);
    assert.equal(result.count, 1);
    assert.deepEqual(result.reset, ['false', 'false', 'false']);
    assert.match(result.label, /Plume’s shortcut/);
    await page.reload();
    assert.deepEqual(await page.evaluate(() => {
      startPlaying();
      setSpeed(0);
      refreshSpots();
      return [game.state.race, game.state.cats.map((c) => c.pose), game.race.order, document.querySelectorAll('.flag-hit').length];
    }), [{ count: 1, shortcut: false }, ['idle', 'idle'], [], 3]);
    assert.deepEqual(errors, []);
  });
}

test('au dérapage le chat reste devant le fanion, et la patte du carton laisse le museau libre', async (t) => {
  const page = await openGame(t, { width: 1280, height: 720 });
  const result = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    game.race.pick('sofa');
    game.race.pick('box');
    for (let i = 0; i < 80 && !game.race.slide; i++) game.tick(0.1);
    const order = [];
    const fillText = ctx.fillText;
    ctx.fillText = function (text, ...args) {
      if (Number(text) === 1) order.push('flag');
      fillText.call(this, text, ...args);
    };
    const draw = drawCat;
    window.drawCat = (g, cat) => {
      if (cat.skin === 'plume') order.push('plume');
      draw(g, cat);
    };
    paint(game, 0);
    ctx.fillText = fillText;
    window.drawCat = draw;
    for (let i = 0; i < 80 && game.race.running; i++) game.tick(0.1);
    const { x, y } = game.cat;
    game.race.pick('scratch');
    ctx.clearRect(0, 0, W, H);
    raceArt.front(game.race);
    const face = ctx.getImageData(x - 64, y - 135, 80, 65).data;
    return [order, face.some((v, i) => i % 4 === 3 && v > 200)];
  });
  assert.deepEqual(result, [['flag', 'plume'], false]);
});

test('en portrait, après le choix à droite, le départ et les deux gags restent dans la vue', async (t) => {
  const page = await openGame(t);
  const clipped = await page.evaluate(() => {
    const view = $('#view');
    const errors = [];
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    const visible = (c, scene) => {
      const x = c.x * view.scrollWidth / W - view.scrollLeft;
      if (x < 50 || x > view.clientWidth - 50) errors.push(scene);
    };
    for (let count = 0; count <= 1; count++) {
      game.clear(game.other);
      Object.assign(game.cat, { x: 600, y: 680 });
      Object.assign(game.other, { x: 770, y: 714, stand: null });
      followCat(true);
      game.race.pick('sofa');
      view.scrollLeft = view.scrollWidth;
      game.race.pick('box');
      const seen = new Set();
      for (let i = 0; i < 700 && game.race.running; i++) {
        game.tick(1 / 60);
        followCat();
        const r = game.race;
        if (r.started !== null && game.time - r.started < 0.1) visible(game.cat, 'start');
        for (const phase of ['slide', 'jump']) if (r[phase]) {
          seen.add(phase);
          visible(game.other, phase);
        }
      }
      if (!seen.has('slide') || (count === 1 && !seen.has('jump'))) errors.push('gag absent ' + count);
      if (game.race.running || game.state.race.count !== count + 1) errors.push('arrivée ' + count);
    }
    return [...new Set(errors)];
  });
  assert.deepEqual(clipped, []);
});

test('fanions en pointillé au repos après la fête, transparents de nuit, feuilles quand les deux se reposent', async (t) => {
  const page = await openGame(t, { width: 1280, height: 720 });
  const result = await page.evaluate(() => {
    function ink() {
      ctx.clearRect(0, 0, W, H);
      raceArt.floor(game.race);
      const { x, y } = game.race.flags.scratch;
      const data = ctx.getImageData(x - 50, y - 120, 115, 135).data;
      return data.reduce((sum, value, i) => sum + (i % 4 === 3 ? value : 0), 0);
    }
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    const initial = ink();
    game.race.pick('scratch');
    const selected = ink();
    game.race.pick('sofa');
    game.tick(10);
    const rest = ink();
    for (const c of game.state.cats) c.stats.calm = 25;
    game.race.pick('box');
    refreshSpots();
    const leaf = document.createElement('i');
    leaf.innerHTML = icon('leaf');
    const leaves = [...document.querySelectorAll('.race-leaf')].map((e) => e.innerHTML === leaf.innerHTML);
    game.tick(2.1);
    refreshSpots();
    game.state.minutes = 4320 + nightfall;
    return [initial, selected, rest, ink(), leaves, !!$('.race-leaf')];
  });
  const [initial, selected, rest, night, leaves, lingering] = result;
  assert.ok(selected !== initial && rest === initial && night > 0 && night < initial / 2);
  assert.deepEqual(leaves, [true, true]);
  assert.equal(lingering, false);
});

test('les sons de la course, de la lune et du soleil sont audibles et respectent la sourdine', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(() => {
    audio.unlock();
    audio.pause(false);
    const buffers = [];
    const play = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      buffers.push(this.buffer);
      return play.apply(this, args);
    };
    const results = [];
    for (const sound of ['plant', 'whistle', 'slide', 'cardboard', 'moon', 'sun']) {
      buffers.length = 0;
      audio.mute(true);
      audio.effect(sound);
      const muted = buffers.length;
      audio.mute(false);
      audio.effect(sound);
      results.push([muted, buffers.some((b) => b.getChannelData(0).some((n) => Math.abs(n) > 0.05))]);
    }
    AudioBufferSourceNode.prototype.start = play;
    return results;
  });
  assert.deepEqual(result, Array(6).fill([0, true]));
});

test('en portrait, les trois plantations du J4 sont visibles à tour de rôle puis la caméra revient', async (t) => {
  const page = await openGame(t);
  const seen = await page.evaluate(() => {
    const view = $('#view');
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    game.wake();
    const seen = [];
    const inside = (p) => Math.abs(p.x * view.scrollWidth / W - view.scrollLeft - view.clientWidth / 2);
    for (let i = 0; i < 240; i++) {
      game.tick(1 / 60);
      followCat();
      const flags = Object.values(game.race.flags);
      if (game.race.planted > seen.length) seen.push(inside(flags[seen.length]) <= view.clientWidth / 2 - 45);
    }
    return [...seen, inside(game.cat) < 70];
  });
  assert.deepEqual(seen, [true, true, true, true]);
});

test('en portrait, avant la première course le fanion le plus proche prime sur la balle, puis passe en dernier', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    const v = $('#view');
    v.scrollLeft = 1040 * v.scrollWidth / W - v.clientWidth / 2;
    const label = () => { refreshSpots(); return $('#edge').ariaLabel; };
    const first = label();
    const period = getComputedStyle($('#edge')).animationDuration;
    game.state.race.count = 1;
    const ball = label();
    game.courtTouched = true;
    game.state.mouse = 360;
    const mouse = label();
    game.state.mouse = 1090;
    return [first, period, ball, mouse, label()];
  });
  assert.deepEqual(result, ['Fanion du canapé', '0.8s', 'Suivre la balle dans la cour', 'Bondir sur la souris', 'Fanion du canapé']);
});

test('le toucher au-dessus du fanion ouvre le panneau de Plume en portrait', async (t) => {
  const page = await openGame(t);
  const [x, y] = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    game.clear(game.other);
    Object.assign(game.other, { x: 619, y: 600, stand: null });
    // Garder le même cadrage si ResizeObserver intervient entre la mesure et le toucher.
    game.cat.dir = -1;
    followCat(true);
    refreshSpots();
    const box = $('[data-flag=sofa]').getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2];
  });
  assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).className, [x, y]), 'cat-hit');
  await page.touchscreen.tap(x, y);
  assert.equal(await page.locator('#content h1').textContent(), 'Plume');
  assert.equal(await page.evaluate(() => game.race.order.length), 0);
});

test('les trois tissus au repos sont or et opaques, le premier plan reste libre', async (t) => {
  const page = await openGame(t);
  const pixels = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    const sample = () => Object.values(game.race.flags).map(({ x, y }) =>
      [...ctx.getImageData(x + 6, y - 68, 1, 1).data]);
    ctx.clearRect(0, 0, W, H);
    raceArt.floor(game.race);
    const floor = sample();
    ctx.clearRect(0, 0, W, H);
    raceArt.front(game.race);
    return [floor, sample()];
  });
  assert.deepEqual(pixels, [Array(3).fill([255, 203, 67, 255]), Array(3).fill([0, 0, 0, 0])]);
});

test('la pastille du raccourci montre la patte de Plume même si un autre fanion est plus proche', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    game.state.race.count = 1;
    game.race.pick('sofa');
    const v = $('#view');
    v.scrollLeft = 850 * v.scrollWidth / W - v.clientWidth / 2;
    refreshSpots();
    const edge = $('#edge');
    const style = getComputedStyle(edge.querySelector('svg'));
    return [edge.ariaLabel, style.backgroundColor, style.color, getComputedStyle(edge).animationDuration];
  });
  assert.deepEqual(result, [await page.locator('[data-flag=box]').getAttribute('aria-label'),
    'rgb(49, 45, 57)', 'rgb(255, 255, 255)', '0.8s']);
});

test('la caméra garde la spectatrice dans le champ tant que le meneur le permet', async (t) => {
  const page = await openGame(t);
  const missed = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    game.other.stats.calm = 30;
    game.race.pick('scratch');
    game.race.pick('box');
    const v = $('#view');
    const scale = v.scrollWidth / W;
    const margin = (c) => v.clientWidth / 2 - Math.abs(c.x * scale - v.scrollLeft - v.clientWidth / 2);
    const errors = [];
    for (let i = 0; i < 700 && game.race.running; i++) {
      game.tick(1 / 60);
      followCat();
      if (game.race.started === null) continue;
      if (margin(game.cat) < 55) errors.push('meneur');
      if (Math.abs(game.cat.x - game.other.x) * scale + 60 + 100 * scale <= v.clientWidth &&
          margin(game.other) < 59) errors.push('spectatrice');
    }
    return [...new Set(errors)];
  });
  assert.deepEqual(missed, []);
});

test('la fête dessine des confettis tricolores au-dessus des chats pendant 1,2 s', async (t) => {
  const page = await openGame(t);
  const colors = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    game.race.pick('scratch');
    game.race.pick('sofa');
    for (let i = 0; i < 110 && game.race.cheerAt === null; i++) game.tick(0.1);
    function sample(dt) {
      game.tick(dt);
      ctx.clearRect(0, 0, W, H);
      raceArt.front(game.race);
      const data = ctx.getImageData(300, 240, 650, 200).data;
      const rgb = new Set();
      for (let i = 0; i < data.length; i += 4)
        if (data[i + 3] === 255) rgb.add((data[i] << 16) + (data[i + 1] << 8) + data[i + 2]);
      return [0xd9342f, 0xffcb43, 0x3fa7d6].filter((c) => rgb.has(c));
    }
    return [sample(0.55), sample(0.7)];
  });
  assert.deepEqual(colors, [[0xd9342f, 0xffcb43, 0x3fa7d6], []]);
});

test('la truffe sur la vitre est brune avec deux petites narines basses', async (t) => {
  const page = await openGame(t);
  const [center, left, right, cheek] = await page.evaluate(() => {
    game.state.court.visits = 1;
    courtArt.salon(game);
    const pixel = (x, y) => [...ctx.getImageData(1040 + x, 404 + y, 1, 1).data];
    return [pixel(0, 0), pixel(-11, 8), pixel(11, 8), pixel(19, 8)];
  });
  assert.ok(center[0] < 110 && center[0] > center[2]);
  assert.ok(left[0] < 50 && right[0] < 50 && cheek[0] > 55);
});

test('le flair et le clavier annulent chacun le choix du premier fanion', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    game.race.pick('scratch');
    keyDown(new KeyboardEvent('keydown', { key: 'f' }));
    const first = [game.scent, game.race.order.length];
    game.race.pick('box');
    keyDown(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    simulate(1 / 60);
    return [...first, game.race.order.length];
  });
  assert.deepEqual(result, [true, 0, 0]);
});

test('le panneau de l’ami propose aussi la poursuite la nuit du J4', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + nightfall;
    openPanel('friend');
    const chase = $('[data-act=chase]');
    chase?.click();
    return [!!chase, game.partner];
  });
  assert.deepEqual(result, [true, 'chase']);
});

test('une spirale accompagne la glissade à 0,45 rad puis disparaît', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    game.race.pick('scratch');
    game.race.pick('sofa');
    for (let i = 0; i < 600 && !game.race.slide; i++) game.tick(1 / 60);
    game.tick(0.27);
    let angle;
    raceArt.cat(game.race, game.other, () => { angle = Math.abs(Math.asin(ctx.getTransform().b)); });
    const { x, y } = game.other;
    const spiral = () => {
      ctx.clearRect(0, 0, W, H);
      raceArt.front(game.race);
      return ctx.getImageData(x - 125, y - 245, 250, 110).data.some((v, i) => i % 4 === 3 && v > 200);
    };
    const during = spiral();
    game.tick(0.55);
    return [Math.round(angle * 100), during, spiral()];
  });
  assert.deepEqual(result, [45, true, false]);
});

test('la patte du carton conserve son fond noir et ses coussinets blancs dans le halo', async (t) => {
  const page = await openGame(t);
  const counts = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    game.state.race.count = 1;
    game.race.pick('sofa');
    ctx.clearRect(0, 0, W, H);
    raceArt.floor(game.race);
    const { x, y } = game.race.flags.box;
    const pixels = ctx.getImageData(x - 30, y - 180, 65, 50).data;
    let black = 0, white = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const color = (pixels[i] << 16) + (pixels[i + 1] << 8) + pixels[i + 2];
      if (color === 0x312d39) black++;
      if (color === 0xffffff) white++;
    }
    return [black, white];
  });
  assert.ok(counts[0] > 600 && counts[1] > 300, String(counts));
});

test('le panoramique revient aussi au chat si la dernière image est sautée en accéléré', async (t) => {
  const page = await openGame(t);
  const gap = await page.evaluate(() => {
    game.state.weekDay = 4;
    game.state.minutes = 4320 + morning;
    game.wake();
    for (const step of [0.1, 0.8, 0.8, 0.8, 0.2, 0.8]) {
      game.tick(step);
      followCat();
    }
    const v = $('#view');
    return Math.abs(game.cat.x * v.scrollWidth / W - v.scrollLeft - v.clientWidth / 2);
  });
  assert.ok(gap < 2, String(gap));
});

for (const [width, height] of [[390, 844], [844, 390]]) {
  test(width + ' × ' + height + ' : lune sans défilement, carnet et retour par le soleil', async (t) => {
    const page = await openGame(t, { width, height });
    await page.clock.install();
    await page.evaluate(() => {
      game.state.minutes = nightfall;
      game.remember('bird', game.cat);
      game.remember('human', game.other);
      renderHUD();
    });
    await page.locator('[data-action=bedtime]').tap();
    const moon = page.locator('#modal.moon[open]');
    assert.ok(await moon.isVisible());
    assert.equal(await moon.getAttribute('closedby'), 'none');
    assert.equal(await moon.getAttribute('aria-label'), 'La pause du soir');
    assert.equal(await moon.locator('canvas[aria-label]').count(), 2);
    const sun = moon.locator('[data-act=sun]');
    assert.equal(await sun.getAttribute('aria-label'), 'Se réveiller');
    await page.keyboard.press('Escape');
    await page.touchscreen.tap(2, 2);
    assert.ok(await moon.isVisible());
    const rect = await sun.boundingBox();
    assert.ok(rect.width >= 88 && rect.height >= 88 && rect.y >= 0 && rect.y + rect.height <= height);
    assert.ok(await moon.evaluate((el) => !el.scrollTop && el.scrollHeight <= el.clientHeight));
    await page.clock.fastForward(700);
    await moon.locator('[data-act=journal]').tap();
    assert.ok(await page.locator('#rendezvous').isVisible());
    if (width === 390) await page.keyboard.press('Escape');
    else await page.locator('#close').tap();
    await moon.waitFor();
    assert.equal(await page.evaluate(() => game.weekDay), 1);
    await sun.tap();
    assert.ok(!await moon.isVisible());
    assert.equal(await page.evaluate(() => game.weekDay), 2);
  });
}

test('la lune de fin de nuit revient directement après rechargement, en anglais aussi', async (t) => {
  const page = await openGame(t);
  const frozen = await page.evaluate(() => {
    setLanguage('en');
    game.state.minutes = 1859;
    game.tick(600);
    return [game.state.minutes, game.state.activeSeconds, game.weekDay];
  });
  await page.reload();
  assert.ok(await page.locator('#modal.moon[open]').isVisible());
  assert.equal(await page.locator('#modal').getAttribute('aria-label'), 'Evening break');
  assert.equal(await page.locator('[data-act=sun]').getAttribute('aria-label'), 'Wake up');
  assert.deepEqual(await page.evaluate(() => {
    game.tick(600);
    return [game.state.minutes, game.state.activeSeconds, game.weekDay];
  }), frozen);
});

test('la lune du J7 mène aux deux épilogues et le matin suivant reprend le jeu', async (t) => {
  const page = await openGame(t, { width: 1280, height: 720 });
  await page.clock.install();
  for (const week of [1, 2]) {
    await page.evaluate(() => {
      game.state.weekDay = 7;
      game.state.minutes = (game.state.week * 7 - 1) * 1440 + nightfall;
      game.sleepUntilMorning();
    });
    assert.ok(await page.locator('#modal.moon[open]').isVisible());
    await page.clock.fastForward(700);
    await page.locator('[data-act=sun]').tap();
    assert.equal(await page.locator('#content > h1').textContent(),
      week === 1 ? 'Fin de la première semaine' : 'Fin de l’histoire');
    assert.equal(await page.locator('#modal .credits').count(), week - 1);
    assert.ok(await page.locator('#modal').evaluate((el) => el.scrollHeight <= el.clientHeight),
      'Les crédits et le bouton tiennent à 1280 × 720');
    await page.clock.fastForward(700);
    await page.getByRole('button', { name: 'Encore un matin' }).tap();
    assert.deepEqual(await page.evaluate(() => [game.state.week, game.weekDay, game.ended]), [week + 1, 1, false]);
  }
});

for (const [surprise, glyph, target] of [['court', 'redBall', 480], ['human', 'sock', 1460], ['race', 'flag', 619]]) {
  test('matin en portrait, cadrage puis pastille prioritaire · ' + surprise, async (t) => {
    const page = await openGame(t);
    const result = await page.evaluate(({ surprise, target }) => {
      const plan = ['court', 'human', 'race', 'human', 'court', 'race', 'court'];
      const day = plan.indexOf(surprise) + 1;
      Object.assign(game.state, { week: 2, weekDay: day, minutes: (6 + day) * 1440 + morning, surprises: plan });
      game.state.race.count = 3;
      game.state.court.visits = 3;
      game.cat.x = surprise === 'human' ? 200 : 1400;
      const view = $('#view');
      const visible = (x) => Math.abs(x * view.scrollWidth / W - view.scrollLeft - view.clientWidth / 2)
        < view.clientWidth / 2 - 20;
      game.wake();
      game.state.mouse = surprise === 'human' ? 1230 : 360;
      game.tick(1.9);
      followCat();
      refreshSpots();
      const hidden = $('#edge').hidden;
      const framed = visible(target);
      game.tick(1.5);
      followCat();
      refreshSpots();
      const result = [hidden, framed, visible(game.cat.x), !$('#edge').hidden && $('#edge').dataset.glyph];
      if (surprise === 'court') result.push(!!$('.court-ball') && !!$('.court-nose'));
      game.markSurprise(surprise, game.cat);
      refreshSpots();
      return [...result, $('#edge').dataset.glyph];
    }, { surprise, target });
    assert.deepEqual(result, [true, true, true, glyph, ...(surprise === 'court' ? [true] : []), 'paw']);
  });
}

test('une fermeture tardive de la lune précédente laisse défiler les souvenirs du J7', async (t) => {
  const page = await openGame(t, { width: 1280, height: 720 });
  await page.clock.install();
  await page.evaluate(async () => {
    const closed = new Promise((resolve) => modal.addEventListener('close', resolve, { once: true }));
    for (const day of [6, 7]) {
      Object.assign(game.state, { weekDay: day, minutes: day * 1440 + 300 });
      game.sleepUntilMorning();
      $('[data-act=sun]').click();
    }
    await closed;
  });
  await page.clock.fastForward(4100);
  await page.waitForFunction(() => $('#reel').scrollLeft > 50, null, { timeout: 1200 });
});

test('au réveil sur la terrasse, le salon reste hors champ et sa porte pulse jusqu’au geste', async (t) => {
  const page = await openGame(t);
  const views = await page.evaluate(async () => {
    Object.assign(game.cat, { room: 'terrasse', x: 1334 });
    Object.assign(game.state, { week: 2, weekDay: 1, minutes: 7 * 1440 + morning,
      surprises: ['court', 'human', 'race', 'court', 'race', 'human', 'court'] });
    game.state.court.visits = 3;
    followCat(true);
    game.wake();
    const seen = [];
    setSpeed(1);
    const pulse = () => $('[data-spot=in] .door').getAnimations().some((a) =>
      a.effect.getTiming().iterations === Infinity);
    for (const step of [0.1, 1.65, 1.8]) {
      game.tick(step);
      await new Promise(requestAnimationFrame);
      refreshSpots();
      const v = $('#view');
      const center = (v.scrollLeft + v.clientWidth / 2) * W / v.scrollWidth;
      seen.push([lastRoom, game.cat.room, Math.abs(center - game.cat.x) < 120, pulse()]);
    }
    game.markSurprise('court', game.cat);
    refreshSpots();
    return [seen, pulse()];
  });
  assert.deepEqual(views, [Array(3).fill(['terrasse', 'terrasse', true, true]), false]);
});

for (const [id, end] of [['human', 'départ'], ['court', 'nuit'], ['race', 'nuit'], ['race', 'course']]) {
  test('sur la terrasse, la porte et la pastille suivent la surprise · ' + id + ' · ' + end, async (t) => {
    const page = await openGame(t);
    const signals = await page.evaluate(({ id, end }) => {
      const surprises = ['court', 'human', 'race', 'human', 'court', 'race', 'human'];
      const weekDay = surprises.indexOf(id) + 1;
      const date = (6 + weekDay) * 1440;
      Object.assign(game.state, { week: 2, weekDay, minutes: date + morning, surprises });
      game.state.court.visits = 2;
      Object.assign(game.cat, { room: 'terrasse', x: 1334 });
      game.wake();
      const check = () => {
        followCat(true);
        refreshSpots();
        const door = $('[data-spot=in]');
        const edge = $('#edge');
        const pulse = door.querySelector('.door').getAnimations().some((a) =>
          a.effect.getTiming().iterations === Infinity);
        return [pulse, !edge.hidden && edge.ariaLabel === door.ariaLabel];
      };
      game.state.minutes = date + morning + 30 * dayRate;
      const before = check();
      if (end === 'départ') game.state.minutes = date + morning + 130 * dayRate;
      if (end === 'nuit') game.state.minutes = date + nightfall;
      if (end === 'course') {
        game.cat.room = 'salon';
        game.race.pick('sofa');
        game.race.pick('box');
        game.tick(14);
        Object.assign(game.cat, { room: 'terrasse', x: 1334 });
      }
      return { before, after: check(), races: game.state.race.count };
    }, { id, end });
    assert.deepEqual(signals, { before: [true, true], after: [false, false], races: end === 'course' ? 1 : 0 });
  });
}

test('la pause du soir retire la priorité des fanions même si l’horloge indique déjà 7 h', async (t) => {
  const page = await openGame(t);
  const targets = await page.evaluate(() => {
    Object.assign(game.state, { week: 2, weekDay: 3, minutes: 10 * 1440 + morning,
      surprises: ['court', 'human', 'race', 'human', 'court', 'race', 'human'], mouse: 360 });
    game.state.race.count = 2;
    game.state.court.visits = 2;
    game.cat.x = 1400;
    followCat(true);
    return [false, true].map((evening) => {
      game.state.evening = evening;
      refreshSpots();
      return !$('#edge').hidden && $('#edge').dataset.glyph;
    });
  });
  assert.deepEqual(targets, ['flag', 'paw']);
});

test('si la porte qui pulse est hors écran, la pastille ramène au bouton Salon', async (t) => {
  const page = await openGame(t);
  await page.evaluate(() => {
    Object.assign(game.cat, { room: 'terrasse', x: 1334 });
    Object.assign(game.state, { weekDay: 3, minutes: 3300 });
    game.wake();
    followCat(true);
    refreshSpots();
  });
  const door = page.locator('[data-spot=in]');
  assert.equal(await page.locator('#edge').getAttribute('aria-label'), await door.getAttribute('aria-label'));
  await tapEdge(page);
  const r = await door.locator('.door').boundingBox();
  assert.ok(r.x >= 0 && r.x + r.width <= 390);
  assert.ok(await page.locator('#edge').isHidden());
});

test('double toucher sur le haut de Dormir, la lune attend le soleil', async (t) => {
  const page = await openGame(t);
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(10000);
  const point = await page.evaluate(() => {
    game.state.minutes = nightfall;
    renderHUD();
    const r = $('[data-action=bedtime]').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + 5];
  });
  await page.touchscreen.tap(...point);
  await page.clock.fastForward(300);
  assert.equal(await page.evaluate(([x, y]) =>
    document.elementFromPoint(x, y).closest('button')?.dataset.act, point), 'sun');
  await page.touchscreen.tap(...point);
  assert.ok(await page.locator('#modal.moon[open]').isVisible());
  await page.clock.fastForward(400);
  await page.touchscreen.tap(...point);
  assert.equal(await page.evaluate(() => game.weekDay), 2);
});

test('au J7 le second toucher ne saute pas l’épilogue', async (t) => {
  const page = await openGame(t);
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(10000);
  await page.evaluate(() => {
    Object.assign(game.state, { weekDay: 7, minutes: 8640 + nightfall });
    game.sleepUntilMorning();
  });
  const tap = async (selector) => {
    const r = await page.locator(selector).boundingBox();
    await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
  };
  await page.clock.fastForward(700);
  await tap('[data-act=sun]');
  await page.clock.fastForward(300);
  await tap('[data-act=morning]');
  assert.ok(await page.locator('#modal.finale[open]').isVisible());
  await page.clock.fastForward(400);
  await tap('[data-act=morning]');
  assert.equal(await page.evaluate(() => game.state.week), 2);
});

for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
  test(width + ' × ' + height + ' : la chaussette et l’orteil restent accessibles devant les fanions', async (t) => {
    const page = await openGame(t, { width, height });
    for (const selector of ['[data-spot=human] .marker', '.toe-hit']) {
      const { x, y, hit, overlaps } = await page.evaluate((selector) => {
        Object.assign(game.state, { weekDay: 6, minutes: 7200 + morning });
        game.wake();
        refreshSpots();
        $('#view').scrollLeft = $('#view').scrollWidth;
        const el = $(selector);
        const r = el.getBoundingClientRect();
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        const hit = document.elementFromPoint(x, y)?.closest('button') === el.closest('button');
        const flags = [...document.querySelectorAll('.flag-hit')];
        const overlaps = flags.filter((flag) => {
          const b = flag.getBoundingClientRect();
          return b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top;
        }).map((flag) => flag.dataset.flag);
        return { x, y, hit, overlaps };
      }, selector);
      await page.touchscreen.tap(x, y);
      const order = await page.evaluate(() => { setSpeed(0); return game.race.order; });
      assert.deepEqual({ hit, overlaps, order }, { hit: true, overlaps: [], order: [] }, selector);
    }
  });
}

for (const [width, height] of [[844, 390], [667, 375], [390, 844]]) {
  test(width + ' × ' + height + ' : Encore un matin entièrement accessible sans défiler aux deux épilogues', async (t) => {
    const page = await openGame(t, { width, height });
    const accessible = await page.evaluate(() => {
      game.remember('bird', game.cat);
      game.remember('human', game.other);
      return [1, 2].map((week) => {
        Object.assign(game.state, { week, weekDay: 7, ended: true });
        openPanel('epilogue');
        const b = $('[data-act=morning]');
        const r = b.getBoundingClientRect();
        const panel = modal.getBoundingClientRect();
        return !modal.scrollTop && r.height >= 44 && r.top >= Math.max(0, panel.top) &&
          r.bottom <= Math.min(innerHeight, panel.bottom) && r.left >= 0 && r.right <= innerWidth &&
          b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
    });
    assert.deepEqual(accessible, [true, true]);
  });
}

test('un seul carillon pour la lune et aucun vent pendant le passage par le carnet', async (t) => {
  const page = await openGame(t);
  const sounds = await page.evaluate(async () => {
    const connect = AudioBufferSourceNode.prototype.connect;
    let wind, notes = 0;
    AudioBufferSourceNode.prototype.connect = function (node) {
      if (this.loop) wind = node.gain;
      else notes++;
      return connect.call(this, node);
    };
    setSpeed(1);
    audio.unlock();
    audio.scene('terrasse', 22);
    game.state.minutes = nightfall;
    game.sleepUntilMorning();
    const sample = async () => {
      await new Promise(requestAnimationFrame);
      return [wind.value, notes];
    };
    const moon = await sample();
    $('[data-act=journal]').click();
    const journal = await sample();
    const closed = new Promise((resolve) => modal.addEventListener('close', resolve, { once: true }));
    $('#close').click();
    await closed;
    const back = await sample();
    AudioBufferSourceNode.prototype.connect = connect;
    return [moon, journal, back];
  });
  assert.deepEqual(sounds, [[0, 3], [0, 3], [0, 3]]);
});

test('la caméra reste six dixièmes sur la balle immobile avant le retour au chat', async (t) => {
  const page = await openGame(t);
  const centers = await page.evaluate(() => {
    game.cat.x = 1400;
    Object.assign(game.state, { weekDay: 2, minutes: 1860 });
    game.wake();
    const view = $('#view');
    const center = (dt) => {
      game.tick(dt);
      followCat();
      return Math.round((view.scrollLeft + view.clientWidth / 2) * W / view.scrollWidth);
    };
    return [center(2.21), center(0.58), center(0.16), center(0.35)];
  });
  assert.ok(Math.abs(centers[0] - 480) < 2);
  assert.equal(centers[1], centers[0]);
  assert.ok(centers[2] > 500 && centers[2] < 1300);
  assert.ok(centers[3] > 1300);
});

test('Encore un matin reprend le soleil de la lune', async (t) => {
  const page = await openGame(t);
  const same = await page.evaluate(() => {
    Object.assign(game.state, { weekDay: 7, minutes: 8640 + nightfall });
    game.sleepUntilMorning();
    const sun = $('[data-act=sun] svg').innerHTML;
    $('[data-act=sun]').click();
    const morning = $('[data-act=morning] svg');
    return morning?.innerHTML === sun && morning.getBoundingClientRect().width >= 24;
  });
  assert.ok(same);
});

test('Dormir jusqu’à demain montre un lit à côté du croissant de repos', async (t) => {
  const page = await openGame(t);
  const icons = await page.evaluate(() => {
    game.state.minutes = nightfall;
    game.other.stats.calm = 35;
    renderHUD();
    return ['rest', 'bedtime'].map((id) => {
      const button = $('[data-action=' + id + ']');
      return [button.dataset.icon, !!button.querySelector('svg path')];
    });
  });
  assert.deepEqual(icons, [['sleep', true], ['bed', true]]);
});

test('dans le dessin de la course solitaire de Plume, Miso reste petit et assis au fond', async (t) => {
  const page = await openGame(t);
  const cats = await page.evaluate(() => {
    game.remember('race', game.other);
    game.remember('gorgee', game.other);
    const canvas = document.createElement('canvas');
    const draw = window.drawCat;
    const cats = [];
    window.drawCat = (ctx, cat) => {
      const { a, f } = ctx.getTransform();
      cats.push({ skin: cat.skin, pose: cat.pose, scale: Math.abs(a), y: f });
      draw(ctx, cat);
    };
    paintMoment(canvas, dayMoments(game.state)[1]);
    window.drawCat = draw;
    return cats;
  });
  const [back, front] = cats;
  assert.deepEqual(cats.map((c) => c.skin), ['miso', 'plume']);
  assert.ok(['idle', 'watch'].includes(back.pose) && front.pose === 'sprint');
  assert.ok(back.scale < front.scale && back.y < front.y);
});

test('les deux chats dessinés sous la lune tiennent dans leur cadre, queues comprises', async (t) => {
  const page = await openGame(t);
  const clipped = await page.evaluate(() => {
    game.remember('gorgee', game.cat);
    game.remember('box', game.cat);
    game.state.minutes = nightfall;
    game.sleepUntilMorning();
    const canvas = $('.moments > div + div canvas');
    const g = canvas.getContext('2d');
    const pixels = g.getImageData(0, 0, canvas.width, canvas.height).data;
    // Sur les bords du fond clair, les contours bruns et noirs trahissent une queue coupée.
    return [0, canvas.width - 1].filter((x) => {
      for (let y = 0; y < canvas.height; y++) {
        if (pixels[4 * (y * canvas.width + x)] < 130) return true;
      }
    });
  });
  assert.deepEqual(clipped, []);
});

for (const [width, height] of [[390, 844], [844, 390]]) {
  test(width + ' × ' + height + ' · du nuage à la tour, réveil, J2 puis livre depuis le titre', async (t) => {
    const page = await browser.newPage({
      viewport: { width, height }, hasTouch: true, deviceScaleFactor: 3, offline: true, locale: 'fr-FR',
    });
    t.after(() => page.close());
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(10000);
    await page.goto(pathToFileURL('index.html').href);
    assert.ok(await page.locator('#dreamBook').isHidden());
    const tap = async (selector) => {
      const r = await page.locator(selector).boundingBox();
      assert.ok(r, selector);
      await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    };
    await tap('#new');
    const before = await page.evaluate(() => {
      game.state.minutes = nightfall;
      game.sleepUntilMorning();
      return game.state.activeSeconds;
    });
    await page.clock.runFor(720);
    assert.ok(await page.locator('[data-act=sun]').evaluate((b) => document.activeElement === b));
    await tap('[data-act=dream]');
    const wake = await page.locator('#wildWake').boundingBox();
    assert.ok(wake.width >= 64 && wake.height >= 64 && wake.y >= 0 && wake.x + wake.width <= width);
    assert.deepEqual(await page.evaluate(() => {
      const canvas = $('#wild canvas');
      const { a, d, e, f } = canvas.getContext('2d').getTransform();
      return [canvas.width, canvas.height, e / 2, f / 2, Math.round(a * 500), Math.round(d * 500), wildSession.dream.id, suspended()];
    }), [width * 2, height * 2, (width - 390) / 2, (height - 390) / 2, 390, 390, 'stack', true]);
    await page.clock.runFor(560);
    await tap('#wild canvas');
    assert.equal(await page.evaluate(() => wildSession.round.item.drop), undefined);
    await page.clock.runFor(1500);
    for (let i = 0; i < 5; i++) {
      await tap('#wild canvas');
      await page.clock.runFor(600);
    }
    assert.ok(await page.evaluate(() => wildSession.round.elapsed >= 3 && wildSession.round.score > 0));
    assert.equal(await page.evaluate(() => game.state.activeSeconds), before);
    await tap('#wildWake');
    assert.ok(await page.locator('#wild').isHidden());
    assert.equal(await page.locator('#modal.moon[open]').getAttribute('closedby'), 'none');
    assert.equal(await page.locator('[data-act=dream]').getAttribute('aria-label'), 'Rêver encore');
    await page.clock.runFor(599);
    await tap('[data-act=sun]');
    assert.equal(await page.evaluate(() => game.weekDay), 1);
    await page.clock.runFor(1);
    await tap('[data-act=sun]');
    assert.equal(await page.evaluate(() => game.weekDay), 2);
    await page.reload();
    await tap('#dreamBook');
    await page.clock.runFor(300);
    assert.equal(await page.locator('.sleeping-cloud').count(), 6);
    await tap('[data-wild=stack]');
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.evaluate(() => [
      $('#title').hidden, $('#stage').inert, modal.open, $('#wild').open, game.time, game.weekDay,
    ]), [false, true, false, false, 0, 2]);
    assert.deepEqual(errors, []);
  });
}

test('rejouer depuis le titre enregistre le seul record et préserve la partie en pause', async (t) => {
  const page = await openGame(t);
  const previous = await page.evaluate(() => {
    game.state.wild.seen = ['rocket'];
    save();
    const stored = JSON.parse(localStorage.getItem(saveKey));
    delete stored.wild;
    return stored;
  });
  await page.reload();
  await page.locator('#dreamBook').click();
  await page.locator('[data-wild=rocket]').click();
  await page.evaluate(() => {
    const s = wildSession;
    s.intro = 2;
    s.round.targets.push({ kind: 'fish', x: s.round.x, y: s.round.y });
    for (let i = 0; i < 900; i++) s.round.tick(1 / 30);
    frameWild(1 / 30);
    for (let i = 0; i < 75; i++) s.round.tick(1 / 30);
    for (let i = 0; i < 42; i++) frameWild(1 / 30);
  });
  const result = await page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem(saveKey));
    const { wild, ...other } = stored;
    return { wild, other, stars: wildSession.chimed, record: wildSession.record };
  });
  assert.deepEqual(result.other, previous);
  assert.ok(result.record && result.stars >= 1);
  assert.equal(result.stars, result.wild.best.rocket.stars);
  await page.getByRole('button', { name: 'Rejouer' }).click();
  assert.ok(await page.evaluate(() => wildSession.intro < 2 && !wildSession.round.ending));
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#title').isVisible());
  await page.locator('#continue').click();
  await page.locator('#journal').click();
  await page.locator('[data-act=wildbook]').click();
  assert.equal(await page.locator('[data-wild=rocket] span svg').count(), result.stars);
});

test('en portrait, le bas de la pile reste dessiné tant qu’il est visible sous le carré', async (t) => {
  const page = await openGame(t);
  const base = await page.evaluate(() => {
    startWild('stack', false, 17);
    const { round, square } = wildSession;
    for (let i = 0; i < 4; i++) {
      round.item.x = 500;
      round.input('down');
      for (let f = 0; f < 60; f++) round.tick(1 / 60);
    }
    const draws = [];
    const block = towerBlock;
    towerBlock = (art, item, time) => {
      if (item === round.pile[0]) draws.push(art.g.getTransform().f);
      block(art, item, time);
    };
    drawWild();
    towerBlock = block;
    return { draws, y: square.top + square.scale * (round.camera + 930) };
  });
  assert.ok(base.y > 617 && base.y < 844);
  assert.equal(base.draws.length, 1);
  assert.ok(Math.abs(base.draws[0] - base.y) < 0.1);
});

test('la fusée au clavier garde la pause du salon, libère le maintien et coupe le son en arrière-plan', async (t) => {
  const page = await openGame(t);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => {
    window.pauses = [];
    const pause = audio.pause;
    audio.pause = (value) => { pauses.push(value); pause(value); };
    game.state.weekDay = 2;
    game.pauseEvening();
    $('[data-act=dream]').click();
    wildSession.intro = 2;
  });
  await page.keyboard.down('Space');
  await page.waitForFunction(() => wildSession.round.y < 480);
  await page.keyboard.up('Space');
  assert.equal(await page.evaluate(() => wildSession.round.held), false);
  await page.keyboard.down('Space');
  const freeze = await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    return wildSession.round.elapsed;
  });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.deepEqual(await page.evaluate(() => {
    const { elapsed, held, reduced } = wildSession.round;
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    return [elapsed, held, reduced, pauses.slice(-3)];
  }), [freeze, false, true, [false, true, false]]);
  await page.keyboard.up('Space');
  await page.waitForFunction((time) => wildSession.round.elapsed > time, freeze);
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(() => [speed, pauses.at(-1), game.weekDay, modal.open]), [0, true, 2, true]);
});

async function openRocket(t) {
  const page = await openGame(t);
  await page.evaluate(() => {
    startWild('rocket', false, 17);
    for (let i = 0; i < 8; i++) frameWild(0.25);
  });
  return page;
}

test('la fusée · relâcher Espace sur le soleil libère le carton sans réveiller le chat', async (t) => {
  const page = await openRocket(t);
  await page.locator('#wild canvas').focus();
  await page.keyboard.down('Space');
  await page.waitForFunction(() => wildSession.round.y < 480);
  await page.locator('#wildWake').focus();
  await page.keyboard.up('Space');
  assert.ok(await page.locator('#wild').isVisible());
  assert.equal(await page.evaluate(() => wildSession.round.held), false);
});

test('la fusée ignore un relâchement d’Espace sans maintien clavier pendant un appui au pointeur', async (t) => {
  const page = await openRocket(t);
  await page.locator('#wild canvas').hover();
  await page.mouse.down();
  for (const target of ['#wildWake', '#wild canvas']) {
    await page.locator(target).dispatchEvent('keyup', { key: ' ' });
    assert.equal(await page.evaluate(() => wildSession.round.held), true, target);
  }
  await page.mouse.up();
  assert.equal(await page.evaluate(() => wildSession.round.held), false);
});

test('rêve à 15 images/s · deux secondes d’intro et trente de jeu dans la boucle principale', async (t) => {
  const page = await openGame(t);
  const frames = await page.evaluate(() => {
    startWild('stack', false, 17);
    window.requestAnimationFrame = () => {};
    const s = wildSession;
    const start = last;
    let draws = 0;
    s.round.draw = () => { draws++; };
    const marks = [];
    for (let i = 1; i <= 480; i++) {
      frame(start + i * 1000 / 15);
      if ([30, 479, 480].includes(i)) marks.push([s.intro, +s.round.elapsed.toFixed(3), s.round.ending]);
    }
    startWild('rocket', false, 17);
    frame(last + 1500);
    return { marks, draws, resume: wildSession.intro };
  });
  assert.deepEqual(frames.marks, [[2, 0, false], [2, 29.933, false], [2, 30, true]]);
  assert.equal(frames.draws, 480);
  assert.equal(frames.resume, 0.25);
});

test('rêve · le fond du dialogue plein écran est transparent et sans flou', async (t) => {
  const page = await openGame(t);
  assert.deepEqual(await page.evaluate(() => {
    startWild('rocket', false, 17);
    const style = getComputedStyle($('#wild'), '::backdrop');
    return [style.backgroundColor, style.backdropFilter];
  }), ['rgba(0, 0, 0, 0)', 'none']);
});

test('rêve · Espace sur le soleil active le réveil natif', async (t) => {
  const page = await openGame(t);
  await page.evaluate(() => {
    game.pauseEvening();
    $('[data-act=dream]').click();
    wildSession.intro = 2;
    $('#wildWake').focus();
  });
  await page.keyboard.press('Space');
  assert.ok(await page.locator('#wild').isHidden());
  assert.ok(await page.locator('[data-act=sun]').evaluate((b) => document.activeElement === b));
});

test('rêve · un geste suit le canevas décalé dans la fenêtre', async (t) => {
  const page = await openGame(t);
  const center = await page.evaluate(() => {
    startWild('rocket', false, 17);
    const canvas = $('#wild canvas');
    canvas.style.translate = '24px 36px';
    const box = canvas.getBoundingClientRect();
    wildSession.intro = 2;
    window.gestures = [];
    wildSession.round.input = (...args) => gestures.push(args);
    return [box.x + box.width / 2, box.y + box.height / 2];
  });
  await page.mouse.move(...center);
  await page.mouse.down();
  await page.mouse.move(center[0] + 39, center[1] - 78);
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(() => gestures), [
    ['down', 500, 500, 'pointer'], ['move', 600, 300, 'pointer'], ['up', 600, 300, 'pointer'],
  ]);
});

test('rêve · le son bascule à l’ouverture et à la fermeture', async (t) => {
  const page = await openGame(t);
  assert.deepEqual(await page.evaluate(() => {
    const changes = [];
    audio.dream = (on) => changes.push(on);
    game.pauseEvening();
    changes.length = 0;
    $('[data-act=dream]').click();
    wakeWild();
    return changes;
  }), [true, false]);
});

test('rêve · le nuage fermé tangue avec un zzz temporaire sans ouvrir de partie', async (t) => {
  const page = await openGame(t);
  await page.evaluate(() => openPanel('wildbook'));
  const cloud = page.locator('.sleeping-cloud').first();
  await cloud.tap();
  assert.deepEqual(await cloud.evaluate((el) => {
    const animations = el.getAnimations({ subtree: true });
    const rocks = animations.some((a) => a.effect.getKeyframes().some((k) => k.rotate || k.transform));
    const text = el.innerText.trim();
    for (const a of animations) a.finish();
    return [text, rocks, $('#wild').open];
  }), ['zzz', true, false]);
  await page.waitForFunction(() => !$('.sleeping-cloud').innerText.trim());
});

test('rêve · au repos la main revient à quatre secondes, puis le toucher la retire', async (t) => {
  const page = await openGame(t);
  const hands = await page.evaluate(() => {
    startWild('stack', false, 17);
    const s = wildSession;
    s.intro = 2;
    const oval = DreamArt.prototype.oval;
    let alpha;
    DreamArt.prototype.oval = function (x, y, w, h, color) {
      if (w === 42 && h === 42) alpha = this.g.globalAlpha;
      oval.call(this, x, y, w, h, color);
    };
    function hand() {
      alpha = 0;
      drawWild();
      return alpha;
    }
    for (let i = 0; i < 239; i++) s.round.tick(1 / 60);
    const before = hand();
    s.round.tick(1 / 60);
    const reminder = hand();
    wildInput('down', 500, 500);
    return [before, reminder, hand()];
  });
  assert.equal(hands[0], 0);
  assert.ok(hands[1] > 0 && hands[1] < 1);
  assert.equal(hands[2], 0);
});

for (const input of ['clavier', 'pointeur']) {
  test('fusée · aucun rappel pendant cinq secondes de maintien au ' + input, async (t) => {
    const page = await openRocket(t);
    if (input === 'clavier') await page.keyboard.down('Space');
    else {
      await page.locator('#wild canvas').hover();
      await page.mouse.down();
    }
    assert.deepEqual(await page.evaluate(() => {
      let hands = 0;
      const hand = wildHand;
      wildHand = (...args) => { hands++; hand(...args); };
      for (let i = 0; i < 20; i++) frameWild(0.25);
      return [wildSession.round.held, hands];
    }), [true, 0]);
    if (input === 'clavier') await page.keyboard.up('Space');
    else await page.mouse.up();
  });
}

test('rêve · en mouvement réduit, anneau fixe pour maintenir et ondes fixes pour toucher', async (t) => {
  const page = await openGame(t);
  const [hold, tap] = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('2d');
    const art = new DreamArt(g);
    const arcs = [];
    g.arc = (...args) => arcs.push(args);
    return ['rocket', 'stack'].map((id) => [0.2, 1.2].map((intro) => {
      g.save();
      wildIntro(art, { dream: wildDreams[id], round: { reduced: true }, intro });
      g.restore();
      return arcs.splice(0);
    }));
  });
  assert.deepEqual(hold[0], hold[1]);
  assert.deepEqual(tap[0], tap[1]);
  assert.equal(hold[0].length, 1);
  assert.ok(hold[0][0][4] - hold[0][0][3] >= 2 * Math.PI);
  assert.ok(tap[0].length >= 2);
});

test('rêve · les plumes et les trois gerbes d’étincelles finissent de se dissiper', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(() => {
    startWild('stack', false, 17);
    const s = wildSession;
    s.intro = 2;
    s.round.score = 11;
    for (let i = 0; i < 900; i++) s.round.tick(1 / 30);
    const draw = s.round.draw.bind(s.round);
    s.round.draw = (g) => { live.clear(); draw(g); };
    const burst = DreamArt.prototype.burst;
    const live = new Set(), seen = new Set();
    DreamArt.prototype.burst = function (x, y, age, feathers) {
      if (age >= 0 && age < 0.85) {
        const name = feathers ? 'plumes' : x;
        live.add(name);
        seen.add(name);
      }
      burst.call(this, x, y, age, feathers);
    };
    for (let i = 0; i < 150; i++) frameWild(1 / 30);
    return { seen: [...seen], live: [...live], elapsed: s.round.elapsed, chimed: s.chimed };
  });
  assert.deepEqual(result.seen, ['plumes', 289, 500, 711]);
  assert.deepEqual(result.live, []);
  assert.deepEqual([result.elapsed, result.chimed], [30, 3]);
});

test('rêve · la tour en mouvement réduit descend et disparaît sans zoom ni envol', async (t) => {
  const page = await openGame(t);
  const [early, middle, end] = await page.evaluate(() => {
    startWild('stack', false, 17);
    const { round } = wildSession;
    round.reduced = true;
    for (let i = 0; i < 8; i++) {
      round.item.x = 500;
      round.input('down');
      for (let j = 0; j < 30; j++) round.tick(1 / 30);
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1000;
    const g = canvas.getContext('2d');
    let frame;
    const block = towerBlock, cat = drawCat;
    towerBlock = (art, item, time) => {
      const { a, b, e, f } = g.getTransform();
      if (item === round.top) frame.top = [a, b, e, f, g.globalAlpha];
      if (item === round.pile[0]) frame.base = f;
      block(art, item, time);
    };
    window.drawCat = (ctx, options) => {
      const { e, f } = ctx.getTransform();
      frame.cat = [e, f];
      frame.catAlpha = ctx.globalAlpha;
      cat(ctx, options);
    };
    return [30.4, 31.1, 32.4].map((time) => {
      while (round.elapsed + round.finale < time - 1e-8) round.tick(1 / 30);
      frame = {};
      round.draw(g);
      return frame;
    });
  });
  for (const { top } of [early, middle]) assert.deepEqual(top.slice(0, 3), [1, 0, 500]);
  assert.ok(middle.top[3] > early.top[3] && middle.top[4] < early.top[4]);
  assert.ok(!middle.catAlpha, 'Le chat ne se superpose pas à la pile encore visible');
  assert.ok(!end.top || !end.top[4]);
  assert.equal(end.base, 930);
  assert.deepEqual(end.cat, [500, 833]);
});

test('rêve · la fusée en mouvement réduit garde ses toits et sa tour immobiles', async (t) => {
  const page = await openGame(t);
  const [first, second] = await page.evaluate(() => {
    startWild('rocket', true, 17);
    const { round } = wildSession;
    round.reduced = true;
    const g = $('#wild canvas').getContext('2d');
    const translate = g.translate.bind(g);
    const buildings = [];
    g.translate = (x, y) => {
      if (y >= 823 && y < 1000) buildings.push([x, y]);
      translate(x, y);
    };
    return [0, 1].map((time) => {
      round.elapsed = time;
      round.draw(g);
      return buildings.splice(0);
    });
  });
  assert.ok(first.some(([, y]) => y === 896) && first.some(([, y]) => y === 929));
  assert.deepEqual(second, first);
});

test('rêve · une seule tour Eiffel visible, même sur écran très large', async (t) => {
  const page = await openGame(t);
  const counts = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.height = 1000;
    const g = canvas.getContext('2d');
    const translate = g.translate.bind(g);
    let towers;
    g.translate = (x, y) => {
      if (y === 896 && Math.abs(x - 500) < canvas.width / 2 + 147) towers++;
      translate(x, y);
    };
    return [2164, 3200].map((width) => {
      canvas.width = width;
      g.translate((width - 1000) / 2, 0);
      return Array.from({ length: 31 }, (_, i) => {
        towers = 0;
        rocketSky(new DreamArt(g), i, true);
        return towers;
      });
    });
  });
  for (const series of counts) assert.equal(Math.max(...series), 1);
});

test('rêve · plafond de nuages sur toute la largeur et écrasement aux deux limites', async (t) => {
  const page = await openGame(t);
  const { widths, scales } = await page.evaluate(() => {
    startWild('rocket', false, 17);
    const { round } = wildSession;
    const g = $('#wild canvas').getContext('2d');
    const cloud = DreamArt.prototype.cloud;
    const covered = new Set();
    DreamArt.prototype.cloud = function (x, y, scale, ...colors) {
      if (y > 0 && y <= round.ceiling) {
        for (let i = 0; i <= 1000; i += 20) if (Math.abs(i - x) <= 165 * scale) covered.add(i);
      }
      cloud.call(this, x, y, scale, ...colors);
    };
    const draw = cardboard, scales = [];
    cardboard = (...args) => {
      const { a, b, c, d } = g.getTransform();
      scales.push(Math.hypot(c, d) / Math.hypot(a, b));
      draw(...args);
    };
    round.draw(g);
    for (const [edge, speed, type] of [[round.ceiling, -380, 'down'], [round.roof, 260, 'up']]) {
      round.input(type);
      round.y = edge;
      round.velocity = speed;
      round.tick(1 / 60);
      round.draw(g);
    }
    return { widths: covered.size, scales };
  });
  assert.equal(widths, 51);
  assert.equal(scales[0], 1);
  for (const ratio of scales.slice(1)) assert.ok(ratio > 0.7 && ratio < 1, String(ratio));
});

for (const [width, height] of [[390, 844], [844, 390]]) {
  test(width + ' × ' + height + ' · lunes J3 et J4, chaussettes tactiles, glissé de Plume et réveils', async (t) => {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, offline: true });
    t.after(() => page.close());
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(10000);
    await page.addInitScript(() => {
      Math.random = () => 0.4;
      crypto.getRandomValues = (a) => a.fill(18);
    });
    await page.goto(pathToFileURL('index.html').href);
    const tap = async (selector) => {
      const r = await page.locator(selector).boundingBox();
      await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    };
    await tap('#new');
    await page.evaluate(() => { game.state.weekDay = 3; });
    const touch = await page.context().newCDPSession(page);
    const drag = (type, x) => touch.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{ x: width / 2 + x, y: height / 2 }],
    });
    for (const id of ['socks', 'balloon']) {
      const day = id === 'socks' ? 3 : 4;
      await page.evaluate(() => {
        game.state.minutes = (game.weekDay - 1) * 1440 + nightfall;
        game.sleepUntilMorning();
      });
      await page.clock.runFor(720);
      await tap('[data-act=dream]');
      assert.equal(await page.evaluate(() => wildSession.dream.id), id);
      await page.clock.runFor(2060);
      if (id === 'socks') {
        for (let i = 0; i < 6; i++) {
          await page.clock.runFor(500);
          const center = await page.evaluate(() => {
            const { round, square: { left, top, scale } } = wildSession;
            const s = round.socks[0];
            return s && [left + scale * s.x, top + scale * s.y];
          });
          if (center) await page.touchscreen.tap(...center);
        }
        assert.ok(await page.evaluate(() => wildSession.round.score >= 3));
      } else {
        await drag('touchStart', -124);
        await page.clock.runFor(950);
        assert.ok(await page.evaluate(() => wildSession.round.x < 300));
        await drag('touchMove', 130);
        await page.clock.runFor(2050);
        await drag('touchEnd');
        assert.ok(await page.evaluate(() => wildSession.round.x > 700));
      }
      assert.ok(await page.evaluate(() => wildSession.round.elapsed >= 3));
      assert.ok(await page.evaluate(() => {
        const { dream, square: { left, top, size, scale } } = wildSession;
        const canvas = $('#wild canvas');
        for (const wild of [false, true]) {
          const r = dream.create({ wild, rng: wildRng(18), skin: 'miso' });
          for (let i = 0; i < 900; i++) {
            if (r.socks === undefined) r.input('move', i % 120 < 60 ? -150 : 1150, 0);
            r.tick(1 / 30);
            for (const p of r.socks ?? [r]) {
              const x = p.x * scale, y = p.y * scale;
              const margin = r.socks ? 0 : 130 * scale;
              if (Math.min(x, y, size - x, size - y) < margin ||
                  document.elementFromPoint(left + x, top + y) !== canvas) return false;
            }
          }
        }
        return true;
      }));
      await tap('#wildWake');
      assert.ok(await page.locator('#wild').isHidden());
      await page.clock.runFor(700);
      await tap('[data-act=sun]');
      assert.equal(await page.evaluate(() => game.weekDay), day + 1);
    }
    assert.deepEqual(errors, []);
  });
}

test('rêve · au clavier, flèches et Espace indiquent leur source à la patte', async (t) => {
  const page = await openGame(t);
  await page.evaluate(() => {
    startWild('socks', false, 18);
    wildSession.intro = 2;
    window.received = [];
    wildSession.round.input = (...args) => received.push(args);
  });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  assert.deepEqual(await page.evaluate(() => received), [
    ['move', 445, 500, 'key'], ['down', 445, 500, 'key'], ['up', 445, 500, 'key'],
  ]);
});

test('rêve · la main du glissé fait un aller-retour, en mouvement réduit seules les flèches changent', async (t) => {
  const page = await openGame(t);
  const [normal, still] = await page.evaluate(() => {
    const g = new OffscreenCanvas(1000, 1000).getContext('2d');
    return [false, true].map((reduced) => [0, 0.8, 1.6].map((time) => {
      const art = new DreamArt(g);
      let x;
      art.oval = () => { x = g.getTransform().e; };
      g.clearRect(0, 0, 1000, 1000);
      g.save();
      wildHand(art, 'drag', time, reduced);
      g.restore();
      const arrows = [300, 670].map((px) => [...g.getImageData(px, 588, 1, 1).data]);
      return { x, arrows };
    }));
  });
  assert.ok(normal[1].x - normal[0].x > 280 && normal[1].x - normal[2].x > 280);
  assert.equal(new Set(still.map((sample) => sample.x)).size, 1);
  assert.equal(still[0].arrows.length, 2);
  assert.notDeepEqual(still[0].arrows[0], still[0].arrows[1]);
  assert.deepEqual(still[0].arrows, still[1].arrows.reverse());
});

test('mouvement réduit · hublot immobile et Plume sans rotation après un boing et pendant la finale', async (t) => {
  const page = await openGame(t);
  const [moving, still] = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('2d');
    const cat = drawCat, oval = DreamArt.prototype.oval;
    let windows, angles;
    drawCat = (ctx, options) => {
      if (options.skin === 'plume') angles.push(ctx.getTransform().b);
      cat(ctx, options);
    };
    DreamArt.prototype.oval = function (x, y, w, h, color) {
      if (w === h && w > 85 && w < 100) {
        const point = this.g.getTransform().transformPoint({ x, y });
        windows.push([point.x, point.y]);
      }
      oval.call(this, x, y, w, h, color);
    };
    return [false, true].map((reduced) => {
      windows = [];
      angles = [];
      const make = (id) => wildDreams[id].create({ rng: wildRng(18), skin: 'miso' });
      const socks = make('socks'), balloon = make('balloon');
      balloon.reduced = socks.reduced = reduced;
      balloon.kites.push({ x: balloon.x, y: balloon.y, vx: 300 });
      for (let i = 0; i < 9; i++) {
        socks.tick(1 / 30);
        socks.draw(g);
        balloon.tick(1 / 30);
        balloon.draw(g);
      }
      for (let i = 0; i < 122; i++) balloon.tick(0.25);
      balloon.draw(g);
      return { windows, angles };
    });
  });
  assert.ok(moving.windows.length >= 9 && new Set(moving.windows.map(String)).size > 1);
  assert.ok(still.windows.length >= 9 && new Set(still.windows.map(String)).size === 1);
  assert.ok(moving.angles.some((a) => Math.abs(a) > 0.1));
  assert.ok(still.angles.length >= 10 && still.angles.every((a) => a === 0));
});

test('chaussettes · la queue dépasse de la pile au-dessus du bouton soleil et remue', async (t) => {
  const page = await openGame(t);
  const counts = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1000;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const round = wildDreams.socks.create({ skin: 'miso', rng: wildRng(18) });
    for (let i = 0; i < 130; i++) round.tick(0.25);
    function tail(t) {
      round.finale = t;
      round.draw(g);
      // Pelage roux dans la zone libre entre le haut de la pile et le soleil.
      const pixels = g.getImageData(665, 565, 178, 194).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 170 && pixels[i + 1] < 170 && pixels[i + 2] < 95) count++;
      }
      return count;
    }
    return [tail(2.5), tail(3.1), tail(3.7)];
  });
  assert.ok(Math.max(...counts) > 1600 && new Set(counts).size > 1, String(counts));
});

for (const [width, height] of [[390, 844], [844, 390]]) {
  test(width + ' × ' + height + ' · J5 à J7, nuage, cibles visibles, trois secondes de jeu et réveil', async (t) => {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, offline: true, locale: 'fr-FR' });
    t.after(() => page.close());
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => { crypto.getRandomValues = (a) => a.fill(19); });
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(10000);
    await page.goto(pathToFileURL('index.html').href);
    const tap = async (selector) => {
      const box = await page.locator(selector).boundingBox();
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    };
    await tap('#new');
    for (const [day, id] of [[5, 'disco'], [6, 'simon'], [7, 'medley']]) {
      await page.evaluate((day) => {
        game.state.weekDay = day;
        game.state.minutes = (day - 1) * 1440 + nightfall;
        game.state.evening = false;
        game.state.appointmentDone = true;
        game.sleepUntilMorning();
      }, day);
      await page.clock.fastForward(700);
      await tap('[data-act=dream]');
      assert.equal(await page.evaluate(() => wildSession.dream.id), id);
      for (let i = 0; i < 8; i++) await page.clock.fastForward(250);
      const boxes = await page.evaluate(() => {
        const { round } = wildSession;
        const boxes = [];
        function bounds({ g }, x, y, w, h) {
          const m = g.getTransform();
          boxes.push([m.a * (x - w) + m.e, m.d * (y - h) + m.f, m.a * (x + w) + m.e, m.d * (y + h) + m.f]);
        }
        const paw = DreamArt.prototype.paw, button = simonButton, dog = simonDog;
        DreamArt.prototype.paw = function (x, y, size, lit) {
          if (size > 1) bounds(this, x, y - 30 * size, 121 * size, 99 * size);
          paw.call(this, x, y, size, lit);
        };
        simonButton = (art, x, ...rest) => {
          bounds(art, x, 818, 108, 116);
          button(art, x, ...rest);
        };
        simonDog = (art, x, y, s, ...rest) => {
          bounds(art, x, y, 208 * s, 183 * s);
          dog(art, x, y, s, ...rest);
        };
        round.tick(1 / 60);
        drawWild();
        DreamArt.prototype.paw = paw;
        simonButton = button;
        simonDog = dog;
        return boxes;
      });
      assert.equal(boxes.length, { disco: 1, simon: 5, medley: 0 }[id]);
      for (const [x, y, right, bottom] of boxes) {
        assert.ok(x >= (width - 390) / 2 && right <= (width + 390) / 2);
        assert.ok(y >= (height - 390) / 2 && bottom <= (height + 390) / 2);
        assert.ok(Math.min(right - x, bottom - y) >= (id === 'disco' ? 200 : 170) * 0.39);
      }
      for (let i = 0; i < 12; i++) {
        const x = await page.evaluate(() => {
          const r = wildSession.round;
          return r.phase === 'copy' ? poseButtons[r.sequence[r.cursor]] : 500;
        });
        if (id !== 'disco' || i % 5 === 0)
          await page.touchscreen.tap(width / 2 + (x - 500) * 0.39, height / 2 + 318 * 0.39);
        await page.clock.fastForward(250);
      }
      const { elapsed, score } = await page.evaluate(() => {
        const r = wildSession.round;
        return { elapsed: r.elapsed, score: (r.part ?? r).score };
      });
      assert.ok(elapsed >= 3 && score > 0, [id, elapsed, score].join(' '));
      await tap('#wildWake');
      assert.ok(await page.locator('#wild').isHidden());
      assert.ok(await page.locator('#modal.moon[open]').isVisible());
    }
    await page.evaluate(() => openPanel('wildbook'));
    assert.equal(await page.locator('[data-wild] canvas').count(), 3);
    assert.deepEqual(errors, []);
  });
}

test('la main réduite reste fixe, les touches du clavier sont distinctes du doigt dans les rêves', async (t) => {
  const page = await openGame(t);
  const hands = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('2d');
    const art = new DreamArt(g), finger = wildFinger;
    const hands = [];
    wildFinger = () => {
      const { e, f } = g.getTransform();
      hands.push([e, f]);
    };
    for (const gesture of ['rhythm', 'sequence']) for (const reduced of [true, false]) {
      for (const age of [0.26, 0.96]) {
        g.save();
        wildHand(art, gesture, age, reduced);
        g.restore();
      }
    }
    wildFinger = finger;
    startWild('simon', false, 19);
    wildSession.intro = 2;
    const r = wildSession.round;
    for (let i = 0; i < 6; i++) r.tick(0.25);
    r.sequence = [1, 0];
    return hands;
  });
  for (const i of [0, 4]) {
    assert.deepEqual(hands[i], hands[i + 1]);
    assert.notDeepEqual(hands[i + 2], hands[i + 3]);
  }
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.evaluate(() => wildSession.round.selected), 3);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => wildSession.round.selected), 0);
  for (const key of ['ArrowRight', 'Space', 'ArrowLeft', 'Space']) await page.keyboard.press(key);
  assert.equal(await page.evaluate(() => wildSession.round.score), 2);
});

test('boum · en mouvement réduit les deux points glissent à plat et les facettes restent immobiles', async (t) => {
  const page = await openGame(t);
  const [normal, still] = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('2d');
    const oval = DreamArt.prototype.oval, fillRect = g.fillRect.bind(g);
    let frame;
    DreamArt.prototype.oval = function (x, y, w, h, color) {
      if (color === '#ff1234') frame.points.push([x, y]);
      if (y === 816) frame.shadows.push(w);
      oval.call(this, x, y, w, h, color);
    };
    g.fillRect = (x, y, w, h) => {
      if (w === 17 && h === 17) frame.angles.push(g.getTransform().b);
      fillRect(x, y, w, h);
    };
    return [false, true].map((reduced) => {
      const r = wildDreams.disco.create({ wild: true, reduced, skin: 'miso', other: 'plume', rng: wildRng(19) });
      return [0.2, 0.7, 1.1].map((elapsed) => {
        frame = { points: [], shadows: [], angles: [] };
        r.elapsed = elapsed;
        r.draw(g);
        return frame;
      });
    });
  });
  for (const series of [normal, still]) {
    assert.ok(series.every((f) => f.points.length === 2 && f.angles.length > 10));
    assert.ok(series[0].shadows[0] < series[2].shadows[0]);
    assert.notEqual(series[0].points[0][0], series[1].points[0][0]);
  }
  assert.notDeepEqual(normal[0].angles, normal[1].angles);
  assert.notEqual(normal[0].points[0][1], normal[1].points[0][1]);
  assert.ok(still.every((f) => f.points.every(([, y]) => y === still[0].points[0][1])));
  assert.deepEqual(still[0].angles, still[1].angles);
});

test('Biscotte · les quatre dessins du chat, le maître une pose sur deux et la banane en chœur', async (t) => {
  const page = await openGame(t);
  const frames = await page.evaluate(() => {
    startWild('simon', true, 19);
    const r = wildSession.round, g = $('#wild canvas').getContext('2d');
    const cat = drawCat, human = dreamDancer, banana = dreamBanana;
    let frame;
    drawCat = (ctx, options) => {
      frame.cats.push([options.skin, options.pose, !!options.onNose]);
      cat(ctx, options);
    };
    dreamDancer = (...args) => { frame.people++; human(...args); };
    dreamBanana = (...args) => { frame.bananas++; banana(...args); };
    function capture() {
      frame = { people: 0, bananas: 0, cats: [] };
      r.draw(g);
      return frame;
    }
    const result = [];
    for (let i = 0; i < 3; i++) {
      r.tick(0.1);
      result.push(capture());
      for (let j = 0; j < 3; j++) r.tick(0.2);
    }
    while (!r.ending) r.tick(0.25);
    result.push(capture());
    drawCat = cat;
    dreamDancer = human;
    dreamBanana = banana;
    return result;
  });
  assert.deepEqual(frames.map((f) => f.people), [0, 1, 0, 1]);
  assert.deepEqual(frames[0].cats.slice(1), [
    ['miso', 'surprise', false], ['miso', 'idle', true], ['miso', 'idle', false], ['miso', 'raised', false],
  ]);
  assert.equal(frames[3].bananas, 4);
  assert.deepEqual(frames[3].cats.map(([skin]) => skin), ['miso', 'plume']);
});

test('grand méli-mélo · lune proportionnelle, verbe et geste du prochain rêve et dessin de chaque éclair', async (t) => {
  const page = await openGame(t);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const result = await page.evaluate(() => {
    startWild('medley', true, 19);
    wildSession.intro = 2;
    const r = wildSession.round, steps = [], verbs = [], gestures = [], progress = [];
    const moon = wildMoon, text = wildText, hand = wildHand;
    wildMoon = (art, ratio) => { progress.push(ratio); moon(art, ratio); };
    wildText = (g, value, ...rest) => {
      if (r.curtain) verbs.push(value);
      text(g, value, ...rest);
    };
    wildHand = (art, key, ...rest) => { gestures.push(key); hand(art, key, ...rest); };
    const next = [];
    for (let i = 0; i < 6; i++) {
      const current = r.part, draw = current.draw.bind(current);
      current.draw = (g) => { steps.push([r.dream.id, current.reduced]); draw(g); };
      drawWild();
      for (let j = 0; j < 28; j++) r.tick(0.25);
      if (i === 5) break;
      next.push([t(r.dream.verb), r.dream.gesture]);
      for (let j = 0; j < 12; j++) {
        if (j === 6) drawWild();
        r.tick(0.1);
      }
    }
    wildMoon = moon;
    wildText = text;
    wildHand = hand;
    return { steps, progress, next, verbs, gestures, total: r.duration };
  });
  assert.equal(result.steps.length, 6);
  assert.ok(result.steps.every(([, reduced]) => reduced));
  assert.deepEqual(result.steps.slice(0, 2).map(([id]) => id), ['stack', 'rocket']);
  assert.deepEqual(result.next, result.verbs.map((v, i) => [v, result.gestures[i]]));
  assert.equal(result.progress.length, 11);
  for (const [i, ratio] of result.progress.entries()) {
    const elapsed = Math.floor(i / 2) * 8.2 + (i % 2 ? 7.6 : 0);
    assert.ok(Math.abs(ratio - elapsed / result.total) < 1e-8);
  }
});

test('Biscotte · le verbe reste au-dessus des personnages et la patte annonce le tour du chat', async (t) => {
  const page = await openGame(t);
  const { verbs, cues } = await page.evaluate(() => {
    const verbs = [], cues = [], text = wildText, paw = DreamArt.prototype.paw;
    wildText = (g, value, y, size) => {
      if (value === t('wild.simon.verb')) verbs.push(y);
      text(g, value, y, size);
    };
    DreamArt.prototype.paw = function (...args) {
      if (args[3]) cues.push(wildSession.round.phase);
      paw.apply(this, args);
    };
    startWild('simon', false, 19);
    wildSession.intro = 2;
    const r = wildSession.round;
    for (let i = 0; i < 6; i++) r.tick(0.25);
    drawWild();
    r.tick(0.25);
    r.tick(0.25);
    drawWild();
    wildText = text;
    DreamArt.prototype.paw = paw;
    return { verbs, cues };
  });
  assert.ok(verbs.length && verbs.every((y) => y <= 250));
  assert.deepEqual(cues, ['copy']);
});

test('Biscotte · en finale réduite les têtes restent fixes et les poses changent', async (t) => {
  const page = await openGame(t);
  const frames = await page.evaluate(() => {
    startWild('simon', false, 19);
    const r = wildSession.round, dog = simonDog, cat = copyCat, frames = [];
    r.ending = r.reduced = true;
    simonDog = (...args) => { frames.push([args[4], args[5]]); dog(...args); };
    copyCat = (...args) => { frames.push([args[5], args[6]]); cat(...args); };
    for (const time of [0.35, 1.5]) {
      r.finale = time;
      r.draw($('#wild canvas').getContext('2d'));
    }
    simonDog = dog;
    copyCat = cat;
    return frames;
  });
  assert.deepEqual(frames, [[2, 0], [2, 0], [2, 0], [null, 0], [null, 0], [null, 0]]);
});

test('boum · la boule et le maître laissent la place au record et aux étoiles', async (t) => {
  const page = await openGame(t);
  const [ball, head] = await page.evaluate(() => {
    startWild('disco', false, 19);
    const r = wildSession.round, g = $('#wild canvas').getContext('2d');
    const original = g.getTransform(), dancer = dreamDancer, mirror = discoBall;
    let ball, head;
    discoBall = (...args) => { ball = (g.getTransform().e - original.e) / original.a; mirror(...args); };
    dreamDancer = (art, x, y, s, ...rest) => { head = y - 164 * s; dancer(art, x, y, s, ...rest); };
    r.ending = r.done = true;
    r.elapsed = r.duration;
    r.finale = 3.8;
    r.draw(g);
    discoBall = mirror;
    dreamDancer = dancer;
    return [ball, head];
  });
  assert.ok(Math.abs(ball - 500) >= 270);
  assert.ok(head > 525);
});

test('boum et Biscotte · une seule copie du fond par image, renouvelée après redimensionnement', async (t) => {
  const page = await openGame(t);
  const results = await page.evaluate(() => ['disco', 'simon'].map((id) => {
    startWild(id, false, 19);
    const g = $('#wild canvas').getContext('2d'), draw = g.drawImage;
    const frames = [];
    g.drawImage = function (canvas, ...args) {
      frames.push(canvas);
      draw.call(this, canvas, ...args);
    };
    drawWild();
    drawWild();
    g.canvas.width += 10;
    drawWild();
    g.drawImage = draw;
    return [frames.length, frames[0] === frames[1], frames[1] !== frames[2]];
  }));
  assert.deepEqual(results, [[3, true, true], [3, true, true]]);
});

test('méli-mélo · la main de chaque intro et de chaque rappel suit la cible de l’éclair', async (t) => {
  const page = await openGame(t);
  const hands = await page.evaluate(() => {
    startWild('medley', true, 19);
    const r = wildSession.round, hands = [], hand = wildHand;
    wildHand = (art, gesture, age, reduced, hint) => {
      const target = r.part.hint;
      hands.push([gesture, hint?.x === target?.x && hint?.y === target?.y]);
      hand(art, gesture, age, reduced, hint);
    };
    for (let i = 0; i < r.list.length; i++) {
      if (i) for (let j = 0; j < 4; j++) r.tick(0.2);
      drawWild();
      wildSession.intro = 2;
      if (i) for (let j = 0; j < 2; j++) r.tick(0.2);
      for (let j = 0; j < 16; j++) r.tick(0.25);
      drawWild();
      for (let j = 0; j < 12; j++) r.tick(0.25);
    }
    wildHand = hand;
    return hands;
  });
  const expected = ['tap', 'hold', 'tap', 'drag', 'rhythm', 'sequence'];
  assert.deepEqual(hands, expected.flatMap((gesture) => [[gesture, true], [gesture, true]]));
});

test('méli-mélo · sous les nuages, sortie puis entrée, avec une case par éclair et les succès en étoile', async (t) => {
  const page = await openGame(t);
  const result = await page.evaluate(() => {
    startWild('medley', true, 19);
    const r = wildSession.round, frames = [], star = DreamArt.prototype.star;
    wildSession.intro = 2;
    for (let i = 0; i < 3; i++) {
      const outgoing = r.part;
      if (i !== 1) outgoing.score = 100;
      for (let j = 0; j < 28; j++) r.tick(0.25);
      const frame = { stars: 0, under: 0, boxes: 0 };
      const g = $('#wild canvas').getContext('2d');
      function sample(part) {
        const draw = part.draw;
        part.draw = function (ctx) { frame.under++; draw.call(this, ctx); };
        drawWild();
        part.draw = draw;
      }
      r.tick(0.1);
      sample(outgoing);
      r.tick(0.25);
      r.tick(0.25);
      DreamArt.prototype.star = function (...args) { frame.stars++; star.apply(this, args); };
      const box = g.roundRect;
      g.roundRect = function (...args) { frame.boxes++; box.apply(this, args); };
      drawWild();
      g.roundRect = box;
      DreamArt.prototype.star = star;
      r.tick(0.25);
      r.tick(0.25);
      sample(r.part);
      r.tick(0.1);
      frames.push(frame);
    }
    return frames;
  });
  assert.deepEqual(result.map((f) => f.boxes), [6, 6, 6]);
  assert.deepEqual(result.map((f) => f.stars), [1, 1, 2]);
  assert.deepEqual(result.map((f) => f.under), [2, 2, 2]);
});

test('intros · les verbes dégagent les oreilles, le danseur et le duo du ballon fou', async (t) => {
  const page = await openGame(t);
  const positions = await page.evaluate(() => {
    const positions = {}, text = wildText;
    wildText = (g, value, y, size) => {
      if (value === t(wildSession.dream.verb)) positions[wildSession.dream.id] = y;
      text(g, value, y, size);
    };
    for (const id of ['simon', 'rocket', 'balloon', 'disco', 'stack']) startWild(id, true, 19);
    wildText = text;
    return positions;
  });
  assert.equal(positions.stack, 483);
  assert.ok(positions.simon <= 220 && positions.disco <= 250, JSON.stringify(positions));
  assert.ok(positions.balloon <= 120 && positions.rocket <= 360, JSON.stringify(positions));
});
