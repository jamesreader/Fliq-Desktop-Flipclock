import { describe, it, expect, vi, afterEach } from 'vitest';
import { nextSunEvent, weatherEmoji, weatherKind, startClock, parseTemplate } from '../src/clock';
import { validateSettings } from '../src/settings';
import { fetchWeather, readWeatherCache, weatherKey, WEATHER_CACHE_KEY } from '../src/weather';

afterEach(() => { vi.useRealTimers(); localStorage.clear(); });
const sun = { sunrise: '2026-09-20T06:00:00Z', sunset: '2026-09-20T18:00:00Z', nextSunrise: '2026-09-21T06:01:00Z' };

describe('clock lifecycle and sun events', () => {
  it('owns one timer and clears it on unmount', () => {
    vi.useFakeTimers();
    const update = vi.fn();
    const cleanup = startClock(update);
    expect(update).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(1);
    cleanup(); vi.advanceTimersByTime(5000);
    expect(vi.getTimerCount()).toBe(0);
    expect(update).toHaveBeenCalledOnce();
  });
  it('resynchronizes after a large clock jump without replaying missed ticks', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-20T12:00:00Z'));
    const update = vi.fn();
    const cleanup = startClock(update);
    vi.setSystemTime(new Date('2026-09-23T12:00:00Z'));
    vi.advanceTimersByTime(1000);
    expect(update).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenLastCalledWith(Date.now());
    cleanup();
  });
  it('handles persisted ISO dates and numeric timestamps identically', () => {
    const now = Date.parse('2026-09-20T12:00:00Z');
    const numeric = Object.fromEntries(Object.entries(sun).map(([key, value]) => [key, Date.parse(value)]));
    expect(weatherEmoji('Clear', sun, now)).toBe('☀️');
    expect(weatherEmoji('Clear', numeric, now)).toBe('☀️');
    expect(nextSunEvent(sun, now)).toEqual(nextSunEvent(numeric, now));
  });
  it('selects tomorrow after sunset and never returns past events', () => {
    expect(nextSunEvent(sun, Date.parse('2026-09-20T22:00:00Z')).time).toBe(Date.parse(sun.nextSunrise));
    expect(nextSunEvent(sun, Date.parse('2026-09-22T22:00:00Z'))).toBeNull();
  });
  it('gives storms priority over rain and cloud keywords', () => {
    expect(weatherEmoji('Cloudy with thunderstorms and rain', sun)).toBe('⛈️');
  });
  it('parses all existing template types and preserves text spaces', () => {
    expect(parseTemplate('$FLIPTIME(HH:mm) $TEXT( ) $TIME(dddd) $WEATHER(nextSun)')).toEqual([
      { type: 'FLIPTIME', value: 'HH:mm' }, { type: 'TEXT', value: ' ' },
      { type: 'TIME', value: 'dddd' }, { type: 'WEATHER', value: 'nextSun' },
    ]);
  });
});

describe('settings validation', () => {
  it.each([{ seperatorString: 12 }, { clockTextSize: -1 }, { clockScale: 1.5 },
    { alwaysOnTop: 'false' }, { lang: 'invalid' }, { weatherUnit: 'K' }, [], null,
    { format: null }, { unknown: true }, { secondRowGap: Infinity }])('rejects malformed settings %j', input => {
    expect(() => validateSettings(input)).toThrow();
  });
  it('validates a complete file before returning entries to write', () => {
    expect(() => validateSettings({ format: '$TIME(HH:mm)', seperatorString: 5 })).toThrow();
    expect(validateSettings({ format: '$TIME(HH:mm)', clockTextSize: 26, secondRowEnabled: false })).toHaveLength(3);
  });
  it('ignores legacy backgroundBlur and autostart keys on import', () => {
    expect(validateSettings({ backgroundBlur: 21, autostart: 'false', format: '$TIME(HH:mm)' })).toEqual([['format', '$TIME(HH:mm)']]);
  });
});

describe('weather requests and caching', () => {
  const response = value => ({ ok: true, json: async () => value });
  const weather = { current_condition: [{ temp_C: '20', temp_F: '68' }], nearest_area: [{ latitude: '40', longitude: '-105' }] };
  it('fetches tomorrow explicitly and stores normalized timestamps', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(weather))
      .mockResolvedValueOnce(response({ status: 'OK', results: sun }))
      .mockResolvedValueOnce(response({ status: 'OK', results: { sunrise: sun.nextSunrise } }));
    const result = await fetchWeather('Denver', 'en', new AbortController().signal, fetcher, new Date(2026, 8, 20, 12).getTime());
    expect(fetcher.mock.calls[2][0]).toContain('date=2026-09-21');
    expect(result.sun.nextSunrise).toBe(Date.parse(sun.nextSunrise));
    expect(result.current.temp_F).toBe('68');
  });
  it('keeps weather when the sun service fails', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(weather)).mockRejectedValue(new Error('offline'));
    const result = await fetchWeather('', 'en', new AbortController().signal, fetcher);
    expect(result.current.temp_C).toBe('20'); expect(result.sun).toBeNull();
  });
  it('rejects HTTP errors and cancelled results', async () => {
    await expect(fetchWeather('', 'en', new AbortController().signal, async () => ({ ok: false, status: 503 }))).rejects.toThrow('503');
    const controller = new AbortController(); controller.abort();
    await expect(fetchWeather('', 'en', controller.signal, async () => response(weather))).rejects.toThrow();
  });
  it('does not reuse cache for a different location or language', () => {
    const key = weatherKey('Denver', 'en');
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({ key, fetchedAt: Date.now(), current: weather.current_condition[0] }));
    expect(readWeatherCache(localStorage, key)).not.toBeNull();
    expect(readWeatherCache(localStorage, weatherKey('Berlin', 'de'))).toBeNull();
  });
});

describe('weather kinds', () => {
  const sun = { sunrise: '2026-09-20T06:00:00Z', sunset: '2026-09-20T18:00:00Z', nextSunrise: '2026-09-21T06:01:00Z' };
  it.each([['Light rain shower', 'rain'], ['Partly cloudy', 'partly-day'], ['Overcast', 'cloud'], ['Mist', 'fog'],
    ['Heavy snow', 'snow'], ['Thundery outbreaks', 'storm'], ['Sunny', 'sun'], ['', 'thermometer']])('%s -> %s', (desc, kind) => {
    expect(weatherKind(desc, sun, Date.parse('2026-09-20T12:00:00Z'))).toBe(kind);
  });
  it('uses night kinds after sunset and tags sun events', () => {
    expect(weatherKind('Clear', sun, Date.parse('2026-09-20T22:00:00Z'))).toBe('moon');
    expect(nextSunEvent(sun, Date.parse('2026-09-20T12:00:00Z')).kind).toBe('sunset');
  });
});
