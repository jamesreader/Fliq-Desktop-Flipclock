import { describe, expect, it } from 'vitest';
import { FLIP_VOICES } from '../src/definitions';
import { DEFAULT_VOICE, RATE, VOICES, randomSource, renderFlap } from '../src/flipVoices';

// Share of the energy below `cutoff` Hz, from a plain DFT of the clip.
function lowShare(samples, cutoff) {
  const n = samples.length;
  let low = 0, total = 0;
  for (let k = 1; k < n / 2; k++) {
    const freq = k * RATE / n;
    if (freq > 8000) break;
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) {
      const angle = 2 * Math.PI * k * i / n;
      re += samples[i] * Math.cos(angle); im -= samples[i] * Math.sin(angle);
    }
    const power = re * re + im * im;
    total += power;
    if (freq < cutoff) low += power;
  }
  return low / total;
}
const rms = samples => Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
const peak = samples => samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
const render = (id, options = {}) => renderFlap(id, { volume: 1, settle: .12, random: randomSource(7), ...options });

describe('flip sound voices', () => {
  it('has a voice for every choice in the settings, ticking by default', () => {
    expect(FLIP_VOICES.map(voice => voice.id).sort()).toEqual(Object.keys(VOICES).sort());
    expect(DEFAULT_VOICE).toBe('tick');
    expect(FLIP_VOICES[0].id).toBe('tick');
  });

  it('renders every voice, landing and rolling, as clean samples', () => {
    for (const id of Object.keys(VOICES)) {
      for (const light of [false, true]) {
        const { samples, lead } = render(id, { light });
        expect(samples.length).toBeGreaterThan(RATE * .005);
        expect(samples.length).toBeLessThan(RATE * .4);
        expect(samples.every(Number.isFinite)).toBe(true);
        expect(peak(samples)).toBeGreaterThan(.01);
        expect(peak(samples)).toBeLessThan(1);
        if (light) expect(lead).toBe(0);
      }
    }
  });

  it('is the same sound for the same random source, and nothing at zero volume', () => {
    expect(render('card').samples).toEqual(render('card').samples);
    expect(renderFlap('tick', { volume: 0, settle: .12 }).samples.length).toBe(0);
  });

  it('starts the sound early for voices that lead into the landing', () => {
    expect(render('card').lead).toBeGreaterThan(0);
    expect(render('board').lead).toBeGreaterThan(0);
    expect(render('tick').lead).toBe(0);
  });

  it('keeps the tick free of bass, unlike the first clack', () => {
    expect(lowShare(render('tick').samples, 600)).toBeLessThan(.02);
    expect(lowShare(render('clack').samples, 600)).toBeGreaterThan(.2);
  });

  it('makes every new voice quieter than the first clack', () => {
    const clack = rms(render('clack').samples);
    for (const id of Object.keys(VOICES).filter(id => id !== 'clack')) expect(rms(render(id).samples)).toBeLessThan(clack);
  });
});
