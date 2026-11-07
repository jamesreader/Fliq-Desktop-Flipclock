import { useEffect, useState } from 'react';
import { fetchWeather, readWeatherCache, weatherKey, WEATHER_CACHE_KEY, WEATHER_TTL } from './weather';

export default function useWeather(enabled, location, language) {
  const key = weatherKey(location, language);
  const [snapshot, setSnapshot] = useState(() => readWeatherCache(localStorage, key));
  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let nextTimer;
    let timeout;
    let controller;
    const cached = readWeatherCache(localStorage, key);
    setSnapshot(cached);
    async function refresh() {
      controller = new AbortController();
      timeout = setTimeout(() => controller.abort(), 15000);
      let delay = WEATHER_TTL;
      try {
        const result = await fetchWeather(location, language, controller.signal);
        if (!disposed) {
          setSnapshot(result);
          try { localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(result)); } catch { /* cache is optional */ }
        }
      } catch (error) {
        delay = 60000;
        if (!disposed) console.warn('Weather refresh failed; keeping cached data.', error);
      } finally {
        clearTimeout(timeout);
        if (!disposed) nextTimer = setTimeout(refresh, delay);
      }
    }
    const remaining = cached ? WEATHER_TTL - (Date.now() - cached.fetchedAt) : 0;
    if (remaining > 0 && remaining <= WEATHER_TTL) nextTimer = setTimeout(refresh, remaining);
    else refresh();
    return () => {
      disposed = true;
      clearTimeout(nextTimer);
      clearTimeout(timeout);
      controller?.abort();
    };
  }, [enabled, key, location, language]);
  return enabled && snapshot?.key === key ? snapshot : null;
}
