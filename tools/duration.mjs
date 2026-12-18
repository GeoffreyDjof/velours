import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import player from './player.js';

const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
const { WILD_IDS, wildDreams, wildRng, tonightDream, wildIntroSeconds, wildFinaleSeconds } =
  player(20, () => {}).dreams;
const seconds = {
  court: 45, page: 15, epilogue: 30, intro: wildIntroSeconds, finale: wildFinaleSeconds, reward: 8,
};

function dreamSeconds(id, wild) {
  const round = wildDreams[id].create({ rng: wildRng(20), wild, skin: 'miso', other: 'plume' });
  return +(seconds.intro + round.duration + seconds.finale + seconds.reward).toFixed(2);
}

const dreams = {};
for (const id of WILD_IDS) dreams[id] = { normal: dreamSeconds(id, false), wild: dreamSeconds(id, true) };
console.table(dreams);

function simulate(profile, seed) {
  let visits = 0, pages = 0, epilogues = 0, dreaming = 0;
  const p = player(seed, (type) => {
    if (type === 'court') visits++;
    // Seul le joueur attentif ouvre chaque nouvelle page avant de continuer.
    if (type === 'memory' && profile === 'attentif') pages++;
    if (type === 'moon' && profile === 'attentif') {
      const { id, wild } = tonightDream(p.game.state);
      dreaming += dreams[id][wild ? 'wild' : 'normal'];
    }
    if (type === 'epilogue') epilogues++;
  });
  const g = p.game;
  const elapsed = () => g.state.activeSeconds + visits * seconds.court + pages * seconds.page +
    epilogues * seconds.epilogue + dreaming;
  const sessions = [];
  for (let day = 0; day < 14; day++) {
    const start = elapsed();
    p.playDay(profile);
    g.sunrise();
    sessions.push(elapsed() - start);
    if (g.ended && day === 6) g.anotherMorning();
  }
  assert.ok(g.ended && g.state.week === 2 && epilogues === 2);
  return { seed, activeSeconds: +g.state.activeSeconds.toFixed(2), visits, pages, epilogues, sessions, total: elapsed() };
}

function minutes(values, fraction) {
  const sorted = values.toSorted((a, b) => a - b);
  const position = (sorted.length - 1) * fraction;
  const lower = sorted[Math.floor(position)];
  const upper = sorted[Math.ceil(position)];
  return +((lower + (upper - lower) * (position % 1)) / 60).toFixed(2);
}

const profiles = {};
for (const name of ['pressé', 'attentif', 'flâneur']) {
  const runs = seeds.map((seed) => simulate(name, seed));
  const totals = runs.map((r) => r.total);
  const summary = {
    median: minutes(totals, 0.5),
    p10: minutes(totals, 0.1),
    p90: minutes(totals, 0.9),
    sessionMedian: minutes(runs.flatMap((r) => r.sessions), 0.5),
  };
  profiles[name] = { ...summary, runs: runs.map(({ sessions, total, ...run }) =>
    ({ ...run, totalMinutes: +(total / 60).toFixed(2) })) };
  console.log(`${name} (min) : médiane ${summary.median}, P10 ${summary.p10}, P90 ${summary.p90}, séance ${summary.sessionMedian}`);
}
const median = profiles.attentif.median;
if (median < 60 || median > 85) console.warn('Hors cible de 60 à 85 min :', median);
writeFileSync('press/duration.json', JSON.stringify({ unit: 'minutes', seconds, dreamUnit: 'seconds', dreams, profiles }, null, 2) + '\n');
