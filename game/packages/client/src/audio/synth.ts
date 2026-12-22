/**
 * Code-made sounds: small pure DSP that fills a Float32Array. No Web Audio here, so the same bytes
 * come out in the game, the gallery and the node tests. It covers what recordings don't suit (UI
 * blips, shimmer, electric buzz, whooshes, the sub thump) and stands in for any sample that hasn't
 * loaded (engine.ts). Every sound is seeded: a clip id always renders the same.
 */
import { clamp, seeded, type Rand } from './variation';

export const SYNTH_RATE = 44100;
const SR = SYNTH_RATE, TAU = Math.PI * 2;

const buf = (s: number) => new Float32Array(Math.ceil(s * SR));

/** One-pole lowpass over white noise. */
function noise(n: number, r: Rand, hz = 20000): Float32Array {
  const o = new Float32Array(n), k = Math.min(1, (TAU * hz) / SR);
  let lp = 0;
  for (let i = 0; i < n; i++) { lp += (r() * 2 - 1 - lp) * k; o[i] = lp; }
  return o;
}

/** A state-variable bandpass whose centre follows hz(t in 0..1). */
function sweep(x: Float32Array, hz: (t: number) => number, q = 1.2): Float32Array {
  const o = new Float32Array(x.length);
  let lo = 0, bp = 0;
  for (let i = 0; i < x.length; i++) {
    const f = 2 * Math.sin(Math.PI * Math.min(0.24, hz(i / x.length) / SR));
    lo += f * bp;
    const hi = x[i] - lo - bp / q;
    bp += f * hi;
    o[i] = bp;
  }
  return o;
}

const normal = (x: Float32Array, peak = 0.9): Float32Array => {
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
};

/** Attack / decay, and a short fade at the very end so nothing clicks. */
function shape(x: Float32Array, attack: number, curve = 3): Float32Array {
  const a = Math.max(1, Math.floor(attack * SR)), n = x.length;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    x[i] *= (i < a ? i / a : 1) * Math.pow(1 - t, curve);
  }
  return x;
}

/**
 * A seamless loop: the tail is crossfaded into the head, equal power, and the result is `fade` shorter.
 * Exported for the sample bank's build too.
 */
export function makeLoop(x: Float32Array, fadeSamples: number): Float32Array {
  const f = Math.min(fadeSamples, Math.floor(x.length / 2)), n = x.length - f, o = x.slice(0, n);
  for (let i = 0; i < f; i++) {
    const t = (i + 0.5) / f;
    o[i] = x[i] * Math.sin((t * Math.PI) / 2) + x[n + i] * Math.cos((t * Math.PI) / 2);
  }
  return o;
}

const tone = (s: number, f: (t: number) => number, env: (t: number) => number, wave: (p: number) => number = Math.sin): Float32Array => {
  const o = buf(s);
  let p = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / o.length;
    p += (TAU * f(t)) / SR;
    o[i] = wave(p) * env(t);
  }
  return o;
};

const mix = (...xs: Float32Array[]): Float32Array => {
  const o = new Float32Array(Math.max(...xs.map((x) => x.length)));
  for (const x of xs) for (let i = 0; i < x.length; i++) o[i] += x[i];
  return o;
};

const hit = (t: number) => Math.min(1, t * 200);

/** A bell-like tone: inharmonic partials, each dying at its own speed. */
function bell(s: number, f0: number, partials: readonly (readonly [number, number, number])[]): Float32Array {
  return normal(mix(...partials.map(([ratio, g, k]) => tone(s, () => f0 * ratio, (t) => g * hit(t) * Math.exp(-t * k)))));
}

/** Electric crackle: a run of tiny spikes at random intervals through a bright filter. */
function crackle(s: number, r: Rand, density: number, hz: number): Float32Array {
  const o = buf(s);
  let i = 0;
  while (i < o.length) {
    const len = 30 + Math.floor(r() * 260), g = 0.4 + r() * 0.6;
    for (let k = 0; k < len && i + k < o.length; k++) o[i + k] += (r() * 2 - 1) * g * (1 - k / len);
    i += Math.floor(SR / density * (0.2 + r() * 1.6));
  }
  return sweep(o, () => hz, 0.8);
}

const saw = (p: number) => ((p / TAU) % 1) * 2 - 1;

/** An arc repeatedly breaks and reconnects. Irregular pulse spacing keeps it from settling on a note. */
function arcCurrent(r: Rand, seconds: number): Float32Array {
  const x = buf(seconds);
  const core = sweep(noise(x.length, r), t => 580 + 190 * Math.sin(43 * t + 2 * Math.sin(18 * t)), 0.85);
  const edge = sweep(noise(x.length, r), t => 3200 + 1300 * Math.sin(71 * t + 3 * Math.sin(27 * t)), 1.1);
  for (let i = 0; i < x.length;) {
    const gap = Math.floor(SR * (0.004 + r() ** 3 * 0.008));
    const power = 0.42 + r() ** 2, bite = 0.12 + r() * 0.5;
    for (let j = 0; j < gap && i < x.length; j++, i++) {
      const u = j / gap;
      const spark = Math.sin(2 * Math.PI * j * 960 / SR) * 0.23;
      x[i] = power * (core[i] * (1 - u) + (bite * edge[i] + spark) * (1 - u) ** 4);
    }
  }
  return normal(x);
}

/** A brief bright arc followed by the pressure wave from the heated air. */
function bolt(r: Rand, seconds: number): Float32Array {
  const flash = sweep(noise(buf(seconds).length, r), t => 340 + 5100 * Math.exp(-22 * t), 1.45);
  const body = sweep(noise(flash.length, r), t => 110 + 640 * Math.exp(-15 * t), 1);
  const snap = tone(seconds, t => 270 + 2100 * Math.exp(-34 * t), t => hit(t) * Math.exp(-14 * t), saw);
  return normal(mix(normal(shape(flash, 0.001, 5)), normal(shape(body, 0.009, 3), 0.64),
    shape(arcCurrent(r, seconds), 0.002, 1.45), normal(snap, 0.39)));
}

/** Ice fractures in clusters. Each splinter has its own size, pitch and short, noisy decay. */
function frostCracks(r: Rand, seconds: number, density: number): Float32Array {
  const out = buf(seconds);
  for (let at = 0; at < out.length; at += Math.floor(SR * (0.2 + 1.6 * r()) / density)) {
    const size = 0.25 + 0.75 * r(), count = 3 + Math.floor(9 * r());
    for (let j = 0; j < count; j++) {
      const start = at + Math.floor(j * SR * 0.009 * r());
      const hz = (900 + r() * 4200) / (0.65 + size);
      const n = Math.floor(SR * (0.004 + 0.035 * r()) * size);
      const chip = sweep(noise(n, r), t => hz * (1 - 0.25 * t), 2.5);
      const gain = size / Math.sqrt(j + 1);
      for (let i = 0; i < n && start + i < out.length; i++) out[start + i] += gain * chip[i] * (1 - i / n) ** 4;
    }
  }
  return normal(out);
}

/** Broad wind with a finer stream of spindrift above it. */
function frostWind(r: Rand, seconds: number, hz: (t: number) => number): Float32Array {
  const n = Math.ceil(seconds * SR);
  return normal(mix(normal(sweep(noise(n, r), hz, 0.85)),
    normal(sweep(noise(n, r), t => 2900 + 3 * hz(t), 0.8), 0.62)));
}

// Resonant air gives Life a warm open fifth without a steady oscillator or a struck bell.
function breath(r: Rand, seconds: number): Float32Array {
  const n = Math.ceil(seconds * SR);
  const band = (hz: number, q: number, gain: number) =>
    normal(sweep(noise(n, r), t => hz * (1 + 0.035 * Math.sin(13 * t + hz)), q), gain);
  const air = mix(band(245, 7, 1), band(368, 9, 0.8), band(490, 11, 0.51), band(970, 2, 0.36));
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    air[i] *= 0.76 + 0.16 * Math.sin(5 * t) + 0.08 * Math.sin(13 * t);
  }
  return normal(air);
}

/** A soft contact followed by a flutter of opening air. */
function bloom(r: Rand, seconds: number): Float32Array {
  const air = breath(r, seconds);
  const veil = sweep(noise(air.length, r), t => 430 + 2200 * Math.sin(Math.PI * t), 1.2);
  const palm = sweep(noise(air.length, r), () => 145, 2);
  // The longer casts briefly open into voices. Keep the repeated healing tick unpitched.
  const voices = seconds < 0.3 ? new Float32Array(0) : normal(mix(...[245, 308.7, 367.5].flatMap((hz, j) =>
    [-2, 2].map(detune => tone(seconds,
      t => hz + detune + 1.8 * Math.sin(21 * t + j) - 16 * Math.exp(-18 * t),
      t => Math.sin(Math.PI * t ** 0.72) ** 2 * (1 - t),
      phase => Math.sin(phase) + 0.25 * Math.sin(2 * phase) + 0.12 * Math.sin(3 * phase))))), 0.52);
  return normal(mix(voices, normal(shape(palm, 0.012, 11), 0.8), normal(shape(air, seconds * 0.18, 2)),
    normal(shape(veil, seconds * 0.26, 2.5), 0.36)));
}

// Life studies for the Sound Lab. Each sustain is a different physical gesture.
function pulse(r: Rand, beats: number): Float32Array {
  const x = buf(beats * 0.86);
  const tissue = normal(sweep(noise(x.length, r), () => 210, 1.6));
  const rush = normal(sweep(noise(x.length, r), () => 710, 1));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR, u = t % 0.86;
    const beat = (age: number, hz: number) => age < 0 ? 0 :
      Math.min(1, age * 56) * Math.exp(-age * 15) *
      (Math.sin(TAU * (age * hz + 0.55 * (1 - Math.exp(-age * 36)))) + tissue[i]);
    x[i] = beat(u, 102) + 0.62 * beat(u - 0.18, 133) + 0.25 * rush[i] * Math.sin(Math.PI * u / 0.86) ** 2;
  }
  return normal(x);
}

/** Short overlapping strokes of different sizes, like leaves unfurling. */
function leaves(r: Rand, seconds: number, opening: boolean): Float32Array {
  const x = buf(seconds);
  for (let at = 0; at < x.length; at += Math.floor(SR * (0.004 + 0.016 * r()))) {
    const size = r(), length = Math.floor(SR * (0.03 + 0.15 * size));
    const hz = 390 + 2300 * (1 - size) ** 2;
    const stroke = sweep(noise(length, r), t => hz * (1.35 - 0.68 * t), 2.2);
    const g = (0.26 + 0.66 * r() ** 3) * (1 + size);
    for (let i = 0; i < length && at + i < x.length; i++) {
      x[at + i] += g * stroke[i] * Math.sin(Math.PI * i / length) ** 2;
    }
  }
  const sap = normal(sweep(noise(x.length, r), t => 285 + 80 * Math.sin(13 * t), 3), 0.58);
  const canopy = mix(normal(x), sap);
  if (!opening) return normal(makeLoop(canopy, 14000));
  const wood = sweep(noise(x.length, r), () => 390, 4);
  return normal(mix(normal(shape(wood, 0.003, 24), 0.68), normal(shape(canopy, 0.11, 1.8))));
}

/** A bowed suspension resolving down a step. The sustain is a series of overlapping bows. */
function grace(r: Rand, count: number): Float32Array {
  const x = buf(1.36 + (count - 1) * 0.82);
  for (let j = 0; j < count; j++) {
    const at = Math.floor(j * 0.82 * SR);
    const bow = normal(noise(Math.ceil(SR * 1.36), r, 22));
    const chord = [261.63, 392, 523.25, 698.46].map((hz, k) => {
      const start = r() * TAU;
      return tone(1.36, t => hz * (1 + 0.005 * Math.sin(38 * t + start) + 0.009 * bow[Math.floor(t * bow.length)]) -
        (k === 3 ? 39.2 / (1 + Math.exp(-60 * (t - 0.32))) : 0),
        t => Math.sin(Math.PI * t ** (0.55 + 0.07 * k)) ** 2 / (1 + 0.45 * k),
        p => Math.sin(p + start) + 0.21 * Math.sin(2 * p) + 0.12 * Math.sin(3 * p) + 0.08 * Math.sin(5 * p));
    });
    const stroke = mix(...chord, normal(shape(sweep(noise(bow.length, r), () => 1150), 0.08), 0.46));
    for (let i = 0; i < stroke.length; i++) x[at + i] += stroke[i];
  }
  return normal(count === 1 ? x : makeLoop(x, Math.round(0.54 * SR)));
}

/** Turbulent exhaust distorted by a low, irregularly rotating pressure pulse. */
function plasma(r: Rand, seconds: number): Float32Array {
  const n = Math.ceil(SR * seconds);
  const low = normal(sweep(noise(n, r), () => 112, 1.4));
  const jet = normal(sweep(noise(n, r), t => 540 + 180 * Math.sin(36 * t), 0.9));
  const flutter = normal(noise(n, r, 18));
  let phase = 0;
  for (let i = 0; i < n; i++) {
    phase += TAU * (57 + 23 * flutter[i]) / SR;
    const drive = Math.sin(phase + 1.6 * low[i]);
    const rasp = Math.sin(3 * phase + 2.7 * Math.sin(phase * 2.38) + 0.8 * jet[i]);
    low[i] = Math.tanh(1.75 * low[i] + 0.43 * drive + 0.35 * rasp + jet[i] * (1.2 + drive));
  }
  return normal(low);
}

/** A short rupture with a much slower rolling pressure wave. */
function rupture(r: Rand, seconds: number): Float32Array {
  const core = plasma(r, seconds);
  const tear = sweep(noise(core.length, r), t => 420 + 3200 * Math.exp(-17 * t), 0.95);
  const roll = sweep(noise(core.length, r), t => 72 + 130 * Math.exp(-8 * t), 1.3);
  return normal(mix(shape(core, 0.004, 3.4), normal(shape(tear, 0.001, 6), 0.87),
    normal(shape(roll, 0.032, 1.9), 1.2)));
}

export const FULL_TAKES = ['Bell', 'Latch', 'Bloom'] as const;
type FullVoice = 'arcane' | 'rock' | 'heal-stone';

// Shared material across gestures. Rock has a short, hollow overtone, Life a major third.
function fullCharge(take: typeof FULL_TAKES[number], voice: FullVoice): Float32Array {
  const rock = voice === 'rock', life = voice === 'heal-stone';
  const f = rock ? 392 : life ? 523.25 : 587.33;
  const out = buf(take === 'Bell' ? 0.48 : take === 'Latch' ? 0.26 : 0.39);
  function note(at: number, ratio: number, gain: number, decay: number, rise = 0, attack = 0.0015) {
    let phase = 0;
    const start = Math.round(at * SR);
    for (let i = start; i < out.length; i++) {
      const t = (i - start) / SR;
      phase += TAU * f * ratio / SR * (1 - rise * Math.exp(-t * 48));
      const env = Math.min(1, t / attack, (out.length - i) / (0.03 * SR)) * Math.exp(-decay * t);
      out[i] += gain * env * Math.sin(phase);
    }
  }
  note(0, rock ? 3.76 : 4.08, rock ? 0.85 : 0.42, 85);
  note(0.005, life ? 1.25 : rock ? 0.5 : 2.012, 0.38, rock ? 24 : 12);
  switch (take) {
    case 'Bell':
      note(0, 1, 1, rock ? 6 : 9);
      note(0, 2, 0.48, 14);
      note(0, 2.71, 0.38, 17);
      note(0.009, 3.99, 0.21, 13);
      break;
    case 'Latch':
      for (const [at, pitch, level] of [[0, 0.75, 0.86], [0.058, 1.125, 1]]) {
        note(at, pitch, level, 27, -0.09);
        note(at, pitch * 2.78, level * 0.58, 48);
        note(at, pitch * 4.9, level * 0.3, 92);
      }
      break;
    case 'Bloom':
      note(0, 1, 1, 12, 0.17, 0.006);
      note(0.042, 2.003, 0.45, 9, 0, 0.055);
      note(0, 2, 0.41, 16, 0.17);
      note(0.012, 1.5, 0.72, 8, 0.06, 0.042);
      note(0.018, 0.5, 0.8, 8, 0.06, 0.032);
      break;
  }
  return normal(out);
}

/** The recipes. Each returns samples at SYNTH_RATE, peak at most 1. */
const MAKERS: Record<string, (r: Rand) => Float32Array> = {
  'y-full-Bell-arcane': () => fullCharge('Bell', 'arcane'),
  'y-full-Bell-rock': () => fullCharge('Bell', 'rock'),
  'y-full-Bell-heal-stone': () => fullCharge('Bell', 'heal-stone'),
  'y-full-Latch-arcane': () => fullCharge('Latch', 'arcane'),
  'y-full-Latch-rock': () => fullCharge('Latch', 'rock'),
  'y-full-Latch-heal-stone': () => fullCharge('Latch', 'heal-stone'),
  'y-full-Bloom-arcane': () => fullCharge('Bloom', 'arcane'),
  'y-full-Bloom-rock': () => fullCharge('Bloom', 'rock'),
  'y-full-Bloom-heal-stone': () => fullCharge('Bloom', 'heal-stone'),
  'y-pulse-beat': r => pulse(r, 1),
  'y-pulse-flow': r => normal(makeLoop(pulse(r, 5), 1600)),
  'y-canopy-open': r => leaves(r, 0.81, true),
  'y-canopy-flow': r => leaves(r, 3.9, false),
  'y-grace-bow': r => grace(r, 1),
  'y-grace-flow': r => grace(r, 5),
  'y-life-touch': r => bloom(r, 0.23),
  'y-life-bloom': r => bloom(r, 0.72),
  'y-life-wave': r => bloom(r, 1.48),
  'y-life-breath': r => normal(makeLoop(breath(r, 4.6), 15000)),
  'y-life-veil': r => {
    const air = sweep(noise(3 * SR, r), t => 1450 + 530 * Math.sin(14 * t + Math.sin(22 * t)), 1.6);
    return normal(makeLoop(air, 9000));
  },
  'y-plasma-core': r => normal(makeLoop(plasma(r, 3.7), 9000)),
  'y-plasma-edge': r => {
    const jet = sweep(noise(3 * SR, r), t => 1700 + 680 * Math.sin(47 * t + 3 * Math.sin(21 * t)), 1.2);
    const gust = normal(noise(jet.length, r, 38));
    for (let i = 0; i < jet.length; i++) jet[i] *= 0.55 + gust[i];
    return normal(makeLoop(jet, 8000));
  },
  'y-plasma-break': r => rupture(r, 0.38),
  'y-plasma-blast': r => rupture(r, 1.32),
  'y-plasma-fuse': r => {
    const x = plasma(r, 0.6);
    for (let i = 0; i < x.length; i++) {
      const t = i / x.length;
      x[i] *= (0.16 + t * t) * (0.72 + 0.28 * Math.sin(TAU * (3 * t + 9 * t ** 3))) * Math.min(1, 32 * (1 - t));
    }
    return normal(x);
  },
  'y-arc-current': r => {
    const current = arcCurrent(r, 3.8);
    const hiss = sweep(noise(current.length, r), t => 1950 + 490 * Math.sin(75 * t + 5 * Math.sin(13 * t)), 1.35);
    for (let i = 0; i < hiss.length; i++) {
      // The pitch of the electrical rasp wanders as the channel length changes.
      const t = i / SR;
      hiss[i] *= 0.6 + 0.4 * Math.sin(TAU * 107 * t + 7 * Math.sin(41 * t) + 2 * Math.sin(67 * t));
    }
    return makeLoop(normal(mix(current, normal(hiss, 0.44))), Math.floor(SR * 0.25));
  },
  'y-arc-sparks': r => makeLoop(normal(crackle(2.9, r, 115, 4600)), Math.floor(SR * 0.2)),
  'y-arc-hop-1': r => bolt(r, 0.13),
  'y-arc-hop-2': r => bolt(r, 0.17),
  'y-arc-hop-3': r => bolt(r, 0.11),
  'y-arc-flash': r => {
    const zip = sweep(noise(buf(0.22).length, r), t => 400 + 4000 * Math.exp(-5 * t), 4);
    return normal(mix(normal(bolt(r, 0.44), 0.73), normal(shape(zip, 0.006, 1.6)),
      normal(shape(crackle(0.32, r, 760, 3500), 0.002, 1.4), 0.55)));
  },
  'y-arc-strike': r => bolt(r, 0.82),
  'y-arc-discharge': r => normal(mix(shape(arcCurrent(r, 0.85), 0.025, 1.45),
    shape(normal(crackle(0.74, r, 580, 3700)), 0.01, 1.6), normal(bolt(r, 0.24), 0.58))),
  'y-frost-wind': (r) => {
    const wind = frostWind(r, 3.7, t => 320 + 38 * Math.sin(13 * t) + 24 * Math.sin(31 * t));
    const hiss = sweep(noise(wind.length, r), t => 4700 + 650 * Math.sin(19 * t), 1.4);
    return makeLoop(normal(mix(wind, normal(hiss, 0.78))), SR * 0.4);
  },
  'y-frost-crackle': (r) => makeLoop(frostCracks(r, 5.5, 20), SR * 0.4),
  'y-frost-puff': (r) => normal(mix(shape(frostWind(r, 0.35, t => 1100 - 800 * t), 0.012, 1.9),
    shape(frostCracks(r, 0.24, 55), 0.002, 1.5))),
  'y-frost-fog': (r) => {
    const air = frostWind(r, 1.55, t => 180 + 550 * Math.exp(-((t - 0.18) ** 2) * 48));
    const ice = frostCracks(r, 1.55, 34);
    return normal(mix(shape(air, 0.19, 2.5), shape(ice, 0.29, 1.85)));
  },
  'y-frost-ring': (r) => normal(mix(
    shape(frostWind(r, 0.68, t => 130 + 660 * Math.exp(-18 * t)), 0.008, 3),
    shape(frostCracks(r, 1.25, 75), 0.001, 2.6),
    normal(shape(sweep(noise(buf(0.28).length, r), t => 2300 * Math.exp(-25 * t) + 130, 1.6), 0.002, 4), 0.82),
  )),
  'y-frost-snap': (r) => normal(mix(shape(frostCracks(r, 0.46, 95), 0.001, 3),
    normal(shape(sweep(noise(buf(0.14).length, r), t => 700 + 3200 * Math.exp(-20 * t)), 0.001, 5), 0.66))),
  // Turret: fine grit over a resonating stone base, air drawn up through the blades, then a short latch.
  'y-turret-base': (r) => {
    const hum = [1, 1.508, 2.01, 3.02, 4.03].map((k, i) => tone(0.46,
      (t) => k * (98 + 31 * Math.exp(-40 * t) + 8 * t * t),
      (t) => Math.min(1, t * 16) * (1 - t * t) ** 2 / (1 + i)));
    const stone = sweep(noise(buf(0.28).length, r), (t) => 900 - 750 * t);
    return normal(mix(normal(mix(...hum), 0.55), normal(shape(stone, 0.003, 3), 0.38),
      normal(shape(crackle(0.38, r, 260, 2900), 0.005, 2), 0.27)));
  },
  'y-turret-lift': (r) => {
    const air = sweep(noise(buf(0.22).length, r), (t) => 210 + 2300 * t ** 3, 2.2);
    const light = [1, 1.5, 2.02].map((k) => tone(0.22, (t) => k * (460 + 290 * t * t),
      (t) => Math.sin(Math.PI * t) ** 3 / k));
    return normal(mix(normal(shape(air, 0.125, 1.2)), normal(mix(...light), 0.24)));
  },
  'y-turret-lock': (r) => normal(mix(
    bell(0.44, 740, [[1, 1, 5], [1.505, 0.8, 5.5], [2.73, 0.32, 12], [4.15, 0.2, 19]]),
    normal(shape(sweep(noise(buf(0.11).length, r), () => 2100), 0.001, 5), 1.25),
    normal(tone(0.25, (t) => 74 + 145 * Math.exp(-t * 20), (t) => hit(t) * Math.exp(-6 * t)), 1.45),
  )),
  // ---- the shape layers: the structure of a cast -----------------------------------------------
  /** A long whoosh: a noise band rising and falling, the flight of a missile. */
  'y-whoosh': (r) => normal(shape(sweep(noise(buf(0.6).length, r), (t) => 280 + 2100 * Math.sin(Math.PI * Math.pow(t, 0.7)), 1.1), 0.1, 1.2)),
  /** A short whoosh: a Force cast, a swing. */
  'y-whoosh-short': (r) => normal(shape(sweep(noise(buf(0.26).length, r), (t) => 500 + 2600 * (1 - t), 1.3), 0.012, 1.6)),
  /** A rising swell before something lands. */
  'y-rise': (r) => {
    const n = sweep(noise(buf(0.5).length, r), (t) => 240 + 2800 * t * t, 2);
    for (let i = 0; i < n.length; i++) n[i] *= Math.pow(i / n.length, 1.6);
    return normal(n, 0.85);
  },
  /** The sub thump under anything heavy. */
  'y-sub': () => normal(tone(0.5, (t) => 38 + 74 * Math.exp(-t * 9), (t) => hit(t) * Math.exp(-t * 6))),
  /** An inward suck for spells on yourself. */
  'y-suck': (r) => {
    const n = sweep(noise(buf(0.45).length, r), (t) => 3400 - 2900 * t, 2.4);
    for (let i = 0; i < n.length; i++) { const t = i / n.length; n[i] *= Math.pow(t, 1.3) * Math.min(1, (1 - t) * 18); }
    return normal(n, 0.85);
  },
  /** A rushing stream of air under a spray (loop). */
  'y-flow': (r) => normal(makeLoop(sweep(noise(buf(1.7).length, r, 9000), (t) => 900 + 300 * Math.sin(t * TAU * 3), 0.7), Math.floor(SR * 0.3)), 0.8),
  /** A stone grinding up out of the floor: a wall rising. */
  'y-grind': (r) => {
    const n = noise(buf(0.55).length, r, 900), x = new Float32Array(n.length);
    for (let i = 0; i < x.length; i++) { const t = i / x.length; x[i] = n[i] * (0.6 + 0.4 * Math.sin(i * 0.012 + Math.sin(i * 0.0021) * 3)) * Math.min(1, t * 8) * Math.pow(1 - t, 0.5); }
    return normal(x);
  },
  /** Blink: a pop and a flutter. */
  'y-blink': (r) => normal(mix(
    tone(0.22, (t) => 1400 * Math.exp(-t * 3.4), (t) => 0.8 * hit(t) * Math.exp(-t * 7)),
    shape(sweep(noise(buf(0.22).length, r), () => 3400, 2), 0.004, 2),
  )),

  // ---- element layers the recordings don't cover ----------------------------------------------
  /** A pitched buzz under generic beams. */
  'y-buzz': (r) => {
    const s = 1.5, h = tone(s, () => 118, () => 0.42, (p) => Math.sign(Math.sin(p)) * 0.5 + Math.sin(p * 3) * 0.3);
    return normal(makeLoop(mix(sweep(h, () => 1500, 0.7), crackle(s, r, 120, 3600)), Math.floor(SR * 0.2)), 0.85);
  },
  'y-zap-1': (r) => normal(shape(mix(crackle(0.2, r, 700, 3800), tone(0.2, (t) => 1800 * Math.exp(-t * 4), (t) => 0.5 * Math.exp(-t * 5), saw)), 0.001, 2.2)),
  'y-zap-2': (r) => normal(shape(mix(crackle(0.28, r, 460, 2800), tone(0.28, (t) => 1100 + 900 * Math.sin(t * 40), (t) => 0.4 * Math.exp(-t * 4), saw)), 0.001, 2.4)),
  'y-zap-3': (r) => normal(shape(crackle(0.15, r, 1100, 5200), 0.001, 1.8)),
  /** Arcane's voice: detuned saws through a slowly turning filter (loop). */
  'y-arcane': () => {
    const s = 2;
    const a = tone(s, () => 147, () => 0.34, saw), b = tone(s, () => 148.5, () => 0.34, saw), c = tone(s, () => 221, () => 0.2, saw);
    return normal(makeLoop(sweep(mix(a, b, c), (t) => 800 + 500 * Math.sin(t * TAU * 2), 3), Math.floor(SR * 0.35)), 0.8);
  },
  /** Arcane's strike: a falling, ringing "pew" with a phasey edge. */
  'y-arcane-hit': () => normal(mix(
    tone(0.38, (t) => 880 * Math.exp(-t * 2.2), (t) => hit(t) * Math.exp(-t * 7), saw),
    tone(0.38, (t) => 890 * Math.exp(-t * 2.3), (t) => 0.8 * hit(t) * Math.exp(-t * 7)),
    tone(0.38, () => 1320, (t) => 0.3 * hit(t) * Math.exp(-t * 11)),
  )),
  /** Shimmer: high, close partials that beat against each other (loop). Cold's frost and the Life glow. */
  'y-shimmer': (r) => {
    const s = 2, parts = [2093, 2637, 3136, 3951, 4699].map((f) => tone(s, () => f * (1 + (r() - 0.5) * 0.004), (t) => 0.2 * (0.6 + 0.4 * Math.sin(t * TAU * (2 + Math.floor(r() * 3))))));
    return normal(makeLoop(mix(...parts), Math.floor(SR * 0.4)), 0.7);
  },
  /** Life's warm chord, soft and open (loop). */
  'y-life': () => {
    const s = 2.4, notes = [261.6, 329.6, 392, 523.3];
    const parts = notes.map((f, i) => tone(s, () => f, (t) => 0.22 * (0.8 + 0.2 * Math.sin(t * TAU * (i + 2)))));
    return normal(makeLoop(mix(...parts), Math.floor(SR * 0.5)), 0.7);
  },
  /** Sigil's rune tone: a glassy bell with a slow beat. */
  'y-sigil': () => bell(1.3, 660, [[1, 1, 3.5], [2.01, 0.6, 5], [3.02, 0.35, 8], [4.2, 0.2, 12]]),
  /** Shield's hum under a held barrier (loop). */
  'y-shield': () => {
    const s = 1.6, a = tone(s, () => 196, (t) => 0.5 * (0.85 + 0.15 * Math.sin(t * TAU * 4))), b = tone(s, () => 197.5, () => 0.5), c = tone(s, () => 392, () => 0.16);
    return normal(makeLoop(mix(a, b, c), Math.floor(SR * 0.3)), 0.75);
  },

  // ---- interactions ----------------------------------------------------------------------------
  /** A hiss: steam, a douse, water on fire. */
  'y-hiss': (r) => {
    const n = sweep(noise(buf(0.9).length, r), (t) => 5200 - 1800 * t, 0.8);
    for (let i = 0; i < n.length; i++) { const t = i / n.length; n[i] *= Math.min(1, t * 40) * Math.pow(1 - t, 2.2); }
    return normal(n, 0.85);
  },
  /** Steam's breath (loop). */
  'y-steam': (r) => normal(makeLoop(sweep(noise(buf(1.8).length, r), (t) => 4600 + 800 * Math.sin(t * TAU * 2), 0.7), Math.floor(SR * 0.3)), 0.7),
  /** Opposites cancelling: two tones collapsing into each other. */
  'y-cancel': () => normal(mix(
    tone(0.24, (t) => 500 + 320 * t, (t) => hit(t) * Math.pow(1 - t, 2)),
    tone(0.24, (t) => 1100 - 320 * t, (t) => hit(t) * Math.pow(1 - t, 2)),
  )),

  // ---- UI --------------------------------------------------------------------------------------
  /** The rune queue's blip: pitched per element at play time. */
  'y-blip': () => normal(tone(0.09, () => 880, (t) => hit(t) * Math.exp(-t * 6)), 0.8),
  /** Out of runes: a dull, dry knock. */
  'y-dry': () => normal(tone(0.12, (t) => 210 - 90 * t, (t) => hit(t) * Math.exp(-t * 8))),
  'y-tick': () => normal(tone(0.03, () => 1800, (t) => Math.exp(-t * 5)), 0.6),

  // ---- stingers --------------------------------------------------------------------------------
  /** A wave begins: a low horn-like swell. */
  'y-wave': () => normal(mix(
    tone(1.1, () => 110, (t) => Math.min(1, t * 6) * Math.pow(1 - t, 1.4), saw),
    tone(1.1, () => 165, (t) => 0.7 * Math.min(1, t * 6) * Math.pow(1 - t, 1.4), saw),
    tone(1.1, () => 220, (t) => 0.4 * Math.min(1, t * 4) * Math.pow(1 - t, 1.6)),
  )),
  /** Cleared: a rising little fanfare of bells. */
  'y-clear': () => {
    const o = buf(1.1);
    [523.3, 659.3, 784, 1046.5].forEach((f, k) => {
      const b = bell(0.7, f, [[1, 1, 5], [2, 0.4, 8], [3.01, 0.2, 12]]), at = Math.floor(k * 0.11 * SR);
      for (let i = 0; i < b.length && at + i < o.length; i++) o[at + i] += b[i] * 0.5;
    });
    return normal(o);
  },
  /** Everyone down: a falling, tired slide. */
  'y-lose': () => normal(mix(
    tone(1.2, (t) => 330 * Math.pow(0.42, t), (t) => Math.min(1, t * 30) * Math.pow(1 - t, 1.6), saw),
    tone(1.2, (t) => 247 * Math.pow(0.42, t), (t) => 0.7 * Math.min(1, t * 30) * Math.pow(1 - t, 1.6)),
  )),
  /** A bowstring: a quick pluck and a thrum. */
  'y-string': () => normal(mix(
    tone(0.2, (t) => 300 - 90 * t, (t) => hit(t) * Math.exp(-t * 9), saw),
    tone(0.2, () => 620, (t) => 0.3 * hit(t) * Math.exp(-t * 16)),
  )),
};

export const SYNTH_IDS: readonly string[] = Object.keys(MAKERS);
/** Clips only the Sound Lab's versions use: the game doesn't spend its load on them. */
export const LAB_ONLY = /^y-(full-.+|life-(bloom|wave|veil)|pulse-flow|canopy-open|grace-flow)$/;

/** Renders one synth clip (the same every time), or null if there's no such clip. */
export function renderSynth(id: string): Float32Array | null {
  const f = MAKERS[id];
  if (!f) return null;
  let seed = 7;
  for (let i = 0; i < id.length; i++) seed = Math.imul(seed ^ id.charCodeAt(i), 0x01000193);
  const out = f(seeded(seed));
  for (let i = 0; i < out.length; i++) out[i] = clamp(out[i], -1, 1);
  return out;
}

/** Which clips are seamless loops (their ends join). */
export const SYNTH_LOOPS: ReadonlySet<string> = new Set(['y-pulse-flow', 'y-canopy-flow', 'y-grace-flow', 'y-plasma-core', 'y-plasma-edge', 'y-life-breath', 'y-life-veil', 'y-flow', 'y-buzz', 'y-arcane', 'y-shimmer', 'y-life', 'y-shield', 'y-steam', 'y-frost-wind', 'y-frost-crackle', 'y-arc-current', 'y-arc-sparks']);
