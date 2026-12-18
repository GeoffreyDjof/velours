'use strict';

const W = 1672,
  H = 941;
const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const needs = {
  food: ['need.food', 'fish', '#e88a47'],
  water: ['need.water', 'drop', '#58a5d1'],
  energy: ['need.energy', 'bolt', '#edb528'],
  play: ['need.play', 'ball', '#df7882'],
  calm: ['need.calm', 'leaf', '#65ad89'],
};

// Chaque lieu distingue le point de contact des pattes, le repère à l’écran et la zone cliquable.
const scenes = {
  salon: {
    perch: {
      label: 'place.perch',
      icon: 'up',
      dest: [308, 551],
      jumps: [
        [243, 285],
        [158, 141],
      ],
      pin: [242, 183],
      hit: [53, 85, 265, 233],
      dir: 1,
    },
    scratch: {
      label: 'place.scratch',
      icon: 'claw',
      dest: [208, 388],
      base: [299, 536],
      pin: [104, 343],
      hit: [78, 310, 165, 104],
      dir: -1,
    },
    den: {
      label: 'place.den',
      icon: 'house',
      dest: [171, 521],
      base: [246, 560],
      hit: [32, 414, 205, 141],
      dir: 1,
    },
    meal: {
      label: 'place.meal',
      icon: 'fish',
      dest: [162, 609],
      pin: [97, 559],
      hit: [30, 552, 157, 98],
      dir: -1,
    },
    sofa: {
      label: 'place.sofa',
      icon: 'sleep',
      dest: [568, 357],
      second: [821, 360],
      cuddle: [
        [640, 356],
        [725, 360],
      ],
      base: [563, 535],
      pin: [500, 300],
      hit: [414, 243, 565, 226],
      dir: 1,
    },
    mouse: {
      label: 'place.mouse',
      icon: 'paw',
      dest: [1090, 672],
      pin: [1090, 611],
      hit: [1030, 624, 125, 94],
    },
    human: {
      label: 'place.human',
      icon: 'sock',
      dest: [1144, 800],
      pin: [1365, 780],
      hit: [1326, 750, 346, 191],
      dir: 1,
    },
    water: {
      label: 'place.water',
      icon: 'drop',
      dest: [1379, 670],
      pin: [1452, 628],
      hit: [1392, 615, 122, 98],
      dir: 1,
    },
    box: {
      label: 'place.box',
      icon: 'box',
      dest: [1471, 540],
      base: [1331, 616],
      pin: [1516, 451],
      hit: [1369, 448, 227, 153],
      dir: -1,
    },
    out: {
      label: 'place.out',
      icon: 'out',
      dest: [1183, 444],
      pin: [1192, 365],
      hit: [1005, 103, 377, 348],
      to: 'terrasse',
    },
    sun: { label: 'place.sun', icon: 'sun', dest: [1135, 507], hit: [941, 455, 367, 90], dir: -1 },
    rub: { label: 'place.rub', icon: 'heart', dest: [305, 524], hit: [242, 329, 165, 165], dir: -1 },
  },
  terrasse: {
    bench: {
      label: 'place.bench',
      icon: 'sleep',
      dest: [313, 390],
      cuddle: [
        [280, 397],
        [365, 385],
      ],
      base: [328, 555],
      pin: [272, 321],
      hit: [153, 273, 289, 230],
      dir: 1,
    },
    tree: {
      label: 'place.tree',
      icon: 'claw',
      dest: [200, 550],
      pin: [95, 346],
      hit: [0, 163, 150, 364],
      dir: -1,
    },
    grass: {
      label: 'place.grass',
      icon: 'leaf',
      dest: [852, 462],
      pin: [838, 307],
      hit: [698, 273, 276, 169],
      dir: -1,
    },
    bird: {
      label: 'place.bird',
      icon: 'bird',
      dest: [1334, 302],
      base: [1330, 530],
      pin: [1376, 247],
      hit: [1200, 211, 256, 256],
      dir: -1,
    },
    butterfly: {
      label: 'place.butterfly',
      icon: 'paw',
      dest: [1020, 600],
      pin: [1020, 495],
      hit: [950, 504, 140, 146],
    },
    fountain: {
      label: 'place.fountain',
      icon: 'drop',
      dest: [1500, 564],
      pin: [1560, 309],
      hit: [1470, 275, 202, 265],
      dir: 1,
    },
    flowers: {
      label: 'place.flowers',
      icon: 'nose',
      dest: [698, 480],
      hit: [531, 258, 166, 200],
      dir: -1,
    },
    in: {
      label: 'place.in',
      icon: 'in',
      dest: [837, 806],
      pin: [842, 730],
      hit: [697, 702, 276, 114],
      to: 'salon',
    },
  },
};
const places = {
  ...scenes.salon, ...scenes.terrasse,
  shadow: { dest: [449, 592], dir: -1 },
  pluck: { salon: [940, 545], terrasse: [598, 590], dir: 1 },
  drops: { dest: [1160, 488], dir: 1 },
  cheek: { dest: [1335, 588], dir: 1 },
  lookout: { dest: [1150, 488], dir: 1 },
  pair: { dest: [1140, 488], dir: 1 },
};
const roomFor = (id) => (id in scenes.terrasse ? 'terrasse' : 'salon');
const actions = {
  shadow: ['watch', 1.4, {}, null, 'action.shadow'],
  hide: ['watch', 1.8, {}, null, 'action.hide'],
  pluck: ['play', 1.5, {}, 'rustle', 'action.pluck'],
  drops: ['watch', 2, {}, null, 'action.drops'],
  cheek: ['rub', 3, {}, 'purr', 'action.cheek'],
  stay: ['watch', 1.8, {}, null, 'action.stay'],
  late: ['watch', 3, {}, null, 'action.late'],
  lookout: ['watch', 3, {}, null, 'action.lookout'],
  pair: ['watch', 2.5, {}, null, 'action.pair'],
  meal: ['eat', 3.3, { food: 30, water: -4 }, 'eat', 'action.meal'],
  water: ['eat', 2.8, { water: 30 }, 'drink', 'action.water'],
  perch: ['watch', 5, { play: 10, calm: 10 }, 'chirp', 'action.perch'],
  den: ['sleep', 6, { energy: 30, calm: 10 }, 'purr', 'action.den'],
  box: ['idle', 4.5, { calm: 10, play: 10 }, 'rustle', 'action.box'],
  scratch: ['scratch', 3, { calm: 10, play: 10 }, 'scratch', 'action.scratch'],
  rub: ['rub', 3, { calm: 10 }, 'purr', 'action.rub'],
  sun: ['roll', 4.2, { calm: 10, energy: 10 }, 'purr', 'action.sun'],
  sofa: ['sleep', 8, { energy: 30, calm: 10 }, 'purr', 'action.sofa'],
  nap: ['sleep', 6, { energy: 30, calm: 9 }, 'purr', 'action.nap'],
  groom: ['groom', 3.8, { calm: 30 }, 'purr', 'action.groom'],
  tree: ['rub', 3, { calm: 10, play: 9 }, 'purr', 'action.tree'],
  grass: ['sniff', 2.8, { calm: 10, play: 9 }, 'rustle', 'action.grass'],
  bench: ['sleep', 8, { energy: 30, calm: 10 }, 'purr', 'action.bench'],
  bird: ['chatter', 5, { play: 10, calm: 10 }, 'chirp', 'action.bird'],
  flowers: ['sniff', 2.5, { calm: 10, play: 6 }, 'rustle', 'action.flowers'],
  fountain: ['play', 3, { play: 30, calm: 10 }, 'drink', 'action.fountain'],
  mouse: ['play', 2, { play: 30, energy: -9 }, 'rustle', 'action.mouse'],
  butterfly: ['play', 2, { play: 30, energy: -8 }, 'rustle', 'action.butterfly'],
  miss: ['stalk', 1.3, { play: 7, energy: -3 }, 'fail', 'action.miss'],
  track: ['sniff', 1.5, { play: 8, calm: 4 }, 'scent', 'action.track'],
  greet: ['rub', 2.5, { calm: 10, play: 9 }, 'purr', 'action.greet'],
  wash: ['wash', 4.4, { calm: 30, energy: 6 }, 'purr', 'action.wash'],
  chase: ['play', 2, { play: 30, energy: -8 }, 'success', 'action.chase'],
  rest: ['sleep', 6, { calm: 10 }, 'purr', 'action.rest'],
  cuddle: ['sleep', 7, { energy: 30, calm: 10 }, 'purr', 'action.cuddle'],
  humanCheek: ['rub', 7, { energy: 30, calm: 10 }, 'purr', 'action.humanCheek'],
  humanPaw: ['play', 3.8, {}, null, 'action.humanPaw'],
  paperBall: ['play', 1.35, { play: 10 }, 'rustle', 'action.paperBall'],
  call: ['meow', 1.3, {}, 'meow', 'action.call'],
};

const wishes = {
  meal: 'wish.meal',
  water: 'wish.water',
  nap: 'wish.nap',
  mouse: 'wish.mouse',
  scratch: 'wish.scratch',
  box: 'wish.box',
  perch: 'wish.perch',
  bird: 'wish.bird',
  track: 'wish.track',
  butterfly: 'wish.butterfly',
  tree: 'wish.tree',
  sofa: 'wish.sofa',
  bench: 'wish.bench',
  grass: 'wish.grass',
  groom: 'wish.groom',
};
const mouseSpots = [360, 610, 1090, 1230];
const wishRooms = [
  ['box', 'scratch', 'sofa', 'perch', 'track'],
  ['grass', 'tree', 'bench', 'butterfly', 'bird'],
];
const memories = {
  gorgee: ['drop', 'memory.gorgee.title', 'memory.gorgee.clue', 'memory.gorgee.story'],
  relais: ['ball', 'memory.relais.title', 'memory.relais.clue', 'memory.relais.story'],
  politesse: ['moon', 'memory.politesse.title', 'memory.politesse.clue', 'memory.politesse.story'],
  mouse: ['paw', 'memory.mouse.title', 'memory.mouse.clue', 'memory.mouse.story'],
  box: ['box', 'memory.box.title', 'memory.box.clue', 'memory.box.story'],
  sign: ['claw', 'memory.sign.title', 'memory.sign.clue', 'memory.sign.story'],
  high: ['up', 'memory.high.title', 'memory.high.clue', 'memory.high.story'],
  bird: ['bird', 'memory.bird.title', 'memory.bird.clue', 'memory.bird.story'],
  butterfly: ['leaf', 'memory.butterfly.title', 'memory.butterfly.clue', 'memory.butterfly.story'],
  feather: ['feather', 'memory.feather.title', 'memory.feather.clue', 'memory.feather.story'],
  trail: ['nose', 'memory.trail.title', 'memory.trail.clue', 'memory.trail.story'],
  night: ['moon', 'memory.night.title', 'memory.night.clue', 'memory.night.story'],
  wash: ['heart', 'memory.wash.title', 'memory.wash.clue', 'memory.wash.story'],
  cuddle: ['sleep', 'memory.cuddle.title', 'memory.cuddle.clue', 'memory.cuddle.story'],
  chase: ['ball', 'memory.chase.title', 'memory.chase.clue', 'memory.chase.story'],
  human: ['sock', 'memory.human.title', 'memory.human.clue', 'memory.human.cheek', 'memory.human.paw'],
  race: ['flag', 'memory.race.title', 'memory.race.clue', 'memory.race.story', 'memory.race.shortcut'],
  court: ['dogNose', 'dog.name', 'memory.court.clue', 'memory.court.story', 'memory.court.flat'],
  wishes: ['star', 'memory.wishes.title', 'memory.wishes.clue', 'memory.wishes.story'],
};
const tracks = {
  salon: [
    [492, 634, 'trail.salon.0'],
    [914, 548, 'trail.salon.1'],
    [1246, 716, 'trail.salon.2'],
  ],
  terrasse: [
    [1194, 657, 'trail.terrasse.0'],
    [716, 548, 'trail.terrasse.1'],
    [404, 683, 'trail.terrasse.2'],
  ],
};
const daytime = (hour) => hour >= morning / 60 && hour < nightfall / 60;
const foodAndWater = { food: 'meal', water: 'water', energy: 'nap', play: 'mouse', calm: 'groom' };
const coord = ([x, y]) => ({ x, y });

function floorPoint(room, x, y) {
  x = clamp(x, 90, W - 90);
  const edge =
    room === 'salon'
      ? [
          [215, 583],
          [422, 521],
          [980, 496],
          [1323, 458],
          [1372, 548],
          [1700, 637],
        ]
      : [
          [213, 548],
          [472, 527],
          [1187, 461],
          [1411, 505],
          [1700, 563],
        ];
  return { x, y: clamp(y, edge.find(([right]) => x <= right)[1], x < 498 || x > 1300 ? 752 : 801) };
}

function newCat(skin) {
  const miso = skin === 'miso';
  return {
    skin,
    name: t('cat.' + skin),
    room: 'salon',
    x: miso ? 815 : 807,
    y: miso ? 685 : 363,
    dir: miso ? 1 : -1,
    stand: miso ? null : 'sofa',
    pose: miso ? 'idle' : 'sleep',
    idle: miso ? 0 : -7,
    phase: 0,
    steps: [],
    task: null,
    done: [],
    lastDreams: [],
    progress: { salon: 0, terrasse: 0 },
    stats: miso
      ? { food: 65, water: 42, energy: 86, play: 41, calm: 78 }
      : { food: 81, water: 65, energy: 55, play: 72, calm: 57 },
  };
}

function lifeDefaults() {
  const plume = newCat('plume');
  plume.task = { id: 'sofa', duration: 16, left: 16, auto: true };
  return {
    ...weekFields(),
    cats: [newCat('miso'), plume],
    active: 0,
    marks: {},
    album: {},
    mouse: places.mouse.dest[0],
    mouseBag: [],
    mousePending: false,
    misses: {},
    j1: null,
    feather: null,
    race: { count: 0, shortcut: false },
    court: { favorite: null, visits: 0 },
    human: { firstGesture: null, visits: 0, ball: null, hat: null },
    muted: false,
  };
}

function newLife(rng = Math.random) {
  const state = lifeDefaults();
  drawMouse(state, rng, null);
  dailyWishes(state, rng);
  return state;
}
