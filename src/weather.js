import dayjs from 'dayjs';

export const WEATHER_TTL = 10 * 60 * 1000;
export const WEATHER_CACHE_KEY = 'fliq-weather-cache-v1';

// Where temperatures come from. wttr.in also supplies the condition, sun position and the coordinates
// the National Weather Service lookup starts from, so it is always fetched.
export const WEATHER_SOURCES = ['wttr', 'nws'];

// wttr.in keys keep their old shape so caches written before sources existed stay valid.
export function weatherKey(location, language, source = 'wttr') {
  const parts = [location.trim(), language];
  return JSON.stringify(source === 'wttr' ? parts : [...parts, source]);
}

// A location typed as coordinates ("35.0614,-106.1914"), or null.
export function parseCoordinates(location) {
  const match = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(String(location ?? ''));
  if (!match) return null;
  const lat = Number(match[1]), lon = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

const NWS = 'https://api.weather.gov';
// An automated station reports every 20-60 minutes; older than this and the next station is tried.
export const NWS_MAX_AGE = 2 * 60 * 60 * 1000;
const NWS_STATIONS_TRIED = 3;
// Grid point -> nearest stations. Stations don't move, so this is looked up once per location.
const nwsStations = new Map();

function nwsCelsius(quantity) {
  const value = quantity?.value;
  if (typeof value !== 'number' || !Number.isFinite(value) || quantity.qualityControl === 'X') return null;
  return String(quantity.unitCode ?? '').endsWith('degF') ? (value - 32) * 5 / 9 : value;
}

// Latest reading from the nearest US National Weather Service station with a fresh temperature,
// or null when none of the nearest few has one. Throws outside the US (the grid lookup 404s).
export async function fetchStationReading(lat, lon, json, signal, now = Date.now()) {
  const point = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  let stations = nwsStations.get(point);
  if (!stations) {
    const grid = await json(`${NWS}/points/${point}`);
    const list = await json(grid.properties.observationStations);
    stations = list.features.slice(0, NWS_STATIONS_TRIED)
      .map(({ properties }) => ({ id: properties.stationIdentifier, name: properties.name }));
    if (!stations.length) throw new Error('No weather stations near this location');
    nwsStations.set(point, stations);
  }
  for (const station of stations) {
    let reading;
    try {
      reading = (await json(`${NWS}/stations/${encodeURIComponent(station.id)}/observations/latest`)).properties;
    } catch (error) {
      if (signal.aborted) throw error;
      continue;
    }
    const temp = nwsCelsius(reading?.temperature);
    const observedAt = Date.parse(reading?.timestamp);
    if (temp == null || !Number.isFinite(observedAt) || now - observedAt > NWS_MAX_AGE) continue;
    // Wind chill or heat index when the station reports one; otherwise it feels like what it is.
    const feels = nwsCelsius(reading.windChill) ?? nwsCelsius(reading.heatIndex) ?? temp;
    return { id: station.id, name: station.name, observedAt, tempC: temp, feelsC: feels };
  }
  return null;
}

const toF = celsius => celsius * 9 / 5 + 32;

export function readWeatherCache(storage, key) {
  try {
    const entry = JSON.parse(storage.getItem(WEATHER_CACHE_KEY));
    return entry?.key === key && Number.isFinite(entry.fetchedAt) &&
      entry.current && typeof entry.current === 'object' ? entry : null;
  } catch { return null; }
}

export async function fetchWeather(location, language, signal, fetcher = fetch, now = Date.now(), source = 'wttr') {
  async function json(url) {
    const response = await fetcher(url, { signal });
    if (!response.ok) throw new Error(`Weather service returned ${response.status}`);
    return response.json();
  }
  const data = await json(`https://wttr.in/${encodeURIComponent(location.trim())}?format=j1&lang=${encodeURIComponent(language)}`);
  let current = data.current_condition?.[0];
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
  let station = null;
  if (source === 'nws') {
    const typed = parseCoordinates(location);
    const lat = typed?.lat ?? Number(area?.latitude), lon = typed?.lon ?? Number(area?.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      try {
        const reading = await fetchStationReading(lat, lon, json, signal, now);
        if (reading) {
          const { tempC, feelsC, ...rest } = reading;
          station = rest;
          current = { ...current, temp_C: String(Math.round(tempC)), temp_F: String(Math.round(toF(tempC))),
            FeelsLikeC: String(Math.round(feelsC)), FeelsLikeF: String(Math.round(toF(feelsC))) };
        }
      } catch (error) {
        if (signal.aborted) throw error;
        // Outside the US or the service is down: wttr.in's temperatures stand in.
      }
    }
  }
  if (signal.aborted) throw new Error('Weather request cancelled');
  return { key: weatherKey(location, language, source), fetchedAt: now, current, sun, station };
}
