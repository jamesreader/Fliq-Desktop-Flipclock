// Synthesized flap sounds (Web Audio): a clack when a flap lands, a softer tick as it settles after the
// bounce, and a light click for each fast step of a roll. Nothing to load; the context starts on first use.
let context = null, noise = null;

function audio() {
  if (!context) {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context) return null;
    context = new Context();
    noise = context.createBuffer(1, Math.round(context.sampleRate * .5), context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (context.state === 'suspended') context.resume().catch(() => {});
  return context;
}

// A band of noise with a sharp attack: the plastic snap.
function snap(c, at, { gain, freq, q, decay }) {
  const source = c.createBufferSource(); source.buffer = noise;
  const band = c.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = freq; band.Q.value = q;
  const envelope = c.createGain();
  envelope.gain.setValueAtTime(.0001, at);
  envelope.gain.exponentialRampToValueAtTime(gain, at + .0015);
  envelope.gain.exponentialRampToValueAtTime(.0001, at + decay);
  source.connect(band).connect(envelope).connect(c.destination);
  source.start(at, Math.random() * .4, decay + .02);
}

// A short falling tone under the snap: the body of the card hitting the stack.
function knock(c, at, { gain, freq, decay }) {
  const tone = c.createOscillator();
  tone.frequency.setValueAtTime(freq, at); tone.frequency.exponentialRampToValueAtTime(freq * .55, at + decay);
  const envelope = c.createGain();
  envelope.gain.setValueAtTime(.0001, at);
  envelope.gain.exponentialRampToValueAtTime(gain, at + .002);
  envelope.gain.exponentialRampToValueAtTime(.0001, at + decay);
  tone.connect(envelope).connect(c.destination);
  tone.start(at); tone.stop(at + decay + .01);
}

// land / settle: seconds from now. light: a fast roll step (no knock, no settle).
export function flapSound({ land, settle, volume, light = false }) {
  if (!(volume > 0)) return;
  const c = audio();
  if (!c) return;
  const at = c.currentTime + Math.max(0, land), level = volume ** 1.5 * (light ? .45 : 1);
  const pitch = 1 + (Math.random() - .5) * .12; // no two flaps sound quite alike
  snap(c, at, { gain: .6 * level, freq: 2500 * pitch, q: .9, decay: light ? .028 : .05 });
  if (light) return;
  knock(c, at, { gain: .35 * level, freq: 300 * pitch, decay: .06 });
  if (settle > 0) snap(c, at + settle, { gain: .14 * level, freq: 3300 * pitch, q: 1.3, decay: .025 });
}
