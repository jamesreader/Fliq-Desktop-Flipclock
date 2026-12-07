// Flip sound voices, synthesized from scratch: noise bursts through filters and short damped tones.
// Pure functions of a seeded random source, so a test can render one exactly; flipSound.js plays them.

export const RATE = 48000;
export const DEFAULT_VOICE = 'tick';
const FLOOR = 1e-4; // where envelopes start and end (-80 dB)
const TAIL = .1; // room after the last onset for every voice's decay

// xorshift32: a small seeded random source in [0, 1).
export function randomSource(seed = Math.random() * 2 ** 32) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5; state >>>= 0;
    return state / 2 ** 32;
  };
}

// A biquad as Web Audio defines its 'bandpass' (RBJ, 0 dB peak); 'highpass' and 'lowpass' take a plain Q.
function biquad(type, freq, q) {
  const w = 2 * Math.PI * Math.min(freq, RATE * .45) / RATE, cos = Math.cos(w), alpha = Math.sin(w) / (2 * q);
  const [b0, b1, b2] = type === 'bandpass' ? [alpha, 0, -alpha]
    : type === 'highpass' ? [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2]
      : [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
  const a0 = 1 + alpha, a1 = -2 * cos / a0, a2 = (1 - alpha) / a0;
  const [n0, n1, n2] = [b0 / a0, b1 / a0, b2 / a0];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => {
    const y = n0 * x + n1 * x1 + n2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}

// Web Audio-style gain envelope: exponential from FLOOR up to `peak` over `attack`, down to FLOOR at `decay`.
function envelope(t, peak, attack, decay) {
  if (t < attack) return FLOOR * (peak / FLOOR) ** (t / attack);
  if (t < decay) return peak * (FLOOR / peak) ** ((t - attack) / (decay - attack));
  return FLOOR;
}

function span(clip, at, seconds) {
  const start = Math.max(0, Math.round(at * RATE));
  return [start, Math.min(clip.length - start, Math.round(seconds * RATE))];
}

// White noise through `filters`, shaped by the envelope.
function noise(clip, at, { gain, attack = .0015, decay, filters, random, tail = .02 }) {
  const chain = filters.map(([type, freq, q]) => biquad(type, freq, q));
  const [start, count] = span(clip, at, decay + tail);
  for (let i = 0; i < count; i++) {
    let x = random() * 2 - 1;
    for (const filter of chain) x = filter(x);
    clip[start + i] += x * envelope(i / RATE, gain, attack, decay);
  }
}

// A sine gliding (exponentially) from `freq` to `to` over the decay.
function tone(clip, at, { gain, freq, to = freq, attack = .002, decay, tail = .01 }) {
  const [start, count] = span(clip, at, decay + tail);
  let phase = 0;
  for (let i = 0; i < count; i++) {
    const t = i / RATE;
    clip[start + i] += Math.sin(phase) * envelope(t, gain, attack, decay);
    phase += 2 * Math.PI * (t < decay ? freq * (to / freq) ** (t / decay) : to) / RATE;
  }
}

// Each voice: land (the flap hits the stack), settle (the small knock after its bounce; optional), light
// (one fast step of a roll), lead: how long before the landing its sound starts, and gain: evens out
// loudness between voices. Arguments: the clip,
// the onset in seconds, the level (from the volume), a pitch factor (a little different every flap) and
// the random source.
export const VOICES = {
  // A papery flap: a breath of air as it falls, a light tap as it lands.
  card: {
    lead: .03,
    gain: 1.6,
    land(clip, at, level, pitch, random) {
      noise(clip, at - .03, { gain: .08 * level, attack: .028, decay: .05, filters: [['bandpass', 900 * pitch, .5]], random });
      noise(clip, at, { gain: .42 * level, attack: .0008, decay: .02,
        filters: [['bandpass', 2900 * pitch, .7], ['highpass', 1200, .7]], random });
    },
    settle(clip, at, level, pitch, random) {
      noise(clip, at, { gain: .1 * level, attack: .0005, decay: .01, filters: [['bandpass', 3800 * pitch, 1]], random });
    },
    light(clip, at, level, pitch, random) {
      noise(clip, at, { gain: .22 * level, attack: .0008, decay: .014,
        filters: [['bandpass', 2900 * pitch, .7], ['highpass', 1200, .7]], random });
    },
  },
  // A clock's tick: a crisp click with a short, bright ring, and nothing below 1.5 kHz.
  tick: {
    land(clip, at, level, pitch, random) {
      noise(clip, at, { gain: .55 * level, attack: .0003, decay: .006, tail: .002, filters: [['highpass', 1800, .7]], random });
      tone(clip, at, { gain: .07 * level, freq: 3900 * pitch, attack: .0004, decay: .022 });
      tone(clip, at, { gain: .05 * level, freq: 2400 * pitch, attack: .0004, decay: .012 });
    },
    light(clip, at, level, pitch, random) {
      noise(clip, at, { gain: .33 * level, attack: .0003, decay: .004, tail: .002, filters: [['highpass', 1800, .7]], random });
      tone(clip, at, { gain: .04 * level, freq: 3900 * pitch, attack: .0004, decay: .016 });
    },
  },
  // A muted pat, like a fingertip on a desk.
  soft: {
    gain: 1.8,
    land(clip, at, level, pitch, random) {
      noise(clip, at, { gain: .5 * level, attack: .002, decay: .024, filters: [['bandpass', 1100 * pitch, .6]], random });
      noise(clip, at, { gain: .15 * level, attack: .001, decay: .01, filters: [['bandpass', 2400 * pitch, 1]], random });
    },
    settle(clip, at, level, pitch, random) {
      noise(clip, at, { gain: .13 * level, attack: .002, decay: .014, filters: [['bandpass', 1200 * pitch, .6]], random });
    },
    light(clip, at, level, pitch, random) {
      noise(clip, at, { gain: .25 * level, attack: .002, decay: .016, filters: [['bandpass', 1100 * pitch, .6]], random });
    },
  },
  // A small wooden block: a bright tok with a short ring.
  wood: {
    gain: 1.7,
    land(clip, at, level, pitch, random) {
      tone(clip, at, { gain: .1 * level, freq: 1500 * pitch, attack: .0006, decay: .04 });
      tone(clip, at, { gain: .045 * level, freq: 4100 * pitch, attack: .0004, decay: .018 });
      noise(clip, at, { gain: .18 * level, attack: .0002, decay: .003, tail: .002, filters: [['highpass', 2000, .7]], random });
    },
    settle(clip, at, level, pitch, random) {
      tone(clip, at, { gain: .03 * level, freq: 1590 * pitch, attack: .0006, decay: .025 });
      noise(clip, at, { gain: .05 * level, attack: .0002, decay: .002, tail: .002, filters: [['highpass', 2000, .7]], random });
    },
    light(clip, at, level, pitch, random) {
      tone(clip, at, { gain: .05 * level, freq: 1500 * pitch, attack: .0006, decay: .025 });
      noise(clip, at, { gain: .09 * level, attack: .0002, decay: .003, tail: .002, filters: [['highpass', 2000, .7]], random });
    },
  },
  // A watch escapement: a tiny metallic double tick.
  watch: {
    gain: 1.4,
    land(clip, at, level, pitch, random) {
      escapement(clip, at, level, pitch, random);
      escapement(clip, at + .026, .55 * level, pitch * 1.08, random);
    },
    light(clip, at, level, pitch, random) {
      escapement(clip, at, .5 * level, pitch, random);
    },
  },
  // A station's split-flap board: a quick flutter of flaps running into the landing.
  board: {
    lead: .045,
    gain: 2,
    land(clip, at, level, pitch, random) {
      [[-.045, .25], [-.031, .38], [-.019, .55], [-.009, .75], [0, 1]].forEach(([offset, gain], index) =>
        flutter(clip, at + offset + (index < 4 ? (random() - .5) * .003 : 0), gain * level, pitch * (1 + index * .04), random));
    },
    settle(clip, at, level, pitch, random) {
      flutter(clip, at, .18 * level, pitch * 1.1, random);
    },
    light(clip, at, level, pitch, random) {
      flutter(clip, at, .45 * level, pitch, random);
    },
  },
  // The first Fliq sound: a plastic clack with a knock under it.
  clack: {
    land(clip, at, level, pitch, random) {
      noise(clip, at, { gain: .6 * level, decay: .05, filters: [['bandpass', 2500 * pitch, .9]], random });
      tone(clip, at, { gain: .35 * level, freq: 300 * pitch, to: 165 * pitch, decay: .06 });
    },
    settle(clip, at, level, pitch, random) {
      noise(clip, at, { gain: .14 * level, decay: .025, filters: [['bandpass', 3300 * pitch, 1.3]], random });
    },
    light(clip, at, level, pitch, random) {
      noise(clip, at, { gain: .27 * level, decay: .028, filters: [['bandpass', 2500 * pitch, .9]], random });
    },
  },
};

function escapement(clip, at, level, pitch, random) {
  noise(clip, at, { gain: .9 * level, attack: .0002, decay: .006, tail: .003, filters: [['bandpass', 5200 * pitch, 5]], random });
  tone(clip, at, { gain: .025 * level, freq: 6400 * pitch, attack: .0003, decay: .012 });
}

function flutter(clip, at, level, pitch, random) {
  noise(clip, at, { gain: .5 * level, attack: .0003, decay: .009, tail: .004, filters: [['bandpass', 2300 * pitch, 1.4]], random });
  tone(clip, at, { gain: .04 * level, freq: 1700 * pitch, attack: .0004, decay: .012 });
}

// One flap's sound as mono samples at RATE, and how long before the landing they begin. settle: seconds
// from the landing to the settle knock. light: one fast step of a roll. volume: 0-1.
export function renderFlap(id, { volume, settle = 0, light = false, random = randomSource() }) {
  const voice = VOICES[id] ?? VOICES[DEFAULT_VOICE];
  const level = Math.max(0, volume) ** 1.5 * (voice.gain ?? 1);
  const pitch = 1 + (random() - .5) * .12; // no two flaps sound quite alike
  const lead = light ? 0 : voice.lead ?? 0;
  const settles = !light && settle > 0 && Boolean(voice.settle);
  const clip = new Float32Array(Math.ceil((lead + (settles ? settle : 0) + TAIL) * RATE));
  if (level > 0) {
    if (light) voice.light(clip, 0, level, pitch, random);
    else {
      voice.land(clip, lead, level, pitch, random);
      if (settles) voice.settle(clip, lead + settle, level, pitch, random);
    }
  }
  let end = clip.length;
  while (end > 0 && Math.abs(clip[end - 1]) < 1e-5) end--;
  return { samples: clip.subarray(0, end), lead };
}
