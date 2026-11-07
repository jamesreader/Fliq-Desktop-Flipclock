import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import useWeather from '../src/useWeather';
import { weatherKey, WEATHER_CACHE_KEY } from '../src/weather';
let root, host, value, requests;
function Harness({ enabled = true, location = 'Denver', language = 'en' }) {
  value = useWeather(enabled, location, language);
  return null;
}
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers(); localStorage.clear();
  host = document.createElement('div'); root = createRoot(host);
  requests = [];
  vi.stubGlobal('fetch', vi.fn((url, options) => new Promise(resolve => requests.push({ url, ...options, resolve }))));
});
afterEach(() => { act(() => root.unmount()); vi.unstubAllGlobals(); vi.useRealTimers(); localStorage.clear(); });
it('makes no request when no visible template needs weather', async () => {
  await act(async () => root.render(<Harness enabled={false} />));
  expect(fetch).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
it('reuses a fresh cache and does not refetch on ordinary rerenders', async () => {
  const cache = { key: weatherKey('Denver', 'en'), fetchedAt: Date.now(), current: { temp_C: '20' }, sun: null };
  localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(cache));
  await act(async () => root.render(<Harness />));
  expect(value).toEqual(cache);
  await act(async () => root.render(<Harness />));
  expect(fetch).not.toHaveBeenCalled();
});
it('aborts old requests and prevents late responses overwriting a new location', async () => {
  await act(async () => root.render(<Harness />));
  await act(async () => root.render(<Harness location="Berlin" />));
  expect(requests[0].signal.aborted).toBe(true);
  await act(async () => requests[1].resolve({ ok: true, json: async () => ({ current_condition: [{ temp_C: '10', temp_F: '50' }] }) }));
  await act(async () => requests[0].resolve({ ok: true, json: async () => ({ current_condition: [{ temp_C: '30', temp_F: '86' }] }) }));
  expect(value.key).toBe(weatherKey('Berlin', 'en'));
  expect(value.current.temp_C).toBe('10');
});
it('times out a stalled request and aborts on unmount', async () => {
  await act(async () => root.render(<Harness />));
  await act(async () => vi.advanceTimersByTime(15000));
  expect(requests[0].signal.aborted).toBe(true);
  await act(async () => root.render(<Harness location="Berlin" />));
  await act(async () => root.render(null));
  expect(requests[1].signal.aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});
