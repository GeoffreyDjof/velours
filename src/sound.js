(() => {
  const tau = 2 * Math.PI;
  const { exp, sin, random } = Math;
  const between = (lo, hi) => lo + random() * (hi - lo);
  const noise = () => random() * 2 - 1;
  const samples = new Map();
  let ctx, mix, master, chimes, house, dreams, send, wet, air, suspendTimer;
  let chimeUntil = 0;
  let muted = false,
    paused = false,
    dreaming = false,
    outside = false,
    night = false;

  function sample(name, duration, waveform, rate = 24000, channels = 1) {
    if (!samples.has(name)) {
      const buf = ctx.createBuffer(channels, Math.ceil(duration * rate), rate);
      for (let ch = 0; ch < channels; ch++) {
        const data = buf.getChannelData(ch);
        for (let i = 0; i < data.length; i++) data[i] = waveform(i / rate, i / data.length);
      }
      samples.set(name, buf);
    }
    return samples.get(name);
  }

  function play(buf, time, volume, speed = 1, pan = 0, output = dreaming ? dreams : house, loop = false) {
    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.playbackRate.value = speed;
    source.loop = loop;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    source.connect(gain).connect(panner).connect(output);
    source.start(time);
    return gain.gain;
  }

  function note(key, time, volume, bright = false, output) {
    // Une corde tous les cinq demi-tons. L'accord légèrement doublé bat surtout en fin de note.
    const root = 5 * Math.round(key / 5);
    const fundamental = tau * 440 * 2 ** ((root - 69) / 12);
    const buf = sample(
      'key' + root,
      4.1,
      (t, u) => {
        const a = fundamental * t + 0.13 * (1 - exp(-45 * t));
        const string = sin(a) * 0.49 + sin(1.0023 * a) * 0.28 + sin(0.997 * a) * 0.11;
        const harmonics = 0.38 * sin(2.001 * a) + 0.19 * sin(3.005 * a + 0.2) + 0.084 * sin(4.012 * a);
        const hammer = 0.13 * sin(5.031 * a) + 0.08 * sin(6.07 * a) + 0.045 * sin(7.21 * a);
        const body = 0.14 * sin(tau * 149 * t) + 0.08 * noise();
        return (
          ((string + harmonics * exp(-1.61 * t) + hammer * exp(-21 * t)) * exp(-1.31 * t) +
            body * exp(-78 * t)) *
          (1 - exp(-305 * t)) *
          Math.min(1, 15 * (1 - u))
        );
      },
      18000
    );
    const speed = 2 ** ((key - root) / 12);
    const pan = Math.max(-0.55, Math.min(0.55, (key - 61) / 42));
    play(buf, time, volume, speed, pan, output);
    if (bright) play(buf, time + 0.009, volume * 0.33, speed * 2.003, -pan, output);
  }

  // Basse, deux notes d'accompagnement, chant par croches en 6/8.
  const score = [
    [43, 57, 59, 74, 0, 0, 73, 71, 0],
    [50, 57, 61, 69, 0, 0, 0, 66, 0],
    [40, 54, 59, 67, 0, 69, 0, 0, 71],
    [45, 52, 62, 69],
    [43, 54, 59, 0, 0, 71, 74, 0, 76],
    [42, 57, 62, 78, 0, 0, 76, 0, 74],
    [40, 55, 62, 71, 0, 69, 0, 67, 0],
    [45, 52, 61, 64],
    [47, 54, 62, 66, 0, 69, 71, 0, 0],
    [42, 57, 61, 0, 0, 69, 73, 0, 0],
    [43, 50, 59, 74, 0, 0, 0, 76, 0],
    [50, 57, 66, 0, 0, 0, 73, 0, 69],
    [40, 55, 62, 71, 0, 67, 0, 0, 66],
    [45, 52, 62, 64, 0, 0, 0, 69, 0],
    [43, 54, 59, 67, 0, 0, 66, 0, 64],
    [50, 57, 61, 62],
  ];

  const reprise = [
    [71, 0, 0, 74, 73, 71],
    [69, 0, 66, 0, 0, 64],
    [67, 0, 0, 66, 0, 64],
    [62, 0, 0, 64, 0, 69],
    [71, 0, 0, 69, 0, 67],
    [66, 0, 0, 69, 0, 74],
    [76, 0, 74, 0, 71],
    [73, 0, 0, 69],
    [74, 0, 0, 69, 71],
    [73, 0, 0, 69, 0, 66],
    [67, 0, 0, 71, 0, 74],
    [76, 0, 0, 78],
    [79, 0, 78, 76, 0, 74],
    [73, 0, 69, 0, 0, 71],
    [69, 0, 0, 67, 0, 64],
    [66, 0, 0, 62],
  ];

  let bar = 0,
    nextBar = 0.35,
    nextBird = 4,
    secondPass = false;
  function schedule() {
    if (paused || muted || dreaming) return;
    const now = ctx.currentTime;
    if (nextBar < now + 0.7) {
      const [bass, middle, high, ...melody] = score[bar];
      const beat = (night ? 0.49 : 0.412) * between(0.97, 1.03);
      const start = Math.max(now + 0.04, nextBar);
      const gain = (night ? 0.04 : 0.053) * between(0.83, 1.05);
      note(bass, start, gain);
      note(middle, start + beat * 1.04, gain * 0.57);
      note(high, start + beat * (bar % 2 ? 3 : 2), gain * 0.51);
      const line = secondPass ? reprise[bar] : melody;
      line.forEach((key, i) => {
        if (key)
          note(key, start + i * beat + between(0.005, 0.044), gain * (i % 3 ? 0.8 : 1.05), outside && !night);
      });
      nextBar = start + 6 * beat;
      bar = (bar + 1) % score.length;
      if (bar === 8) nextBar += beat * 3;
      if (bar === 0) {
        secondPass = !secondPass;
        nextBar += between(12, 21);
      }
    }
    if (nextBird < now) {
      const pan = between(-0.85, 0.85);
      if (night) {
        const cricket = sample('cricket', 0.045, (t, u) => sin(tau * 3490 * t) * sin(Math.PI * u) ** 2);
        for (let i = 0; i < 6; i++) play(cricket, now + i * 0.058, outside ? 0.008 : 0.002, 1, pan);
      } else {
        birdsong(now, outside ? 0.033 : 0.009, pan);
      }
      nextBird = now + (outside ? between(4, 10) : between(12, 23));
    }
  }

  function birdsong(time, volume, pan) {
    const speed = between(0.84, 1.11);
    const whistle = sample(
      'bird',
      0.18,
      (t, u) => sin(Math.PI * u) ** 2 * sin(tau * t * (1460 + 760 * u) + 8 * sin(36 * t))
    );
    play(whistle, time, volume, speed, pan);
    play(whistle, time + 0.19, volume * 0.8, speed * 1.16, pan);
    if (random() > 0.4) play(whistle, time + 0.4, volume * 0.64, speed * 0.95, pan);
  }

  function meow(now, skin) {
    let a = 0,
      rasp = 0;
    const voice = sample('meow', 0.7, (t, u) => {
      const open = exp(-21 * (u - 0.38) ** 2);
      rasp += (noise() - rasp) * 0.09;
      const pitch =
        364 +
        207 * exp(-31 * (u - 0.24) ** 2) +
        93 * open -
        95 * u +
        19 * sin(49 * t) +
        32 * rasp +
        7 * sin(124 * t);
      a += (tau * pitch) / 24000;
      const nasal = 0.27 * sin(a) + 0.31 * sin(2 * a) + 0.15 * sin(3 * a);
      const vowels =
        0.08 * sin(a) +
        0.48 * sin(3 * a) +
        0.27 * sin(4 * a) +
        0.18 * sin(5 * a) +
        0.18 * sin(6 * a) +
        0.11 * sin(7 * a) +
        0.07 * sin(8 * a);
      return (
        (nasal + open * vowels + 0.115 * rasp + 0.021 * noise()) *
        (1 - exp(-27 * u)) *
        (1 - u ** 1.1) *
        (1 + 0.085 * sin(63 * t))
      );
    });
    play(voice, now, dreaming ? 0.05 : 0.135, (skin === 'plume' ? 1.21 : 0.96) * between(0.94, 1.05));
  }

  function purr(now, skin) {
    let breath = 0,
      chest = 0,
      pulse = 0;
    const rumble = sample('purr', 3.6, (t, u) => {
      const cycle = sin((tau * t) / 2.6);
      breath += (noise() - breath) * 0.103;
      chest += (breath - chest) * 0.042;
      pulse += (tau * (23 + 3.5 * cycle + 1.4 * sin(t * 11) + 77 * chest)) / 24000;
      const throb = 0.16 * sin(3 * pulse) + 0.14 * sin(4 * pulse) + 0.07 * sin(7 * pulse);
      const swell = 0.13 + 0.91 * Math.abs(cycle);
      return (
        (throb + 1.7 * chest + (0.32 + 0.15 * cycle) * breath) *
        (0.61 + 0.39 * sin(pulse)) *
        swell *
        Math.min(1, 8 * u, 7 * (1 - u))
      );
    });
    play(rumble, now, 0.254, skin === 'plume' ? 1.13 : 1);
  }

  const dreamEffects = new Set(['boing', 'pop', 'whoosh', 'pouf', 'ding', 'star', 'hic', 'land',
    'pfffrrt', 'flop', 'rumble',
    'beat', 'hat', 'note1', 'note2', 'note3', 'note4', 'atchoum', 'snore', 'meow']);

  function effect(name, skin = 'miso') {
    if (!ctx || muted || (dreaming && !dreamEffects.has(name))) return;
    const now = ctx.currentTime;
    if (name === 'moon' || name === 'sun') {
      // Laisser résonner les notes du panneau même quand la musique est en pause.
      const rise = name === 'sun';
      chimeUntil = now + 1.25;
      sync();
      const keys = rise ? [74, 78, 81] : [71, 66, 62];
      keys.forEach((key, i) => note(key, now + i * (rise ? 0.1 : 0.2), rise ? 0.07 : 0.052, rise, chimes));
      return;
    }
    if (paused) return;
    const speed = between(0.91, 1.11);
    let filtered = 0;
    const tap = sample('tap', 0.15, (t, u) => {
      filtered += (noise() - filtered) * 0.08;
      return (sin(tau * t * (225 - u * 92)) + 2.1 * filtered) * exp(-43 * t) * (1 - exp(-545 * t));
    });
    const brush = sample('brush', 0.39, (t, u) => {
      filtered += (noise() - filtered) * 0.18;
      return filtered * sin(Math.PI * u) * (1 + 0.26 * sin(218 * t) + 0.15 * sin(315 * t));
    });
    switch (name) {
      case 'pfffrrt':
        play(sample(name, 1.5, (t, u) => {
          filtered += (noise() - filtered) * 0.31;
          const flutter = sin(tau * t * (26 - 9 * u));
          const a = tau * t * (475 - 207 * u) + 2.2 * flutter;
          return (0.57 * sin(a) + 0.19 * sin(2 * a) + 0.71 * filtered) *
            (0.72 + 0.28 * flutter) * Math.min(1, 38 * u, 6 * (1 - u));
        }), now, 0.13);
        break;
      case 'flop':
        play(sample(name, 0.26, (t, u) => {
          filtered += (noise() - filtered) * 0.12;
          return (sin(tau * t * (195 - 86 * u)) + filtered) * (1 - exp(-90 * t)) * (1 - u) ** 3;
        }), now, 0.14);
        break;
      case 'rumble':
        play(sample(name, 0.34, (t, u) => {
          filtered += (noise() - filtered) * 0.055;
          return (0.52 * sin(tau * 94 * t) + 1.3 * filtered) * (0.7 + 0.3 * sin(102 * t)) * sin(Math.PI * u);
        }), now, 0.14);
        break;
      case 'hat':
        play(sample(name, 0.13, (t, u) =>
          noise() * (0.25 + 0.16 * sin(tau * 6700 * t)) * exp(-39 * t) * (1 - exp(-850 * t)) * (1 - u)), now, 0.21);
        break;
      case 'beat':
        play(sample(name, 0.24, (t, u) =>
          sin(tau * (65 * t + 1.8 * (1 - exp(-52 * t)))) * exp(-16 * t) * (1 - exp(-850 * t)) * (1 - u)), now, 0.21);
        break;
      case 'note1':
      case 'note2':
      case 'note3':
      case 'note4': {
        const pitch = [392, 494, 587, 784][Number(name[4]) - 1];
        play(sample(name, 0.46, (t, u) => {
          const a = tau * pitch * t;
          return (sin(a) + 0.24 * sin(2 * a)) * (1 - exp(-180 * t)) * exp(-6 * t) * (1 - u);
        }), now, 0.14);
        break;
      }
      case 'atchoum':
        play(sample(name, 0.65, (t, u) => {
          filtered += (noise() - filtered) * 0.47;
          const intake = sin(tau * t * (256 + 340 * t)) * exp(-130 * (t - 0.17) ** 2);
          const s = Math.max(0, t - 0.28);
          const puff = (2 * filtered + sin(tau * s * (300 - 360 * s))) * (1 - exp(-240 * s)) * exp(-9 * s);
          return (0.45 * intake + puff) * Math.min(1, u * 22, (1 - u) * 16);
        }), now, 0.18);
        break;
      case 'snore':
        play(sample(name, 0.88, (t, u) => {
          filtered += (noise() - filtered) * 0.08;
          const throat = sin(tau * (103 * t + 19 * t * t)) + 2.8 * filtered;
          return throat * (0.6 + 0.4 * sin(t * 128)) * sin(Math.PI * u) ** 2;
        }), now, 0.15, skin === 'plume' ? 1.26 : 1, skin === 'plume' ? 0.32 : -0.32);
        break;
      case 'boing':
        play(sample(name, 0.48, (t, u) =>
          sin(tau * t * (176 + 120 * u) - 6 * sin(t * 48) * (1 - u)) * sin(Math.PI * u) * (1 - u)), now, 0.15);
        break;
      case 'pop':
        play(sample(name, 0.12, (t, u) => sin(tau * t * (355 + 345 * u)) * sin(Math.PI * u) ** 2), now, 0.11);
        break;
      case 'whoosh':
        play(brush, now, 0.23, 1.15);
        break;
      case 'pouf':
        play(tap, now, 0.16, 0.62);
        play(brush, now, 0.29, 0.85);
        break;
      case 'ding':
        note(88, now, 0.085, true);
        break;
      case 'star':
        note(81, now, 0.07, true);
        note(88, now + 0.085, 0.055, true);
        break;
      case 'hic':
        play(sample(name, 0.16, (t, u) => {
          const a = tau * t * (310 + 480 * u - 260 * u * u);
          return (sin(a) + 0.3 * sin(a * 2)) * sin(Math.PI * u) ** 2;
        }), now, 0.09);
        break;
      case 'plant':
        play(tap, now, 0.14, 1.4);
        note(81, now + 0.04, 0.04, true);
        break;
      case 'whistle': {
        const trill = sample('whistle', 0.4, (t, u) =>
          sin(tau * (785 * t + 125 * u * t) + 0.4 * sin(94 * t)) * sin(Math.PI * u) ** 2);
        play(trill, now, 0.085);
        break;
      }
      case 'slide': {
        const slide = sample('slide', 0.55, (t, u) =>
          sin(tau * t * (610 - 248 * u)) * sin(Math.PI * u) ** 2);
        play(slide, now, 0.075);
        play(brush, now, 0.31, 0.72);
        break;
      }
      case 'cardboard':
        play(brush, now, 0.34, 1.31);
        play(tap, now + 0.32, 0.19, 0.52);
        play(brush, now + 0.44, 0.25, 0.9);
        break;
      case 'stairs': {
        const bounce = sample('bounce', 0.24, (t, u) =>
          (sin(tau * t * (320 - 165 * u)) + 0.18 * noise() * exp(-95 * t)) *
          exp(-21 * t) * (1 - exp(-710 * t)));
        for (let i = 0; i < 3; i++)
          play(bounce, now + i * 0.31, 0.13 + i * 0.025, 1.24 - 0.24 * i, -0.91 + 0.08 * i);
        break;
      }
      case 'splash': {
        const drop = sample('splash', 0.14, (t, u) =>
          sin(tau * t * (470 + 750 * u)) * sin(Math.PI * u) ** 2);
        play(brush, now + 0.27, 0.31, 1.4);
        for (let i = 0; i < 7; i++)
          play(drop, now + 0.33 + i * 0.055, 0.055, between(0.65, 1.7), between(-0.45, 0.45));
        break;
      }
      case 'snuffle': {
        const puff = sample('snuffle', 0.52, (t, u) => {
          filtered += (noise() - filtered) * 0.054;
          return (2.4 * filtered + 0.16 * sin(tau * t * (113 - 26 * u))) * sin(Math.PI * u) ** 2;
        });
        play(puff, now, 0.29, speed, 0.3);
        break;
      }
      case 'squeak': {
        const squeak = sample('squeak', 0.52, (t, u) => {
          filtered += (noise() - filtered) * 0.32;
          const a = tau * t * (500 + 1020 * u - 828 * u * u) + 1.2 * sin(82 * t);
          return (sin(a) + 0.3 * sin(a * 2) + u * filtered) * sin(Math.PI * u) ** 2;
        });
        play(squeak, now, 0.125);
        play(brush, now + 0.17, 0.17, 0.64);
        break;
      }
      case 'sneeze': {
        const sneeze = sample('sneeze', 0.78, (t) => {
          filtered += (noise() - filtered) * 0.32;
          if (t < 0.37) {
            const breath = sin(tau * t * (140 + 185 * t));
            return (0.32 * breath + 0.7 * filtered) * sin(Math.PI * t / 0.37) * (0.3 + 2 * t);
          }
          const s = t - 0.4;
          if (s < 0) return 0;
          const voice = sin(tau * s * (244 - 230 * s));
          return (2.6 * filtered * exp(-12 * s) + 0.55 * voice * exp(-7 * s)) *
            (1 - exp(-530 * s)) * Math.min(1, (0.38 - s) * 18);
        });
        play(sneeze, now, 0.24);
        break;
      }
      case 'bell': {
        const bell = sample('bell', 1.65, (t) => {
          const a = tau * 784 * t;
          return (sin(a) + 0.34 * sin(2.01 * a) + 0.13 * sin(3.84 * a)) * (1 - exp(-120 * t)) * exp(-4 * t);
        });
        play(bell, now, 0.16);
        play(bell, now + 0.36, 0.14, 0.7937);
        break;
      }
      case 'coo': {
        const coo = sample('coo', 0.65, (t, u) => {
          const a = tau * t * (360 - 56 * u) + 1.4 * sin(31 * t);
          return (sin(a) + 0.21 * sin(2 * a)) * sin(Math.PI * u) ** 2 * (0.83 + 0.17 * sin(65 * t));
        });
        for (let i = 0; i < 3; i++) play(coo, now + i * 0.78, 0.14, i === 1 ? 1.08 : 1, 0.45);
        break;
      }
      case 'thunder': {
        let low = 0;
        const thunder = sample('thunder', 3.2, (t, u) => {
          filtered += (noise() - filtered) * 0.05;
          low += (filtered - low) * 0.025;
          return low * (1 - exp(-7 * t)) * (1 - u) ** 2 * (1 + 0.32 * sin(9 * t));
        });
        play(thunder, now, 1.6);
        break;
      }
      case 'footsteps':
        play(tap, now, 0.095, 0.61);
        play(tap, now + 0.42, 0.055, 0.55);
        break;
      case 'step':
        play(tap, now, 0.038, speed * 1.28);
        break;
      case 'jump':
      case 'rustle':
        play(brush, now, 0.146, speed * (name === 'jump' ? 1.47 : 0.84));
        break;
      case 'land':
        play(tap, now, 0.14, speed * 0.73);
        play(tap, now + 0.068, 0.09, speed);
        break;
      case 'meow':
        meow(now, skin);
        break;
      case 'purr':
        purr(now, skin);
        break;
      case 'chirp':
        birdsong(now, 0.062, between(-0.5, 0.5));
        break;
      case 'scratch':
      case 'eat':
        for (let i = 0; i < 5; i++) {
          const at = now + i * 0.241 + random() * 0.067;
          play(brush, at, 0.098, between(1.74, 2.15) * (name === 'eat' ? 3.1 : 1), i % 2 ? 0.18 : -0.18);
          for (let tick = 0; tick < 4; tick++) {
            const delay = name === 'eat' ? random() * 0.077 : tick * 0.034;
            play(tap, at + delay, between(0.035, 0.073), between(1.35, 3.8));
          }
        }
        break;
      case 'drink': {
        const lap = sample('lap', 0.044, (t, u) => sin(tau * t * (530 + 130 * u)) * sin(Math.PI * u) ** 2);
        for (let i = 0; i < 6; i++) {
          const at = now + i * 0.195 + random() * 0.029;
          play(lap, at, 0.049, between(0.7, 1.12));
          play(lap, at + 0.045, 0.023, between(1.5, 2.5));
          play(brush, at, 0.072, between(3.9, 5.7));
        }
        break;
      }
      case 'click':
        play(tap, now, 0.053, 3.1);
        break;
      case 'scent':
        play(brush, now, 0.094, 0.55);
        note(85, now + 0.19, 0.035, true);
        note(90, now + 0.39, 0.027, true);
        break;
      case 'fail':
        play(tap, now, 0.105, 1.18);
        play(tap, now + 0.13, 0.091, 0.82);
        break;
      case 'success':
      case 'memory':
      case 'change': {
        const motif = name === 'memory' ? [69, 74, 78, 81, 85] : name === 'success' ? [74, 78, 81] : [62, 69];
        motif.forEach((key, i) => note(key, now + i * 0.139, 0.078 - i * 0.008, true));
        break;
      }
    }
  }

  function windLevel() {
    if (paused || dreaming) {
      air.cancelScheduledValues(0);
      air.value = 0;
    } else air.setTargetAtTime(outside ? 0.134 : 0.029, ctx.currentTime, 0.43);
  }

  function scene(place, hour) {
    const wasOutside = outside;
    outside = place === 'terrasse';
    night = hour < 6 || hour >= 21;
    if (ctx && outside !== wasOutside) {
      windLevel();
      nextBird = ctx.currentTime + 1.5;
    }
  }

  function sync() {
    if (!ctx) return;
    clearTimeout(suspendTimer);
    const ringing = !muted && !dreaming && paused && ctx.currentTime < chimeUntil;
    const silent = muted || (paused && !ringing);
    windLevel();
    house.gain.value = dreaming ? 0 : 1;
    dreams.gain.value = dreaming ? 1 : 0;
    // Garder les rêves secs et couper aussi la traîne des notes de la maison.
    send.gain.value = dreaming ? 0 : 1;
    wet.gain.value = dreaming ? 0 : 0.45;
    if (paused || muted) {
      master.gain.cancelScheduledValues(0);
      master.gain.value = 0;
    } else master.gain.setTargetAtTime(0.81, ctx.currentTime, 0.018);
    chimes.gain.value = silent || dreaming ? 0 : 0.81;
    if (ringing) suspendTimer = setTimeout(sync, (chimeUntil - ctx.currentTime) * 1000 + 20);
    if (silent) suspendTimer = setTimeout(() => ctx.suspend(), 125);
    else ctx.resume();
  }

  function unlock() {
    if (ctx) {
      if (!paused && !muted && ctx.state !== 'running') ctx.resume();
      return;
    }
    if (!window.AudioContext) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    chimes = ctx.createGain();
    chimes.connect(ctx.destination);
    // Isoler les notes programmées du salon en amont du mix commun.
    mix = ctx.createGain();
    mix.connect(master);
    house = ctx.createGain();
    house.connect(mix);
    dreams = ctx.createGain();
    dreams.connect(mix);
    const room = ctx.createConvolver();
    room.buffer = sample('room', 1.35, (t) => (t < 0.019 ? 0 : noise() * exp(-5.3 * t)), ctx.sampleRate, 2);
    send = ctx.createGain();
    wet = ctx.createGain();
    mix.connect(send).connect(room).connect(wet).connect(master);
    let slow = 0,
      fast = 0;
    const wind = sample(
      'air',
      6,
      (t, u) => {
        const n = noise();
        slow += 0.012 * (n - slow);
        fast += 0.08 * (n - fast);
        return (slow + fast * 0.18) * (0.63 + 0.23 * sin(2 * tau * u) + 0.13 * sin(5 * tau * u));
      },
      12000,
      2
    );
    air = play(wind, 0, outside ? 0.134 : 0.029, 1, 0, house, true);
    sync();
    setTimeout(schedule, 65);
    setInterval(schedule, 300);
  }

  window.audio = {
    unlock,
    effect,
    scene,
    dream(on) {
      if (dreaming === on) return;
      dreaming = on;
      sync();
    },
    mute(value) {
      if (muted === value) return;
      muted = value;
      sync();
    },
    pause(value) {
      if (paused === value) return;
      paused = value;
      sync();
    },
  };
})();
