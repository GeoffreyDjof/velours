import assert from 'node:assert/strict';
import { capture, prepareCapture } from './capture.mjs';

function morningScene(day) {
  game.state = newLife();
  game.time = day === 4 ? 7 : 0; // Décaler les poussières de jour hors de la tour pendant les confettis.
  Object.assign(game.state, { welcome: welcome.length, weekDay: day, minutes: (day - 1) * 1440 + morning });
  if (day > 2) {
    game.state.court.visits = 1;
    game.state.album.court = { week: 1, day: 2, name: game.other.name, skin: game.other.skin };
  }
  if (day > 3) game.state.album.human = { week: 1, day: 3, name: game.cat.name, skin: game.cat.skin };
  game.wake();
  startPlaying();
  // Laisser le tapis libre autour du pouf et des deux coureurs.
  game.state.mouse = day === 3 ? 610 : 1090;
  game.state.mouseBag = game.state.mouseBag.filter((x) => x !== game.state.mouse);
  game.tick(day === 3 ? 2.15 : 2.5);
}

function sock() {
  game.go(game.cat, 'human', false, 'humanPaw');
  for (let i = 0; i < 300 && !game.cat.task; i++) game.tick(1 / 60);
  game.tick(0.55);
  if (!humanPresent(game) || pretending(game) || game.cat.task?.id !== 'humanPaw' ||
      gestureAge(game.cat.task) >= prank.sneeze) throw new Error('Chaussette hors champ ou réveil trop tôt');
}

function courtyard() {
  runToCourt(game);
  game.tick(4);
  const visit = game.courtVisit;
  visit.go('gate');
  visit.exchange('ball');
  game.tick(0.68);
  courtButtons();
  courtArt.paint(visit);
  if (visit.place !== 'gate' || visit.gesture !== 'ball' || visit.stuck) throw new Error('Balle absente');
}

function finishLine() {
  const race = game.race;
  Object.assign(game.cat, { x: 1230, y: 596 });
  race.pick('scratch');
  race.pick('sofa');
  for (let i = 0; i < 600 && race.cheerAt === null; i++) game.tick(1 / 60);
  game.tick(0.48);
  if (race.cheerAt === null || race.runners.length !== 2) throw new Error('Arrivée des deux chats manquée');
}

function evening() {
  game.tick(2);
  game.swap();
  game.go(game.cat, 'butterfly');
  for (let i = 0; i < 600 && !game.hunt; i++) game.tick(1 / 60);
  game.tick(0.49);
  game.pounce();
  game.tick(4);
  game.state.minutes = 3 * 1440 + nightfall;
  // Le fondu du changement de pièce utilise Web Animations, à part des transitions CSS.
  for (const animation of $('#fade').getAnimations()) animation.finish();
  const [first, second] = dayMoments(game.state);
  if (first.id !== 'butterfly' || second.id !== 'race' || !second.duo || first.skin === second.skin)
    throw new Error('Souvenirs attendus : papillon de Plume et course à deux');
}

async function moon() {
  // Attendre le dessin des deux SVG chargés de façon asynchrone par paintMoment.
  const NativeImage = Image;
  const ready = [];
  window.Image = class extends NativeImage {
    constructor() {
      super();
      ready.push(new Promise((resolve, reject) => {
        this.addEventListener('load', resolve);
        this.addEventListener('error', reject);
      }));
    }
  };
  game.sleepUntilMorning();
  window.Image = NativeImage;
  if (ready.length !== 2) throw new Error('Il manque un pictogramme sur la lune');
  await Promise.all(ready);
}

async function draw() {
  paint(game, 0);
  refreshSpots();
  renderHUD();
  $('#toast').hidden = true;
  await Promise.all([$('#daylight').decode(), $('#nightfall').decode()]);
  const tower = game.cat.room === 'terrasse' ? [1065, 25, 27, 128] : [1249, 62, 22, 94];
  if (ctx.getImageData(...tower).data.some((v, i) => i % 4 === 0 && v > 190))
    throw new Error('Particules sur la tour Eiffel');
}

function dreamScene(id) {
  startWild(id, false, 16);
  $('#wildWake').hidden = true;
  const { round } = wildSession;
  const g = $('#wild canvas').getContext('2d');
  // Peindre la manche seule, sans les aides de drawWild ni la jauge de temps.
  round.reduced = false;
  if (id === 'rocket') {
    for (let frame = 1; frame <= 1065; frame++) {
      round.input(frame % 72 >= 42 ? 'down' : 'up');
      round.tick(1 / 60);
    }
    const visible = round.targets.filter((p) => p.x > 131 && p.x < 885 && !p.flee);
    if (!visible.some((p) => p.kind === 'pigeon') || visible.filter((p) => p.kind === 'fish').length < 3)
      throw new Error('Pigeon ou sardines hors champ');
    g.setTransform(1.2, 0, 0, 1.2, 480, -60);
  } else {
    // Une frappe un peu avant le temps pour saisir le bond au passage du laser sur la patte.
    for (let frame = 0; frame < 75; frame++) {
      if (frame === 65) round.input('down', 500, 801, 'pointer');
      round.tick(1 / 60);
    }
    if (!round.perfect || Math.abs(round.elapsed - 2 * round.beat) > 1e-8)
      throw new Error('Le laser a manqué la patte');
  }
  g.save();
  round.draw(g);
  g.restore();
  if (id === 'rocket') {
    // Le fût suit le défilement des toits dans le repère du rêve.
    const { a, e, f } = g.getTransform();
    const x = e + a * (730 - 46 * round.elapsed);
    const tower = g.getImageData(x - 6, f + a * 410, 12, 360 * a);
    if (tower.data.some((v, i) => i % 4 === 0 && v > 190))
      throw new Error('Lumière sur la tour Eiffel du rêve');
  }
}

async function shots(page, lang) {
  async function shot(n) {
    const path = `press/shots/${lang}-${n}.png`;
    await prepareCapture(page);
    assert.equal(await page.locator('#hint:visible, #toast:visible, #thought:visible').count(), 0, path);
    const moving = await page.evaluate(() => document.getAnimations().map((a) =>
      a.animationName || a.effect.target.id));
    assert.deepEqual(moving, [], 'Animation encore active dans ' + path);
    const png = await page.screenshot({ path });
    assert.equal(png.readUInt32BE(16), 1920);
    assert.equal(png.readUInt32BE(20), 1080);
    console.log(path);
  }

  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
  await shot(1);
  await page.evaluate(morningScene, 3);
  await page.evaluate(sock);
  await page.evaluate(draw);
  await shot(2);
  await page.evaluate(morningScene, 2);
  await page.evaluate(() => game.swap());
  await page.evaluate(draw);
  await page.evaluate(courtyard);
  assert.ok(await page.locator('#court').isVisible());
  await shot(3);
  await page.evaluate(() => new Promise((resolve) => {
    modal.addEventListener('close', () => resolve(), { once: true });
    modal.close();
  }));
  await page.evaluate(morningScene, 4);
  await page.evaluate(finishLine);
  await page.evaluate(draw);
  await shot(4);
  await page.evaluate(evening);
  await page.evaluate(draw);
  await page.evaluate(moon);
  assert.ok(await page.locator('.moon [data-act="sun"]').isVisible());
  assert.equal(await page.locator('.moments canvas:visible').count(), 2);
  assert.ok(await page.locator('.moon [data-act=dream]').isVisible());
  await shot(5);
  for (const [n, id] of [[6, 'rocket'], [7, 'disco']]) {
    await page.evaluate(dreamScene, id);
    assert.ok(await page.locator('#wildResult').isHidden());
    assert.deepEqual(await page.locator('#wild canvas').boundingBox(), { x: 0, y: 0, width: 1920, height: 1080 });
    await shot(n);
  }
}

await capture(['en', 'fr'], shots);
