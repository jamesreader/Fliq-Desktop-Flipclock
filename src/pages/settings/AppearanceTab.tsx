import { type CSSProperties, useEffect, useState } from 'react';
import { Accordion, Badge, Box, SegmentedControl, Select, SimpleGrid, Stack, Switch, Text, UnstyledButton } from '@mantine/core';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useAtom, useAtomValue } from 'jotai';
import { ATOMS } from '../atoms';
import { FINISH_GLYPH, FLIP_VOICES, SCALE_OPTIONS, THEMES, type Theme } from '../../definitions';
import { previewFlap } from '../../flipSound';
import { StaticCard } from '../../Flip';
import { GlyphDefs } from '../../Glyph';
import '../../styles/flipclockstyles.css';
import '../../styles/finishes.css';
import { activeThemeId, applyTheme, findTheme } from '../../settingsTools';
import { AtomSlider, ColorField, Section, SliderField } from './controls';

// A fixed "wallpaper" behind each preview so transparent boxes (Glass) still read.
const WALLPAPER = 'linear-gradient(135deg, #6f8796 0%, #a7b8a8 100%)';

// Each tile is two real cards in the theme's colors and finish, so fonts, glow and surfaces show as they will.
function ThemeTile({ theme, active, showBackground }: { theme: Theme; active: boolean; showBackground: boolean }) {
  const { colors, shade, finish } = theme;
  const glyph = FINISH_GLYPH[finish];
  return <UnstyledButton onClick={() => applyTheme(theme)} aria-pressed={active} aria-label={`${theme.name} theme`}
    style={{ borderRadius: 10, padding: 3,
      outline: active ? '2px solid var(--mantine-color-teal-filled)' : '1px solid var(--mantine-color-default-border)',
      outlineOffset: active ? 0 : -1 }}>
    <Box style={{ height: 56, borderRadius: 7, background: WALLPAPER, display: 'grid', placeItems: 'center' }}>
      <Box className={`finish-${finish}${showBackground ? ' with-panel' : ''}`} style={{
        backgroundColor: showBackground ? colors.boxBackgroundColor : 'transparent', padding: '4px 6px', borderRadius: 7,
        display: 'inline-flex', fontSize: 21, lineHeight: 1.4,
        '--flipcard-bg-color': colors.flipCardBackground, '--clock-text-color': colors.clockTextColor,
        '--seperator-color': colors.clockSeparatorColor, '--text-color': colors.textColor, '--flip-shade': shade,
        '--flipcard-rounded': '.16em', '--text-font': 'Arial, sans-serif',
      } as CSSProperties}>
        <StaticCard char="1" glyph={glyph} /><StaticCard char="2" glyph={glyph} />
      </Box>
    </Box>
    <Text size="xs" ta="center" mt={5} mb={2} fw={active ? 600 : 400} c={active ? undefined : 'dimmed'}>{theme.name}</Text>
  </UnstyledButton>;
}

type Voice = typeof FLIP_VOICES[number];
function VoiceTile({ voice, active, disabled, onPick }: { voice: Voice; active: boolean; disabled: boolean; onPick: () => void }) {
  return <UnstyledButton onClick={onPick} disabled={disabled} aria-pressed={active} aria-label={`${voice.name} sound`}
    style={{ borderRadius: 8, padding: '6px 8px', opacity: disabled ? .45 : 1, cursor: disabled ? 'default' : 'pointer',
      outline: active ? '2px solid var(--mantine-color-teal-filled)' : '1px solid var(--mantine-color-default-border)',
      outlineOffset: active ? 0 : -1 }}>
    <Text size="sm" fw={active ? 600 : 500} lh={1.3}>{voice.name}</Text>
    <Text size="xs" c="dimmed" lh={1.25}>{voice.hint}</Text>
  </UnstyledButton>;
}

type Outputs = { default: string; outputs: { name: string; label: string }[] };
const DEFAULT_OUTPUT = '@default';
const LABELS_KEY = 'flipOutputLabels'; // names of outputs seen before, for one that is unplugged now
const knownLabels = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(LABELS_KEY) ?? '{}') ?? {}; } catch { return {}; }
};

// Where flip sounds play. Only where the app plays them itself (Linux); elsewhere it is the system's output.
function OutputSelect({ output, disabled, onChange }: { output: string; disabled: boolean; onChange: (output: string) => void }) {
  const [list, setList] = useState<Outputs | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => invoke<Outputs>('sound_outputs').then(next => {
      if (!live) return;
      setList(next);
      const labels = knownLabels();
      next.outputs.forEach(({ name, label }) => { labels[name] = label; });
      localStorage.setItem(LABELS_KEY, JSON.stringify(labels));
    }, () => { if (live) setList(null); });
    load();
    // Outputs come and go (a monitor switched off, headphones plugged in): keep the list current.
    const stop = listen('sound-outputs-changed', () => { load(); }).catch(() => null);
    return () => { live = false; stop.then(unlisten => unlisten?.()); };
  }, []);
  if (!list) return null;
  const fallback = list.outputs.find(({ name }) => name === list.default);
  const data = [{ value: DEFAULT_OUTPUT, label: fallback ? `System default (${fallback.label})` : 'System default' },
    ...list.outputs.map(({ name, label }) => ({ value: name, label }))];
  if (output && !list.outputs.some(({ name }) => name === output)) {
    data.push({ value: output, label: `${knownLabels()[output] ?? 'Chosen output'} (not connected)` });
  }
  return <Select label="Output" description="Only this output plays them; while it is off, the clock stays quiet"
    data={data} value={output || DEFAULT_OUTPUT} allowDeselect={false} disabled={disabled}
    onChange={value => { if (value) onChange(value === DEFAULT_OUTPUT ? '' : value); }} />;
}

export default function AppearanceTab() {
  const [scale, setScale] = useAtom(ATOMS.CLOCK_SCALE);
  const [shade, setShade] = useAtom(ATOMS.FLIP_SHADE);
  const [showBackground, setShowBackground] = useAtom(ATOMS.SHOW_BACKGROUND);
  const [dropShadow, setDropShadow] = useAtom(ATOMS.DROP_SHADOW);
  const [ripple, setRipple] = useAtom(ATOMS.FLIP_RIPPLE);
  const [roll, setRoll] = useAtom(ATOMS.FLIP_ROLL);
  const [sound, setSound] = useAtom(ATOMS.FLIP_SOUND);
  const [volume, setVolume] = useAtom(ATOMS.FLIP_VOLUME);
  const [voice, setVoice] = useAtom(ATOMS.FLIP_VOICE);
  const [output, setOutput] = useAtom(ATOMS.FLIP_OUTPUT);
  const hear = (changes: Partial<{ voice: string; volume: number; output: string }>) =>
    previewFlap({ voice, volume, output, ...changes }).catch(() => {});
  const values = {
    boxBackgroundColor: useAtomValue(ATOMS.BOX_BACKGROUND), flipCardBackground: useAtomValue(ATOMS.FLIPCARD_BACKGROUND),
    clockTextColor: useAtomValue(ATOMS.CLOCK_TEXT_COLOR), clockSeparatorColor: useAtomValue(ATOMS.CLOCK_SEPARATOR_COLOR),
    textColor: useAtomValue(ATOMS.TEXT_COLOR), flipShade: shade, flipFinish: useAtomValue(ATOMS.FLIP_FINISH),
  };
  const active = activeThemeId(values);

  return <Stack gap="lg">
    <GlyphDefs />
    <Section title="Theme" right={<Badge variant="light" color={active === 'custom' ? 'gray' : 'teal'}>
      {findTheme(values)?.name ?? 'Custom'}</Badge>}>
      <SimpleGrid cols={4} spacing="xs" verticalSpacing="xs">
        {THEMES.map(theme => <ThemeTile key={theme.id} theme={theme} active={theme.id === active} showBackground={showBackground} />)}
      </SimpleGrid>
    </Section>

    <Section title="Clock size">
      <SegmentedControl fullWidth value={String(scale)} onChange={value => setScale(Number(value))}
        data={SCALE_OPTIONS.map(({ value, label }) => ({ value: String(value), label }))} aria-label="Clock size" />
    </Section>

    <Section title="Background">
      <Switch label="Show background panel" description="Off: the cards float on a fully transparent background"
        checked={showBackground} onChange={event => setShowBackground(event.currentTarget.checked)} />
      <Switch label="Drop shadow" description="The clock hovers above whatever is behind it"
        checked={dropShadow} onChange={event => setDropShadow(event.currentTarget.checked)} />
    </Section>

    <Section title="Motion and sound">
      <Switch label="Ripple" description="Digits that change together flip right to left, like a carry"
        checked={ripple} onChange={event => setRipple(event.currentTarget.checked)} />
      <Switch label="Roll into place" description="At start, and when the time jumps, digits roll through to their value"
        checked={roll} onChange={event => setRoll(event.currentTarget.checked)} />
      <Switch label="Flip sound" description="A small sound as each flap lands (also in the clock's right-click menu)"
        checked={sound} onChange={event => {
          const on = event.currentTarget.checked;
          setSound(on);
          if (on) hear({});
        }} />
      <SimpleGrid cols={4} spacing="xs" verticalSpacing="xs">
        {FLIP_VOICES.map(item => <VoiceTile key={item.id} voice={item} active={item.id === voice} disabled={!sound}
          onPick={() => { setVoice(item.id); hear({ voice: item.id }); }} />)}
      </SimpleGrid>
      <SliderField label="Volume" value={Math.round(volume * 100)} onChange={value => setVolume(value / 100)}
        onChangeEnd={value => hear({ volume: value / 100 })} unit="%" disabled={!sound} />
      <OutputSelect output={output} disabled={!sound} onChange={next => { setOutput(next); hear({ output: next }); }} />
    </Section>

    <Section title="Shape">
      <SimpleGrid cols={2} spacing="lg">
        <AtomSlider label="Box rounding" atom={ATOMS.BOX_RADIUS} unit="%" disabled={!showBackground} />
        <AtomSlider label="Card rounding" atom={ATOMS.FLIPCARD_RADIUS} unit="%" />
      </SimpleGrid>
    </Section>

    <Section title="Spacing">
      <AtomSlider label="Padding" atom={ATOMS.CLOCK_PADDING} unit="px" />
    </Section>

    <Accordion variant="contained" radius="md">
      <Accordion.Item value="colors">
        <Accordion.Control>
          <Text size="sm" fw={500}>Custom colors</Text>
          <Text size="xs" c="dimmed">Fine-tune each color; the theme shows as Custom</Text>
        </Accordion.Control>
        <Accordion.Panel>
          <Stack gap="sm">
            <SimpleGrid cols={2} spacing="sm" verticalSpacing="sm">
              <ColorField label="Box background" atom={ATOMS.BOX_BACKGROUND} />
              <ColorField label="Card background" atom={ATOMS.FLIPCARD_BACKGROUND} />
              <ColorField label="Digit color" atom={ATOMS.CLOCK_TEXT_COLOR} />
              <ColorField label="Separator color" atom={ATOMS.CLOCK_SEPARATOR_COLOR} />
            </SimpleGrid>
            <ColorField label="Text color" description="Used by $TIME, $TEXT and $WEATHER" atom={ATOMS.TEXT_COLOR} />
            <SliderField label="Card shade" value={Math.round(shade * 100)} onChange={value => setShade(value / 100)} unit="%" />
          </Stack>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  </Stack>;
}
