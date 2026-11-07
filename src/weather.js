import dayjs from 'dayjs';

export const WEATHER_TTL = 10 * 60 * 1000;
export const WEATHER_CACHE_KEY = 'fliq-weather-cache-v1';

export function weatherKey(location, language) {
  return JSON.stringify([location.trim(), language]);
}

export function readWeatherCache(storage, key) {
  try {
    const entry = JSON.parse(storage.getItem(WEATHER_CACHE_KEY));
    return entry?.key === key && Number.isFinite(entry.fetchedAt) &&
      entry.current && typeof entry.current === 'object' ? entry : null;
  } catch { return null; }
}

export async function fetchWeather(location, language, signal, fetcher = fetch, now = Date.now()) {
  async function json(url) {
    const response = await fetcher(url, { signal });
    if (!response.ok) throw new Error(`Weather service returned ${response.status}`);
    return response.json();
  }
  const data = await json(`https://wttr.in/${encodeURIComponent(location.trim())}?format=j1&lang=${encodeURIComponent(language)}`);
  const current = data.current_condition?.[0];
  if (!current || current.temp_C == null || current.temp_F == null) throw new Error('Invalid weather response');
  const area = data.nearest_area?.[0];
  let sun = null;
  if (area?.latitude != null && area?.longitude != null) {
    try {
      const url = `https://api.sunrise-sunset.org/json?lat=${encodeURIComponent(area.latitude)}&lng=${encodeURIComponent(area.longitude)}&formatted=0`;
      const [today, tomorrow] = await Promise.all([0, 1].map(offset =>
        json(`${url}&date=${dayjs(now).add(offset, 'day').format('YYYY-MM-DD')}`)));
      if (today.status === 'OK' && tomorrow.status === 'OK') {
        const times = [today.results.sunrise, today.results.sunset, tomorrow.results.sunrise].map(value => new Date(value).getTime());
        if (times.every(Number.isFinite)) sun = { sunrise: times[0], sunset: times[1], nextSunrise: times[2] };
      }
    } catch (error) {
      if (signal.aborted) throw error;
      // A sun-service outage must not discard successfully fetched weather.
    }
  }
  if (signal.aborted) throw new Error('Weather request cancelled');
  return { key: weatherKey(location, language), fetchedAt: now, current, sun };
}
