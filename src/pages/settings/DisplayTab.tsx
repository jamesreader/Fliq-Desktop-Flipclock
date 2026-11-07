import { ActionIcon, Anchor, Badge, Button, Code, Group, Modal, SimpleGrid, Stack, Switch, Table, Text, TextInput, Textarea, Tooltip } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconAlertTriangle, IconExternalLink, IconHelp, IconReload } from '@tabler/icons-react';
import { useAtom } from 'jotai';
import { ATOMS, DEFAULTS } from '../atoms';
import { DATETIME_FORMATS, SLIDER_CONFIGS, WEATHER_FORMATS } from '../../definitions';
import { parseTemplate } from '../../clock';
import { AtomSlider, Section, type StringAtom, useDraft } from './controls';

// parseTemplate falls back to a single hint token when a template has no placeholders.
const HINT = parseTemplate('')[0];
const hasTokens = (template: string) => {
  const tokens = parseTemplate(template);
  return !(tokens.length === 1 && tokens[0].type === HINT.type && tokens[0].value === HINT.value);
};

function FormatField({ name, atom, fallback, disabled }: { name: string; atom: StringAtom; fallback: string; disabled?: boolean }) {
  const { draft, change, flush } = useDraft(atom);
  return <Stack gap={4}>
    <Textarea label="Format" aria-label={name} value={draft} disabled={disabled} autosize minRows={2} maxRows={5}
      onChange={event => change(event.currentTarget.value)} onBlur={flush}
      styles={{ input: { fontFamily: 'Consolas, "Courier New", monospace', fontSize: 13 } }}
      rightSectionProps={{ style: { alignItems: 'flex-start', paddingTop: 6 } }}
      rightSection={<Tooltip label="Restore default" withArrow>
        <ActionIcon variant="subtle" color="gray" size="sm" disabled={disabled || draft === fallback}
          onClick={() => change(fallback, true)} aria-label={`Restore default ${name.toLowerCase()}`}>
          <IconReload size={14} />
        </ActionIcon>
      </Tooltip>} />
    {!disabled && !hasTokens(draft) && <Group gap={6} wrap="nowrap" c="orange.7">
      <IconAlertTriangle size={14} style={{ flexShrink: 0 }} />
      <Text size="xs">No placeholders found, so the clock shows a hint instead. Try <Code>$FLIPTIME(HH:mm)</Code>.</Text>
    </Group>}
  </Stack>;
}

function FormatHelp({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  return <Modal opened={opened} onClose={onClose} title={<Text fw={600}>Format help</Text>} fullScreen>
    <Stack gap="md">
      <Text size="sm">Combine fixed text with placeholders. Each placeholder takes its value in parentheses.</Text>
      <Group gap="xs">
        <Badge variant="light" color="blue" tt="none">$FLIPTIME(format)</Badge>
        <Badge variant="light" color="blue" tt="none">$TIME(format)</Badge>
        <Badge variant="light" color="teal" tt="none">$TEXT(content)</Badge>
        <Badge variant="light" color="orange" tt="none">$WEATHER(key)</Badge>
      </Group>
      <Text size="sm">Example: <Code>$FLIPTIME(HH:mm) $TEXT( ) $WEATHER(tempEmoji)</Code></Text>

      <Text size="xs" c="dimmed" tt="uppercase" fw={600} mt="xs">$TIME / $FLIPTIME formats (Day.js)</Text>
      <Table striped fz="xs" verticalSpacing={4}>
        <Table.Thead><Table.Tr><Table.Th>Format</Table.Th><Table.Th>Output</Table.Th><Table.Th>Description</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {DATETIME_FORMATS.map(row => <Table.Tr key={row.format}>
            <Table.Td><Code>{row.format}</Code></Table.Td><Table.Td>{row.output}</Table.Td><Table.Td>{row.description}</Table.Td>
          </Table.Tr>)}
        </Table.Tbody>
      </Table>
      <Anchor href="https://day.js.org/docs/en/display/format" target="_blank" size="sm">
        <Group gap={4}>Day.js format documentation <IconExternalLink size={14} /></Group>
      </Anchor>

      <Text size="xs" c="dimmed" tt="uppercase" fw={600} mt="xs">$WEATHER keys</Text>
      <Table striped fz="xs" verticalSpacing={4}>
        <Table.Thead><Table.Tr><Table.Th>Key</Table.Th><Table.Th>Example</Table.Th><Table.Th>Description</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {WEATHER_FORMATS.map(row => <Table.Tr key={row.key}>
            <Table.Td><Code>{row.key}</Code></Table.Td><Table.Td style={{ whiteSpace: 'nowrap' }}>{row.example}</Table.Td><Table.Td>{row.description}</Table.Td>
          </Table.Tr>)}
        </Table.Tbody>
      </Table>
    </Stack>
  </Modal>;
}

export default function DisplayTab() {
  const [secondRow, setSecondRow] = useAtom(ATOMS.SECOND_ROW_ENABLED);
  const separators = useDraft(ATOMS.SEPARATOR_STRING);
  const [helpOpened, help] = useDisclosure(false);
  const { min, max } = SLIDER_CONFIGS.TEXT_SIZE;

  return <Stack gap="lg">
    <Section title="First line" right={<Button size="compact-xs" variant="subtle" leftSection={<IconHelp size={14} />}
      onClick={help.open}>Format help</Button>}>
      <FormatField name="First line format" atom={ATOMS.TIME_FORMAT} fallback={DEFAULTS.format} />
      <AtomSlider label="Base text size" atom={ATOMS.CLOCK_TEXT_SIZE} min={min} max={max} unit="px" />
      <TextInput label="Separator characters" description="Characters in $FLIPTIME drawn without a card"
        value={separators.draft} onChange={event => separators.change(event.currentTarget.value)} onBlur={separators.flush}
        styles={{ input: { fontFamily: 'Consolas, "Courier New", monospace' } }} />
    </Section>

    <Section title="Second line" right={<Switch size="sm" checked={secondRow} aria-label="Show second line"
      label="Show" labelPosition="left" onChange={event => setSecondRow(event.currentTarget.checked)} />}>
      <FormatField name="Second line format" atom={ATOMS.SECOND_ROW_TIME_FORMAT} fallback={DEFAULTS.secondRowFormat} disabled={!secondRow} />
      <SimpleGrid cols={2} spacing="lg">
        <AtomSlider label="Base text size" atom={ATOMS.SECOND_ROW_CLOCK_TEXT_SIZE} min={min} max={max} unit="px" disabled={!secondRow} />
        <AtomSlider label="Gap" atom={ATOMS.SECOND_ROW_GAP} unit="px" disabled={!secondRow} />
      </SimpleGrid>
    </Section>
    <FormatHelp opened={helpOpened} onClose={help.close} />
  </Stack>;
}
