'use strict';

function sleepingDeeply(c) {
  return c.pose === 'sleep' && c.stats.energy < 32;
}

function raceReady(c) {
  return c.stats.calm >= 40 && !sleepingDeeply(c);
}

function raceStory(game) {
  return t(memories.race[game.state.race.shortcut ? 4 : 3]);
}

const raceFlags = {
  scratch: { ...floorPoint('salon', 308, 605), label: 'place.flagScratch' },
  sofa: { ...floorPoint('salon', 619, 600), label: 'place.flagSofa' },
  box: { ...floorPoint('salon', 1578, 713), label: 'place.flagBox' },
};
const slipTime = 0.8;
const followDelay = 0.6;
const boxTurn = 0.56;
const boxEntry = { x: 1290, y: 635 };
const boxExit = { x: raceFlags.box.x - 84, y: raceFlags.box.y + 32 };

// Les deux arcs se détachent l'un de l'autre, même en cas de demi-tour.
// Si on repart du dernier fanion, faire une petite boucle pour prendre son élan.
function racePoint(from, to, f, leg, side) {
  const arc = Math.sin(Math.PI * f);
  const loop = distance(from, to) < 110 ? (from.x > 800 ? -210 : 210) : 0;
  let x = from.x + (to.x - from.x) * f + loop * arc;
  let y = from.y + (to.y - from.y) * f + (leg ? 94 : -76) * arc;
  if (side) {
    // Rejoindre la trajectoire depuis sa place sur la ligne ou depuis le coussin.
    x += (side.x - from.x) * (1 - f) ** 2;
    y += (side.y - from.y) * (1 - f) ** 2 + 52 * arc;
  }
  return raceFloor(x, y);
}

// Arrondir la trajectoire avant les changements de hauteur du bord du tapis.
function raceFloor(x, y) {
  const floor = Math.max(521, Math.min(637, 637 + (x - 1372) * 0.6));
  const bottom = 752 + clamp(Math.min(x - 498, 1300 - x), 0, 49);
  return floorPoint('salon', x, clamp(y, floor, bottom));
}

class Race {
  constructor(game) {
    this.game = game;
    this.flags = raceFlags;
    this.plantedAt = -Infinity;
    this.plantStep = 0.38;
    this.planted = 3;
    this.leavesUntil = 0;
    this.reset();
  }

  reset() {
    this.order = [];
    this.pulseUntil = 0;
    this.runners = [];
    this.started = this.cheerAt = null;
    this.slide = this.jump = this.cushion = null;
    this.watcher = null;
    this.shortcut = this.entered = false;
    this.progress = 0;
  }

  wake() {
    this.reset();
    const g = this.game;
    this.planted = 3;
    this.plantedAt = g.state.week === 1 && g.weekDay === 4 ? Infinity : -Infinity;
    const c = g.other;
    if (this.morningInvite && raceReady(c) && !g.partner && !g.rescuing(c)) {
      g.clear(c);
      g.descend(c);
      if (c.room !== 'salon') c.steps.push({ ...coord(places.in.dest), mode: 'walk', to: 'salon' });
      const { x, y } = this.flags.sofa;
      c.steps.push({ x: x - 138, y: y + 23, mode: 'walk', dir: 1, watchFlag: true });
    }
  }

  get visible() {
    const g = this.game;
    return g.cat.room === 'salon' && (g.state.week > 1 || g.weekDay >= 4);
  }

  get available() {
    return this.visible && daytime(this.game.hour);
  }

  get blocked() {
    const g = this.game;
    const age = sceneAge(g);
    return !this.available || g.hunt || g.courtRun || g.courtReturn || g.courtVisit ||
      (age >= -1e-8 && age < rendezvous[g.weekDay - 1].duration) ||
      g.state.cats.some((c) => g.rescuing(c) || g.busy(c, 'humanPaw') || g.busy(c, 'humanCheek'));
  }

  get running() {
    return this.order.length === 2;
  }

  get morningInvite() {
    const g = this.game;
    return !g.state.evening && g.state.week > 1 && g.surprise === 'race' && !g.applied('race') && daytime(g.hour);
  }

  get pulse() {
    return this.pulseUntil > this.game.time || (this.morningInvite && !this.running);
  }

  get choosing() {
    return this.pulseUntil > this.game.time || this.order.length === 1;
  }

  get offer() {
    const { count, shortcut } = this.game.state.race;
    return this.choosing && (shortcut || count % 2 === 1) &&
      this.game.state.cats.some((c) => c.skin === 'plume' && raceReady(c));
  }

  invite() {
    if (this.running || this.blocked) return;
    this.game.scent = false;
    this.pulseUntil = this.game.time + 8;
  }

  pick(id) {
    if (this.running || this.blocked || !Object.hasOwn(this.flags, id)) return;
    const g = this.game;
    if (this.order[0] === id) {
      if (g.time >= this.pickedAt + 0.35) this.cancel();
      return;
    }
    const ready = [g.cat, g.other].filter(raceReady);
    if (!ready.length) {
      this.cancel();
      this.leavesUntil = g.time + 2;
      if (g.state.missedEvenings) {
        g.state.missedEvenings = 0;
        g.emit('save');
      }
      return;
    }
    this.leavesUntil = 0;
    if (!this.order.length) {
      if (g.other.room !== 'salon' && ready.includes(g.other)) {
        if (ready.includes(g.cat)) g.call();
        else g.bringOther();
      } else if (ready.includes(g.cat)) g.cancel();
      if (ready.includes(g.other) && g.other.steps.some((step) => step.to === 'terrasse')) g.clear(g.other);
      g.scent = false;
      this.pulseUntil = 0;
      this.order.push(id);
      this.pickedAt = g.time;
      return;
    }
    this.shortcut = this.offer && (id === 'box' || this.order[0] === 'box');
    this.order.push(id);
    this.pulseUntil = 0;
    this.runners = ready;
    this.gather();
  }

  // Les activités étrangères à la course restent intactes, y compris pendant le choix.
  savedCats() {
    const cats = this.game.state.cats;
    if (!this.running) return cats;
    return cats.map((c) => {
      if (!this.runners.includes(c) && c !== this.watcher) return c;
      const start = c.steps[0]?.start ?? (c.stand ? null : floorPoint(c.room, c.x, c.y));
      return { ...c, ...start, pose: 'idle', task: null, steps: [], idle: 0, look: null };
    });
  }

  cancel() {
    if (!this.running && !this.choosing) return;
    if (this.running) {
      for (const c of this.runners) {
        this.game.clear(c);
        if (!c.stand) Object.assign(c, floorPoint(c.room, c.x, c.y));
      }
      if (this.watcher) this.game.clear(this.watcher);
    }
    this.reset();
  }

  gather() {
    const g = this.game;
    const c = g.cat;
    if (!this.runners.includes(c)) g.partner = null;
    const place = places[c.stand];
    const base = place ? coord(place.base || place.dest) : c;
    this.origin = raceFloor(base.x, base.y);
    this.whistleAt = g.time + 0.6;
    const behind = this.flags[this.order[0]].x > this.origin.x ? -1 : 1;
    const dir = this.origin.x < 240 ? 1 : this.origin.x > 1430 ? -1 : behind;
    this.side = raceFloor(this.origin.x + dir * 148, this.origin.y + 48);
    for (const cat of this.runners) {
      // Conserver le franchissement de porte de l'appel, puis viser directement la ligne.
      if (cat.room !== 'salon') {
        if (!cat.steps.some((step) => step.to === 'salon')) g.bringOther();
        const door = cat.steps.findIndex((step) => step.to === 'salon');
        cat.steps.splice(door + 1);
      } else {
        g.clear(cat);
        g.descend(cat);
      }
      dropHat(g, cat);
      const target = cat === c ? this.origin : this.side;
      cat.steps.push({ ...target, mode: 'sprint', dir: Math.sign(this.flags[this.order[0]].x - target.x) || 1 });
    }
    if (this.runners[0] !== c) this.origin = this.side;
    this.points = [this.origin, ...this.order.map((id) => this.flags[id])];
    this.arrivals = this.runners.map((cat, i) => this.finishPlace(cat, i));
    this.watchFromSide();
  }

  finishPlace(c, second) {
    const p = this.points[2];
    if (p === this.flags.box) {
      // Deux couloirs à gauche du carton. Plume garde la place où elle atterrit.
      const jump = this.shortcut && c.skin === 'plume';
      const near = jump || (!this.shortcut && (second || this.runners.length === 1));
      const turn = jump ? boxExit : { x: p.x - 22, y: p.y + (near ? 38 : -65) };
      return { turn, x: near ? boxExit.x : p.x - 252, y: near ? boxExit.y : p.y - 49, dir: near ? -1 : 1 };
    }
    const sofa = p === this.flags.sofa;
    const side = sofa ? Math.sign(p.x - this.points[1].x) : 1;
    const dir = second ? -side : side;
    const x = p.x - dir * 86;
    // Au retour du carton, Plume peut déjà avoir glissé avant que Miso arrive.
    const early = this.shortcut && this.runners[1]?.skin === 'plume' && !second;
    const turn = sofa ? (early ? { x, y: p.y } : p) : { x: p.x - dir * 60, y: p.y };
    return { turn, x, y: p.y + (second ? 20 : -10), dir };
  }

  watchFromSide() {
    const c = this.game.state.cats.find((cat) => !this.runners.includes(cat));
    if (!c || c.room !== 'salon' || c.task || c.steps.length || sleepingDeeply(c)) return;
    this.watcher = c;
    if (c.stand) return;
    // Garder sa place si elle est libre, sinon rejoindre le bord le plus proche.
    const path = [this.arrivals[0]];
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j <= 80; j++) {
        path.push(racePoint(this.points[i], this.points[i + 1], j / 80, i));
        path.push(this.sprintPoint(i, j / 80, 0));
      }
    }
    const clear = (p) => path.every((q) => distance(p, q) >= 90);
    if (clear(c)) return;
    const seats = [];
    for (let x = 90; x <= W - 90; x += 50)
      for (const y of [450, 640, 810]) seats.push(floorPoint('salon', x, y));
    const seat = seats.sort((a, b) => distance(a, c) - distance(b, c)).find(clear);
    if (seat) c.steps.push({ ...seat, mode: 'walk' });
  }

  update(dt) {
    const g = this.game;
    if (this.plantedAt === Infinity && this.available) {
      this.plantedAt = g.time - dt;
      this.planted = 0;
    }
    while (this.available && this.planted < 3 && g.time - this.plantedAt >= this.planted * this.plantStep) {
      this.planted++;
      g.emit('sound', 'plant');
    }
    if (!this.running && !this.choosing) return false;
    if (this.blocked || (this.order.length === 1 && g.time >= this.pickedAt + 8 - 1e-8)) {
      this.cancel();
      return false;
    }
    if (!this.running) return false;
    for (const c of this.runners) g.drain(c, dt);
    if (this.started === null) this.lineUp(dt);
    else this.run();
    const c = this.watcher;
    if (c && !c.steps.length) {
      c.pose = 'watch';
      c.dir = Math.sign(this.runners[0].x - c.x) || c.dir;
      c.look = null;
    }
    return true;
  }

  lineUp(dt) {
    const g = this.game;
    for (const c of this.runners) if (c.steps.length) g.advance(c, dt);
    if (this.watcher?.steps.length) g.advance(this.watcher, dt);
    if (g.time < this.whistleAt - 1e-8 || this.runners.some((c) => c.steps.length) || this.watcher?.steps.length) return;
    g.emit('sound', 'whistle');
    this.whistleAt = null;
    this.started = g.time;
    const [, a, b] = this.points;
    this.durations = [a, b].map((p, i) =>
      p === this.flags.box ? 2.65 : clamp(distance(this.points[i], p) / 490, 1.8, 2.65));
  }

  run() {
    const g = this.game;
    if (this.cheerAt !== null) {
      if (g.time >= this.cheerAt + 1.55 - 1e-8) this.finish();
      return;
    }
    this.slide = this.jump = null;
    const done = this.runners.map((c, i) => this.runCat(c, i));
    if (!done.every(Boolean)) return;
    this.cheerAt = g.time;
    g.emit('sound', 'success');
  }

  runCat(c, second) {
    const g = this.game;
    let age = g.time - this.started - second * followDelay;
    if (age < 0) return false;
    const shortcut = this.shortcut && c.skin === 'plume';
    for (let i = 0; i < 2; i++) {
      const id = this.order[i];
      const box = shortcut && id === 'box';
      const slip = second && id === 'sofa';
      let duration = this.durations[i];
      // Répartir le rattrapage entre la course d’élan et le saut, même après une glissade.
      if (shortcut && second) {
        if (slip) duration -= slipTime / 2;
        if (box) duration -= followDelay + (this.order.includes('sofa') ? slipTime / 2 : 0);
      } else if (box) duration -= 0.8;
      // Plume atterrit directement à sa place. Miso libère la sortie en amorçant son virage.
      if (i && id === 'box' && this.shortcut && !box && !second) duration -= boxTurn;
      if (age < duration) {
        this.sprint(c, i, age, duration, second, box);
        return false;
      }
      age -= duration;
      if (slip) {
        this.skid(c, i, age);
        if (age < slipTime) return false;
        age -= slipTime;
      }
    }
    return this.arrive(c, second, age);
  }

  arrive(c, second, age) {
    if (!second) this.progress = 2;
    const p = this.points[2];
    const sofa = p === this.flags.sofa;
    const { turn, x, y, dir } = this.arrivals[second];
    const from = second && sofa ? this.cushion : turn;
    const outside = p === this.flags.box && dir === 1;
    const f = turn === boxExit ? 1 : clamp(age / (outside ? boxTurn : 0.34), 0, 1);
    const stride = outside ? 1 - (1 - f) ** 2 : f;
    // Laisser le coussin glisser, puis se rapprocher à mesure qu'il s'écarte.
    const gap = sofa && !second && this.runners.length === 2 ? 82 - Math.abs((this.cushion ?? p).x - p.x) : 0;
    const bend = outside ? 12 * Math.sin(Math.PI * f) : 0;
    this.game.stride(c, {
      x: from.x + (x - dir * gap - from.x) * stride,
      y: from.y + (y - from.y) * f - bend,
    }, 'sprint');
    if (f < 1) return false;
    c.dir = dir;
    c.pose = 'play';
    c.look = null;
    return true;
  }

  sprint(c, i, age, duration, second, box) {
    if (!second) this.progress = i + age / duration;
    if (box && age >= duration - 0.9) {
      this.tunnel(c, age - duration + 0.9);
      return;
    }
    const f = age / (box ? duration - 0.9 : duration);
    this.game.stride(c, this.sprintPoint(i, f, second), 'sprint');
    c.look = null;
  }

  sprintPoint(i, f, second) {
    const shortcut = this.shortcut && this.runners[second].skin === 'plume';
    const from = shortcut && this.points[i] === this.flags.box ? boxExit : this.points[i];
    const side = second && (i ? this.cushion ?? from : this.side);
    const to = shortcut && this.points[i + 1] === this.flags.box ? boxEntry : this.points[i + 1];
    const pos = racePoint(from, to, f, i, side);
    if (!i || to === boxEntry) return pos;
    const turn = this.arrivals[second].turn;
    const split = clamp((f - 0.65) * 5, 0, 1);
    const dy = to === this.flags.box ? turn.y - pos.y : 0;
    return raceFloor(pos.x + (turn.x - to.x) * split, pos.y + dy * split);
  }

  skid(c, i, age) {
    const p = this.flags.sofa;
    const dir = Math.sign(p.x - this.points[i].x) || 1;
    const f = clamp(age / 0.56, 0, 1);
    if (!this.cushion) this.game.emit('sound', 'slide');
    this.cushion = { x: p.x + 82 * dir * (1 - (1 - f) ** 2), y: p.y };
    if (age >= slipTime) return;
    this.slide = { c, dir, f, age };
    Object.assign(c, this.cushion, { dir, pose: f < 1 ? 'stalk' : 'surprise', look: null });
  }

  tunnel(c, age) {
    if (age < 0.45) {
      if (!this.entered) this.game.emit('sound', 'cardboard');
      this.entered = true;
    }
    const out = age >= 0.45;
    if (out && !this.game.state.race.shortcut) {
      this.game.state.race.shortcut = true;
      this.game.emit('save');
    }
    const f = out ? (age - 0.45) / 0.45 : age / 0.45;
    const middle = { x: 1520, y: places.box.dest[1] };
    const a = out ? middle : boxEntry;
    const b = out ? boxExit : middle;
    this.jump = { c, out, f };
    Object.assign(c, { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
      pose: 'jump', phase: f, dir: out ? -1 : 1, look: null });
  }

  finish() {
    const g = this.game;
    const { race } = g.state;
    const [leader, other] = this.runners;
    const activeRan = this.runners.includes(g.cat);
    for (const c of this.runners)
      for (const [key, by] of Object.entries(actions.chase[2])) g.change(c, key, by);
    race.count = Math.min(99, race.count + 1);
    g.markSurprise('race', leader);
    g.state.missedEvenings = 0;
    this.cancel();
    if (activeRan) chosenGesture(g, g.cat, 'chase', false);
    g.remember('chase', leader);
    g.remember('race', leader);
    g.endAction(other ? 'chase' : null);
  }
}
