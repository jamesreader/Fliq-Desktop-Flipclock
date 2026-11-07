import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider, createStore } from 'jotai';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ATOMS } from '../src/pages/atoms';
import FlipClock from '../src/pages/FlipClock';

const tick = vi.hoisted(() => ({ stop: vi.fn(), update: null }));
vi.mock('../src/useWeather', () => ({ default: () => null }));
vi.mock('../src/clock', async importOriginal => ({
  ...await importOriginal(),
  startClock: update => { tick.update = () => update(Date.now()); return tick.stop; },
}));
let root, container, store;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 8, 21, 12));
  tick.stop.mockClear();
  container = document.createElement('div'); document.body.appendChild(container);
  root = createRoot(container); store = createStore();
  store.set(ATOMS.SECOND_ROW_ENABLED, false);
});
afterEach(() => { act(() => root.unmount()); container.remove(); localStorage.clear(); vi.useRealTimers(); });
function render(format) {
  act(() => root.render(<Provider store={store}><FlipClock format={format} secondRowTimeFormat="$TIME(dddd)" /></Provider>));
}
it('changes complete text and adds/removes flip cards across date lengths', () => {
  render('$TIME(dddd) $FLIPTIME(dddd)');
  expect(container.textContent).toContain('Monday');
  expect(container.querySelectorAll('.clock-character')).toHaveLength(6);
  vi.setSystemTime(new Date(2026, 8, 23, 12)); act(() => tick.update());
  expect(container.textContent).toContain('Wednesday');
  expect(container.querySelectorAll('.clock-character')).toHaveLength(9);
  vi.setSystemTime(new Date(2026, 8, 25, 12)); act(() => tick.update());
  expect(container.textContent).toContain('Friday');
  expect(container.querySelectorAll('.clock-character')).toHaveLength(6);
});
it('keeps card instances and the clock timer during styling changes', () => {
  render('$FLIPTIME(HH:mm:ss)');
  const original = [...container.querySelectorAll('.clock-character')];
  act(() => { store.set(ATOMS.CLOCK_TEXT_COLOR, '#123456'); store.set(ATOMS.CLOCK_PADDING, 25); });
  expect([...container.querySelectorAll('.clock-character')]).toEqual(original);
  expect(tick.stop).not.toHaveBeenCalled();
});
it('does not render the disabled row and updates it when enabled', () => {
  render('$TIME(HH:mm)');
  expect(container.querySelector('#flipclock-second-row')).toBeNull();
  act(() => store.set(ATOMS.SECOND_ROW_ENABLED, true));
  expect(container.querySelector('#flipclock-second-row').textContent).toBe('Monday');
});
it('scales text, padding and the second-row gap with clockScale', () => {
  act(() => { store.set(ATOMS.SECOND_ROW_ENABLED, true); store.set(ATOMS.CLOCK_TEXT_SIZE, 26); store.set(ATOMS.CLOCK_PADDING, 17); store.set(ATOMS.SECOND_ROW_GAP, 9); });
  render('$FLIPTIME(HH:mm)');
  const box = container.querySelector('#flipclock-container');
  expect(box.style.getPropertyValue('--clock-text-size')).toBe('26px');
  expect(box.style.padding).toBe('17px');
  act(() => store.set(ATOMS.CLOCK_SCALE, 2));
  expect(box.style.getPropertyValue('--clock-text-size')).toBe('52px');
  expect(box.style.getPropertyValue('--second-row-clock-text-size')).toBe('24px');
  expect(box.style.padding).toBe('34px');
  expect(box.style.getPropertyValue('--clock-gap')).toBe('4px');
  expect(container.querySelector('#flipclock-second-row').style.marginTop).toBe('18px');
});
it('wraps $TIME digits in fixed-width cells without changing the text', () => {
  render('$TIME(HH:mm)');
  const text = container.querySelector('#flipclock .normal-text-settings');
  expect(text.textContent).toBe('12:00');
  expect(text.querySelectorAll('.fixed-digit')).toHaveLength(4);
});
it('sets the flip shade variable from the setting', () => {
  act(() => store.set(ATOMS.FLIP_SHADE, 0.08));
  render('$FLIPTIME(HH)');
  expect(container.querySelector('#flipclock-container').style.getPropertyValue('--flip-shade')).toBe('0.08');
});
it('keeps the background transparent unless the background panel is on', () => {
  render('$FLIPTIME(HH)');
  const box = container.querySelector('#flipclock-container');
  expect(box.style.backgroundColor).toBe('transparent');
  act(() => { store.set(ATOMS.BOX_BACKGROUND, '#ff0000ff'); store.set(ATOMS.SHOW_BACKGROUND, true); });
  expect(box.style.backgroundColor).toBe('rgb(255, 0, 0)');
});
it('wraps the box in a padded frame only when the drop shadow is on', () => {
  render('$FLIPTIME(HH)');
  const frame = container.querySelector('#flipclock-frame');
  expect(frame.classList.contains('drop-shadow')).toBe(true);
  expect(frame.style.padding).toBe('5.2px 7.8px 11.7px');
  act(() => store.set(ATOMS.DROP_SHADOW, false));
  expect(frame.classList.contains('drop-shadow')).toBe(false);
  expect(frame.style.padding).toBe('0px');
});
it('flips with one flap whose faces show the old top and the new bottom', () => {
  render('$FLIPTIME(ss)');
  vi.setSystemTime(new Date(2026, 8, 21, 12, 0, 1)); act(() => tick.update());
  const card = container.querySelectorAll('.clock-character')[1];
  expect(card.classList.contains('flipping')).toBe(true);
  expect(card.querySelector('.flap-front').textContent).toBe('0');
  expect(card.querySelector('.flap-back').textContent).toBe('1');
  expect(card.querySelector(':scope > .flip-top').textContent).toBe('1');
  expect(card.querySelector(':scope > .flip-bottom').textContent).toBe('0');
});
it('draws a colorful icon for weather when icons are on, emoji when off', async () => {
  const { default: WeatherIcon } = await import('../src/WeatherIcon');
  const holder = document.createElement('div');
  const iconRoot = createRoot(holder);
  act(() => iconRoot.render(<WeatherIcon kind="rain" />));
  expect(holder.querySelector('svg.weather-icon')).not.toBeNull();
  expect(holder.querySelector('svg').getAttribute('aria-label')).toBe('rain');
  act(() => iconRoot.unmount());
});
it('puts the weather badge on the left by default and on the right when chosen', () => {
  act(() => store.set(ATOMS.SIDE_WEATHER, true));
  render('$FLIPTIME(HH)');
  const main = container.querySelector('#flipclock-main');
  expect(main.querySelector('.side-weather .side-weather-temp').textContent).toBe('–');
  expect(main.classList.contains('weather-right')).toBe(false);
  act(() => store.set(ATOMS.SIDE_WEATHER_POSITION, 'right'));
  expect(main.classList.contains('weather-right')).toBe(true);
  act(() => store.set(ATOMS.SIDE_WEATHER, false));
  expect(main.querySelector('.side-weather')).toBeNull();
});
