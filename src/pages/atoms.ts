import { atomWithStorage, createJSONStorage } from "jotai/utils";
import { validSetting } from '../settings';

// Single source of setting defaults, keyed by localStorage key.
export const DEFAULTS = {
  lang: "en",
  autostart: false,
  hideInTaskbar: true,
  alwaysOnTop: true,
  lockPosition: false, // true = dragging the clock does nothing
  textFont: "Arial, sans-serif",
  textColor: "#fafafaff",
  format: "$FLIPTIME(HH:mm:ss)",
  seperatorString: " /\\,.:",
  clockPadding: 17, // px, before clockScale
  clockTextColor: "#fafafaff",
  clockTextSize: 26, // px, before clockScale
  clockSeparatorColor: "#fafafaff",
  flipCardBackground: "#171717ff",
  flipcardRounded: 70, // %
  boxBackgroundColor: "#121212ab",
  boxRounded: 30, // % of the box's shorter half-side
  secondRowEnabled: true,
  secondRowClockTextSize: 12, // px, before clockScale
  secondRowFormat: "$TIME(dddd, DD.MM) $TEXT( ) $WEATHER(feelsLikeEmoji) $TEXT( ) $WEATHER(nextSun)",
  secondRowGap: 9, // px, before clockScale
  weatherLocation: "", // empty = automatic
  weatherUnit: "C",
  weatherSource: "wttr", // "wttr" | "nws": where temperatures come from (WEATHER_SOURCES)
  clockScale: 1, // one of SCALE_OPTIONS
  flipShade: 0.25, // bottom-half shade opacity 0-1
  showBackground: false, // off = fully transparent behind the cards
  dropShadow: true, // the clock casts a shadow on whatever is behind it
  weatherIcons: true, // colorful drawn icons instead of emoji in $WEATHER
  weatherAnimated: true, // the drawn icons move gently (rays turn, rain falls); off with reduced motion
  sideWeather: true, // icon over temperature, beside the main clock row
  sideWeatherPosition: "left", // "left" | "right" of the main clock row
  flipRipple: true, // digits that change together flip right to left, like a carry
  flipRoll: true, // at start and after a time jump, digits roll through to their value
  flipSound: false, // a synthesized clack when a flap lands
  flipVolume: 0.5, // 0-1
  flipVoice: "tick", // one of FLIP_VOICES
  flipFinish: "plain", // one of FINISHES: digit font and drawing, glow, card surface (set by themes)
  flipOutput: "", // Linux: the PulseAudio sink flip sounds play on; "" = the system default
};
export type SettingKey = keyof typeof DEFAULTS;

function setting<K extends SettingKey>(key: K) {
  type T = typeof DEFAULTS[K];
  const storage = createJSONStorage<T>();
  return atomWithStorage<T>(key, DEFAULTS[key], {
    ...storage,
    getItem: (name, fallback) => {
      const value = storage.getItem(name, fallback);
      return validSetting(name, value) ? value : fallback;
    },
    subscribe: (name, callback, fallback) => storage.subscribe!(name,
      value => callback(validSetting(name, value) ? value : fallback), fallback),
  }, { getOnInit: true });
}

export const ATOMS = {
  LANGUAGE: setting("lang"),
  AUTOSTART: setting("autostart"),
  HIDE_IN_TASKBAR: setting("hideInTaskbar"),
  ALWAYS_ON_TOP: setting("alwaysOnTop"),
  LOCK_POSITION: setting("lockPosition"),
  TEXT_FONT: setting("textFont"),
  TEXT_COLOR: setting("textColor"),
  TIME_FORMAT: setting("format"),
  SEPARATOR_STRING: setting("seperatorString"),
  CLOCK_PADDING: setting("clockPadding"),
  CLOCK_TEXT_COLOR: setting("clockTextColor"),
  CLOCK_TEXT_SIZE: setting("clockTextSize"),
  CLOCK_SEPARATOR_COLOR: setting("clockSeparatorColor"),
  FLIPCARD_BACKGROUND: setting("flipCardBackground"),
  FLIPCARD_RADIUS: setting("flipcardRounded"),
  BOX_BACKGROUND: setting("boxBackgroundColor"),
  BOX_RADIUS: setting("boxRounded"),
  SECOND_ROW_ENABLED: setting("secondRowEnabled"),
  SECOND_ROW_CLOCK_TEXT_SIZE: setting("secondRowClockTextSize"),
  SECOND_ROW_TIME_FORMAT: setting("secondRowFormat"),
  SECOND_ROW_GAP: setting("secondRowGap"),
  WEATHER_LOCATION: setting("weatherLocation"),
  WEATHER_UNIT: setting("weatherUnit"),
  WEATHER_SOURCE: setting("weatherSource"),
  WEATHER_ANIMATED: setting("weatherAnimated"),
  CLOCK_SCALE: setting("clockScale"),
  FLIP_SHADE: setting("flipShade"),
  SHOW_BACKGROUND: setting("showBackground"),
  DROP_SHADOW: setting("dropShadow"),
  FLIP_RIPPLE: setting("flipRipple"),
  FLIP_ROLL: setting("flipRoll"),
  FLIP_SOUND: setting("flipSound"),
  FLIP_VOLUME: setting("flipVolume"),
  FLIP_VOICE: setting("flipVoice"),
  FLIP_FINISH: setting("flipFinish"),
  FLIP_OUTPUT: setting("flipOutput"),
  WEATHER_ICONS: setting("weatherIcons"),
  SIDE_WEATHER: setting("sideWeather"),
  SIDE_WEATHER_POSITION: setting("sideWeatherPosition"),
};
