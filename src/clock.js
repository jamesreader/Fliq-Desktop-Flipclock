export function parseTemplate(template) {
  const tokens = [...String(template ?? '').matchAll(/\$(TIME|FLIPTIME|TEXT|WEATHER)\(([^)]*)\)/g)]
    .map(([, type, value]) => ({ type, value }));
  return tokens.length ? tokens : [{ type: 'TEXT', value: 'Please update your Template String!' }];
}

export function timestamp(value) {
  if (value == null) return NaN;
  return new Date(value).getTime();
}

export function nextSunEvent(sun, now = Date.now()) {
  return [
    { time: timestamp(sun?.sunrise), kind: 'sunrise', emoji: '🌅' },
    { time: timestamp(sun?.sunset), kind: 'sunset', emoji: '🌇' },
    { time: timestamp(sun?.nextSunrise), kind: 'sunrise', emoji: '🌅' },
  ].filter(event => Number.isFinite(event.time) && event.time > now)
    .sort((a, b) => a.time - b.time)[0] ?? null;
}

// Condition kind for a wttr.in (English) description; WeatherIcon draws each kind.
export function weatherKind(description, sun, now = Date.now()) {
  const desc = String(description ?? '').toLowerCase();
  const sunrise = timestamp(sun?.sunrise);
  const sunset = timestamp(sun?.sunset);
  const hour = new Date(now).getHours();
  const isDay = Number.isFinite(sunrise) && Number.isFinite(sunset)
    ? now >= sunrise && now < sunset : hour >= 6 && hour < 21;
  if (/thunder|storm/.test(desc)) return 'storm';
  if (/snow|blizzard/.test(desc)) return 'snow';
  if (/hail/.test(desc)) return 'hail';
  if (/rain|drizzle/.test(desc)) return 'rain';
  if (/fog|mist/.test(desc)) return 'fog';
  if (desc.includes('partly cloudy')) return isDay ? 'partly-day' : 'partly-night';
  if (/cloud|overcast/.test(desc)) return 'cloud';
  if (/sun|clear/.test(desc)) return isDay ? 'sun' : 'moon';
  return 'thermometer';
}

export const WEATHER_EMOJI = {
  storm: '⛈️', snow: '❄️', hail: '🌨️', rain: '🌧️', fog: '🌫️', 'partly-day': '🌤️', 'partly-night': '☁️🌙',
  cloud: '☁️', sun: '☀️', moon: '🌕', thermometer: '🌡️', sunrise: '🌅', sunset: '🌇',
};

export const weatherEmoji = (description, sun, now = Date.now()) => WEATHER_EMOJI[weatherKind(description, sun, now)];

// Schedule from wall time on each tick; never replay missed seconds after a clock jump.
export function startClock(update) {
  let active = true;
  let timer;
  function tick() {
    if (!active) return;
    const now = Date.now();
    update(now);
    timer = setTimeout(tick, 1000 - (now % 1000));
  }
  function visibilityChanged() {
    clearTimeout(timer);
    if (!document.hidden) tick();
  }
  document.addEventListener('visibilitychange', visibilityChanged);
  if (!document.hidden) tick();
  return () => {
    active = false;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', visibilityChanged);
  };
}
