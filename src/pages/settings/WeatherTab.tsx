import { Code, Group, SegmentedControl, Select, Stack, Switch, Text, TextInput } from '@mantine/core';
import { IconInfoCircle } from '@tabler/icons-react';
import { useAtom } from 'jotai';
import { ATOMS } from '../atoms';
import { TEMPERATURE_UNIT_OPTIONS, WEATHER_SOURCE_OPTIONS } from '../../definitions';
import { Section, useDraft } from './controls';

export default function WeatherTab() {
  const [unit, setUnit] = useAtom(ATOMS.WEATHER_UNIT);
  const [source, setSource] = useAtom(ATOMS.WEATHER_SOURCE);
  const [icons, setIcons] = useAtom(ATOMS.WEATHER_ICONS);
  const [animated, setAnimated] = useAtom(ATOMS.WEATHER_ANIMATED);
  const [side, setSide] = useAtom(ATOMS.SIDE_WEATHER);
  const [position, setPosition] = useAtom(ATOMS.SIDE_WEATHER_POSITION);
  const location = useDraft(ATOMS.WEATHER_LOCATION);
  return <Stack gap="lg">
    <Section title="Weather">
      <Select label="Unit" data={TEMPERATURE_UNIT_OPTIONS} value={unit} allowDeselect={false}
        onChange={value => value && setUnit(value)} />
      <Select label="Temperature from" data={WEATHER_SOURCE_OPTIONS} value={source} allowDeselect={false}
        description="The National Weather Service reads a real thermometer at the nearest US station"
        onChange={value => value && setSource(value)} />
      <TextInput label="Location" placeholder="Automatic" description="A city, airport code or coordinates"
        value={location.draft} onChange={event => location.change(event.currentTarget.value)} onBlur={location.flush} />
      <Switch label="Show beside the clock" description="Weather icon with the temperature below it, next to the time"
        checked={side} onChange={event => setSide(event.currentTarget.checked)} />
      <SegmentedControl value={position} onChange={setPosition} disabled={!side} aria-label="Weather side"
        data={[{ value: 'left', label: 'Left of the time' }, { value: 'right', label: 'Right of the time' }]} />
      <Switch label="Colorful icons" description="Draw weather, sunrise and sunset icons instead of emoji"
        checked={icons} onChange={event => setIcons(event.currentTarget.checked)} />
      <Switch label="Animated icons" description="Sun rays turn, clouds drift, rain and snow fall" disabled={!icons}
        checked={animated} onChange={event => setAnimated(event.currentTarget.checked)} />
    </Section>
    <Group gap="xs" wrap="nowrap" align="flex-start" c="dimmed">
      <IconInfoCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
      <Text size="xs">
        Weather comes from wttr.in and sunrise and sunset times from sunrise-sunset.org. With the National
        Weather Service chosen, the temperature comes from the nearest station instead (US only; elsewhere, or
        if it is down, wttr.in fills in), and hovering the side temperature names the station. An empty location
        means automatic (based on your network, which can be a town or two off; coordinates are most exact).
        Show it with a placeholder such as <Code>$WEATHER(tempEmoji)</Code>.
      </Text>
    </Group>
  </Stack>;
}
