'use strict';

class Life {
  constructor(state, emit, rng = Math.random) {
    this.rng = rng;
    this.state = restoreWeek(state, rng);
    this.emit = emit;
    this.hunt = this.state.hunt ?? null;
    this.scent = this.state.scent ?? false;
    this.time = 0;
    this.target = null;
    resetHuman(this, true);
    resetCourt(this);
    this.race = new Race(this);
  }

  get cat() {
    return this.state.cats[this.state.active];
  }
  get other() {
    return this.state.cats[1 - this.state.active];
  }
  get partner() {
    return this.state.partner ?? null;
  }
  set partner(id) {
    this.state.partner = id;
    // Le trajet à deux peut franchir 7 h avant même le début de la tâche.
    this.state.partnerDate = id ? this.choiceDate() : undefined;
  }
  get hour() {
    return (this.state.minutes % 1440) / 60;
  }
  get weekDay() {
    return this.state.weekDay;
  }
  get surprise() {
    return this.state.surprises[this.weekDay - 1];
  }
  get atWake() {
    return this.state.week > 1 && this.hour === 7 && !this.state.evening && !this.ended;
  }
  get ended() {
    return this.state.ended;
  }
  get dreams() {
    return this.cat.dreams;
  }
  get trail() {
    return tracks[this.cat.room][this.cat.progress[this.cat.room]];
  }
  get raining() {
    if (this.weekDay !== 3) return false;
    const age = sceneAge(this);
    return age >= -1e-8 && age < rendezvous[2].duration - 1e-8;
  }
  get butterflyAvailable() {
    return daytime(this.hour) && !this.raining;
  }
  get pet() {
    if (this.cat.room === 'salon') return 'mouse';
    return this.butterflyAvailable ? 'butterfly' : 'fountain';
  }

  rendezvous() {
    return neighbourChoices(this);
  }

  touchToe() {
    if (this.toeReady) this.go(this.cat, 'human', false, 'humanPaw');
  }

  touchFeather() {
    const { feather, appointmentDone } = this.state;
    if (!feather || appointmentDone || (feather.nose && feather.variant === 'follow')) return;
    feather.touches++;
    const at = sceneAge(this);
    if (!feather.nose) feather.toss = { ...featherPosition(this), room: this.cat.room, at };
    if (feather.variant === 'hide') {
      feather.peekAt = at;
      feather.nose ??= this.cat.skin;
      this.emit('notice', 'meeting.piste.caption');
    } else if (feather.touches === 3) feather.nose = this.cat.skin;
    this.emit('sound', 'rustle');
    this.emit('save');
  }

  applied(event, date = this.state) {
    return this.state.applied[eventKey(date, event)];
  }

  markSurprise(id, cat) {
    if (this.applied(id)) return;
    this.state.applied[eventKey(this.state, id)] = true;
    if (id === this.surprise) this.state.surpriseSkin = cat.skin;
  }

  applyOnce(event, effect) {
    const key = eventKey(this.state, event);
    if (this.state.applied[key]) return false;
    this.state.applied[key] = true;
    effect();
    this.emit('save');
    return true;
  }

  canSleep() {
    if (this.ended || this.state.evening || daytime(this.hour)) return false;
    return this.weekDay !== 6 || this.state.appointmentDone || sceneAge(this) >= 45 - 1e-8;
  }

  sleepUntilMorning() {
    if (!this.canSleep()) return;
    for (const c of this.state.cats) this.change(c, 'energy', 30);
    this.pauseEvening();
  }

  pauseEvening() {
    this.cancel();
    this.clear(this.other);
    this.scent = false;
    this.state.evening = true;
    this.emit('save');
    this.emit('moon');
  }

  sunrise() {
    if (!this.state.evening) return;
    this.state.evening = false;
    // Le dernier pas de la nuit peut déjà avoir avancé l’horloge, mais jamais la date.
    this.state.minutes = ((this.state.week - 1) * 7 + this.weekDay) * 1440 + morning;
    this.nextDay();
  }

  nextDay() {
    closeEvening(this.state);
    if (this.weekDay === 7) {
      this.state.ended = true;
      this.emit('save');
      this.emit('epilogue');
      return;
    }
    this.state.weekDay++;
    this.wake();
  }

  anotherMorning() {
    if (!this.ended) return;
    this.state.minutes = this.state.week * 7 * 1440 + morning;
    this.state.week++;
    this.state.surprises = drawSurprises(this.rng, this.state.surprises[6]);
    this.state.weekDay = 1;
    this.state.ended = false;
    this.wake();
  }

  wake() {
    delete this.state.surpriseSkin;
    resetHuman(this);
    resetCourt(this, true);
    this.race.wake();
    updateHuman(this);
    this.state.firstPlayer = null;
    this.state.appointmentDone = false;
    if (this.weekDay === 1) this.state.j1 = null;
    this.state.feather = null;
    this.state.misses = {};
    this.state.mousePending = true;
    this.moveMouse();
    dailyWishes(this.state, this.rng);
    this.emit('notice', 'notice.morning', { day: this.weekDay });
    this.emit('save');
  }

  moveMouse() {
    if (!this.state.mousePending || this.hunt?.id === 'mouse' || this.rollAge('mouse') !== null) return;
    if (this.state.cats.some((c) => this.busy(c, 'mouse'))) return;
    drawMouse(this.state, this.rng);
    this.state.mousePending = false;
  }

  mood(c) {
    const { play, calm } = c.stats;
    if (c.task) return t(actions[c.task.id][4]);
    if (c === this.cat && this.hunt) return t('action.bird');
    if (c.steps.length) return t(c.pose === 'stalk' ? 'action.bird' : 'mood.walk');
    const lowest = this.lowest(c);
    if (c.stats[lowest] < 30) return t('mood.' + lowest);
    if (c.skin === 'miso') return t(play > 70 ? 'mood.happy' : 'mood.curious');
    return t(calm > 70 ? 'mood.relaxed' : 'mood.quiet');
  }

  clear(c) {
    // Une interruption en vol rend la main sur le dernier appui stable.
    const step = c.steps[0];
    if (step?.mode === 'jump' && step.start) Object.assign(c, step.start);
    c.task = null;
    c.steps = [];
    c.idle = 0;
    c.pose = 'idle';
    c.look = null;
    if (c === this.cat) {
      this.hunt = null;
      this.target = null;
      this.courtRun = null;
    }
    this.moveMouse();
  }

  cancel() {
    this.race.cancel();
    this.clear(this.cat);
    if (this.partner) this.clear(this.other);
    this.partner = null;
  }

  swap() {
    const previous = this.cat.room;
    this.state.helpTarget = null;
    if (
      this.hunt || this.courtRun || this.race.choosing || this.race.running ||
      this.partner ||
      this.cat.steps.some((s) => (s.id === 'mouse' || s.id === 'butterfly') && !s.caught)
    )
      this.cancel();
    this.target = null;
    this.scent = false;
    this.state.active = 1 - this.state.active;
    if (previous !== this.cat.room) this.emit('room');
    this.emit('sound', 'change');
    this.emit('swap');
    this.emit('save');
  }

  // Les objets en hauteur se rejoignent et se quittent par leur point d’appui au sol.
  descend(c) {
    const here = places[c.stand];
    if (!here) return;
    if (here.jumps && c.y < 200) c.steps.push({ ...coord(here.jumps[0]), mode: 'jump', stand: 'perch' });
    c.steps.push({ ...coord(here.base || here.dest), mode: 'jump', stand: null });
  }

  walk(c, x, y, mode = 'walk') {
    dropHat(this, c);
    this.cancel();
    this.descend(c);
    this.target = floorPoint(c.room, x, y);
    c.steps.push({ ...this.target, mode });
  }

  direct(dx, dy, dt, sprint) {
    if (this.courtReturn) return;
    this.race.cancel();
    const c = this.cat;
    if (c.stand) {
      if (c.steps[0]?.mode !== 'jump' || this.courtRun) {
        this.cancel();
        this.descend(c);
      }
      return;
    }
    if (c.steps[0]?.mode === 'jump') return;
    if (c.task || c.steps.length || this.partner || this.hunt) this.cancel();
    const length = Math.hypot(dx, dy);
    const speed = ((sprint ? 530 : 288) * dt) / length;
    const dest = floorPoint(c.room, c.x + dx * speed, c.y + dy * speed * 0.79);
    if (distance(c, dest) < 0.01) return;
    dropHat(this, c);
    this.stride(c, dest, sprint ? 'sprint' : 'walk');
    c.idle = -0.1;
  }

  refuseHunt(id) {
    if (id !== 'butterfly' || this.butterflyAvailable) return false;
    this.emit('notice', this.raining ? 'hunt.rain' : 'hunt.night');
    return true;
  }

  busy(c, id) {
    return c.stand === id || c.task?.id === id || c.steps.some((s) => s.stand === id || s.id === id);
  }

  choiceDate() {
    return { week: this.state.week, weekDay: this.weekDay, night: !daytime(this.hour) };
  }

  go(c, id, auto = false, activity = id) {
    if (!auto && c === this.cat && this.hunt?.id === id) return;
    if (!auto && this.weekDay === 6 && daytime(this.hour) && (id === 'bird' || id === 'lookout'))
      activity = 'late';
    const current = c.task ?? c.steps.at(-1);
    const repeat = id === 'human' || (id === 'paperBall' && c.task);
    if (current?.id === activity && !current.auto && !repeat) return;
    if (id === 'human' && (c.room !== 'salon' || !canGesture(this, activity))) return;
    if (id === 'paperBall' && (!this.state.human.ball || this.paperFlight || c.room !== 'salon')) return;
    if (this.refuseHunt(id)) return;
    if (c === this.cat) this.cancel();
    else this.clear(c);
    if (id === 'human') return visitHuman(this, c, activity);
    if (id === 'paperBall') return approachPaper(this, c);
    if (['groom', 'nap', 'call', 'stay'].includes(id)) {
      this.begin(c, id, auto);
      return;
    }
    const p = places[id];
    const room = id === 'track' || id === 'pluck' ? c.room : roomFor(id);
    const other = this.state.cats.find((a) => a !== c);
    const busy = this.busy(other, id);
    const shareSofa = other.stand === id && id === 'sofa' && !auto;
    if (busy && !shareSofa && !p?.to && id !== 'track') {
      if (auto) return;
      this.emit('notice', 'notice.busy', { name: other.name });
      return;
    }
    if (activity === 'late') this.applyOnce('late', () => this.emit('bubble', 'bubble.late'));
    const alreadyThere = c.stand === id;
    if (!alreadyThere) this.descend(c);
    if (c.room !== room) {
      const door = c.room === 'salon' ? scenes.salon.out : scenes.terrasse.in;
      c.steps.push({ ...coord(door.dest), mode: 'sprint', to: room });
    }
    if (id === 'track') {
      if (!this.trail) {
        this.emit('notice', 'notice.found');
        return;
      }
      const [x, y] = this.trail;
      c.steps.push({ x: x - 60, y: y + 4, mode: 'walk', id, dir: 1 });
      return;
    }
    if (alreadyThere) {
      if (p.jumps && c.y > 200) c.steps.push({ ...coord(p.jumps[1]), mode: 'jump', stand: id, id, auto });
      else this.begin(c, activity, auto);
      return;
    }
    if (id === 'mouse' || id === 'butterfly') {
      const x = id === 'mouse' ? this.state.mouse : 1020;
      const dir = c.x <= x ? 1 : -1;
      const y = p.dest[1];
      const behind = clamp(x - 295 * dir, 130, W - 130);
      const near = x - 184 * dir;
      if (Math.abs(x - c.x) > 310) c.steps.push({ x: behind, y, mode: 'sprint' });
      c.steps.push({ x: near, y, mode: 'stalk', id, dir, auto });
    } else {
      const dest = shareSofa && other.x < 690 ? p.second : p[room] ?? p.dest;
      const date = auto ? undefined : this.choiceDate();
      this.approach(c, id, dest, { id: activity, dir: p.dir, to: p.to, auto, date });
    }
    if (c === this.cat && p.to) this.scent = false;
  }

  approach(c, id, dest, arrival) {
    const p = places[id];
    if (p.base || p.jumps) {
      c.steps.push({ ...coord(p.base || dest), mode: 'walk' });
      for (const point of p.jumps || [dest]) c.steps.push({ ...coord(point), mode: 'jump', stand: id });
    } else c.steps.push({ ...coord(dest), mode: p.to ? 'sprint' : 'walk' });
    Object.assign(c.steps.at(-1), arrival);
  }

  rescuing(c) {
    return c.task?.rescue || c.steps.at(-1)?.rescue;
  }

  declineDuringRescue() {
    const busy = this.state.cats.find(this.rescuing);
    if (!busy) return false;
    this.decline('notice.rescue', { name: busy.name });
    return true;
  }

  decline(key, vars) {
    this.state.missedEvenings = 0;
    this.emit('notice', key, vars);
    this.emit('save');
  }

  call() {
    if (this.cat.task?.id === 'call') return;
    if (this.declineDuringRescue()) return;
    this.go(this.cat, 'call');
    if (sleepingDeeply(this.other)) {
      this.emit('notice', 'notice.sleeping', { name: this.other.name });
      return;
    }
    this.bringOther();
  }

  bringOther() {
    const c = this.cat, b = this.other;
    this.clear(b);
    this.descend(b);
    if (c.room !== b.room) {
      const door = b.room === 'salon' ? scenes.salon.out : scenes.terrasse.in;
      b.steps.push({ ...coord(door.dest), mode: 'sprint', to: c.room });
    }
    const spot = places[c.stand];
    const pos = spot ? coord(spot.base || spot.dest) : c;
    const dir = pos.x > 820 ? 1 : -1;
    b.steps.push({ ...floorPoint(c.room, pos.x - 155 * dir, pos.y + 24), mode: 'sprint', dir });
    if (!sleepingDeeply(c)) c.dir = -dir;
    b.idle = -5;
  }

  acceptsContact(id) {
    const uneasy = [this.other, this.cat].find((cat) => cat.stats.calm < 40);
    if (id !== 'rest' && uneasy) {
      this.decline('notice.' + uneasy.skin, { retreat: true });
      return false;
    }
    unlockGestures(this.state);
    if (this.state.unlocked[id] === false) {
      this.emit('notice', 'trust.locked');
      return false;
    }
    return true;
  }

  social(id) {
    if (id === 'chase' && this.race.available) return this.race.invite();
    if (this.partner === id) return;
    const c = this.cat,
      b = this.other;
    if (b.room !== c.room) {
      this.call();
      return;
    }
    if (this.declineDuringRescue() || !this.acceptsContact(id)) return;
    this.cancel();
    this.clear(b);
    this.partner = id;
    this.descend(c);
    this.descend(b);
    if (id === 'rest') {
      const [bed, perch] = c.room === 'salon' ? ['sofa', 'perch'] : ['bench', 'bird'];
      this.approach(c, bed, places[bed].dest, { dir: 1 });
      this.approach(b, perch, places[perch].dest, { dir: places[perch].dir });
      return;
    }
    if (id === 'cuddle') {
      const bed = c.room === 'salon' ? 'sofa' : 'bench';
      const [left, right] = places[bed].cuddle;
      this.approach(c, bed, left, { dir: 1 });
      this.approach(b, bed, right, { dir: -1 });
      return;
    }
    const dir = c.x < b.x ? 1 : -1;
    const mid = clamp((c.x + b.x) / 2, 390, 1282);
    const gap = id === 'chase' ? 118 : 62;
    c.steps.push({ x: mid - dir * gap, y: 650, mode: 'walk', dir });
    b.steps.push({ x: mid + dir * gap, y: 650, mode: 'walk', dir: -dir });
    if (id === 'chase') {
      for (const x of [1300, 360, 950]) {
        c.steps.push({ x, y: 624, mode: 'sprint' });
        b.steps.push({ x: x - 170, y: 724, mode: 'sprint' });
      }
    }
  }

  endAction(id = this.partner) {
    if (id) {
      this.partner = null;
      this.state.missedEvenings = 0;
      this.state.shared = true;
    }
    if (id === 'chase' || id === 'rest' || id === 'cuddle') {
      const first = this.applyOnce(id === 'chase' ? 'play' : 'rest', () => {
        this.state.trust = clamp(this.state.trust + 5);
        unlockGestures(this.state);
        this.emit('notice', 'trust', { value: this.state.trust });
      });
      if (first) return;
    }
    this.emit('save');
  }

  stride(c, next, mode, cycle = mode === 'sprint' ? 132 : 98) {
    const dx = next.x - c.x,
      dy = next.y - c.y;
    const old = Math.floor(c.phase / Math.PI);
    const phase = c.phase + (Math.hypot(dx, dy) * 2 * Math.PI) / cycle;
    wetStride(this, c, next, phase);
    c.phase = phase;
    if (Math.floor(c.phase / Math.PI) !== old && c === this.cat && mode === 'walk')
      this.emit('sound', 'step');
    if (Math.abs(dx) > 0.01) c.dir = Math.sign(dx);
    c.look = dy < -Math.abs(dx) * 0.8 ? 'back' : dy > Math.abs(dx) ? 'front' : null;
    c.pose = mode;
    c.x = next.x;
    c.y = next.y;
  }

  advance(c, dt) {
    dropHat(this, c);
    const s = c.steps[0];
    const d = distance(c, s);
    if (s.mode === 'jump') {
      if (!s.start) {
        s.start = { x: c.x, y: c.y };
        c.phase = 0;
        if (c.room === this.cat.room) this.emit('sound', 'jump');
        if (s.x !== c.x) c.dir = Math.sign(s.x - c.x);
      }
      c.pose = 'jump';
      c.look = null;
      c.phase = Math.min(1, c.phase + dt / (s.fast ? 0.38 : 0.52));
      c.x = s.start.x + (s.x - s.start.x) * c.phase;
      c.y = s.start.y + (s.y - s.start.y) * c.phase;
      if (c.phase < 1) return;
      if (c === this.cat && this.weekDay === 4 && refuges.includes(c.stand) && sceneAge(this) >= 60)
        this.applyOnce('corridor', () => this.emit('bubble', 'bubble.corridor'));
      c.stand = s.stand || null;
      if (c.room === this.cat.room) this.emit('sound', 'land');
    } else {
      const speed = s.mode === 'stalk' ? 139 : s.mode === 'sprint' ? 580 : 336;
      const f = d ? Math.min(1, (speed * dt) / d) : 1;
      const next = { x: c.x + (s.x - c.x) * f, y: c.y + (s.y - c.y) * f };
      if (f < 1 && !s.to) next.y = Math.max(next.y, floorPoint(c.room, next.x, next.y).y);
      this.stride(c, next, s.mode);
      if (f < 1) return;
    }
    c.steps.shift();
    c.pose = 'idle';
    c.look = null;
    c.idle = 0;
    if (s.dir) c.dir = s.dir;
    if (s.watchFlag) {
      c.pose = 'watch';
      c.idle = -8;
    } else if (s === this.courtRun) {
      this.courtRun = null;
      if (courtEntry(this)) this.emit('court');
    } else if (s.to) {
      c.room = s.to;
      Object.assign(c, s.to === 'salon' ? { x: 1186, y: 476, dir: -1 } : { x: 830, y: 766, dir: 1 });
      if (!c.steps.length) c.steps.push({ x: s.to === 'salon' ? 1040 : 745, y: 616, mode: 'walk' });
      if (c === this.cat) {
        this.scent = false;
        this.emit('room');
      }
      if (s.id === 'in' && !s.auto) chosenGesture(this, c, 'in', false, s.date);
    } else if (s.id) this.begin(c, s.id, s.auto, s.caught, s.date);
    if (!c.steps.length && c === this.cat) this.target = null;
  }

  begin(c, id, auto = false, caught = false, date = this.choiceDate()) {
    if (!caught && this.refuseHunt(id)) return;
    if (id === 'human') {
      // Même un chat assoiffé attend le choix avant de repartir boire.
      if (canGesture(this)) c.idle = -8;
      return;
    }
    const gesture = id === 'humanPaw' || id === 'humanCheek';
    if (gesture && !canGesture(this, id)) return;
    if (id === 'paperBall' && !rollPaper(this, c)) return;
    dropHat(this, c);
    if ((id === 'mouse' || id === 'butterfly') && !caught && !auto && c === this.cat) {
      this.hunt = { id, elapsed: 0 };
      this.scent = false;
      c.pose = 'stalk';
      this.emit('sound', 'rustle');
      return;
    }
    const [pose, duration, , sound] = actions[id];
    c.pose = pose;
    c.task = { id, duration, left: duration, auto };
    if (!auto) c.task.date = date;
    if (gesture) startGesture(this, c);
    if (auto) {
      const need = Object.keys(foodAndWater).find((key) => foodAndWater[key] === id);
      if (need && c.stats[need] < 15) c.task.rescue = need;
    }
    if (id === 'bird' || id === 'lookout') {
      c.task.night = date.night;
      if (c.task.night) c.look = 'back';
    }
    if (sound && c.room === this.cat.room) this.emit('sound', sound, c.skin);
  }

  get aim() {
    const period = (2 * Math.PI) / 3.2;
    const phase = (this.hunt.elapsed % period) / period;
    return 1 - Math.abs(2 * phase - 1);
  }
  get margin() {
    if (this.hunt && this.state.misses[this.hunt.id] !== undefined) return 0.5;
    return 0.17 + this.cat.stats.energy * 0.0009;
  }

  rollAge(id) {
    const age = this.state.activeSeconds - this.state.misses[id];
    return age >= 0 && age < 2 - 1e-8 ? age : null;
  }

  pounce() {
    if (!this.hunt) return;
    const c = this.cat;
    if (c.steps.length) {
      this.hunt.queued = true;
      return;
    }
    const id = this.hunt.id;
    const win = Math.abs(this.aim - 0.5) <= this.margin;
    if (win) {
      delete this.state.misses[id];
      this.hunt = null;
      c.task = null;
    } else this.state.misses[id] = this.state.activeSeconds;
    // Au deuxième bond, les pattes sont déjà plus près de la proie.
    const x = id === 'mouse' ? this.state.mouse : places.butterfly.dest[0];
    c.steps.push({
      x: win ? x - 52 * c.dir : c.x + 69 * c.dir,
      y: c.y,
      mode: 'jump',
      fast: true,
      id: win ? id : 'miss',
      caught: true,
    });
    this.emit('notice', win ? 'hunt.hit' : 'hunt.miss');
  }

  remember(id, c, { week, weekDay } = this.state) {
    if (this.state.album[id]) return;
    this.state.album[id] = { name: c.name, skin: c.skin, week, day: weekDay };
    this.emit('memory', id);
  }

  finish(c) {
    // Les anciennes sauvegardes n’indiquent la nuit que par le regard du chat.
    const { id, auto, rescue, companion, date, night = c.look === 'back' } = c.task;
    const here = c === this.cat;
    c.task = null;
    c.idle = 0;
    c.pose = here && this.hunt ? 'stalk' : 'idle';
    c.look = null;
    if (id === 'mouse') this.moveMouse();
    if (['tree', 'scratch', 'rub', 'cheek'].includes(id)) {
      const spot = id === 'cheek' ? 'box' : id;
      this.state.marks[spot] = { skin: c.skin, expiresAt: markExpiry(this.state) };
      const own = (key) => this.state.marks[key]?.skin === c.skin;
      if (!auto && own('tree') && (own('scratch') || own('rub'))) this.remember('sign', c, date);
    }
    if (rescue) c.stats[rescue] = Math.max(c.stats[rescue], 30);
    if (auto || companion) return;
    if (here) this.emit('reward', id);
    if (id === 'track') {
      c.progress[c.room]++;
      if (c.progress[c.room] === 3) {
        this.remember(c.room === 'salon' ? 'feather' : 'trail', c, date);
        if (here) this.scent = false;
      } else if (here) {
        this.scent = true;
        this.emit('notice', 'notice.next');
      }
    }
    chosenGesture(this, c, id, night, date);
    if (id === 'bird' && night) {
      this.remember('night', c, date);
      return;
    }
    if (id === 'perch') this.remember('high', c, date);
    if (['mouse', 'butterfly', 'bird', 'box', 'wash', 'chase', 'cuddle'].includes(id)) this.remember(id, c, date);
    if (c.dreams.includes(id) && !c.done.includes(id) && (id !== 'track' || c.progress[c.room] === 3)) {
      c.done.push(id);
      if (c.done.length === 3) {
        for (const cat of this.state.cats) this.change(cat, 'calm', 28);
        this.remember('wishes', c, date);
        this.emit('complete', c.name);
      }
    }
  }

  change(c, key, by, ceiling = 100) {
    if (by > 0 && c.stats[key] >= ceiling) return;
    // Protéger l’invité dès le sprint d’approche, sans relever un besoin déjà sous 15.
    const invited = c.task?.companion || ((this.partner || this.race.running) && c === this.other);
    const floor = invited ? Math.min(15, c.stats[key]) : 0;
    c.stats[key] = clamp(c.stats[key] + by, floor, ceiling);
  }

  lowest(c) {
    return lowestNeed(c);
  }

  decide(c) {
    const lowest = this.lowest(c);
    if (c.stats[lowest] < 15) {
      this.go(c, foodAndWater[lowest], true);
      if (c.steps.length) c.steps.at(-1).rescue = lowest;
      return;
    }
    if (c === this.cat) {
      if (c.stats[lowest] >= 30 && c.idle > 33) this.go(c, 'groom', true);
      return;
    }
    if (this.state.trust >= 60 && c.room !== this.cat.room && Math.random() < 0.48) {
      this.go(c, c.room === 'salon' ? 'out' : 'in', true);
      return;
    }
    const miso = c.skin === 'miso';
    const pool =
      c.room === 'salon'
        ? miso
          ? ['scratch', 'perch', 'sun', 'rub', 'box', 'out']
          : ['den', 'sofa', 'groom', 'perch', 'rub', 'out']
        : miso
          ? ['bird', 'flowers', 'grass', 'in']
          : ['tree', 'bench', 'fountain', 'in'];
    let id = pool[Math.floor(Math.random() * pool.length)];
    if (id === 'sun' && !daytime(this.hour)) id = 'box';
    this.go(c, id, true);
  }

  tick(dt) {
    if (this.state.evening) return;
    if (this.courtVisit) {
      this.courtVisit.age += dt;
      return;
    }
    // Couper exactement aux deux changements de rythme, même pour un grand pas de simulation.
    while (dt > 1e-8 && !this.ended && !this.courtVisit) {
      const start = dayStart(this.state.minutes);
      const day = daytime(this.hour);
      const end = start + (day ? nightfall - morning : 1440);
      const rate = day ? dayRate : nightRate;
      const step = Math.min(dt, 0.1, (end - this.state.minutes) / rate);
      this.state.minutes += step * rate;
      const rounded = Math.round(this.state.minutes);
      if (Math.abs(rounded - this.state.minutes) < 1e-7) this.state.minutes = rounded;
      this.time += step;
      updateCourt(this, step);
      this.state.activeSeconds += step;
      if (this.available()) countEvening(this.state, start, step);
      updateHuman(this, step);
      this.updateCats(step);
      updateNeighbour(this);
      if (!day && this.state.minutes === end) {
        this.pauseEvening();
        return;
      }
      dt -= step;
    }
  }

  available() {
    if (this.race.running || this.partner || this.hunt || this.cat.room !== this.other.room) return false;
    return this.state.cats.every((c) => !c.task && !c.steps.length && c.pose === 'idle');
  }

  updateCats(dt) {
    if (this.state.mousePending) this.moveMouse();
    const marks = this.state.marks;
    for (const id of Object.keys(marks)) if (this.state.activeSeconds > marks[id].expiresAt) delete marks[id];
    if (this.race.update(dt)) return;
    const approach = this.cat.steps.at(-1);
    if (approach?.id === 'butterfly' && !approach.caught && this.raining) this.cancel();
    if (this.hunt && this.refuseHunt(this.hunt.id)) this.cancel();
    if (this.hunt) this.hunt.elapsed += dt;
    if (this.partner && this.state.cats.every((c) => !c.steps.length && !c.task)) {
      this.begin(this.cat, this.partner, false, false, this.state.partnerDate);
      this.begin(this.other, this.partner, false, false, this.state.partnerDate);
      this.other.task.companion = true;
    }
    let finished = false;
    for (const c of this.state.cats) {
      this.drain(c, dt);
      if (c === this.cat && this.courtReturn) {
        returnFromCourt(this);
        continue;
      }
      if (c === this.cat && this.hunt && !c.steps.length && !c.task) continue;
      if (c.steps.length) {
        this.advance(c, dt);
        if (c === this.cat && this.hunt?.queued && !c.steps.length) this.pounce();
        if (!c.steps.length && !c.task && !this.partner && !(c === this.cat && this.hunt)) finished = true;
      } else if (c.task) {
        this.progressTask(c, dt);
        if (!c.task) finished = true;
      } else if (!this.partner && !this.race.choosing) this.idle(c, dt);
    }
    const target = this.state.helpTarget;
    if (target && this.other.stats[target.need] >= 30) this.state.helpTarget = null;
    if (finished) this.endAction();
  }

  drain(c, dt) {
    const minutes = dt / 60;
    this.change(c, 'food', -3 * minutes);
    this.change(c, 'water', -4 * minutes);
    if (c.pose !== 'sleep') this.change(c, 'energy', (c.pose === 'sprint' ? -6 : -3) * minutes);
    this.change(c, 'play', -4 * minutes);
    this.change(c, 'calm', -2 * minutes);
    const nearby = Object.keys(this.state.marks).some(
      (id) => roomFor(id) === c.room && distance(c, coord(places[id].dest)) < 322
    );
    // Moitié de l’ancien bonus de 0,15 × 2,4 points par seconde active.
    if (nearby) this.change(c, 'calm', 0.18 * dt, 70);
  }

  progressTask(c, dt) {
    const task = c.task;
    const [pose, , gain] = actions[task.id];
    if (!task.auto) {
      const fraction = Math.min(dt, task.left) / task.duration;
      const capped = !['groom', 'wash', 'cuddle', 'humanCheek'].includes(task.id);
      for (const key in gain)
        this.change(c, key, gain[key] * fraction, key === 'calm' && capped ? 70 : 100);
    }
    c.pose = task.id === 'sofa' && task.duration - task.left < 1.65 ? 'knead' : pose;
    task.left -= dt;
    if (task.id === 'humanPaw' || task.id === 'humanCheek') progressGesture(this, c, dt);
    if (task.left <= 1e-8) this.finish(c);
  }

  idle(c, dt) {
    c.idle += dt;
    if (c.idle < 0) return;
    c.pose = 'idle';
    c.look = null;
    const rescue = c.stats[this.lowest(c)] < 15;
    if (rescue || (c.idle > (c === this.cat ? 18 : 5.5) && !(c === this.cat && this.scent)))
      this.decide(c);
  }
}
