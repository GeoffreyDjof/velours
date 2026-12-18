import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

function measure({ id, wild }) {
  startWild(id, wild, 20);
  const { round } = wildSession;
  const intervals = [];
  let start, previous, nextTap = 0;

  function gesture() {
    const part = round.part ?? round;
    const name = round.dream?.id ?? id;
    if (round.curtain) return;
    if (name === 'rocket') {
      const hold = part.y + part.velocity * 0.15 > 480 + 120 * Math.sin(part.elapsed * 2);
      if (hold !== part.held) wildInput(hold ? 'down' : 'up', 500, 500);
      return;
    }
    if (name === 'balloon') return wildInput('move', 500 + 302 * Math.sin(part.elapsed * 3), 650);
    if (round.elapsed < nextTap) return;
    let x = 500, y = 500;
    if (name === 'stack' && (part.item.drop !== undefined || Math.abs(part.item.x - part.top.x) > 85)) return;
    if (name === 'socks' && part.socks.length) ({ x, y } = part.socks[0]);
    if (name === 'simon') {
      if (part.phase !== 'copy') return;
      x = 155 + 230 * part.sequence[part.cursor];
      y = 818;
    }
    if (name === 'disco') {
      const beat = Math.round(part.elapsed / (2 * part.beat));
      if (!beat || Math.abs(part.elapsed - beat * 2 * part.beat) > 0.08) return;
      x = beat % 2 ? 252 : 748;
      y = 801;
    }
    wildInput('down', x, y);
    wildInput('up', x, y);
    nextTap = round.elapsed + 0.32;
  }

  return new Promise((resolve) => {
    function frame(now) {
      if (round.elapsed > 0) {
        start ??= now;
        if (previous !== undefined) intervals.push(Math.round((now - previous) * 100) / 100);
        previous = now;
        if (now - start >= 12000) return resolve(intervals);
        gesture();
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3,
    isMobile: true, hasTouch: true, offline: true, locale: 'fr',
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(pathToFileURL('index.html').href);
  await page.locator('#new').tap();
  const ids = await page.evaluate(() => WILD_IDS);
  console.log('| Rêve | Version | Médiane (ms) | P95 (ms) | Images > 50 ms | P95 > 33 ms |');
  console.log('| --- | --- | ---: | ---: | ---: | --- |');
  for (const id of ids) for (const wild of [false, true]) {
    const intervals = await page.evaluate(measure, { id, wild });
    intervals.sort((a, b) => a - b);
    const percentile = (p) => intervals[Math.ceil(intervals.length * p) - 1];
    const p95 = percentile(0.95);
    const slow = intervals.filter((ms) => ms > 50).length;
    const row = [id, wild ? 'folle' : 'ordinaire', percentile(0.5), p95, slow, p95 > 33 ? 'oui' : ''];
    console.log('| ' + row.join(' | ') + ' |');
  }
} finally {
  await browser.close();
}
