import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const cover = 'press/cover-630x500.png';
const preview = 'press/cover-315x250-preview.png';
const viewport = { width: 630, height: 500 };

// Conserver le décor, la police et le lettrage de l'écran titre.
const framing = `
  .title-menu, .wordmark p { display: none; }
  #title { align-content: start; padding-top: 6px; }
  #cover { transform: scale(1.18); transform-origin: 60% 19%; }
  #title::before {
    background: linear-gradient(#50271a99, #ea974b35 51%, transparent 75%);
    backdrop-filter: blur(6px);
    mask-image: linear-gradient(black 17%, transparent 74%);
  }
  #title::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse at 50% 49%, transparent 50%, #3b130682 98%);
    z-index: -1;
  }
  #logo { font-size: 130px; }
`;

async function prepareScene() {
  await $('#cover').decode();
  const faces = await document.fonts.load(getComputedStyle($('#logo')).font);
  if (!faces.length) throw new Error('Fraunces indisponible');
  $('#title').prepend(ctx.canvas);
  ctx.canvas.width = innerWidth * devicePixelRatio;
  ctx.canvas.height = innerHeight * devicePixelRatio;
  ctx.scale(devicePixelRatio, devicePixelRatio);
  particle(62, 78, 13, '#ffdc87');
  particle(82, 49, 5, '#fff0bd');
  particle(565, 65, 12, '#ffdc87');
  particle(585, 88, 6, '#fff0bd');
}

function foreground() {
  // Filature à 0,6 s, ailes déployées autour du point (788, 528) du salon.
  ctx.save();
  ctx.translate(341, 421);
  ctx.scale(1.04, 0.38);
  ctx.rotate(Math.PI / 2);
  ctx.translate(-788, -528);
  ctx.filter = `blur(${2.5 * devicePixelRatio}px)`;
  wingShadow(0.6);
  ctx.restore();

  function cat(x, y, scale, sprite) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.filter = 'blur(10px)';
    ellipse(0, -1, 48, 6, '#2c150ba8');
    ellipse(0, 0, 36, 2.5, '#270d0466');
    // Garder le contraste noir et blanc de Plume en vignette.
    ctx.filter = sprite.skin === 'plume' ? 'brightness(0.92) contrast(1.32) saturate(0.78)' : 'none';
    drawCat(ctx, sprite);
    ctx.restore();
  }

  cat(466, 330, 1.85, { skin: 'plume', pose: 'watch', dir: -1, t: 1.2 });
  cat(201, 378, 2.7, { skin: 'miso', pose: 'sniff', t: 0.92 });
}

async function capture(target, path, width, height) {
  const png = await target.screenshot({ path, scale: 'css' });
  // Largeur et hauteur du bloc IHDR du PNG, en pixels.
  assert.equal(png.readUInt32BE(16), width, `Largeur de ${path}`);
  assert.equal(png.readUInt32BE(20), height, `Hauteur de ${path}`);
}

execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2, offline: true });
  await page.goto(pathToFileURL('dist/Velours.html').href);
  await page.addStyleTag({ content: framing });
  await page.evaluate(prepareScene);
  await page.evaluate(foreground);
  await capture(page, cover, 630, 500);

  await page.goto(pathToFileURL(cover).href);
  const image = page.locator('img');
  await image.evaluate((img) => {
    img.style.margin = '0';
    img.width = img.naturalWidth / 2;
  });
  await capture(image, preview, 315, 250);
  assert.deepEqual(await page.pageErrors({ filter: 'all' }), []);
  console.log(cover, preview);
} finally {
  await browser.close();
}
