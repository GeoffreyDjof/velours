import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const bedtime = 'Dormir jusqu’à demain';
const shotNumbers = new Set();

function reportError(error) {
  console.error(error);
  process.exitCode = 1;
}

async function shot(page, name) {
  assert.match(name, /^\d{2}-/);
  const number = name.slice(0, 2);
  assert.ok(!shotNumbers.has(number), 'Numéro de capture en double · ' + name);
  shotNumbers.add(number);
  await page.mouse.move(0, 0); // Écarter les infobulles du décor.
  if (name.endsWith('-en')) await checkNoFrench(page, name);
  await page.screenshot({ path: `dist/shots/${name}.png`, animations: 'disabled', scale: 'css' });
}

async function checkNoFrench(page, name) {
  const found = await page.evaluate(() => {
    const texts = [document.body.innerText, document.title];
    for (const el of document.querySelectorAll('[aria-label], [title]')) {
      texts.push(el.getAttribute('aria-label'), el.getAttribute('title'));
    }
    const normalize = (s) => s.trim().replace(/\s+/g, ' ');
    const content = texts.filter(Boolean).map(normalize);
    const labels = new Set();
    for (const el of document.querySelectorAll('button, [aria-label]')) {
      if (el.matches('button')) labels.add(normalize(el.innerText));
      if (el.ariaLabel) labels.add(normalize(el.ariaLabel));
    }
    return Object.entries(strings.fr).filter(([key, fr]) => {
      if (fr === strings.en[key]) return false;
      const value = normalize(fr);
      return value.length < 6 ? labels.has(value) : content.some((text) => text.includes(value));
    });
  });
  assert.deepEqual(found, [], 'Texte français dans ' + name);
}

async function checkShortLabels(page) {
  const button = await page.evaluateHandle(() => {
    const b = document.createElement('button');
    b.textContent = 'Miso';
    b.ariaLabel = 'Plume';
    document.body.append(b);
    return b;
  });
  await checkNoFrench(page, 'noms communs aux deux langues');
  await button.evaluate((b) => { b.textContent = 'Boire plus'; b.ariaLabel = 'Plus one'; });
  await checkNoFrench(page, 'mots courts dans un libellé plus long');
  await button.evaluate((b) => { b.textContent = '  Boire\n'; b.ariaLabel = ' Plus '; });
  await assert.rejects(checkNoFrench(page, 'bouton et aria-label'), (error) => {
    assert.deepEqual(error.actual.map(([, fr]) => fr).sort(), ['Boire', 'Plus']);
    return true;
  });
  await button.evaluate((b) => b.remove());
  await button.dispose();
}

async function checkWithoutJS(browser) {
  const page = await browser.newPage({ offline: true, javaScriptEnabled: false });
  for (const file of ['index.html', 'dist/Velours.html']) {
    await page.goto(pathToFileURL(file).href);
    assert.equal(await page.title(), 'Velours');
    assert.equal(await page.locator('noscript [lang="fr"]').innerText(), 'Active JavaScript pour jouer à Velours.');
    assert.equal(await page.locator('noscript [lang="en"]').innerText(), 'Enable JavaScript to play Velours.');
  }
  await page.close();
}

async function checkIframe(browser) {
  const page = await browser.newPage({ offline: true, locale: 'fr-FR' });
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  // Deux origines locales distinctes, servies par Playwright sans accès au réseau.
  const url = 'http://127.0.0.1/Velours.html';
  await page.route(url, (route) => route.fulfill({ path: 'dist/Velours.html', contentType: 'text/html' }));
  await page.route('http://localhost/', (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><iframe width="960" height="600" src="${url}" allow="autoplay; fullscreen"
      sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-forms"></iframe>`,
  }));
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    window.audioStarts = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.audioStarts.push({ gesture: navigator.userActivation.hasBeenActive, context: this.context });
      return start.apply(this, args);
    };
  });
  await page.goto('http://localhost/');
  const frame = page.frame({ url });
  assert.deepEqual(await frame.evaluate(() => [innerWidth, innerHeight, audioStarts.length]), [960, 600, 0]);
  await frame.locator('#new').click();
  assert.ok(await page.evaluate(() => document.activeElement === document.querySelector('iframe')));
  await frame.waitForFunction(() => audioStarts.some((s) => s.context.state === 'running'));
  assert.ok(await frame.evaluate(() => audioStarts.every((s) => s.gesture)));
  await page.keyboard.press('j');
  await frame.locator('#modal[open] #rendezvous').waitFor();
  await page.keyboard.press('Escape');
  await page.keyboard.press('c');
  assert.equal(await frame.evaluate(() => JSON.parse(localStorage.getItem('velours-paris-v2')).active), 1);
  await frame.goto(url);
  assert.equal(await frame.evaluate(() => audioStarts.length), 0);
  await frame.locator('#continue').click();
  await frame.locator('#name').filter({ hasText: 'Plume' }).waitFor();
  // Le focus du rêve doit rester local à l’iframe, même avant le premier clic sur le nuage.
  assert.equal(await frame.locator('#wild [autofocus]').count(), 0);
  await frame.evaluate(() => game.pauseEvening());
  await frame.locator('[data-act=dream]').click();
  assert.ok(await frame.locator('#wild canvas').evaluate((el) => document.activeElement === el));
  await page.keyboard.press('Escape');
  assert.ok(await frame.locator('[data-act=sun]').evaluate((el) => document.activeElement === el));
  assert.deepEqual(errors, [], 'Erreurs dans la page hôte ou dans le jeu embarqué');
  await page.close();
}

async function checkSuspended(page) {
  const elapsed = await page.evaluate(async () => {
    const start = game.time;
    for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
    return game.time - start;
  });
  assert.equal(elapsed, 0, 'Le temps doit rester suspendu');
}

async function checkBar(page) {
  const layout = await page.evaluate(async () => {
    await new Promise(requestAnimationFrame); // Laisser resize() mettre le HUD à l’échelle.
    const buttons = [...document.querySelectorAll('#actions button')];
    const scene = document.querySelector('#world').getBoundingClientRect();
    const needs = document.querySelector('#needs').getBoundingClientRect();
    return buttons.length >= 1 && buttons.length <= 3 && buttons.every((button) => {
      const r = button.getBoundingClientRect();
      return r.width >= 48 && r.height >= 48 && r.top >= scene.bottom &&
        (innerWidth <= 680 ? r.bottom <= needs.top : r.top >= needs.bottom) &&
        r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
        button.ariaLabel?.includes(button.innerText.trim()) && button.querySelector('svg');
    });
  });
  assert.ok(layout, 'Boutons nommés, illustrés et visibles sous le décor, séparés des jauges');
}

async function checkTitle(page, url) {
  await page.goto(url);
  assert.equal(await page.locator('html').getAttribute('lang'), 'fr');
  await checkSuspended(page);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.equal(await page.evaluate(() => localStorage.getItem('velours-paris-v1')), null);
  assert.equal(await page.evaluate(() => localStorage.getItem('velours-paris-v2')), null);
  assert.ok(!await page.locator('#continue').isVisible());
  await shot(page, '09-titre');
  await page.setViewportSize({ width: 360, height: 740 });
  await shot(page, '10-titre-mobile');
  await page.keyboard.press('Tab');
  assert.ok(await page.getByRole('button', { name: 'Nouvelle partie' }).evaluate((b) => b.matches(':focus-visible')));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => game.time > 0);
  await checkBar(page);
  assert.equal(await page.locator('#spots .halo').count(), 1);
  assert.match(await page.locator('#toast').innerText(), /objet/);
  await page.setViewportSize({ width: 360, height: 640 });
  const gauges = await page.locator('#needs').boundingBox();
  const bubble = await page.locator('#toast').boundingBox();
  assert.ok(bubble.y + bubble.height <= gauges.y, 'La bulle ne doit pas recouvrir les jauges');
  await page.setViewportSize({ width: 360, height: 740 });
}

async function checkActionKeys(page) {
  const wish = page.locator('#actions button:focus-visible').filter({ hasText: 'Attraper la souris' });
  for (let i = 0; i < 3 && !await wish.isVisible(); i++) await page.keyboard.press('Tab');
  assert.ok(await wish.isVisible(), 'Tab atteint l’envie dans la barre');
  await shot(page, '11-barre-mobile');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => game.hunt?.id === 'mouse');
  await page.locator('#hunt').waitFor();
  await page.keyboard.press('Space');
  assert.ok(await page.evaluate(() => game.cat.steps[0]?.caught), 'Espace doit bondir depuis la barre');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { game.cat.stats.water = 10; });
  const drink = page.locator('#actions button').filter({ hasText: 'Boire' });
  await drink.focus();
  await page.keyboard.press('Space');
  assert.equal(await page.evaluate(() => game.cat.steps.at(-1)?.id), 'water');
}

async function checkDoubleClick(page) {
  const result = await page.evaluate(() => {
    game.cancel();
    game.begin(game.cat, 'mouse');
    game.hunt.elapsed = 0.5;
    const scene = document.querySelector('#scene');
    for (const detail of [1, 2]) scene.dispatchEvent(new MouseEvent('click', { detail, bubbles: true }));
    const caught = game.cat.steps[0]?.caught;
    game.tick(5);
    return { caught, name: game.state.album.mouse?.name };
  });
  assert.deepEqual(result, { caught: true, name: 'Miso' }, 'Le deuxième clic laisse finir le bond');
}

async function checkPauses(page) {
  assert.equal(await page.locator('#speed button').count(), 2);
  for (const key of ['2', '3']) {
    await page.keyboard.press(key);
    assert.equal(await page.evaluate(() => speed), 1);
  }
  await page.keyboard.press('Space');
  await page.keyboard.press('1');
  assert.equal(await page.evaluate(() => speed), 0);
  await page.keyboard.press('Space');
  await page.keyboard.press('j');
  await checkSuspended(page);
  assert.equal(await page.locator('#rendezvous li').count(), 7);
  assert.equal(await page.locator('#rendezvous li').filter({ hasText: '?' }).count(), 7);
  await page.keyboard.press('Escape');
  await checkFullJournal(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await checkSuspended(page);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const time = await page.evaluate(() => game.time);
  await page.waitForFunction((t) => game.time > t, time);
}

async function checkFullJournal(page) {
  await page.evaluate(() => {
    for (const { id, jour } of rendezvous) game.state.album[id] = { day: jour, name: 'Miso' };
  });
  await page.keyboard.press('j');
  const { titleClear, unbroken } = await page.evaluate(() => {
    const text = document.createRange();
    text.selectNodeContents(document.querySelector('#modal h1'));
    const close = document.querySelector('#close').getBoundingClientRect();
    const titleClear = text.getBoundingClientRect().right < close.left;
    const unbroken = [...document.querySelectorAll('#rendezvous li')].every((item) => {
      text.selectNodeContents(item.lastChild);
      return text.getClientRects().length === 1;
    });
    return { titleClear, unbroken };
  });
  assert.deepEqual({ titleClear, unbroken }, { titleClear: true, unbroken: true });
  await page.keyboard.press('Escape');
  await page.evaluate(() => { game.state.album = {}; });
}

async function checkContinue(page) {
  await page.reload();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('#credits').click();
  assert.match(await page.locator('#modal').innerText(), /La tour Eiffel est représentée éteinte\./);
  assert.match(await page.locator('#modal').innerText(), /Conception\s+Geo Geo/);
  await checkSuspended(page);
  await page.keyboard.press('Escape');
  await page.locator('#new').click();
  await page.locator('[data-act="close"]').click();
  await checkSuspended(page);
  await page.locator('#continue').click();
  await page.waitForFunction(() => game.time > 0);
  assert.ok(await page.evaluate(() => game.cat.stats.water < 30));
  assert.doesNotMatch(await page.locator('#toast').innerText(), /objet/);
  await page.setViewportSize({ width: 360, height: 640 });
  await checkBar(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await checkBar(page);
  await shot(page, '12-barre');
  await page.keyboard.press('?');
  await checkSuspended(page);
  assert.doesNotMatch(await page.locator('#modal').innerText(), /×3|×8/);
  await page.keyboard.press('Escape');
  for (const word of ['bulles', 'carnet']) {
    await page.keyboard.press('Escape');
    await page.evaluate(() => game.tick(8));
    await page.locator('#toast').filter({ hasText: word }).waitFor();
  }
  await checkAppointments(page);
  await page.reload();
  await page.locator('#new').click();
  await page.locator('[data-act="erase"]').click();
  await page.getByText('Clique sur un objet pour y aller.', { exact: true }).waitFor({ timeout: 10_000 });
  await page.waitForFunction(() => game.time > 0);
  assert.ok(await page.evaluate(() => game.cat.stats.water > 30));
  assert.ok(!await page.locator('#title').isVisible());
}

async function checkAppointments(page) {
  await page.getByRole('button', { name: 'Suivre l’ombre' }).click();
  await waitForMemory(page, 'filature');
  assert.match(await page.locator('#toast').innerText(), /Filature/);
  const sleep = page.locator('#actions').getByRole('button', { name: bedtime, exact: true });
  await page.evaluate(() => { game.state.minutes = 22 * 60; });
  await sleep.waitFor();
  assert.equal(await page.getByRole('button', { name: /^Dormir jusqu/ }).count(), 1, 'Un seul coucher');
  await sleep.click();
  await checkSuspended(page);
  await page.locator('[data-act=journal]').click();
  assert.match(await page.locator('#rendezvous li').first().innerText(), /Filature/);
  assert.equal(await page.locator('#rendezvous li').filter({ hasText: '?' }).count(), 6);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('velours-paris-v2')));
  assert.ok(saved.evening);
  assert.equal(saved.weekDay, 1);
  assert.equal(saved.welcome, 3);
  assert.equal(saved.album.filature.name, 'Miso');
  await page.keyboard.press('Escape');
  await page.locator('[data-act=sun]').click();
  await sleep.waitFor({ state: 'hidden' });
  await page.evaluate(() => { game.state.minutes = 1440 + 22 * 60; });
  await sleep.click();
  await page.locator('[data-act=sun]').click();
  assert.equal(await page.evaluate(() => game.weekDay), 3);
}

async function nightShot(page, name) {
  await page.locator('#toast').waitFor({ state: 'hidden' }); // Dégager le sommet de la tour.
  await shot(page, name);
  const { litTower, warmTiles, particles } = await page.evaluate(() => {
    const terrace = game.cat.room === 'terrasse';
    const tower = terrace ? [1065, 25, 27, 128] : [1249, 62, 22, 94];
    const g = new OffscreenCanvas(W, H).getContext('2d');
    // L'or et les éclats blancs ont une forte composante rouge, à l'inverse du bleu de nuit.
    const bright = (x, y, w, h) =>
      g.getImageData(x, y, w, h).data.some((value, i) => i % 4 === 0 && value > 190);
    g.drawImage(document.querySelector('#nightfall'), 0, 0, W, H);
    const warmTiles = terrace && bright(260, 610, 1120, 260);
    // Même les particules translucides doivent laisser la tour dégagée.
    const particles = ctx.getImageData(...tower).data.some((value, i) => i % 4 === 3 && value > 0);
    return { litTower: bright(...tower), warmTiles, particles };
  });
  if (litTower) reportError(`Lumière sur la tour Eiffel dans ${name}.`);
  if (particles) reportError(`Particules devant la tour Eiffel dans ${name}.`);
  if (warmTiles) reportError('Taches de lumière chaude sur le carrelage de nuit.');
}

async function waitForMemory(page, id) {
  await page.waitForFunction((id) => game.state.album[id]?.name === game.cat.name, id);
  await page.locator('#cancel').waitFor({ state: 'hidden' });
}

async function openHelpWithKeyboard(page) {
  // Un blur() forcé peut laisser Tab avancer, mais casse le transfert direct du focus.
  await page.locator('#help').evaluate((button) => {
    button.addEventListener('focus', (e) => {
      window.tabFromStage = e.relatedTarget?.matches('#stage button');
    }, { once: true });
  });
  const help = page.locator('#stage button#help:focus');
  const count = await page.locator('#stage button').count();
  for (let i = 0; i < count; i++) {
    await page.keyboard.press('Tab');
    if (await help.isVisible()) break;
  }
  assert.ok(await help.isVisible(), 'L’aide doit avoir le focus');
  assert.ok(await page.evaluate(() => window.tabFromStage), 'Tab doit transférer le focus à l’aide');
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('#modal[open]').isVisible(), 'Entrée doit ouvrir l’aide');
  const text = await page.locator('#content').innerText();
  assert.match(text, /Clique au sol pour marcher/);
  assert.match(text, /Flairer \(F\)/);
  assert.match(text, /Tab sélectionne une action\. Entrée ou Espace la lance\./);
  assert.match(text, /les papillons dorment la nuit/i);
  await page.locator('#close').click();
}

async function hunt(page) {
  await page.locator('button[data-spot="mouse"]').click();
  await page.locator('#hunt').waitFor();
  assert.equal(await page.locator('#hunt').innerText(), 'Vise le vert · Clic ou Espace');
  await shot(page, '02-affut');
  const pounce = page.locator('#actions [data-action="pounce"]');
  const before = await pounce.boundingBox();
  const aimOutside = () => page.evaluate(() => {
    setSpeed(0);
    game.hunt.elapsed = 0;
    return game.state.mouse;
  });
  const mouse = await aimOutside();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => game.cat.task?.id === 'miss');
  assert.equal(await aimOutside(), mouse);
  assert.deepEqual(await pounce.boundingBox(), before, 'Bondir reste au même endroit après le raté');
  await pounce.click();
  await waitForMemory(page, 'mouse');
  await shot(page, '03-souris-attrapee');
}

async function butterflies(page) {
  return page.evaluate(() => {
    // La dernière trace olfactive dessine aussi un papillon sur la terrasse.
    const preview = new Life(structuredClone(game.state), () => {});
    preview.scent = true;
    preview.cat.progress.terrasse = 2;
    let drawn = 0;
    const draw = window.drawProp;
    window.drawProp = (ctx, id, ...args) => {
      if (id === 'butterfly') drawn++;
      draw(ctx, id, ...args);
    };
    try {
      paint(preview, 0);
    } finally {
      window.drawProp = draw;
    }
    return { drawn, spot: !!document.querySelector('[data-spot="butterfly"]') };
  });
}

async function checkNightPlay(page) {
  const night = await butterflies(page);
  await page.keyboard.press('1');
  await page.evaluate(() => {
    Object.assign(game.cat, { x: 1020, y: 600, stand: null });
    game.clear(game.other);
    game.other.room = 'salon';
  });
  await page.keyboard.press('e');
  const nearby = await page.evaluate(() => game.cat.steps.at(-1)?.id);
  const gauge = page.getByRole('button', { name: /^Jeu / });
  await gauge.hover();
  assert.match(await page.locator('#hint').innerText(), /fontaine/i);
  await gauge.click();
  const play = await page.evaluate(() => game.cat.steps.at(-1)?.id);
  assert.deepEqual({ ...night, nearby, play }, { drawn: 0, spot: false, nearby: 'grass', play: 'fountain' });
}

async function visitTerrace(page) {
  await page.locator('button[data-spot="out"]').click();
  await page.waitForFunction(() => game.cat.room === 'terrasse' && !game.cat.steps.length);
  await page.locator('button[data-spot="bird"]').click();
  await waitForMemory(page, 'bird');
  await shot(page, '04-terrasse-jour');
  assert.deepEqual(await butterflies(page), { drawn: 2, spot: true });

  await page.evaluate(() => {
    // Quatre minutes actives jusqu’à la nuit, puis 18 s pour dépasser 22 h.
    game.tick(258 - game.time);
    setSpeed(1);
  });
  await page.waitForFunction(
    () =>
      document.querySelector('#nightfall').style.opacity === '1' &&
      document.querySelector('#hour').textContent.startsWith('22:')
  );
  await nightShot(page, '05-terrasse-nuit');
  // Reproduire aussi le cas où Plume a réservé la fontaine pendant l’avance rapide.
  await page.evaluate(() => game.go(game.other, 'fountain', true));
  await checkNightPlay(page);
  await page.locator('button[data-spot="in"]').click();
  await page.waitForFunction(() => game.cat.room === 'salon' && !game.cat.steps.length);
}

async function advanceTo(page, seconds) {
  await page.evaluate((target) => {
    while (target - game.state.activeSeconds > 1e-8 && !game.ended) {
      game.tick(target - game.state.activeSeconds);
      if (!game.state.evening) break;
      document.querySelector('[data-act=sun]').click();
    }
  }, seconds);
}

async function checkWeek(page) {
  const sleep = page.getByRole('button', { name: bedtime, exact: true });
  await sleep.click();
  await page.locator('[data-act=sun]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('velours-paris-v2')));
  assert.equal(saved.weekDay, 2);
  assert.ok(saved.minutes >= 1440 + 420 && saved.minutes < 1440 + 430);
  assert.equal(saved.album.mouse.name, 'Miso');
  await page.reload();
  await page.locator('#continue').click();
  await page.locator('#day').filter({ hasText: 'Jour 2' }).waitFor();
  assert.ok(await sleep.isHidden());
  assert.equal(await page.evaluate(() => game.state.album.bird.name), 'Miso');
  await page.keyboard.press('j');
  const paused = await page.evaluate(() => game.state.minutes);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await page.evaluate(() => game.state.minutes), paused);
  await page.keyboard.press('Escape');
  await advanceTo(page, await page.evaluate(() => game.state.activeSeconds + 5 * 360 + 240));
  await sleep.press('Enter');
  await page.locator('[data-act=sun]').press('Enter');
  await checkEpilogue(page);
  assert.match(await page.locator('#reel').innerText(), /Petite proie/);
  await shot(page, '16-epilogue');
  await page.reload();
  await page.locator('#credits').click();
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#modal').isHidden(), 'Échap ferme les crédits sur le titre');
  await page.locator('#continue').click();
  await checkEpilogue(page);
  await page.keyboard.press('Enter');
  await page.locator('#day').filter({ hasText: 'Jour 1' }).waitFor();
  assert.deepEqual(await page.evaluate(() => [game.state.week, game.state.album.mouse.name]), [2, 'Miso']);
  await page.locator('#actions button').first().waitFor();
  await checkJournal(page);
}

async function checkEpilogue(page) {
  const first = await page.evaluate(() => game.state.week === 1);
  const end = page.getByRole('heading', { name: first ? 'Fin de la première semaine' : 'Fin de l’histoire' });
  assert.ok(await end.isVisible(), 'L’épilogue doit être ouvert');
  const text = await page.locator('#modal').innerText();
  assert.match(text, /Miso «\u00a0Tu as vu\u00a0\? Ils sont deux\.\u00a0»/);
  assert.match(text, /Plume «\u00a0De leur côté de la vitre, nous aussi\.\u00a0»/);
  if (first) assert.doesNotMatch(text, /Crédits/);
  else {
    assert.match(text, /Crédits/);
    assert.match(text, /SIL Open Font License \(OFL\)/);
    assert.match(text, /La tour Eiffel est représentée éteinte\./);
    assert.match(text, /Merci d’avoir tenu compagnie à Miso et Plume\./);
  }
  assert.ok(await page.locator('#salon').isVisible());
  assert.ok(await page.locator('#actions').isHidden(), 'La barre reste masquée pendant l’épilogue');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('#stage :focus').count(), 0);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Escape');
  await page.keyboard.press('j');
  assert.ok(await end.isVisible());
  assert.ok(await page.locator('[data-act="morning"]:focus').isVisible(), 'Entrée doit pouvoir lancer le matin');
  const fits = await page.locator('#modal').evaluate((modal) => modal.scrollHeight <= modal.clientHeight);
  assert.ok(fits, 'À 1440 × 900 le salon et les crédits doivent tenir ensemble dans l’épilogue');
  await checkSuspended(page);
}

async function checkJournal(page) {
  await advanceTo(page, await page.evaluate(() => game.state.activeSeconds + 2 * 360));
  await page.evaluate(() => {
    game.remember('box', game.cat);
    game.remember('filature', game.cat);
    game.state.album.high = { name: 'Plume', day: 3 };
  });
  await page.keyboard.press('j');
  assert.equal(await page.locator('#content h2').innerText(), 'Rendez-vous');
  assert.equal(await page.locator('#rendezvous li').count(), 7);
  assert.match(await page.locator('#rendezvous .found').innerText(), /Filature/);
  const total = await page.locator('.page, #rendezvous li').count();
  const found = await page.locator('.page.found, #rendezvous .found').count();
  assert.ok((await page.locator('#content p').innerText()).startsWith(`${found} sur ${total} ·`));
  const labels = await page.locator('.page.found small').allTextContents();
  assert.ok(labels.includes('Miso · Jour 1'));
  assert.ok(labels.includes('Miso · Semaine 2 · Jour 3'));
  assert.ok(labels.includes('Plume · Jour 3'));
  await page.keyboard.press('Escape');
  await page.locator('#score').filter({ hasText: `${found} / ${total}` }).waitFor();
}

async function checkCalmThought(page) {
  await page.keyboard.press('1');
  await page.evaluate(() => {
    game.cancel();
    Object.assign(game.cat.stats, { food: 55, water: 55, energy: 55, play: 55, calm: 29 });
    game.cat.idle = 3;
    document.querySelector('#thought').style.animation = 'none';
  });
  const thought = page.locator('#thought').filter({ hasText: 'Une petite toilette…' });
  await thought.waitFor();
  assert.match(await thought.innerText(), /Une petite toilette…/);
  await thought.click();
  const action = await page.evaluate(() => game.cat.task?.id ?? game.cat.steps.at(-1)?.id);
  assert.equal(action, 'groom');
}

async function cuddle(page, name) {
  await page.keyboard.press('m');
  await page.waitForFunction(() => game.other.room === game.cat.room && !game.other.steps.length);
  await page.locator('.cat-hit').click();
  await page.locator('[data-act="cuddle"]').click();
  await page.waitForFunction(() => game.state.cats.every((c) => c.task?.id === 'cuddle'));
  await shot(page, name);
}

async function checkCuddles(page) {
  await page.evaluate(() => {
    game.cancel();
    game.state = newLife();
    game.state.trust = 60;
  });
  await page.keyboard.press('2');
  await cuddle(page, '07-calin-canape');
  await page.locator('[data-spot="out"]').click();
  await page.waitForFunction(() => game.cat.room === 'terrasse' && !game.cat.steps.length);
  await cuddle(page, '08-calin-banc');
}

async function checkCorruptSave(page, raw) {
  // Injecter après la sauvegarde automatique de la page sortante, pour ce seul démarrage.
  const init = await page.addInitScript((value) => localStorage.setItem('velours-paris-v2', value), raw);
  await page.reload();
  await init.dispose();
  assert.ok(await page.locator('#continue').isHidden());
  await page.locator('#new').click();
  await page.locator('#name').filter({ hasText: 'Miso' }).waitFor();
  assert.equal(await page.locator('#day').innerText(), 'Jour 1');
  const title = 'Ancienne sauvegarde mise de côté';
  const message = 'Elle était illisible\u00a0; une copie reste sur ce navigateur.';
  const toast = page.locator('#toast:visible');
  assert.equal(await toast.textContent(), title + ' · Elle était illisible.');
  await page.locator('#settings').click();
  const line = page.locator('#modal .line').filter({ hasText: title });
  assert.ok(await line.getByText(message, { exact: true }).isVisible());
  await page.locator('#content [data-lang="en"]').click();
  assert.equal(await toast.textContent(), 'Previous save set aside · It couldn’t be read.');
  await page.locator('#content [data-lang="fr"]').click();
  const backup = await page.evaluate(() => localStorage.getItem('velours-paris-v2-backup'));
  assert.equal(backup, raw);
  assert.deepEqual(await page.evaluate(() => game.state.album), {});
}

async function checkFullStorage(page) {
  const init = await page.addInitScript(() => {
    localStorage.clear();
    // L’original est assez grand pour laisser la place à la partie neuve après confirmation.
    const raw = '{'.repeat(32 * 1024);
    localStorage.setItem('velours-paris-v2', raw);
    try {
      for (let i = 0; ; i++) localStorage.setItem('fill-' + i, raw);
    } catch (error) {
      window.quotaError = error.name;
    }
  });
  await page.reload();
  await init.dispose();
  assert.equal(await page.evaluate(() => window.quotaError), 'QuotaExceededError');
  await page.locator('#new').click();
  for (const [lang, title, message] of [
    ['fr', 'Ancienne sauvegarde', 'Elle était illisible et n’a pas pu être copiée\u00a0; une nouvelle partie l’effacera.'],
    ['en', 'Previous save', 'It couldn’t be read or copied. A new game will erase it.'],
  ]) {
    await page.locator('#settings').click();
    await page.locator('#content [data-lang="' + lang + '"]').click();
    assert.equal(await page.locator('#toast:visible').textContent(), title + ' · ' + message);
    assert.ok(await page.locator('#content').getByText(message, { exact: true }).isVisible(), lang);
    await page.locator('[data-act="reset"]').click();
    assert.ok(await page.locator('#content').getByText(message, { exact: true }).isVisible(), lang);
    if (lang === 'fr') await page.locator('[data-act="close"]').click();
  }
  assert.ok(await page.evaluate(() => localStorage.getItem('velours-paris-v2') === '{'.repeat(32 * 1024)
    && localStorage.getItem('velours-paris-v2-backup') === null), 'Conserver l’original jusqu’à confirmation');
  await page.locator('[data-act="erase"]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('velours-paris-v2'))?.version);
  assert.equal(saved, 2);
  await page.evaluate(() => localStorage.clear());
}

async function checkCatNames(page) {
  const name = `<img src="data:," onerror="window.nameRan=true"> & '`;
  await page.evaluate((name) => {
    game.state = newLife();
    for (const c of game.state.cats) c.name = name;
    game.state.marks.box = { skin: 'miso', expiresAt: 300 };
    game.remember('box', game.cat);
    game.remember('filature', game.cat);
    Object.assign(game.state.album.box, { week: name, day: name });
    Object.assign(game.state.album.filature, { week: 2, day: name });
    save();
  }, name);
  for (const reload of [false, true]) {
    if (reload) {
      await page.reload();
      await page.locator('#continue').click();
    }
    const check = async (selector) => {
      const el = page.locator(selector);
      assert.equal(await el.locator('img').count(), 0, selector);
      assert.ok((await el.textContent()).includes(name), selector);
    };
    await page.keyboard.press('c');
    await check('#toast');
    assert.equal(await page.locator('#toast b').textContent(), name);
    await page.locator('#name').filter({ hasText: name }).waitFor();
    await page.keyboard.press('f');
    await page.locator('[data-spot="box"] .trail').waitFor();
    await check('[data-spot="box"]');
    for (const panel of ['profile', 'friend', 'help', 'journal', 'epilogue']) {
      await page.evaluate((id) => openPanel(id), panel);
      await check('#content');
      if (panel === 'journal') {
        await check('.page.found');
        assert.ok((await page.locator('.page.found small').textContent()).includes('Jour ' + name));
      }
      if (panel === 'epilogue') {
        await check('#reel');
        assert.ok((await page.locator('#reel').textContent()).includes('Semaine 2 · Jour ' + name));
      }
    }
    if (reload) {
      await page.evaluate(() => {
        game.state.album = {};
        openPanel('epilogue');
      });
      await check('#reel');
    }
    await page.evaluate(() => {
      modal.close();
      document.querySelector('#actions').hidden = false;
      game.scent = false;
      save();
    });
    assert.equal(await page.evaluate(() => window.nameRan), undefined);
  }
  for (const field of ['room', 'skin']) {
    const state = await page.evaluate(() => newLife());
    state.cats[1][field] = name;
    await checkCorruptSave(page, JSON.stringify(state));
    for (const panel of ['profile', 'friend']) {
      await page.evaluate((id) => openPanel(id), panel);
      assert.equal(await page.locator('#content img').count(), 0, field + ' · ' + panel);
      assert.equal(await page.evaluate(() => window.nameRan), undefined);
    }
  }
}

async function checkStorage(page) {
  const original = readFileSync('test/fixtures/v1-chasse.json', 'utf8');
  const init = await page.addInitScript((raw) => {
    localStorage.removeItem('velours-paris-v2');
    localStorage.setItem('velours-paris-v1', raw);
  }, original);
  await page.reload();
  await init.dispose();
  assert.equal(await page.evaluate(() => localStorage.getItem('velours-paris-v2')), null);
  await page.locator('#continue').click();
  assert.deepEqual(await page.evaluate(() => [game.weekDay, game.hunt, game.state.trust]), [1, null, 38]);
  assert.equal(await page.evaluate(() => game.state.welcome), undefined);
  await page.evaluate(() => {
    game.begin(game.cat, 'mouse');
    game.tick(0.35);
    save();
  });
  await page.reload();
  await page.locator('#continue').click();
  assert.equal(await page.evaluate(() => game.hunt?.id), 'mouse');
  assert.ok(await page.evaluate(() => game.hunt.elapsed >= 0.35));
  await page.evaluate(() => {
    game.cancel();
    game.scent = true;
    save();
  });
  await page.reload();
  await page.locator('#continue').click();
  assert.deepEqual(await page.evaluate(() => [game.hunt, game.scent]), [null, true]);
  assert.equal(await page.evaluate(() => game.state.welcome), undefined);
  assert.equal(await page.evaluate(() => localStorage.getItem('velours-paris-v1')), original);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('velours-paris-v2')).version), 2);
}

async function tabTo(page, selector) {
  for (let i = 0; i < 50; i++) {
    await page.keyboard.press('Tab');
    if (await page.locator(selector + ':focus-visible').count()) return;
  }
  assert.fail('Tab n’atteint pas ' + selector);
}

async function checkFilature(page, url) {
  await page.goto(url);
  await page.addStyleTag({ content: 'html { filter: grayscale(1) }' });
  await tabTo(page, '#new');
  await page.keyboard.press('Enter');
  await tabTo(page, '#sound');
  await page.keyboard.press('Enter');
  assert.ok(await page.evaluate(() => game.state.muted));
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).filter), 'grayscale(1)');
  const follow = '#actions [data-action="shadow"]';
  await page.locator(follow).waitFor({ timeout: 45_000 });
  await page.getByRole('button', { name: 'Observer depuis l’abri' }).waitFor();
  await checkBar(page);
  await tabTo(page, follow);
  await shot(page, '13-filature');
  await page.keyboard.press('Enter');
  await waitForMemory(page, 'filature');
  const elapsed = await page.evaluate(() => game.state.activeSeconds);
  assert.ok(elapsed >= 20 && elapsed < 60, 'Filature en moins de 60 s');
  console.log('Filature au clavier à 360 px, sans son et en niveaux de gris en ' + elapsed.toFixed(1) + ' s.');
  await page.keyboard.press('j');
  assert.match(await page.locator('#modal').innerText(), /Elle a filé sous moi\./);
  assert.equal(await page.locator('#rendezvous li.found').count(), 1);
  await page.keyboard.press('Escape');
}

async function goOutside(page) {
  // Après l’avance rapide, laisser finir la gorgée de secours avant de quitter le salon.
  await page.waitForFunction(() => !game.rescuing(game.cat) && game.cat.stats.water >= 15);
  if (await page.evaluate(() => game.cat.room === 'salon')) await page.locator('[data-spot="out"]').click();
  await page.waitForFunction(() => game.cat.room === 'terrasse' && !game.cat.steps.length);
}

async function checkRailing(page) {
  const views = await page.evaluate(() => {
    const draw = window.drawProp;
    const views = [];
    try {
      for (const [day, seconds] of [[2, 181], [6, 239], [6, 246], [7, 246]]) {
        const preview = new Life(newLife(), () => {});
        preview.state.weekDay = day;
        preview.tick(seconds);
        for (const room of ['salon', 'terrasse']) {
          const props = [];
          window.drawProp = (g, id, ...args) => {
            // Le coussin des fanions est au sol, les deux du voisin restent sur le canapé.
            if (id === 'cushion' && g.getTransform().f > 500) props.push('floor-cushion');
            else if (['pigeon', 'sparrow', 'cushion', 'feather'].includes(id)) props.push(id);
            draw(g, id, ...args);
          };
          preview.cat.room = room;
          paint(preview, 0);
          const tower = room === 'terrasse' ? [1065, 25, 27, 128] : [1249, 62, 22, 94];
          const covered = seconds >= 240 && ctx.getImageData(...tower).data.some((v, i) => i % 4 === 3 && v);
          views.push({ props, covered });
        }
      }
      return views;
    } finally {
      window.drawProp = draw;
      paint(game, 0);
    }
  });
  assert.ok(views.every((v) => !v.covered), 'La tour doit rester dégagée la nuit');
  assert.deepEqual(views.map((v) => v.props), [
    ['pigeon', 'feather'], ['pigeon', 'feather', 'sparrow'],
    ['floor-cushion'], [],
    ['pigeon', 'floor-cushion'], ['pigeon'],
    ['pigeon', 'pigeon', 'cushion', 'cushion', 'floor-cushion'], ['pigeon', 'pigeon'],
  ]);
}

async function checkRain(page) {
  const views = await page.evaluate(() => {
    const preview = new Life(newLife(), () => {});
    preview.state.weekDay = 3;
    const pixels = (x, y, w, h, opacity = 80) => {
      const data = ctx.getImageData(x, y, w, h).data;
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > opacity) count++;
      return count;
    };
    const drops = (x, width) => {
      // Distinguer les gouttes des seuls reflets, sans couvrir plus de 4 % du battant.
      const count = pixels(x, 0, width, 350, 110);
      return count > 300 && count < width * 350 * 0.04;
    };
    const views = [];
    for (const seconds of [119, 120, 179, 180, 300, 360]) {
      preview.tick(seconds - preview.time);
      if (preview.state.evening) preview.sunrise();
      preview.cat.room = 'terrasse';
      paint(preview, 0);
      // Écarter le voile sombre de l’averse (alpha 119) pour isoler les stries.
      const streaks = pixels(30, 10, 800, 140, 150) > 500;
      const puddle = pixels(380, 640, 160, 20) > 2000;
      preview.cat.room = 'salon';
      paint(preview, 0);
      // Le ciel entre les battants reste dégagé.
      const sky = pixels(1050, 0, 295, 155, 110);
      views.push([streaks, puddle, drops(985, 60), drops(1360, 55), sky < 50]);
    }
    paint(game, 0);
    return views;
  });
  const dry = [false, false, false, false, true], rain = [true, true, true, true, true];
  const wet = [false, true, true, true, true];
  assert.deepEqual(views, [dry, rain, rain, wet, wet, dry]);
}

async function checkHelpDuringChoice(page) {
  const visible = await page.evaluate(() => {
    game.cancel();
    game.state = newLife();
    game.other.stats.water = 25;
    game.cat.stats.food = 20;
    const hint = () => {
      renderActions();
      return !!document.querySelector('[data-action="help-cat"]');
    };
    const before = hint();
    game.tick(20);
    const during = hint();
    game.cat.stats.food = 50;
    return [before, during, hint()];
  });
  assert.deepEqual(visible, [true, false, true]);
}

async function checkNeighbour(page) {
  await page.reload();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('#continue').click();
  await advanceTo(page, 360 + 126);
  await goOutside(page);
  await page.locator('[data-action="pluck"]').waitFor();
  await page.locator('#toast').waitFor({ state: 'hidden' });
  await shot(page, '14-pigeon-terrasse');
  await advanceTo(page, 720 + 148);
  await page.evaluate(() => {
    game.clear(game.other);
    game.other.stats.water = 24;
    game.other.idle = -30;
  });
  await goOutside(page);
  await page.locator('[data-action="in"]').waitFor();
  assert.equal(await page.locator('[data-action="in"]').innerText(), 'Rentrer au sec');
  await page.locator('#toast').waitFor({ state: 'hidden' });
  await shot(page, '15-pluie-j3');
  assert.deepEqual(await butterflies(page), { drawn: 0, spot: false });
  const hint = page.getByRole('button', { name: 'Plume a besoin de toi' });
  await hint.waitFor();
  await page.locator('[data-action="in"]').press('Enter');
  await waitForMemory(page, 'au-sec');
  await shot(page, '17-gouttes-salon');
  await page.evaluate(() => {
    game.begin(game.cat, 'mouse');
    renderActions();
  });
  assert.ok(await hint.isHidden());
  await page.keyboard.press('Escape');
  await hint.waitFor();
  await hint.press('Enter');
  assert.equal(await page.evaluate(() => game.cat.name), 'Plume');
  await page.keyboard.press('c');
  await hint.waitFor({ state: 'hidden' });
  await page.locator('#sound').click();
  for (const [day, text] of [[4, 'On a sonné'], [5, 'Roucou, roucou, roucou'], [6, 'grondement lointain']]) {
    await advanceTo(page, (day - 1) * 360 + (day === 6 ? 240 : 120));
    await page.locator('#toast').filter({ hasText: text }).waitFor();
    if (day === 5) {
      await page.locator('[data-spot="box"][aria-label="Marquer de la joue"]').click();
      await waitForMemory(page, 'signature');
    }
  }
  await checkRailing(page);
  await checkRain(page);
  await checkHelpDuringChoice(page);
  await page.evaluate(() => {
    game.cancel();
    game.state = newLife();
  });
  await advanceTo(page, 42 * 60);
  await page.locator('[data-act=morning]').click();
  await advanceTo(page, 84 * 60);
  await checkEpilogue(page);
  assert.equal(await page.locator('#reel canvas').count(), 2);
  // Le pointeur peut être resté au milieu de l’écran en fin de partie.
  await page.locator('#reel').hover();
  await page.waitForFunction(() => {
    const reel = document.querySelector('#reel');
    return reel.scrollLeft > reel.clientWidth / 2;
  });
}

async function checkTargets(page) {
  // Le HUD peut masquer la pensée entre une sélection Playwright et la mesure.
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('button')].flatMap((b) => {
      if (!b.checkVisibility({ visibilityProperty: true })) return [];
      const { width, height } = b.getBoundingClientRect();
      return width >= 44 && height >= 44 ? [] : [{ button: b.id || b.ariaLabel || b.innerText, width, height }];
    })
  );
  assert.deepEqual(small, [], 'Cibles tactiles de 44 × 44 px minimum');
  const clipped = await page.locator('#drawer:visible, #actions button:visible').evaluateAll((buttons) =>
    buttons.filter((b) => {
      if (b.id === 'drawer') return b.scrollWidth > b.clientWidth;
      const box = b.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(b);
      const label = text.getBoundingClientRect();
      return label.top < box.top || label.bottom > box.bottom || label.left < box.left || label.right > box.right;
    }).map((b) => b.id || b.ariaLabel)
  );
  assert.deepEqual(clipped, [], 'Le tiroir et les libellés des actions tiennent dans leur cadre');
}

async function checkMore(page) {
  const { width, height } = page.viewportSize();
  const more = await page.locator('#more').boundingBox();
  assert.ok(more && more.x >= 0 && more.y >= 0 && more.x + more.width <= width && more.y + more.height <= height,
    `Plus entièrement visible en ${width} × ${height}`);
  const cells = await page.locator('#needs .need').evaluateAll((buttons) =>
    buttons.map((b) => b.getBoundingClientRect().toJSON()));
  assert.equal(cells.length, 5);
  for (const cell of cells) {
    assert.ok(cell.right <= more.x || cell.left >= more.x + more.width ||
      cell.bottom <= more.y || cell.top >= more.y + more.height,
      `Plus ne recouvre aucune jauge en ${width} × ${height}`);
  }
  return more;
}

async function checkMobileLayout(page, landscape) {
  await page.evaluate(() => new Promise(requestAnimationFrame));
  const { width, height } = page.viewportSize();
  const scene = await page.locator('#scene').boundingBox();
  const more = await checkMore(page);
  assert.ok(scene.height >= height * 0.55, `Scène de ${scene.height} px sur ${height} px`);
  if (landscape) {
    assert.equal(scene.height, height);
    assert.equal(scene.y, 0);
    assert.ok(Math.abs(scene.width / scene.height / (1672 / 941) - 1) <= 0.01,
      `Décor déformé en ${width} × ${height} (canevas de ${scene.width} × ${scene.height})`);
    const view = await page.locator('#view').boundingBox();
    assert.ok(view.x + view.width <= width * 0.7 + 0.1, 'La vue laisse 30 % de largeur aux commandes');
    if (scene.width > view.width + 1)
      assert.ok(scene.x < view.x, 'La vue défile vers le chat après la rotation');
    for (const id of ['clock', 'menu', 'actions', 'needs', 'more']) {
      const r = await page.locator('#' + id).boundingBox();
      assert.ok(r.x >= width * 0.7 - 0.1 && r.x + r.width <= width && r.y + r.height <= height, id);
    }
  } else {
    await checkBar(page);
    const needs = await page.locator('#needs').boundingBox();
    assert.ok(needs.y + needs.height <= more.y);
    const rows = await page.locator('#actions button').evaluateAll((bs) => bs.map((b) => b.offsetTop));
    assert.equal(new Set(rows).size, 1, 'Une seule rangée d’actions');
  }
  assert.equal(await page.locator('.need:visible').count(), 5);
  assert.equal(await page.locator('.need span:not(.bar):visible').count(), 0);
  for (const id of ['day', 'hour', 'journal', 'settings', 'more'])
    assert.ok(await page.locator('#' + id).isVisible());
  assert.ok(await page.locator('#stage, #stage button:visible').evaluateAll((els) =>
    els.every((el) => getComputedStyle(el).touchAction === 'manipulation')));
  assert.ok(await page.locator('#commands').isHidden());
  await checkTargets(page);
}

// Playwright ne propose que tap() pour un contact complet. Maintenir ici un vrai contact Chromium.
async function checkHold(page, selector, text) {
  const button = page.locator(selector);
  await button.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await button.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const hint = page.locator('#hint');
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: x + width / 2, y: y + height / 2 }],
  });
  try {
    assert.ok(await hint.isHidden());
    await hint.waitFor({ timeout: 2000 });
    assert.match(await hint.innerText(), text);
    assert.ok(await hint.evaluate((el) => {
      const inset = parseFloat(getComputedStyle(el).getPropertyValue('--right-safe'));
      return el.getBoundingClientRect().right <= innerWidth - inset;
    }), 'L’infobulle reste à gauche de l’encoche');
    const menu = await button.evaluate((b) => b.dispatchEvent(new PointerEvent('contextmenu', {
      pointerType: 'touch', bubbles: true, cancelable: true,
    })));
    assert.equal(menu, false, 'Le menu contextuel reste fermé');
  } finally {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  }
  await hint.waitFor({ state: 'hidden' });
  assert.ok(await page.evaluate(() => !game.scent && !game.hunt && !game.cat.task && !game.cat.steps.length),
    'Un appui long ne lance aucune action');
}

async function checkHuntLines(page) {
  const sizes = [[360, 400], [568, 320], [844, 390], [1280, 720], [1920, 1080], [390, 844]];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const layout = await page.locator('#hunt').evaluate(async (hunt) => {
      await new Promise(requestAnimationFrame);
      const first = hunt.querySelector('b');
      const range = document.createRange();
      range.setStartBefore(first);
      range.setEndAfter(hunt.querySelector('span'));
      const text = range.getBoundingClientRect();
      const stop = hunt.querySelector('button').getBoundingClientRect();
      return {
        label: hunt.innerText,
        height: text.height,
        line: first.getClientRects()[0].height,
        clear: text.right <= stop.left,
      };
    });
    const context = `${layout.label} (${width} × ${height})`;
    const expected = await page.evaluate((desktop) =>
      t('hunt') + ' · ' + t(desktop ? 'hunt.keyboard' : 'hunt.touch'), width >= 1280);
    assert.equal(layout.label, expected, context);
    assert.equal(layout.height, layout.line, context);
    assert.ok(layout.line > 0 && layout.clear, context);
  }
}

async function checkTouchHunt(page) {
  await page.locator('#actions [data-action="mouse"]').tap();
  const pounce = page.locator('#actions [data-action="pounce"]');
  await pounce.waitFor();
  assert.equal(await page.locator('#hunt').innerText(), 'Vise le vert · Touche l’écran');
  await checkHuntLines(page);
  await checkTargets(page);
  await page.evaluate(() => {
    setSpeed(0);
    game.hunt.elapsed = 0.5;
  });
  await pounce.tap();
  await waitForMemory(page, 'mouse');
}

async function checkMobileHelp(page) {
  assert.ok(await page.locator('#help').isHidden());
  await page.getByRole('button', { name: 'Réglages' }).tap();
  await page.getByRole('button', { name: 'Comment jouer' }).tap();
  const help = await page.locator('#modal[open] #content').innerText();
  assert.match(help, /Touche le sol pour marcher/);
  assert.match(help, /Fais glisser le décor pour voir toute la pièce\. Un appui long sur un bouton affiche son nom\./);
  assert.doesNotMatch(help, /clic|clique|ZQSD|flèches|Maj|Échap|Tab|Entrée|Espace|\?/i);
  assert.doesNotMatch(help, /(?<!\p{L})[FCMTNJE](?!\p{L})/iu);
  await page.locator('#close').tap();
}

async function checkDrawer(page) {
  const more = page.getByRole('button', { name: 'Plus', exact: true });
  const commands = page.locator('#commands');
  await more.tap();
  await commands.waitFor();
  await checkTargets(page);
  assert.ok(await page.locator('#profile').isVisible() && await page.locator('#dreams').isVisible());
  await shot(page, '19-portrait-plus');
  await more.tap();
  assert.ok(await commands.isHidden());
  await more.tap();
  await page.keyboard.press('Escape');
  assert.ok(await commands.isHidden());
  await more.tap();
  await page.touchscreen.tap(180, 125);
  assert.ok(await commands.isHidden());
  await more.tap();
  const scent = '[data-command="scent"]';
  await checkHold(page, scent, /Suivre une odeur/);
  await page.locator(scent).tap();
  await page.waitForFunction(() => game.scent);
  await commands.waitFor({ state: 'hidden' });
}

async function checkWelcomeLayout(page) {
  await page.setViewportSize({ width: 360, height: 400 });
  await page.locator('#toast').waitFor();
  const collisions = () => page.evaluate(async () => {
    await document.fonts.ready;
    const toast = document.querySelector('#toast');
    await Promise.all(toast.getAnimations().map((a) => a.finished));
    const { stats, idle } = game.cat;
    const water = stats.water;
    stats.water = 25;
    game.cat.idle = 3;
    renderHUD();
    const overlaps = [];
    const bubbles = toast.hidden ? ['#thought'] : ['#toast', '#thought'];
    const selectors = [...bubbles, '[data-spot="out"]', '[data-spot="out"] .door', '#actions'];
    const rects = selectors.map((s) => document.querySelector(s).getBoundingClientRect());
    for (const [i, r] of rects.entries()) {
      if (!r.width || !r.height || r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth)
        overlaps.push(selectors[i]);
      for (let j = 0; j < Math.min(i, bubbles.length); j++) {
        const b = rects[j];
        if (b.left < r.right && r.left < b.right && b.top < r.bottom && r.top < b.bottom)
          overlaps.push([selectors[j], selectors[i]]);
      }
    }
    stats.water = water;
    game.cat.idle = idle;
    renderHUD();
    return overlaps;
  });
  assert.deepEqual(await collisions(), [], 'Bulle d’accueil dégagée à 360 × 400');
  await page.locator('#toast').waitFor({ state: 'hidden' });
  assert.deepEqual(await collisions(), [], 'La pensée laisse la porte dégagée après l’accueil à 360 × 400');
}

async function checkMouseSpots(page) {
  const overlaps = await page.evaluate(() => {
    const overlaps = [];
    // Terminer à droite pour tester le défilement vers le chat après la rotation.
    for (const x of [360, 610, 1230, 1090]) {
      const state = game.state;
      if (state.mouse !== x) {
        state.mouseBag[state.mouseBag.indexOf(x)] = state.mouse;
        state.mouse = x;
      }
      refreshSpots();
      const rect = document.querySelector('[data-spot="mouse"]').getBoundingClientRect();
      for (const other of document.querySelectorAll('#spots [data-spot]')) {
        if (other.dataset.spot === 'mouse') continue;
        const r = other.getBoundingClientRect();
        if (rect.left < r.right && rect.right > r.left && rect.top < r.bottom && rect.bottom > r.top)
          overlaps.push([x, other.dataset.spot]);
      }
    }
    return overlaps;
  });
  assert.deepEqual(overlaps, [], 'Les quatre cibles tactiles de la souris sont dégagées à 360 × 400');
}

async function checkLandscapeDrawer(page) {
  for (const [width, height] of [[568, 320], [640, 360], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.locator('#more').tap();
    await page.locator('#commands').waitFor();
    assert.equal(await page.locator('#drawer button').count(), 7);
    if (width === 568) assert.ok(await page.locator('#score').isHidden());
    const clipped = await page.locator('#drawer button').evaluateAll((buttons) => {
      const drawer = document.querySelector('#drawer').getBoundingClientRect();
      return buttons.filter((b) => {
        const r = b.getBoundingClientRect();
        return !r.width || !r.height || r.top < Math.max(0, drawer.top) || r.left < Math.max(0, drawer.left)
          || r.bottom > Math.min(innerHeight, drawer.bottom) || r.right > Math.min(innerWidth, drawer.right);
      }).map((b) => b.id || b.innerText);
    });
    assert.deepEqual(clipped, [], 'Boutons du tiroir visibles sans défilement à ' + width + ' × ' + height);
    const partial = await page.locator('#menu button:visible').evaluateAll((buttons) => {
      const d = document.querySelector('#drawer').getBoundingClientRect();
      return buttons.filter((b) => {
        const r = b.getBoundingClientRect();
        const clear = r.right <= d.left || r.left >= d.right || r.bottom <= d.top || r.top >= d.bottom;
        const covered = r.left >= d.left && r.right <= d.right && r.top >= d.top && r.bottom <= d.bottom;
        return !clear && !covered;
      }).map((b) => b.id);
    });
    assert.deepEqual(partial, [], 'Menu sans bouton partiellement couvert à ' + width + ' × ' + height);
    const clock = await page.locator('#clock').boundingBox();
    assert.equal((await page.locator('#drawer').boundingBox()).y, clock.y + clock.height + 4);
    await checkTargets(page);
    await page.locator('#more').tap();
  }
}

async function startMobile(page, url) {
  await page.goto(url);
  await checkTargets(page);
  await page.locator('#new').tap();
  await page.locator('#actions button').first().waitFor();
  const viewport = page.viewportSize();
  await checkWelcomeLayout(page);
  await checkMouseSpots(page);
  await checkLandscapeDrawer(page);
  await page.setViewportSize(viewport);
}

async function checkMobile(page, url) {
  await startMobile(page, url);
  await checkMobileLayout(page, false);
  await shot(page, '18-portrait');
  await checkMobileHelp(page);
  await checkHold(page, '.need:first-child', /Satiété.*Manger/);
  await checkHold(page, '[data-spot="mouse"]', /Bondir sur la souris/);
  await checkTouchHunt(page);
  await checkDrawer(page);
  await page.locator('#journal').tap();
  await page.locator('#rendezvous').waitFor();
  await checkTargets(page);
  await page.locator('#close').tap();

  const more = page.locator('#more');
  await page.setViewportSize({ width: 844, height: 390 });
  await more.tap();
  await checkTargets(page);
  await page.locator('[data-command="scent"]').tap();
  await page.locator('[data-spot="mouse"]').waitFor();
  await checkMobileLayout(page, true);
  await shot(page, '20-paysage');
  await page.setViewportSize({ width: 360, height: 640 });
  // En dessous de 15, le secours lancerait lui-même l’action « Boire ».
  await page.evaluate(() => { game.cat.stats.water = 25; });
  await page.locator('#actions [data-action="water"]').waitFor();
  await checkMobileLayout(page, false);
  await shot(page, '21-portrait-360');
  await page.evaluate(() => { game.state.minutes = 21 * 60; });
  await page.locator('#actions [data-action="bedtime"]').waitFor();
  await more.tap();
  assert.ok(await page.locator('#dreams').isVisible(), 'L’envie reste dans le tiroir quand la barre est pleine');
  await checkTargets(page);
  await more.tap();
  await page.setViewportSize({ width: 360, height: 400 });
  await checkMore(page);
  await checkBar(page);
  await page.setViewportSize({ width: 844, height: 310 });
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--bottom-safe', '21px');
    document.documentElement.style.setProperty('--right-safe', '47px');
  });
  await checkMobileLayout(page, true);
  const plus = await more.boundingBox();
  assert.ok(plus.y + plus.height <= 310 - 21, 'Plus reste au-dessus de la zone sûre');
  await checkHold(page, '.need:nth-child(3)', /Énergie.*Dormir/);
  await page.evaluate(() => {
    document.documentElement.style.removeProperty('--bottom-safe');
    document.documentElement.style.removeProperty('--right-safe');
  });
  await page.setViewportSize({ width: 568, height: 320 });
  // Attendre que le HUD ait replacé la pensée après la rotation du décor.
  await page.waitForFunction(() => {
    const thought = document.querySelector('#thought').getBoundingClientRect();
    const view = document.querySelector('#view').getBoundingClientRect();
    return thought.width > 0 && thought.left >= view.left && thought.right <= view.right;
  });
  await checkMobileLayout(page, true);
  assert.equal(await page.evaluate(() => game.cat.steps.length), 0);
  await page.locator('.need:nth-child(2)').tap();
  await page.waitForFunction(() => game.cat.steps.at(-1)?.id === 'water');
  await checkTargets(page);
}

async function checkLanguageSwitch(page) {
  await page.evaluate(() => game.wake());
  const toast = page.locator('#toast');
  assert.equal(await toast.innerText(), 'Day 1 · New wishes');
  await page.getByRole('button', { name: 'Settings' }).click();
  const current = await page.evaluateHandle(() => game);
  const saved = await page.evaluate(() => localStorage.getItem('velours-paris-v2'));
  const label = (selector) => page.locator(selector).getAttribute('aria-label');
  const wish = page.locator('#actions [data-action="mouse"]');
  await page.getByRole('button', { name: 'Français' }).click();
  assert.ok(await toast.isVisible());
  assert.equal(await toast.innerText(), 'Jour 1 · De nouvelles envies');
  assert.equal(await page.locator('html').getAttribute('lang'), 'fr');
  assert.equal(await wish.innerText(), 'Attraper la souris');
  assert.equal(await label('#journal'), 'Carnet de souvenirs');
  assert.equal(await label('[data-spot="mouse"]'), 'Bondir sur la souris');
  assert.equal(await label('#scene'), 'Le salon');
  assert.match(await page.locator('#content').innerText(), /Sauvegarde locale/);
  await page.evaluate(() => game.emit('memory', 'filature'));
  assert.equal(await toast.innerText(), 'Nouveau souvenir · Filature');
  await page.getByRole('button', { name: 'English' }).press('Enter');
  assert.ok(await toast.isVisible());
  assert.equal(await toast.innerText(), 'New memory · Stakeout');
  assert.ok(await page.evaluate((original) => original === game, current));
  await current.dispose();
  assert.equal(await wish.innerText(), 'Catch the mouse');
  assert.equal(await label('#journal'), 'Memory journal');
  assert.equal(await label('#scene'), 'The living room');
  assert.equal(await label('[data-spot="mouse"]'), 'Pounce on the mouse');
  assert.equal(await page.locator('#wishes').innerText(), 'Catch the mouse');
  assert.equal(await page.evaluate(() => localStorage.getItem('velours-lang')), 'en');
  assert.equal(await page.evaluate(() => localStorage.getItem('velours-paris-v2')), saved);
  assert.ok(!('language' in JSON.parse(saved)));
  await page.locator('#content').getByRole('button', { name: 'How to play' }).click();
  assert.match(await page.locator('#content').innerText(), /WASD/);
  assert.match(await page.locator('#content').innerText(), /press Space to pounce/);
  await page.getByRole('button', { name: 'Close' }).click();
}

async function checkTitleSpacing(page) {
  await page.reload();
  await page.locator('#continue').waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320, 568], [640, 512], [360, 400], [568, 320], [700, 700]]) {
    await page.setViewportSize({ width, height });
    const logo = await page.locator('.wordmark').boundingBox();
    const picker = await page.locator('#title .languages').boundingBox();
    const menu = await page.locator('.title-menu').boundingBox();
    assert.ok(picker.y + picker.height <= logo.y || logo.x + logo.width <= picker.x,
      'Le sélecteur doit laisser le titre lisible à ' + width + ' × ' + height);
    assert.ok(menu.y + menu.height <= height, 'Le menu doit rester accessible');
  }
}

async function checkEnglishMoods(page) {
  const overflow = await page.evaluate(async () => {
    await document.fonts.ready;
    const mood = document.querySelector('#mood');
    const pet = document.querySelector('#profile').getBoundingClientRect();
    const needs = document.querySelector('#needs').getBoundingClientRect();
    const initial = mood.textContent;
    const clipped = Object.values(actions).filter((action) => {
      mood.textContent = t(action[4]);
      const rect = mood.getBoundingClientRect();
      return rect.left < pet.left || rect.right > needs.left;
    });
    mood.textContent = initial;
    return clipped.map((action) => action[4]);
  });
  assert.deepEqual(overflow, [], 'Les humeurs tiennent entre le bord de la fiche et les jauges');
}

async function checkEnglish(page, url) {
  await page.goto(url);
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await page.title(), 'Velours · A cat’s life');
  await checkShortLabels(page);
  await shot(page, '22-title-en');
  await page.getByRole('button', { name: 'Français' }).click();
  await page.reload();
  assert.equal(await page.locator('#new').innerText(), 'Nouvelle partie');
  assert.equal(await page.evaluate(() => localStorage.getItem('velours-paris-v2')), null);
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Rest near Plume' }).waitFor();
  await checkEnglishMoods(page);
  await checkLanguageSwitch(page);
  await page.evaluate(() => game.tick(20 - game.time));
  const follow = page.getByRole('button', { name: 'Follow the shadow' });
  await follow.waitFor();
  await checkBar(page);
  await shot(page, '23-bar-en');
  await follow.click();
  await waitForMemory(page, 'filature');
  await page.getByRole('button', { name: 'Lap up some water' }).click();
  await waitForMemory(page, 'gorgee');
  await page.getByRole('button', { name: 'Memory journal' }).click();
  const journal = await page.locator('#content').innerText();
  for (const word of ['Memory journal', 'Rendezvous', 'Stakeout', 'First Sip', 'Miso · Day 1'])
    assert.ok(journal.includes(word), word);
  await shot(page, '24-journal-en');
  await page.keyboard.press('Escape');
  await advanceTo(page, 6 * 360 + 260);
  await page.getByRole('button', { name: 'Sleep until morning' }).click();
  await page.getByRole('button', { name: 'Wake up' }).click();
  await page.getByRole('button', { name: 'One more morning' }).waitFor();
  assert.match(await page.locator('#modal').innerText(), /The end of the first week/);
  assert.match(await page.locator('#reel').innerText(), /Stakeout/);
  await shot(page, '25-epilogue-en');
  await page.keyboard.press('Enter');
  await page.locator('#day').filter({ hasText: 'Day 1' }).waitFor();
  assert.equal(await page.evaluate(() => game.state.week), 2);
  await checkTitleSpacing(page);
}

async function checkEnglishMobile(page, url) {
  await startMobile(page, url);
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.locator('#content').getByRole('button', { name: 'How to play' }).tap();
  const text = await page.locator('#content').innerText();
  assert.match(text, /Tap the floor to walk/);
  assert.match(text, /Open More to switch cats/);
  assert.doesNotMatch(text, /click|press Space|WASD|Tab selects/i);
  await page.locator('#close').tap();
  const more = page.getByRole('button', { name: 'More', exact: true });
  await more.tap();
  await page.locator('#commands').waitFor();
  assert.equal(await page.locator('#dreams h2').innerText(), 'Today’s wish');
  await checkTargets(page);
  await shot(page, '26-mobile-en');
  await more.tap();
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await checkFullJournal(page);
  }
  await page.locator('#actions [data-action="mouse"]').tap();
  await page.locator('#hunt').waitFor();
  assert.equal(await page.locator('#hunt').innerText(), 'Aim for the green · Tap the screen');
  await checkHuntLines(page);
}

function fixRandom() {
  let seed = 7;
  Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

async function smoke() {
  if (statSync('dist/Velours.html').size >= 4_000_000) reportError('Velours.html atteint ou dépasse 4 Mo.');
  const { chromium, devices } = await import('playwright');
  const browser = await chromium.launch({ headless: true });
  try {
    await checkWithoutJS(browser);
    await checkIframe(browser);
    const url = pathToFileURL('dist/Velours.html').href;
    const phone = { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, hasTouch: true };
    const desktop = { viewport: { width: 1440, height: 900 } };
    for (const [options, check] of [[desktop, checkEnglish], [phone, checkEnglishMobile]]) {
      const english = await browser.newPage({ ...options, offline: true, locale: 'en-US' });
      english.on('pageerror', reportError);
      english.setDefaultTimeout(10_000);
      await english.addInitScript(fixRandom);
      await check(english, url);
      await english.close();
    }

    const mobile = await browser.newPage({ ...phone, offline: true, locale: 'fr-FR' });
    mobile.on('pageerror', reportError);
    mobile.setDefaultTimeout(10_000);
    await mobile.addInitScript(fixRandom);
    await checkMobile(mobile, url);
    await mobile.close();

    const keyboard = await browser.newPage({ viewport: { width: 360, height: 740 }, offline: true, locale: 'fr-FR' });
    keyboard.on('pageerror', reportError);
    keyboard.setDefaultTimeout(15_000);
    await keyboard.addInitScript(() => { Math.random = () => 0.4; });
    await checkFilature(keyboard, url);
    await checkNeighbour(keyboard);
    await keyboard.close();

    const page = await browser.newPage({ ...desktop, offline: true, locale: 'fr-FR' });
    await page.addInitScript(fixRandom);
    page.setDefaultTimeout(15_000);
    page.on('pageerror', reportError);
    page.on('console', (message) => {
      if (message.type() === 'error') reportError(message.text());
    });

    await checkTitle(page, url);
    await checkActionKeys(page);
    await checkPauses(page);
    await checkContinue(page);
    assert.equal(await page.locator('#speed button:visible').count(), 2);
    await page.keyboard.press('3');
    assert.equal(await page.evaluate(() => speed), 1);
    await page.goto(url + '?dev');
    await page.locator('#new').click();
    if (await page.locator('[data-act="erase"]').isVisible()) await page.locator('[data-act="erase"]').click();
    assert.equal(await page.locator('#speed button').count(), 4);
    await page.waitForFunction(() => game.time > 0);
    assert.equal(await page.locator('#speed button:visible').count(), 4);
    assert.ok(await page.getByRole('button', { name: bedtime }).isHidden());
    await shot(page, '01-salon-jour');
    await openHelpWithKeyboard(page);
    await page.keyboard.press('3'); // Vitesse ×8, sauf pendant la visée.
    assert.equal(await page.evaluate(() => speed), 8);
    await hunt(page);
    await visitTerrace(page);
    await page.waitForFunction(() => game.time >= 260 && game.cat.room === 'salon');
    await nightShot(page, '06-salon-nuit');
    const seconds = await page.evaluate(() => game.time);
    await checkWeek(page);
    await checkCalmThought(page);
    await checkCuddles(page);
    await checkStorage(page);
    await checkDoubleClick(page);
    await checkCatNames(page);
    await checkFullStorage(page);
    await checkCorruptSave(page, '  {"version":2,"cats":[');
    await checkCorruptSave(page, '  {"version":2,"cats":[null,null],"trust":50}');
    const state = JSON.parse(readFileSync('test/fixtures/v2-j3-0320.json', 'utf8'));
    for (const active of [2, -1, '1', undefined])
      await checkCorruptSave(page, JSON.stringify({ ...state, active }));
    assert.equal(shotNumbers.size, 26);
    console.log(`${seconds.toFixed(1)} s simulées, ${shotNumbers.size} captures dans dist/shots/.`);
  } finally {
    await browser.close();
  }
}

await smoke();
