import { useEffect, useRef, useState } from 'react';
import { Button, FileButton, Group, Image, Select, SimpleGrid, Stack, Switch, Text, type SelectProps } from '@mantine/core';
import { IconBrandGithub, IconDownload, IconUpload } from '@tabler/icons-react';
import { useAtom } from 'jotai';
import { getVersion } from '@tauri-apps/api/app';
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart';
import { version as packageVersion } from '../../../package.json';
import { ATOMS } from '../atoms';
import { FONT_OPTIONS, LOCALE_OPTIONS } from '../../definitions';
import { parseSettingsFile, serializeSettings, writeSettings } from '../../settingsTools';
import { type Notify, Section } from './controls';

const LANGUAGES = LOCALE_OPTIONS.map(({ code, name }) => ({ value: code, label: name }));
const renderFont: SelectProps['renderOption'] = ({ option }) => <Text size="sm" style={{ fontFamily: option.value }}>{option.label}</Text>;

function exportSettings(notify: Notify) {
  const url = URL.createObjectURL(new Blob([serializeSettings()], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `fliq-settings-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify('success', 'Settings exported.');
}

export default function GeneralTab({ notify }: { notify: Notify }) {
  const [language, setLanguage] = useAtom(ATOMS.LANGUAGE);
  const [font, setFont] = useAtom(ATOMS.TEXT_FONT);
  const [alwaysOnTop, setAlwaysOnTop] = useAtom(ATOMS.ALWAYS_ON_TOP);
  const [hideInTaskbar, setHideInTaskbar] = useAtom(ATOMS.HIDE_IN_TASKBAR);
  const [lockPosition, setLockPosition] = useAtom(ATOMS.LOCK_POSITION);
  const [autostart, setAutostart] = useAtom(ATOMS.AUTOSTART);
  const [autostartBusy, setAutostartBusy] = useState(false);
  const [version, setVersion] = useState(packageVersion);
  const resetFile = useRef<() => void>(null);

  // The OS registration is the source of truth; outside Tauri these calls reject and the stored values stay.
  useEffect(() => {
    isEnabled().then(setAutostart).catch(() => {});
    getVersion().then(setVersion).catch(() => {});
  }, [setAutostart]);

  async function toggleAutostart(on: boolean) {
    setAutostartBusy(true);
    try {
      if (on) await enable(); else await disable();
      setAutostart(await isEnabled().catch(() => on));
    } catch {
      notify('error', `Could not ${on ? 'enable' : 'disable'} start with Windows.`);
    } finally {
      setAutostartBusy(false);
    }
  }

  async function importSettings(file: File | null) {
    if (!file) return;
    try {
      const entries = parseSettingsFile(await file.text());
      writeSettings(entries);
      // This window's atoms only hear storage events from other windows; replay them here.
      entries.forEach(([key, value]) => window.dispatchEvent(new StorageEvent('storage',
        { key, newValue: JSON.stringify(value), storageArea: localStorage })));
      notify('success', 'Settings imported.');
    } catch {
      notify('error', 'Import failed: this is not a valid Fliq settings file.');
    } finally {
      resetFile.current?.();
    }
  }

  return <Stack gap="lg">
    <Section title="Language and font">
      <SimpleGrid cols={2} spacing="sm">
        <Select label="Language" data={LANGUAGES} value={language} allowDeselect={false}
          onChange={value => value && setLanguage(value)} />
        <Select label="Text font" data={FONT_OPTIONS} value={font} allowDeselect={false} renderOption={renderFont}
          onChange={value => value && setFont(value)} styles={{ input: { fontFamily: font } }} />
      </SimpleGrid>
    </Section>

    <Section title="Window behavior">
      <Switch label="Always on top" checked={alwaysOnTop} onChange={event => setAlwaysOnTop(event.currentTarget.checked)} />
      <Switch label="Hide in taskbar" checked={hideInTaskbar} onChange={event => setHideInTaskbar(event.currentTarget.checked)} />
      <Switch label="Lock position" description="The clock can't be dragged; right-click still works"
        checked={lockPosition} onChange={event => setLockPosition(event.currentTarget.checked)} />
      <Switch label="Start with Windows" checked={autostart} disabled={autostartBusy}
        onChange={event => { void toggleAutostart(event.currentTarget.checked); }} />
    </Section>

    <Section title="Backup">
      <Text size="xs" c="dimmed" mt={-4}>Save your settings to a file or load them from one. Start with Windows is not included.</Text>
      <SimpleGrid cols={2} spacing="sm">
        <Button variant="default" leftSection={<IconDownload size={16} />} onClick={() => exportSettings(notify)}>Export settings</Button>
        <FileButton onChange={importSettings} accept="application/json,.json" resetRef={resetFile}>
          {props => <Button variant="default" leftSection={<IconUpload size={16} />} {...props}>Import settings</Button>}
        </FileButton>
      </SimpleGrid>
    </Section>

    <Section title="About">
      <Group justify="space-between" wrap="nowrap">
        <Text size="sm">Fliq <Text span c="dimmed">v{version}</Text></Text>
        <Group gap="xs" wrap="nowrap">
          <Button component="a" href="https://ko-fi.com/davidfn" target="_blank" size="xs" variant="subtle" color="gray"
            leftSection={<Image src="/KofiPour_112.png" alt="" w={16} h={16} />}>Ko-fi</Button>
          <Button component="a" href="https://github.com/Dav1d-Fn/desktop-flipclock" target="_blank" size="xs" variant="subtle"
            color="gray" leftSection={<IconBrandGithub size={16} />}>GitHub</Button>
        </Group>
      </Group>
    </Section>
  </Stack>;
}
