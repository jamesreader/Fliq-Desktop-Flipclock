import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider, createStore } from 'jotai';
import { MantineProvider } from '@mantine/core';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ATOMS } from '../src/pages/atoms';
import { ColorField } from '../src/pages/settings/controls';

let root, container, store, input;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  container = document.createElement('div'); document.body.appendChild(container);
  root = createRoot(container); store = createStore();
  store.set(ATOMS.TEXT_COLOR, '#fafafaff');
  act(() => root.render(<Provider store={store}><MantineProvider>
    <ColorField label="Text color" atom={ATOMS.TEXT_COLOR} /></MantineProvider></Provider>));
  input = container.querySelector('input');
});
afterEach(() => { act(() => root.unmount()); container.remove(); localStorage.clear(); });
const type = text => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const blur = () => act(() => { input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });

it('does not commit short hex forms while typing', () => {
  for (const text of ['#f', '#ff', '#ff0', '#ff00', '#ff000']) { type(text); expect(store.get(ATOMS.TEXT_COLOR)).toBe('#fafafaff'); }
  type('#ff0000');
  expect(store.get(ATOMS.TEXT_COLOR)).toBe('#ff0000ff');
});
it('applies a short form on blur and reverts invalid input', () => {
  type('#0f0'); blur();
  expect(store.get(ATOMS.TEXT_COLOR)).toBe('#00ff00ff');
  expect(input.value).toBe('#00ff00ff');
  type('#12'); blur();
  expect(store.get(ATOMS.TEXT_COLOR)).toBe('#00ff00ff');
  expect(input.value).toBe('#00ff00ff');
});
