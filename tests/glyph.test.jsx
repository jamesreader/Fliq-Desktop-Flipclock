import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import Glyph from '../src/Glyph';

const roots = [];
function render(element) {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(element));
  return { container };
}
afterEach(() => { roots.splice(0).forEach(root => act(() => root.unmount())); });

const lit = container => container.querySelectorAll('.glyph-lit > *').length;
const unlit = container => container.querySelectorAll('.glyph-unlit > *').length;

describe('card figures', () => {
  it('draws text as text', () => {
    const { container } = render(<span><Glyph char="7" /></span>);
    expect(container.textContent).toBe('7');
    expect(container.querySelector('svg')).toBeNull();
  });

  it('draws 7-segment digits with the right segments lit and the rest as ghosts', () => {
    const counts = { 0: 6, 1: 2, 2: 5, 3: 5, 4: 4, 5: 5, 6: 6, 7: 3, 8: 7, 9: 6 };
    for (const [digit, segments] of Object.entries(counts)) {
      const { container } = render(<span><Glyph char={digit} mode="segments" /></span>);
      expect(lit(container)).toBe(segments);
      expect(lit(container) + unlit(container)).toBe(7);
    }
  });

  it('draws 5x7 dot-matrix characters, every dot present', () => {
    const { container } = render(<span><Glyph char="8" mode="dots" /></span>);
    expect(lit(container)).toBe(17);
    expect(lit(container) + unlit(container)).toBe(35);
  });

  it('stacks a nixie tube\'s other nine cathodes behind the lit digit', () => {
    const { container } = render(<span><Glyph char="4" mode="cathodes" /></span>);
    const wires = [...container.querySelectorAll('.glyph-cathodes > span')].map(span => span.textContent);
    expect(wires.sort().join('')).toBe('012356789');
    expect(container.querySelector('.glyph-cathode-lit').textContent).toBe('4');
  });

  it('falls back to text for what a display cannot show', () => {
    const { container } = render(<span><Glyph char="M" mode="segments" /></span>);
    expect(container.textContent).toBe('M');
    const tube = render(<span><Glyph char="P" mode="cathodes" /></span>).container;
    expect(tube.textContent).toBe('P');
  });
});
