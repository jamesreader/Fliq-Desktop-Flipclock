import { Accordion, Badge, Box, SegmentedControl, SimpleGrid, Stack, Switch, Text, UnstyledButton } from '@mantine/core';
import { useAtom, useAtomValue } from 'jotai';
import { ATOMS } from '../atoms';
import { SCALE_OPTIONS, THEMES, type Theme } from '../../definitions';
import { activeThemeId, applyTheme, findTheme } from '../../settingsTools';
import { AtomSlider, ColorField, Section, SliderField } from './controls';

// A fixed "wallpaper" behind each preview so transparent boxes (Glass) still read.
const WALLPAPER = 'linear-gradient(135deg, #6f8796 0%, #a7b8a8 100%)';

function ThemeTile({ theme, active, showBackground }: { theme: Theme; active: boolean; showBackground: boolean }) {
  const { colors, shade } = theme;
  return <UnstyledButton onClick={() => applyTheme(theme)} aria-pressed={active} aria-label={`${theme.name} theme`}
    style={{ borderRadius: 10, padding: 3,
      outline: active ? '2px solid var(--mantine-color-teal-filled)' : '1px solid var(--mantine-color-default-border)',
      outlineOffset: active ? 0 : -1 }}>
    <Box style={{ height: 58, borderRadius: 7, background: WALLPAPER, display: 'grid', placeItems: 'center' }}>
      <Box style={{ background: showBackground ? colors.boxBackgroundColor : 'transparent', padding: '5px 7px', borderRadius: 7 }}>
        <Box style={{ position: 'relative', overflow: 'hidden', background: colors.flipCardBackground, color: colors.clockTextColor,
          borderRadius: 4, padding: '1px 6px', font: '700 22px/1.15 Arial, sans-serif' }}>
          12
          <Box style={{ position: 'absolute', inset: '50% 0 0', background: `linear-gradient(rgba(0,0,0,${shade}), transparent 35%)`,
            borderTop: `1px solid rgba(0,0,0,${shade * 1.2})` }} />
        </Box>
      </Box>
    </Box>
    <Text size="xs" ta="center" mt={5} mb={2} fw={active ? 600 : 400} c={active ? undefined : 'dimmed'}>{theme.name}</Text>
  </UnstyledButton>;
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
  const values = {
    boxBackgroundColor: useAtomValue(ATOMS.BOX_BACKGROUND), flipCardBackground: useAtomValue(ATOMS.FLIPCARD_BACKGROUND),
    clockTextColor: useAtomValue(ATOMS.CLOCK_TEXT_COLOR), clockSeparatorColor: useAtomValue(ATOMS.CLOCK_SEPARATOR_COLOR),
    textColor: useAtomValue(ATOMS.TEXT_COLOR), flipShade: shade,
  };
  const active = activeThemeId(values);

  return <Stack gap="lg">
    <Section title="Theme" right={<Badge variant="light" color={active === 'custom' ? 'gray' : 'teal'}>
      {findTheme(values)?.name ?? 'Custom'}</Badge>}>
      <SimpleGrid cols={3} spacing="sm" verticalSpacing="sm">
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
      <Switch label="Flip sound" description="A soft clack as each flap lands"
        checked={sound} onChange={event => setSound(event.currentTarget.checked)} />
      <SliderField label="Volume" value={Math.round(volume * 100)} onChange={value => setVolume(value / 100)} unit="%" disabled={!sound} />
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
