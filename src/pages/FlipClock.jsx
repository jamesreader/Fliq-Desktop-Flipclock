import '../styles/flipclockstyles.css';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import FlipCharacter from '../Flip';
import { routeSound } from '../flipSound';
import { GlyphDefs } from '../Glyph';
import { FINISH_GLYPH } from '../definitions';
import '../styles/finishes.css';
import { useAtomValue } from 'jotai';
import { ATOMS } from './atoms';
import dayjs from 'dayjs';
import { nextSunEvent, parseTemplate, startClock, timestamp, weatherKind, WEATHER_EMOJI } from '../clock';
import WeatherIcon from '../WeatherIcon';
import useWeather from '../useWeather';
import 'dayjs/locale/en';
import 'dayjs/locale/de';
import 'dayjs/locale/fr';
import 'dayjs/locale/es';
import 'dayjs/locale/it';
import 'dayjs/locale/ru';
import 'dayjs/locale/zh';
import 'dayjs/locale/ja';
import 'dayjs/locale/sv';
import 'dayjs/locale/pl';

function WeatherText({ field, snapshot, unit, now, language, icons }) {
  const sun = snapshot?.sun;
  const formatTime = value => Number.isFinite(timestamp(value))
    ? new Date(value).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' }) : '–';
  // Icon (or emoji) followed by text; the icon is dropped for the *_noemoji keys.
  const mark = kind => icons ? <WeatherIcon kind={kind} /> : WEATHER_EMOJI[kind];
  const withMark = (kind, text) => text == null ? mark(kind) : <>{mark(kind)}{' '}{text}</>;
  const key = field.toLowerCase();
  if (key.startsWith('sunrise')) return key === 'sunrise' ? withMark('sunrise', formatTime(sun?.sunrise)) : formatTime(sun?.sunrise);
  if (key.startsWith('sunset')) return key === 'sunset' ? withMark('sunset', formatTime(sun?.sunset)) : formatTime(sun?.sunset);
  if (key.startsWith('nextsun')) {
    const event = nextSunEvent(sun, now);
    if (!event) return '–';
    return key === 'nextsun' ? withMark(event.kind, formatTime(event.time)) : formatTime(event.time);
  }
  if (!snapshot) return 'Weather unavailable';
  const current = snapshot.current;
  const english = current.weatherDesc?.[0]?.value;
  const desc = current[`lang_${language}`]?.[0]?.value || english || '–';
  const kind = weatherKind(english, sun, now);
  const temp = `${current[unit === 'C' ? 'temp_C' : 'temp_F'] ?? '–'} °${unit}`;
  const feels = `${current[unit === 'C' ? 'FeelsLikeC' : 'FeelsLikeF'] ?? '–'} °${unit}`;
  const views = {
    emoji: () => withMark(kind), icon: () => withMark(kind), temp: () => temp, tempemoji: () => withMark(kind, temp),
    feelslike: () => feels, feelslikeemoji: () => withMark(kind, feels), desc: () => desc, descemoji: () => withMark(kind, desc),
    full: () => `${temp} – ${desc}`, fullemoji: () => withMark(kind, `${temp} – ${desc}`),
  };
  return (views[key] ?? views.fullemoji)();
}

// Icon stacked over the temperature, sized from the main clock row.
function SideWeather({ snapshot, unit, now, icons, language }) {
  const current = snapshot?.current;
  const english = current?.weatherDesc?.[0]?.value;
  const kind = current ? weatherKind(english, snapshot.sun, now) : 'thermometer';
  const temp = current?.[unit === 'C' ? 'temp_C' : 'temp_F'];
  // Hovering names the station a National Weather Service reading came from, and when.
  const station = snapshot?.station;
  const observed = station ? `${station.name}, ${new Date(station.observedAt)
    .toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })}` : null;
  const title = current ? [english, observed].filter(Boolean).join(' · ') : 'Weather unavailable';
  return <div className="side-weather" title={title}>
    {icons ? <WeatherIcon kind={kind} label={english} /> : <span className="side-weather-emoji">{WEATHER_EMOJI[kind]}</span>}
    <span className="side-weather-temp">{temp != null ? `${temp}°${unit}` : '–'}</span>
  </div>;
}

// Ripple: each card to the left of the rightmost one starts its flip this much later, like a carry.
const RIPPLE_MS = 45;
// The clock moved by more than this between ticks (sleep, a clock change): roll the digits to the new time.
const JUMP_MS = 3000;
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Each digit gets a fixed 1ch cell so proportional fonts don't change the line width every second.
const stableDigits = text => text.split(/(\d)/).map((part, index) => index % 2
  ? <span className="fixed-digit" key={index}>{part}</span> : part);

// ready: false while the window is still hidden. With roll on, the cards wait at zero and roll up
// to the time once the clock is on screen.
export default function FlipClock({ format, secondRowTimeFormat, ready = true }) {
  const boxBgColor = useAtomValue(ATOMS.BOX_BACKGROUND);
  const showBackground = useAtomValue(ATOMS.SHOW_BACKGROUND);
  const dropShadow = useAtomValue(ATOMS.DROP_SHADOW);
  const weatherIcons = useAtomValue(ATOMS.WEATHER_ICONS);
  const weatherAnimated = useAtomValue(ATOMS.WEATHER_ANIMATED);
  const sideWeather = useAtomValue(ATOMS.SIDE_WEATHER);
  const sideWeatherPosition = useAtomValue(ATOMS.SIDE_WEATHER_POSITION);
  const boxRadius = useAtomValue(ATOMS.BOX_RADIUS);
  const flipcardBg = useAtomValue(ATOMS.FLIPCARD_BACKGROUND);
  const clockTextColor = useAtomValue(ATOMS.CLOCK_TEXT_COLOR);
  const clockTextSize = useAtomValue(ATOMS.CLOCK_TEXT_SIZE);
  const clockSeparatorColor = useAtomValue(ATOMS.CLOCK_SEPARATOR_COLOR);
  const flipcardRadius = useAtomValue(ATOMS.FLIPCARD_RADIUS);
  const clockPadding = useAtomValue(ATOMS.CLOCK_PADDING);
  const separatorString = useAtomValue(ATOMS.SEPARATOR_STRING);
  const language = useAtomValue(ATOMS.LANGUAGE);
  const secondRowEnabled = useAtomValue(ATOMS.SECOND_ROW_ENABLED);
  const secondRowClockTextSize = useAtomValue(ATOMS.SECOND_ROW_CLOCK_TEXT_SIZE);
  const secondRowGap = useAtomValue(ATOMS.SECOND_ROW_GAP);
  const textFont = useAtomValue(ATOMS.TEXT_FONT);
  const textColor = useAtomValue(ATOMS.TEXT_COLOR);
  const location = useAtomValue(ATOMS.WEATHER_LOCATION);
  const weatherUnit = useAtomValue(ATOMS.WEATHER_UNIT);
  const weatherSource = useAtomValue(ATOMS.WEATHER_SOURCE);
  const scale = useAtomValue(ATOMS.CLOCK_SCALE);
  const flipShade = useAtomValue(ATOMS.FLIP_SHADE);
  const ripple = useAtomValue(ATOMS.FLIP_RIPPLE);
  const rollSetting = useAtomValue(ATOMS.FLIP_ROLL);
  const sound = useAtomValue(ATOMS.FLIP_SOUND);
  const volume = useAtomValue(ATOMS.FLIP_VOLUME);
  const voice = useAtomValue(ATOMS.FLIP_VOICE);
  const finish = useAtomValue(ATOMS.FLIP_FINISH);
  const glyph = FINISH_GLYPH[finish] ?? 'text';
  const output = useAtomValue(ATOMS.FLIP_OUTPUT);
  // Opens (or closes) the sound output ahead of the first flip, so nothing has to wake up for it.
  useEffect(() => { routeSound(sound, output); }, [sound, output]);
  const containerRef = useRef(null);
  // Publish the box's shorter border-box side so the rounding % is relative to the box itself.
  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const box = entry.borderBoxSize?.[0];
      const side = box ? Math.min(box.inlineSize, box.blockSize) : Math.min(element.offsetWidth, element.offsetHeight);
      element.style.setProperty('--box-min-side', `${side}px`);
    });
    observer.observe(element, { box: 'border-box' });
    return () => observer.disconnect();
  }, []);
  const first = useMemo(() => parseTemplate(format), [format]);
  const second = useMemo(() => secondRowEnabled ? parseTemplate(secondRowTimeFormat) : [], [secondRowEnabled, secondRowTimeFormat]);
  const needsWeather = sideWeather || [...first, ...second].some(token => token.type === 'WEATHER');
  const snapshot = useWeather(needsWeather, location, language, weatherSource);
  const [now, setNow] = useState(Date.now);
  useEffect(() => startClock(setNow), []);
  const date = dayjs(now).locale(language);
  // Roll when the clock first appears (the cards roll up from zero) and when the time jumps.
  const lastNow = useRef(null), wasReady = useRef(false);
  const rolls = rollSetting && !reducedMotion();
  const roll = rolls && ready && (!wasReady.current || (lastNow.current !== null && Math.abs(now - lastNow.current) > JUMP_MS));
  const waiting = rolls && !ready;
  useEffect(() => { lastNow.current = now; wasReady.current = ready; });
  const flipVolume = sound ? volume : 0;

  function renderLine(tokens) {
    // Cards are counted from the right of the line for the ripple.
    const texts = tokens.map(({ type, value }) => type === 'FLIPTIME'
      ? [...(waiting ? date.format(value).replace(/\d/g, '0') : date.format(value))] : null);
    let cardsLeft = texts.flat().filter(char => char !== null && !separatorString.includes(char)).length;
    return tokens.map(({ type, value }, index) => {
      if (type === 'FLIPTIME') {
        return <span className="flip-segment" key={`${index}-flip`}>
          {texts[index].map((char, charIndex) => separatorString.includes(char)
            ? <span className="tick-text-inline" key={`${charIndex}-text`}>{char}</span>
            : <FlipCharacter key={`${charIndex}-flip`} value={char} roll={roll} volume={flipVolume} voice={voice} glyph={glyph}
              delay={ripple ? --cardsLeft * RIPPLE_MS : 0} />)}
        </span>;
      }
      return <span className="normal-text-settings" key={`${index}-${type}`}>
        {type === 'TIME' ? stableDigits(date.format(value)) : type === 'TEXT' ? value :
          <WeatherText field={value} snapshot={snapshot} unit={weatherUnit} now={now} language={language} icons={weatherIcons} />}
      </span>;
    });
  }

  // clockScale multiplies real px sizes (not transform/zoom) so the window measures the true box.
  // Shadow room around the box so the window (sized to the frame) doesn't clip it.
  const unit = clockTextSize * scale;
  return <div id="flipclock-frame" className={dropShadow ? 'drop-shadow' : undefined} style={{
    padding: dropShadow ? [.2, .3, .45].map(f => `${Math.round(unit * f * 10) / 10}px`).join(' ') : 0, '--shadow-unit': `${unit}px`,
  }}>
    <GlyphDefs />
    <div id="flipclock-container" ref={containerRef} className={`finish-${finish}${showBackground ? ' with-panel' : ''}${weatherAnimated ? ' weather-animated' : ''}`} style={{
      padding: `${clockPadding * scale}px`, backgroundColor: showBackground ? boxBgColor : 'transparent',
      // 100% = pill: half the shorter side, measured by the observer above.
      borderRadius: `calc(var(--box-min-side, 0px) * ${boxRadius / 200})`,
      '--flipcard-bg-color': flipcardBg, '--clock-text-color': clockTextColor,
      '--seperator-color': clockSeparatorColor, '--flipcard-rounded': `${flipcardRadius / 200}em`,
      '--clock-text-size': `${clockTextSize * scale}px`, '--second-row-clock-text-size': `${secondRowClockTextSize * scale}px`,
      '--text-color': textColor, '--text-font': textFont, '--flip-shade': flipShade, '--clock-gap': `${2 * scale}px`,
    }}>
      <div id="flipclock-main" className={sideWeatherPosition === 'right' ? 'weather-right' : undefined}>
        <div id="flipclock">{renderLine(first)}</div>
        {sideWeather && <SideWeather snapshot={snapshot} unit={weatherUnit} now={now} icons={weatherIcons} language={language} />}
      </div>
      {secondRowEnabled && <div id="flipclock-second-row" style={{ marginTop: secondRowGap * scale }}>{renderLine(second)}</div>}
    </div>
  </div>;
}
