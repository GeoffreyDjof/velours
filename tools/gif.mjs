import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { capture, prepareCapture } from './capture.mjs';

const dream = process.argv.includes('--dream');
const output = dream ? 'press/velours-reve-10s.gif' : 'press/velours-10s.gif';
const fps = 15;
const frames = 10 * fps;

function film(frames) {
  const race = game.race;
  const [miso, plume] = game.state.cats;
  const start = [{ x: 780, y: 700 }, { x: 928, y: 748 }];
  Object.assign(game.state, { weekDay: 4, minutes: 3 * 1440 + 11 * 60, mouse: 1230 });
  for (const [i, cat] of game.state.cats.entries()) {
    game.clear(cat);
    Object.assign(cat, start[i], { stand: null, dir: -1 });
  }
  game.time = 1.6;

  // Isoler la course dans cette page, sans sélection, chiffres ni invitation de la cour.
  const renderCat = paintCat;
  paintCat = (cat, active, t) => renderCat(cat, false, t);
  ctx.strokeText = ctx.fillText = courtArt.salon = () => {};
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const g = canvas.getContext('2d');
  const draw = (image) => g.drawImage(image, 100, 250, 1056, 594, 0, 0, 640, 360);
  const touches = [['scratch', 7], ['sofa', 18]];
  function ripple(id, age) {
    if (age < 0 || age > 9) return;
    const { x, y } = race.flags[id];
    const f = age / 9;
    ctx.save();
    ctx.globalAlpha = 1 - f;
    ctx.shadowColor = '#7d3612';
    ctx.shadowBlur = 6;
    ellipse(x + 5, y - 70, 24 + 55 * f, 24 + 55 * f, '#ffdb494a', '#fff9db', 8);
    ellipse(x + 5, y - 70, 15, 15, '#fff9db', '#ffbc3d', 4);
    ctx.restore();
  }

  let raced = false, slid = false, cheered = false, returning = false;
  return (i) => {
    for (const [id, at] of touches) if (i === at) race.pick(id);
    // Quatre pas de jeu par image à 15 i/s, comme dans frame().
    for (let n = 0; i && n < 4; n++) game.tick(1 / 60);
    if (i === touches[1][1] && !race.running) throw new Error('Les fanions ne sont pas reliés');
    if (miso.pose === 'sprint' && plume.pose === 'sprint') raced = true;
    if (race.slide?.c === plume && race.cushion) slid = true;
    if (race.cheerAt !== null) cheered = true;
    if (cheered && !race.running && !returning) {
      returning = true;
      for (const [j, cat] of game.state.cats.entries()) cat.steps.push({ ...start[j], mode: 'walk', dir: -1 });
    }
    if (i === frames - 1) {
      if (!raced || !slid || !cheered || !game.applied('race')) throw new Error('Course incomplète');
      if (game.state.cats.some((cat, j) => cat.pose !== 'idle' || distance(cat, start[j])))
        throw new Error('Les chats ne sont pas revenus au départ');
    }
    paint(game, i ? 1 / 15 : 0);
    for (const [id, at] of touches) ripple(id, i - at);
    draw(sprites.salon);
    draw(ctx.canvas);
    return canvas.toDataURL('image/png').split(',')[1];
  };
}

function towerFilm(frames) {
  const round = wildDreams.stack.create({ rng: wildRng(7), wild: false, skin: 'miso', other: 'plume' });
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const g = canvas.getContext('2d');
  const first = canvas.cloneNode();
  // À 120 Hz, la pelote se pose au pas 680, juste à la finale.
  const tick = 1 / 120, cruise = 11;
  round.elapsed = round.duration - 680 * tick;
  const drops = [16, 184, 334, 468, 628];
  let step = 0;
  function stepsPerFrame() {
    if (round.ending) {
      if (round.finale < 1 / 3 - 1e-8) return 3; // Zoom pendant la montée de Miso.
      return round.collapsing && !round.landed ? 4 : 8;
    }
    // Au croissant puis au bocal, laisser monter la caméra avant de reprendre le rythme.
    if (round.score < 3) return cruise;
    const age = round.elapsed - round.impact;
    return Math.min(cruise, (round.score === 3 ? 2 : 1) + Math.floor(age * 30 + 1e-8));
  }
  return (i) => {
    const score = round.score, steps = stepsPerFrame();
    for (let n = 0; i && n < steps; n++) {
      if (drops.includes(step++)) round.input('down');
      if (round.done) round.finale += tick;
      else round.tick(tick);
      if (round.score !== score) break;
    }
    // Garder Miso au pied de la pile dans le cadre pendant la montée de la caméra.
    const extra = round.camera * Math.max(0, 1 - 3 * round.finale);
    const scale = canvas.height / (1000 + extra);
    g.setTransform(scale, 0, 0, scale, canvas.width / 2 - 500 * scale, 0);
    round.draw(g);
    // Laisser les plumes retomber et fondre vers le premier coussin.
    if (!i) first.getContext('2d').drawImage(canvas, 0, 0);
    if (i >= frames - 12) {
      g.save();
      g.resetTransform();
      g.globalAlpha = (i - frames + 13) / 12;
      g.drawImage(first, 0, 0);
      g.restore();
    }
    if (i === frames - 1 && (round.score !== drops.length || !round.lean || !round.landed || !round.done))
      throw new Error('Tour ou finale incomplète');
    return canvas.toDataURL('image/png').split(',')[1];
  };
}

function loopDifference() {
  // Comparer les images décodées, tramage et transparence du GIF compris.
  const rgb = execFileSync('ffmpeg', [
    '-v', 'error', '-i', output, '-vf', `select='eq(n,0)+eq(n,${frames - 1})'`,
    '-fps_mode', 'passthrough', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-',
  ], { maxBuffer: 2_000_000 });
  const pixels = 640 * 360;
  assert.equal(rgb.length, 2 * pixels * 3);
  let changed = 0;
  for (let i = 0; i < pixels * 3; i += 3) {
    if (rgb.readUIntBE(i, 3) !== rgb.readUIntBE(i + pixels * 3, 3)) changed++;
  }
  return 100 * changed / pixels;
}

function encode(dir) {
  // Le tramage ordonné reste fixe sur les dalles quand les chats passent devant.
  const palette = 'split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=3';
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', '-framerate', String(fps), '-i', join(dir, '%03d.png'),
    '-filter_complex', palette, '-loop', '0', '-final_delay', '7', output,
  ], { stdio: 'inherit' });
  const size = statSync(output).size;
  assert.ok(size < 8_000_000, 'Le GIF atteint ou dépasse 8 Mo');
  const difference = loopDifference();
  console.log(output, size, 'octets, boucle', difference.toFixed(3) + '% de pixels différents');
  assert.ok(difference < 3, 'La boucle change au moins 3 % des pixels');
}

const dir = mkdtempSync(join(tmpdir(), 'velours-'));
try {
  await capture(['en'], async (page) => {
    const render = await page.evaluateHandle(dream ? towerFilm : film, frames);
    for (let i = 0; i < frames; i++) {
      await prepareCapture(page);
      const png = await render.evaluate((frame, i) => frame(i), i);
      writeFileSync(join(dir, String(i).padStart(3, '0') + '.png'), png, 'base64');
    }
  });
  encode(dir);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
