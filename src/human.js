'use strict';

function humanDays(state) {
  return state.surprises.flatMap((id, i) => id === 'human' ? [i + 1] : []);
}

const humanEnd = 110;
const humanFade = 1.2;
const tickleTime = 0.8;
const prank = { breath: 0.65, sneeze: 1.05, hat: 2.15, toss: 2.85 };

function humanPresent(game) {
  const { minutes, weekDay } = game.state;
  // Au dernier pas de la nuit, l'horloge peut précéder nextDay() d'un tour.
  const day = ((dayStart(minutes) - morning) / 1440) % 7 + 1;
  return day === weekDay && !game.ended && humanDays(game.state).includes(day) &&
    secondsToday(minutes) < humanEnd - 1e-8;
}

function pretending(game) {
  return game.weekDay === Math.max(...humanDays(game.state));
}

function tickleDuration(game) {
  return pretending(game) && !game.applied('human') ? tickleTime : 0;
}

function canGesture(game, id = 'humanPaw') {
  // Le lieu reste accessible tant que le geste le plus court est possible.
  if (!humanPresent(game)) return false;
  const duration = actions[id === 'human' ? 'humanPaw' : id][1] + tickleDuration(game);
  return secondsToday(game.state.minutes) + duration <= humanEnd + 1e-8;
}

const toeHit = [1220, 750, 94, 94];
const paperHit = ({ x, y }) => [x - 42, y - 42, 84, 84];

function humanStory(game) {
  return t(memories.human[game.state.human.firstGesture === 'paw' ? 4 : 3]);
}

function atHuman(c) {
  return c.room === 'salon' && !c.steps.length && distance(c, coord(places.human.dest)) < 1;
}

function resetHuman(game, resume = false) {
  const { human, album, week, weekDay, cats } = game.state;
  const page = album.human;
  const here = resume && humanPresent(game);
  // Les premières sauvegardes v2 n'avaient pas encore de marqueur par matin.
  if (here && (human.ball || (page?.week === week && page.day === weekDay) ||
      cats.some((c) => c.task?.id === 'humanCheek' || c.task?.id === 'humanPaw')))
    game.state.applied[eventKey(game.state, 'human')] = true;
  game.toeReady = here && !!game.applied('human');
  game.humanTouched = game.toeReady || (here && cats.some(atHuman));
  const earlier = humanDays(game.state).filter((day) => day < weekDay).length;
  game.humanSeen = here && (game.toeReady || human.visits > earlier);
  game.paperFlight = game.fallenHat = null;
  if (!resume && weekDay === 1) human.visits = 0;
}

function updateHuman(game, dt = 0) {
  const { human } = game.state;
  if (!daytime(game.hour)) {
    human.ball = null;
    game.paperFlight = null;
  }
  if (game.paperFlight?.until <= game.time) {
    game.paperFlight = null;
    if (!atHuman(game.cat)) game.emit('frameHuman', human.ball.x);
  }
  if (game.fallenHat?.until <= game.time) game.fallenHat = null;
  if (game.cat.room !== 'salon' || !humanPresent(game)) return;
  if (!game.humanSeen) {
    game.humanSeen = true;
    human.visits = Math.min(humanDays(game.state).length, human.visits + 1);
  }
  const fade = secondsToday(game.state.minutes) - (humanEnd - humanFade);
  if (fade >= -1e-8 && fade - dt < -1e-8) game.emit('sound', 'footsteps');
}

function humanChoices(game) {
  const choose = (id, icon, verb) => ({
    id, icon, verb, run() { game.go(game.cat, 'human', false, id); },
  });
  return [choose('humanCheek', 'heart', t('human.cheek')), choose('humanPaw', 'sock', t('human.paw'))]
    .filter(({ id }) => canGesture(game, id));
}

function visitHuman(game, c, id) {
  game.humanTouched = true;
  game.scent = false;
  const other = game.other;
  // Libérer le pied du pouf quand on change de chat.
  if (atHuman(other) || /^human/.test(other.steps.at(-1)?.id)) {
    game.clear(other);
    game.descend(other);
    other.steps.push({ x: 1010, y: 762, mode: 'walk' });
  }
  if (atHuman(c)) {
    c.dir = 1;
    game.begin(c, id);
  } else {
    game.descend(c);
    game.approach(c, 'human', places.human.dest, { id, dir: 1 });
  }
}

function startGesture(game, c) {
  const { human } = game.state;
  const tickle = tickleDuration(game);
  if (tickle) {
    c.task.duration += tickle;
    c.task.left += tickle;
    c.pose = 'surprise';
  }
  game.markSurprise('human', c);
  game.toeReady = game.humanTouched = true;
  human.firstGesture ??= c.task.id === 'humanCheek' ? 'cheek' : 'paw';
  if (c === game.cat) game.emit('frameHuman');
  game.remember('human', c);
  game.emit('save');
}

function dropHat(game, c) {
  if (game.state.human.hat !== c.skin) return;
  game.state.human.hat = null;
  game.fallenHat = { x: c.x, y: c.y, room: c.room, dir: c.dir, until: game.time + 0.75 };
}

function approachPaper(game, c) {
  const ball = game.state.human.ball;
  const dir = ball.x > 850 ? -1 : 1;
  game.descend(c);
  c.steps.push({ ...floorPoint('salon', ball.x - dir * 71, ball.y + 16), mode: 'walk', id: 'paperBall', dir });
}

function throwPaper(game, from, to, duration, toss = false) {
  game.state.human.ball = to;
  game.paperFlight = { from, duration, toss, until: game.time + duration };
}

// Deux zones entre les cachettes à 610 et 1090. Le premier lancer tombe dans celle de droite.
const paperZones = [[755, 566, 36, 110], [914, 644, 36, 48]];

function rollPaper(game, c) {
  const from = game.state.human.ball;
  // Une autre patte a pu la déplacer pendant le trajet.
  if (!from || game.paperFlight || distance(c, from) > 105) return false;
  const [left, top, width, height] = paperZones[from.x > 850 ? 0 : 1];
  const x = left + Math.floor(game.rng() * width);
  const y = top + Math.floor(game.rng() * height);
  throwPaper(game, from, { x, y }, 0.8);
  return true;
}

function gestureAge(task) {
  return actions[task.id][1] - task.left;
}

function progressGesture(game, c, dt) {
  const age = gestureAge(c.task);
  if (age < -1e-8) {
    c.pose = 'surprise';
    return;
  }
  if (c.task.id === 'humanCheek') {
    c.pose = age < 1.4 ? 'rub' : 'sleep';
    return;
  }
  c.pose = age < 0.8 ? 'play' : age < prank.hat ? 'watch' : 'idle';
  const crossed = (at) => age >= at - 1e-8 && age - dt < at - 1e-8;
  const here = c.room === game.cat.room;
  if (here && crossed(prank.breath)) game.emit('sound', 'sneeze');
  if (here && crossed(prank.sneeze)) game.emit('notice', 'human.sneeze');
  if (crossed(prank.hat)) game.state.human.hat = c.skin;
  if (crossed(prank.toss) && daytime(game.hour)) {
    if (here) game.emit('sound', 'rustle');
    throwPaper(game, { x: 1380, y: 745 }, { x: 946, y: 652 }, 0.85, true);
  }
}

// Premier plan du salon, en coordonnées locales du pouf. Les mains sont
// dessinées après les chats pour pouvoir aussi se poser sur leur pelage.
const humanArt = (() => {
  const ink = '#673c2a', skin = '#ffcb99', shade = '#df8769', cream = '#fff3ce';
  const blue = '#327e76', gold = '#ffcf73', print = '#80574a';
  const blend = (a, b, f) => a + (b - a) * f;
  const unit = (f) => clamp(f, 0, 1);

  function draw(d, fill, width = 3, stroke = ink) {
    const path = new Path2D(d);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(path);
    }
    if (width) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke(path);
    }
  }

  function pouf() {
    ellipse(158, 177, 152, 28, '#50241548');
    draw('M28 117Q23 158 39 186Q146 217 275 176L278 110Z', '#ae5240');
    draw('M44 145Q42 178 59 191L84 195Q70 185 72 149M153 150Q162 171 150 196L187 191L186 144', '#ca6950', 0);
    draw('M31 161Q135 201 275 156', null, 5, '#71362a');
    draw('M31 159Q135 199 275 154', null, 3, gold);
    for (let i = 0; i < 7; i++) {
      const x = 43 + 22 * i;
      const y = 172 + 16 * Math.sin(i / 4);
      ctx.save();
      ctx.translate(x, y);
      draw('M-3 0l4-5 4 5-4 5Z', gold, 0);
      ctx.restore();
    }
    ellipse(150, 117, 127, 40, '#ec9264', ink, 3.5);
    ellipse(151, 114, 117, 33, '#dc7350', '#ffe1a0', 2);
    ellipse(151, 112, 107, 22, '#9d4b37');
  }

  function bareFoot() {
    draw('M99 39Q84 36 90 23Q92 20 97 20Q93 10 106 11Q108 1 119 5Q124-4 137 3C146-7 164 0 165 13C167 35 181 53 212 66C227 96 184 118 151 94C125 76 103 59 99 39Z', skin);
    draw('M106 36Q130 59 154 66Q178 70 189 89L202 91Q184 115 148 89Q112 59 106 36', shade, 0);
    draw('M97 20L101 26M106 11L110 19M119 5L122 15M137 3L141 17M99 39L104 38', null, 2.5);
    draw('M145 7Q152 3 157 12M125 9L128 8M111 12L113 11', null, 4, '#ffe6bc');
    draw('M115 32Q119 37 128 38M123 45L129 47', null, 2, '#c26c52');
    ellipse(152, 19, 8, 5, '#f6a17f');
  }

  function sock(curl, wiggle) {
    const shape = 'M42 36C74 25 94 50 131 57L190 63L185 130Q161 143 129 127C98 110 64 104 39 88Q15 70 42 36Z';
    draw(shape, '#67bcaa', 0);
    ctx.save();
    ctx.clip(new Path2D(shape));
    draw('M16 21L72 25Q49 59 71 107L20 97ZM158 89Q135 84 119 130L193 148Z', cream, 0);
    draw('M92 36Q64 72 89 116M119 47Q90 80 114 121M147 55Q118 80 140 118', null, 12, '#fff3c9');
    draw('M39 64C77 89 126 86 154 108L180 118L190 145L68 120Z', '#5a362a36', 0);
    draw('M61 41Q83 40 95 53M104 54L109 55', null, 4, '#ffffeb9c');
    ctx.restore();
    draw(shape, null, 3.5);
    draw('M166 52Q148 89 162 136L193 138L206 55Z', blue);
    draw('M170 68Q163 94 169 120M180 69Q174 99 180 120', null, 2.5, '#a0dfc7');
    ellipse(44, 49, 17, 15, '#8e5443', ink, 2.5);
    ctx.save();
    ctx.translate(48, 51);
    ctx.rotate(0.84 * curl + 0.32 * wiggle);
    ctx.scale(1 - 0.45 * curl, 1);
    draw('M2-10C-7-15-17-21-32-17C-49-12-47 8-34 12Q-14 17 2 9', skin);
    draw('M-42-3Q-40-17-23-14Q-19-9-24-3Q-29 1-42-3', '#ffe6c3', 1.6, '#cb745d');
    draw('M-42 3Q-21 12-3 5L0 8Q-29 19-42 3', shade, 0);
    draw('M-12-9L-14-4', null, 2, '#c67553');
    ctx.restore();
    draw('M48 33L44 39L52 38L58 46M48 63L53 58L58 61L60 55', null, 3.5, cream);
    if (Math.abs(wiggle) > 0.25 || curl > 0.5) {
      draw('M-2 23L-12 14M12 17L9 6M-10 38L-22 35', null, 4, '#fff8d9');
    }
  }

  function grippingHand(x, y, dir) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    draw('M5 33C-17 30-28 15-26-6Q-34-22-21-24Q-24-38-11-36Q-5-45 3-37L2-15Q13-33 23-26C33-15 12-10 13 3Q13 17 5 33Z', skin);
    draw('M-24-6Q-14 2 2-1Q-6 7 3 29Q-22 23-24-6', shade, 0);
    draw('M-21-24L-10-25M-11-36L-7-33M-26-8Q-22-13-13-12M-6 9Q-9-5 1-14', null, 2.4);
    draw('M12-19Q19-29 23-23Q24-19 18-16Z', '#ffedca', 1.3, '#ce805c');
    ctx.restore();
  }

  function petHand(x, y, angle, wiggle = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const index = -49 + wiggle, middle = -52 - wiggle;
    draw('M-38 4Q-39 14-24 15Q-22 24-7 22L20 19Q48 17 45-20Q39-32 19-30C4-30-14-43-24-33Q-28-28-15-23L-37-23' +
      `Q${index - 1}-23 ${index}-15Q${index}-10-42-9Q${middle} 2-38 4Z`, skin);
    draw('M-36 6Q-2 16 21 5Q38 3 44-17C44 22 17 17-3 20Q-19 23-22 14Q-35 12-36 6', shade, 0);
    draw('M-42-9L-15-9M-38 4L-13 3M-24 15L-6 13M-15-23L-3-19', null, 2.3);
    draw(`M${index + 9}-17H-26M4-21L13-20`, null, 4, '#ffe9bb');
    ctx.restore();
  }

  function columns(x, y, w, rows) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#95745b';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < rows; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 7);
      ctx.lineTo(w - [0, 4, 1, 10][i % 4], i * 7);
      ctx.stroke();
    }
    ctx.restore();
  }

  function newspaper() {
    draw('M-107-79L-12-57L105-80L99 72L0 87L-97 74Z', '#ceb396');
    draw('M-112-87Q-57-92 0-68Q42-90 111-84L94 63Q44 60 0 80Q-50 60-96 67Z', '#ffefc6', 3.5);
    draw('M0-67Q49-89 109-82L93 62Q37 60 0 78Z', '#f1dab2', 0);
    draw('M-17-73L0-67L12-72L1 78L-11 71Z', '#b08b603d', 0);
    draw('M0-67V79M-93 73Q-41 69-2 85Q52 64 93 69', null, 2, '#967054');
    ctx.save();
    ctx.transform(1, 0.13, 0.09, 1, -98, -71);
    draw('M0 0H82M0 15H82', null, 2.4, '#b86543');
    draw('M2 7H28M56 7H81', null, 5, print);
    for (const [x, y] of [[34, 6], [39, 3], [45, 3], [50, 6]]) ellipse(x, y, 2, 2.3, blue);
    ellipse(42, 10, 6, 4, blue);
    draw('M3 23H80V70H3Z', '#9fc8b2', 2, print);
    draw('M19 48L20 30L33 38Q43 34 51 39L64 30L63 48Q71 66 42 66Q13 66 19 48Z', '#f6bc73', 2.3, print);
    draw('M26 50Q31 44 35 50M48 50Q53 44 58 50M37 54Q42 61 47 54', null, 2.7, print);
    columns(5, 80, 34, 6);
    columns(47, 80, 31, 5);
    ctx.restore();
    ctx.save();
    ctx.transform(1, -0.13, -0.07, 1, 13, -55);
    draw('M0 0H79M0 11H51', null, 6, print);
    columns(0, 23, 36, 7);
    columns(46, 23, 34, 7);
    columns(0, 80, 34, 6);
    draw('M42 80H79V116H42Z', '#cc8463', 2, print);
    draw('M46 98Q55 85 67 96L74 91V105L67 100Q55 111 46 98Z', cream, 1.4, print);
    ellipse(52, 98, 1.6, 1.6, ink);
    ctx.restore();
  }

  function hat() {
    draw('M-34-4L-3-35L33-4L21 1H-25Z', cream, 2.2);
    draw('M-3-34L1-5L29-6Z', '#ddb98a', 1.4, print);
    draw('M-26-8L-11-23M-20-8L-11-17M-14-8L-10-12M6-20L15-11', null, 1.6, '#a48262');
    draw('M-36-10Q-4-7 36-11L30 1L-30 2Z', '#fff1cc', 2);
    draw('M-30-5L-9-4M7-5L29-6', null, 1.7, blue);
    draw('M-5-7L0-10L5-7L1-1L-4-3Z', '#cd6842', 0);
  }

  function onHead() {
    ctx.translate(0, -17);
    ctx.rotate(-0.1);
    hat();
  }

  function flyingPaper(age, c, x, y, tilt) {
    const f = unit((age - prank.sneeze) / (prank.hat - prank.sneeze));
    const fold = unit((f - 0.49) / 0.2);
    ctx.save();
    // Glisser sous la gamelle avant de prendre de la hauteur au-dessus du tapis.
    const lift = unit((f - 0.34) / 0.66);
    const glide = unit(f / 0.34);
    const px = blend(x - 48, 1324, glide) + (c.x + 7 * catSize(c) - 1324) * lift ** 1.5;
    const py = blend(y, c.y - 79 * catSize(c), lift) - 149 * sin(Math.PI * lift);
    ctx.translate(px, py);
    ctx.rotate(blend(tilt, -0.1, f) - 0.18 * sin(f * tau));
    if (lift > 0.08 && lift < 0.45) {
      draw('M-28 55L-23 75M-13 53L-10 65M35 55L38 71', null, 4, '#ffefbc');
    }
    if (fold < 1) {
      ctx.save();
      ctx.scale(1 - 0.18 * glide, (1 - 0.22 * glide) * (1 - fold));
      draw('M-49-66Q-5-51 49-64L46 58Q2 72-49 57Z', cream);
      draw('M-38-44H36M-38-33H12', null, 6, print);
      columns(-38, -18, 33, 10);
      columns(4, -18, 32, 6);
      draw('M5 26H36V48H5Z', blue, 2, print);
      draw('M9 37Q16 28 24 35L31 31V43L24 39Q16 46 9 37Z', cream, 1, print);
      ctx.restore();
    }
    if (fold > 0) {
      ctx.scale(catSize(c), catSize(c) * fold);
      hat();
    }
    ctx.restore();
  }

  function ball(x, y, angle, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    draw('M-22-5L-15-17L-4-18L5-22L19-13L18-6L23 4L13 18L-4 22L-19 13Z', '#fff6db', 3);
    draw('M-20-5L-10 5L-1 0L6 10L20 3L12 16L-4 20L-18 12Z', '#e1be89', 0);
    draw('M-16-13L-6-6L0-8L5-19M-9 17L-10 5L-3 1M7 11L4 2L15-6', null, 2, '#996846');
    draw('M-14-6L-11-2M3-6L11-11M6-3L14-8', null, 2.2, blue);
    ctx.restore();
  }

  function paper(game) {
    const to = game.state.human.ball;
    if (!to || !daytime(game.hour)) return;
    const flight = game.paperFlight;
    const f = flight ? unit(1 - (flight.until - game.time) / flight.duration) : 1;
    const from = flight?.from ?? to;
    const roll = 1 - (1 - f) ** 2;
    const x = blend(from.x, to.x, roll);
    const y = blend(from.y, to.y, roll);
    const jump = flight?.toss ? 142 * sin(Math.PI * f) : 12 * Math.abs(sin(tau * f)) * (1 - f);
    ellipse(x, y + 20, 25, 7, '#47271f54');
    ball(x, y - jump, (from.x - to.x) * (1 - roll) / 21);
    if (!flight) particle(x + 24, y - 24, 5 + 3 * sin(game.time * 4), '#ffffdb');
  }

  function crumple(age) {
    const f = unit((age - 2.18) / 0.56);
    const toss = unit((age - 2.74) / 0.11);
    const x = 1440 - 60 * toss;
    const y = 818 - 73 * toss;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.4 + 0.15 * sin(age * 56));
    ctx.scale(1 - 0.85 * f, 1 - 0.72 * f);
    draw('M-49-36L-21-46L6-33L45-44L49-8L37 4L53 31L3 28L-38 43L-33 10Z', cream);
    columns(-21, -22, 43, 6);
    ctx.restore();
    ball(x, y, f, f);
    grippingHand(x - 19, y + 16, 1);
  }

  function motion(game) {
    const actor = game.state.cats.find((c) => c.task?.id === 'humanCheek' || c.task?.id === 'humanPaw');
    const age = actor ? gestureAge(actor.task) : 0;
    const paw = actor?.task.id === 'humanPaw' ? age : -1;
    const cheek = actor?.task.id === 'humanCheek' ? age : -1;
    const laugh = pretending(game) ? Math.max(0.16, 1 - (game.time % 2.7) / 0.85) : 0;
    const shake = paw > 0.4 && paw < prank.sneeze ? (paw - 0.4) * 2 : laugh;
    const breath = pretending(game) ? 0 : 7 * sin(game.time * 1.55);
    const x = 1541 + 6 * shake * sin(game.time * 39);
    const y = 834 + breath - 13 * shake * Math.abs(sin(game.time * 16));
    const tilt = 0.035 + 0.075 * shake * cos(game.time * 34);
    return { actor, age, paw, cheek, shake, x, y, tilt };
  }

  function sneezePuff(paw) {
    const f = (paw - prank.sneeze) / 0.65;
    if (f < 0 || f >= 1) return;
    ctx.save();
    ctx.translate(1590 + 34 * f, 755 - 94 * f);
    ctx.globalAlpha *= unit((1 - f) * 2);
    ctx.scale(0.5 + f, 0.5 + f);
    draw('M-13 18Q-9 12-10 7C-34 7-30-18-15-16C-12-34 16-32 16-15C35-16 32 9 13 8Q0 9-13 18Z',
      '#fffbe6', 2, '#ad7951');
    draw('M-34-18L-40-23M26-24L31-33M35-6L44-9', null, 4, cream);
    ctx.restore();
  }

  function behind(game, pose) {
    const { paw, x, y, tilt, shake } = pose;
    const curl = unit((paw - 0.2) / 0.22) * unit((1.45 - paw) / 0.46);
    const cycle = game.time % 3;
    const wiggle = game.toeReady && cycle < 0.8 ? sin(cycle * 17) * sin(cycle * Math.PI / 0.8) : 0;
    ctx.save();
    ctx.translate(1248, 728);
    pouf();
    ctx.translate(0, 22);
    bareFoot();
    sock(curl, wiggle);
    ctx.restore();
    sneezePuff(paw);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    newspaper();
    if (shake > 0.2) {
      draw('M-122-76Q-134-63-126-46M-136-81L-143-69M119-69Q130-60 125-38', null, 4, '#fff5cb');
      draw('M-122-76Q-134-63-126-46M-136-81L-143-69M119-69Q130-60 125-38', null, 1.5, ink);
    }
    ctx.restore();
  }

  function caress({ actor, age, cheek, x, y }) {
    const tickle = age < 0;
    const reach = tickle ? unit((age + tickleTime) * 8) * unit(-age * 8)
      : unit(cheek * 4) * unit(actor.task.left * 3);
    const sleep = unit((cheek - 1.18) / 0.36);
    const stroke = sin(age * (tickle ? 46 : 5)) * (1 - sleep);
    const dx = tickle ? 54 : blend(91, 4, sleep) + 10 * stroke;
    const dy = tickle ? -19 * catSize(actor) + 3 * stroke : blend(-52, -54, sleep) * catSize(actor) + 7 * stroke;
    const palmX = blend(x - 103, actor.x + dx, reach);
    const palmY = blend(y + 17, actor.y + dy, reach);
    petHand(palmX, palmY, blend(-1.35, -0.14, reach), tickle ? 7 * stroke * reach : 0);
    if (tickle) {
      ctx.save();
      ctx.translate(actor.x, actor.y);
      draw('M-51-122L-66-131M-42-141L-50-159M-23-148L-24-165', null, 5, gold);
      ctx.restore();
    }
  }

  function hands(pose) {
    const { actor, age, paw, cheek, x, y, tilt } = pose;
    const flight = paw >= prank.sneeze && paw < prank.hat;
    grippingHand(x + 101, y + 36, -1);
    if (age < 0 || cheek >= 0) caress(pose);
    else if (paw >= prank.hat && paw < prank.toss) crumple(paw);
    else grippingHand(x - 103, y + 25, 1);
    if (flight) flyingPaper(paw, actor, x, y, tilt);
  }

  function paint(game, front) {
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    if (!front) paper(game);
    if (humanPresent(game)) {
      ctx.globalAlpha = unit((humanEnd - secondsToday(game.state.minutes)) / humanFade);
      if (front) hands(motion(game));
      else behind(game, motion(game));
    }
    ctx.restore();
  }

  function fallen(game) {
    const h = game.fallenHat;
    if (!h || h.room !== game.cat.room) return;
    const f = unit(1 - (h.until - game.time) / 0.75);
    ctx.save();
    ctx.translate(h.x - h.dir * 80 * f, h.y - 118 + 136 * f * f);
    ctx.rotate(-h.dir * f * 2);
    ctx.scale(1.48, 1.48);
    ctx.globalAlpha = unit((1 - f) * 2);
    hat();
    ctx.restore();
  }

  return { paint, onHead, fallen };
})();
