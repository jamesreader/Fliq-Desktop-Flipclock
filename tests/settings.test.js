import { describe, it, expect, afterEach } from 'vitest';
import { createStore } from 'jotai';
import { validSetting, validateSettings } from '../src/settings';
import { FINISHES, FINISH_GLYPH, SCALE_OPTIONS, SETTINGS_KEYS, THEMES } from '../src/definitions';
import { ATOMS, DEFAULTS } from '../src/pages/atoms';
import { activeThemeId, applyTheme, currentThemeValues, effectiveSettings, findTheme,
  parseSettingsFile, stepScale, themeValues, writeSettings } from '../src/settingsTools';

afterEach(() => localStorage.clear());
const memoryStorage = (values = {}) => {
  const data = new Map(Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)]));
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key), data };
};

describe('clock scale and shade settings', () => {
  it.each([0.5, 1, 2, 3, 4])('accepts clockScale %s', value => expect(validSetting('clockScale', value)).toBe(true));
  it.each([1.5, 0, '2', 5, null, NaN])('rejects clockScale %j', value => expect(validSetting('clockScale', value)).toBe(false));
  it('validates flipShade as a number from 0 to 1', () => {
    [0, 0.08, 0.25, 1].forEach(value => expect(validSetting('flipShade', value)).toBe(true));
    [-0.1, 1.1, '0.2', null, Infinity].forEach(value => expect(validSetting('flipShade', value)).toBe(false));
  });
  it('lists the scale options in order with labels', () => {
    expect(SCALE_OPTIONS.map(option => option.value)).toEqual([0.5, 1, 2, 3, 4]);
    expect(SCALE_OPTIONS[0].label).toBe('0.5×');
  });
  it('steps the scale and clamps at both ends', () => {
    expect(stepScale(1, 1)).toBe(2);
    expect(stepScale(1, -1)).toBe(0.5);
    expect(stepScale(0.5, -1)).toBe(0.5);
    expect(stepScale(4, 1)).toBe(4);
  });
  it('has a valid default for every exported key and new keys are exported', () => {
    SETTINGS_KEYS.forEach(key => expect(validSetting(key, DEFAULTS[key])).toBe(true));
    expect(SETTINGS_KEYS).toEqual(expect.arrayContaining(['clockScale', 'flipShade', 'showBackground']));
    expect(DEFAULTS.showBackground).toBe(false);
    expect(validSetting('showBackground', 'yes')).toBe(false);
    expect(SETTINGS_KEYS).not.toContain('autostart');
    expect(SETTINGS_KEYS).toContain('weatherSource');
    expect(validSetting('weatherSource', 'nws')).toBe(true);
    expect(validSetting('weatherSource', 'owm')).toBe(false);
    expect(SETTINGS_KEYS).not.toContain('backgroundBlur');
  });
});

describe('themes', () => {
  const hex = /^#[0-9a-f]{8}$/i;
  const luminance = color => [1, 3, 5].reduce((sum, i) => sum + parseInt(color.slice(i, i + 2), 16), 0) / 3;
  it('defines nineteen themes with 8-digit hex colors, a valid shade and a finish', () => {
    expect(THEMES.map(theme => theme.id)).toEqual(['classic', 'white', 'glass', 'midnight', 'amber', 'terminal', 'paper', 'seventies', 'departures',
      'nixie', 'vfd', 'led', 'lcd', 'crt', 'matrix', 'synthwave', 'aurora', 'brutal', 'adder']);
    THEMES.forEach(theme => {
      expect(Object.keys(theme.colors).sort()).toEqual(['boxBackgroundColor', 'clockSeparatorColor', 'clockTextColor', 'flipCardBackground', 'textColor']);
      Object.values(theme.colors).forEach(color => expect(color).toMatch(hex));
      expect(validSetting('flipShade', theme.shade)).toBe(true);
      expect(validSetting('flipFinish', theme.finish)).toBe(true);
    });
  });
  it('gives every finish a way to draw figures, and each new finish a theme', () => {
    expect(Object.keys(FINISH_GLYPH).sort()).toEqual([...FINISHES].sort());
    FINISHES.forEach(finish => expect(THEMES.some(theme => theme.finish === finish)).toBe(true));
    expect(validSetting('flipFinish', 'chrome')).toBe(false);
  });
  it('white tile has a white card, dark digits and a lighter shade', () => {
    const white = THEMES.find(theme => theme.id === 'white');
    expect(white.colors.flipCardBackground.toLowerCase()).toBe('#ffffffff');
    expect(luminance(white.colors.clockTextColor)).toBeLessThan(64);
    expect(white.shade).toBeLessThan(DEFAULTS.flipShade);
  });
  it('classic matches the current defaults', () => {
    const defaults = { ...Object.fromEntries(Object.keys(THEMES[0].colors).map(key => [key, DEFAULTS[key]])), flipShade: DEFAULTS.flipShade,
      flipFinish: DEFAULTS.flipFinish };
    expect(activeThemeId(defaults)).toBe('classic');
  });
  it('matches the active theme case-insensitively, including the shade', () => {
    const white = themeValues(THEMES[1]);
    expect(findTheme({ ...white, clockTextColor: '#111111FF' })?.id).toBe('white');
    expect(activeThemeId({ ...white, flipShade: 0.25 })).toBe('custom');
    expect(activeThemeId({ ...white, textColor: '#123456ff' })).toBe('custom');
    expect(activeThemeId({ ...white, flipFinish: 'nixie' })).toBe('custom');
  });
  it('applies a theme to the five color atoms and the shade', () => {
    const store = createStore();
    applyTheme(THEMES.find(theme => theme.id === 'amber'), store);
    expect(store.get(ATOMS.CLOCK_TEXT_COLOR)).toBe('#ffb000ff');
    expect(store.get(ATOMS.FLIP_SHADE)).toBe(0.25);
    expect(activeThemeId(currentThemeValues(store))).toBe('amber');
  });
  it('applies a finish with its theme', () => {
    const store = createStore();
    applyTheme(THEMES.find(theme => theme.id === 'lcd'), store);
    expect(store.get(ATOMS.FLIP_FINISH)).toBe('lcd');
    expect(activeThemeId(currentThemeValues(store))).toBe('lcd');
    applyTheme(THEMES[0], store);
    expect(store.get(ATOMS.FLIP_FINISH)).toBe('plain');
  });
});

describe('settings export and import', () => {
  it('exports the effective value of every key, including defaults, never autostart', () => {
    const storage = memoryStorage({ clockTextSize: 40, clockScale: 2, clockPadding: 'bad', autostart: true });
    const exported = effectiveSettings(storage);
    expect(Object.keys(exported)).toEqual(SETTINGS_KEYS);
    expect(exported.clockTextSize).toBe(40);
    expect(exported.clockScale).toBe(2);
    expect(exported.clockPadding).toBe(DEFAULTS.clockPadding);
    expect(exported.format).toBe(DEFAULTS.format);
    expect(exported.flipShade).toBe(DEFAULTS.flipShade);
    expect(exported).not.toHaveProperty('autostart');
  });
  it('round-trips an export through import', () => {
    const text = JSON.stringify(effectiveSettings(memoryStorage({ lang: 'de' })));
    expect(Object.fromEntries(parseSettingsFile(text)).lang).toBe('de');
  });
  it('drops legacy backgroundBlur and autostart keys instead of rejecting the file', () => {
    const entries = validateSettings({ backgroundBlur: 30, autostart: 'yes', clockTextSize: 30 });
    expect(entries).toEqual([['clockTextSize', 30]]);
    expect(parseSettingsFile('{"backgroundBlur":5,"clockScale":3}')).toEqual([['clockScale', 3]]);
  });
  it('still rejects invalid new keys on import', () => {
    expect(() => validateSettings({ clockScale: 1.5 })).toThrow();
    expect(() => validateSettings({ flipShade: 2 })).toThrow();
  });
  it('writes all entries or restores the previous values', () => {
    const storage = memoryStorage({ lang: 'en' });
    const setItem = storage.setItem;
    storage.setItem = (key, value) => { if (key === 'clockScale') throw new Error('quota'); setItem(key, value); };
    expect(() => writeSettings([['lang', 'fr'], ['clockScale', 2]], storage)).toThrow('quota');
    expect(storage.getItem('lang')).toBe('"en"');
    storage.setItem = setItem;
    writeSettings([['lang', 'fr']], storage);
    expect(storage.getItem('lang')).toBe('"fr"');
  });
});
