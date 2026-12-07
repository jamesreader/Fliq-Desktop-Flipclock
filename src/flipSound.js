// Flip sounds, synthesized by flipVoices.js. On Linux the app plays them itself (src-tauri/src/sound.rs),
// so they can go to one chosen output; where it cannot, Web Audio plays them on the system's output.
import { invoke } from '@tauri-apps/api/core';
import { RATE, renderFlap } from './flipVoices';

let native = true; // until the app says it cannot play them itself
let context = null;

// Whether flip sounds are wanted, and their output ('' = the system default). Resolves once applied.
export function routeSound(on, output) {
  return invoke('sound_use', { on, output }).then(() => { native = true; }, () => { native = false; });
}

// land: seconds from now to the landing; settle: from the landing to the settle knock. light: a fast
// step of a roll. voice: one of FLIP_VOICES.
export function flapSound({ land, settle, volume, light = false, voice }) {
  if (!(volume > 0)) return;
  const { samples, lead } = renderFlap(voice, { volume, settle, light });
  const at = Math.max(0, land - lead);
  if (!native) return webAudio(samples, at);
  const ints = Array.from(samples, sample => Math.round(Math.max(-1, Math.min(1, sample)) * 32767));
  invoke('sound_play', { at, samples: ints }).catch(() => { native = false; webAudio(samples, at); });
}

// One flap right away, on the chosen output, so a choice can be heard.
export function previewFlap({ voice, volume, output }) {
  return routeSound(true, output).then(() => flapSound({ land: .12, settle: .12, volume, voice }));
}

function webAudio(samples, at) {
  const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Context || !samples.length) return;
  context ??= new Context();
  if (context.state === 'suspended') context.resume().catch(() => {});
  const buffer = context.createBuffer(1, samples.length, RATE);
  buffer.copyToChannel(samples, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start(context.currentTime + at);
}
