import { FINISHES, FLIP_VOICES, SCALE_OPTIONS } from './definitions';
import { WEATHER_SOURCES } from './weather';

const numericRanges = {
  clockPadding: [0, 100], clockTextSize: [5, 100], flipcardRounded: [0, 100], boxRounded: [0, 100],
  secondRowClockTextSize: [5, 100], secondRowGap: [0, 100], flipShade: [0, 1], flipVolume: [0, 1],
};
const booleanKeys = new Set(['autostart', 'hideInTaskbar', 'alwaysOnTop', 'lockPosition', 'secondRowEnabled', 'showBackground', 'dropShadow', 'weatherIcons', 'weatherAnimated', 'sideWeather',
  'flipRipple', 'flipRoll', 'flipSound']);
const stringKeys = new Set(['textFont', 'textColor', 'format', 'seperatorString',
  'clockTextColor', 'clockSeparatorColor', 'flipCardBackground', 'boxBackgroundColor',
  'secondRowFormat', 'weatherLocation']);
const languages = new Set(['en', 'de', 'fr', 'es', 'it', 'ru', 'zh', 'ja', 'sv', 'pl']);
// Keys older exports may contain; they are dropped on import instead of failing the file.
export const LEGACY_IMPORT_KEYS = new Set(['backgroundBlur', 'autostart']);

export function validSetting(key, value) {
  if (Object.hasOwn(numericRanges, key)) {
    const [min, max] = numericRanges[key];
    return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
  }
  if (key === 'clockScale') return SCALE_OPTIONS.some(option => option.value === value);
  if (booleanKeys.has(key)) return typeof value === 'boolean';
  if (key === 'lang') return languages.has(value);
  if (key === 'weatherUnit') return value === 'C' || value === 'F';
  if (key === 'weatherSource') return WEATHER_SOURCES.includes(value);
  if (key === 'sideWeatherPosition') return value === 'left' || value === 'right';
  if (key === 'flipVoice') return FLIP_VOICES.some(voice => voice.id === value);
  if (key === 'flipFinish') return FINISHES.includes(value);
  if (key === 'flipOutput') return typeof value === 'string' && value.length <= 512;
  if (stringKeys.has(key)) return typeof value === 'string' && value.length <= 4096;
  return false;
}

export function validateSettings(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Settings must be a JSON object.');
  }
  const entries = Object.entries(input).filter(([key]) => !LEGACY_IMPORT_KEYS.has(key));
  for (const [key, value] of entries) {
    if (!validSetting(key, value)) throw new Error(`Invalid setting: ${key}`);
  }
  return entries;
}
