import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

function fixRandom() {
  let seed = 7;
  Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

export async function prepareCapture(page) {
  await page.mouse.move(-1, -1);
  const clear = await page.evaluate(() => {
    document.activeElement?.blur();
    return document.querySelector(':focus-visible') === null;
  });
  assert.ok(clear, 'Focus visible avant la capture');
}

export async function capture(languages, render) {
  execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
  // Le rendu partiel peut changer quelques pixels des bords arrondis et de l'arrière-plan flouté.
  const browser = await chromium.launch({ args: ['--disable-gpu', '--disable-partial-raster'] });
  try {
    for (const locale of languages) {
      const page = await browser.newPage({
        viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1,
        offline: true, locale, reducedMotion: 'reduce',
      });
      // Suspendre la boucle avant la navigation. Seuls nos appels à tick et paint font avancer le jeu.
      await page.clock.install({ time: new Date(0) });
      await page.clock.pauseAt(new Date(10000));
      await page.addInitScript(fixRandom);
      const url = pathToFileURL('dist/Velours.html').href;
      const requests = [];
      page.on('request', (request) => requests.push(request.url()));
      await page.goto(url);
      await page.evaluate(async () => {
        await Promise.all(Object.values(sprites).map((img) => img.decode()));
        await $('#cover').decode();
        await Promise.all([...document.fonts].map((face) => face.load()));
      });
      assert.equal(await page.locator('html').getAttribute('lang'), locale);
      await render(page, locale);
      assert.deepEqual(requests, [url], 'Le jeu doit charger le seul fichier autonome');
      assert.deepEqual(await page.pageErrors({ filter: 'all' }), []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
