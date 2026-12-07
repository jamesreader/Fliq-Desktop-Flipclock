import { getDefaultStore } from 'jotai';
import { ATOMS, DEFAULTS, type SettingKey } from './pages/atoms';
import { SCALE_OPTIONS, SETTINGS_KEYS, THEMES, type Theme, type ThemeColors } from './definitions';
import { validSetting, validateSettings } from './settings';

type Store = ReturnType<typeof getDefaultStore>;
type Reader = Pick<Storage, 'getItem'>;
type Writer = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type ThemeValues = ThemeColors & { flipShade: number; flipFinish: string };

const THEME_ATOMS = {
  boxBackgroundColor: ATOMS.BOX_BACKGROUND, flipCardBackground: ATOMS.FLIPCARD_BACKGROUND,
  clockTextColor: ATOMS.CLOCK_TEXT_COLOR, clockSeparatorColor: ATOMS.CLOCK_SEPARATOR_COLOR,
  textColor: ATOMS.TEXT_COLOR,
} as const;
const COLOR_KEYS = Object.keys(THEME_ATOMS) as (keyof ThemeColors)[];

// The effective value of every exported key: the stored value if valid, else its default.
export function effectiveSettings(storage: Reader = localStorage): Record<string, unknown> {
  return Object.fromEntries(SETTINGS_KEYS.map(key => {
    let value: unknown;
    try { value = JSON.parse(storage.getItem(key) ?? 'null'); } catch { value = undefined; }
    return [key, validSetting(key, value) ? value : DEFAULTS[key as SettingKey]];
  }));
}

export const serializeSettings = (storage: Reader = localStorage) =>
  JSON.stringify(effectiveSettings(storage), null, 2);

// Parses and validates a whole settings file; legacy keys (backgroundBlur, autostart) are dropped.
export const parseSettingsFile = (text: string): [string, unknown][] => validateSettings(JSON.parse(text));

// Writes all entries or none (restores previous values if storage throws midway).
export function writeSettings(entries: [string, unknown][], storage: Writer = localStorage) {
  const previous = entries.map(([key]) => [key, storage.getItem(key)] as const);
  try {
    entries.forEach(([key, value]) => storage.setItem(key, JSON.stringify(value)));
  } catch (error) {
    previous.forEach(([key, value]) => value === null ? storage.removeItem(key) : storage.setItem(key, value));
    throw error;
  }
}

export const themeValues = (theme: Theme): ThemeValues => ({ ...theme.colors, flipShade: theme.shade, flipFinish: theme.finish });

export function findTheme(values: ThemeValues): Theme | undefined {
  return THEMES.find(theme => Math.abs(theme.shade - values.flipShade) < 0.001 && theme.finish === values.flipFinish &&
    COLOR_KEYS.every(key => String(values[key]).toLowerCase() === theme.colors[key].toLowerCase()));
}

export const activeThemeId = (values: ThemeValues) => findTheme(values)?.id ?? 'custom';

export function currentThemeValues(store: Store = getDefaultStore()): ThemeValues {
  return { ...Object.fromEntries(COLOR_KEYS.map(key => [key, store.get(THEME_ATOMS[key])])) as ThemeColors,
    flipShade: store.get(ATOMS.FLIP_SHADE), flipFinish: store.get(ATOMS.FLIP_FINISH) };
}

export function applyTheme(theme: Theme, store: Store = getDefaultStore()) {
  COLOR_KEYS.forEach(key => store.set(THEME_ATOMS[key], theme.colors[key]));
  store.set(ATOMS.FLIP_SHADE, theme.shade);
  store.set(ATOMS.FLIP_FINISH, theme.finish);
}

// Next clock scale in SCALE_OPTIONS order, clamped at both ends.
export function stepScale(current: number, direction: 1 | -1): number {
  const values = SCALE_OPTIONS.map(option => option.value);
  const index = values.indexOf(current);
  const from = index >= 0 ? index : values.indexOf(DEFAULTS.clockScale);
  return values[Math.min(values.length - 1, Math.max(0, from + direction))];
}
