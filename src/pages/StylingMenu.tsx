import "@mantine/core/styles.css";
import "../styles/styles.css";
import { type ComponentType, useCallback, useRef, useState } from "react";
import { Box, MantineProvider, Notification, ScrollArea, Tabs, createTheme } from "@mantine/core";
import { IconCloud, IconPalette, IconSettings, IconTypography } from "@tabler/icons-react";
import AppearanceTab from "./settings/AppearanceTab";
import DisplayTab from "./settings/DisplayTab";
import WeatherTab from "./settings/WeatherTab";
import GeneralTab from "./settings/GeneralTab";
import type { Notify } from "./settings/controls";

const theme = createTheme({ primaryColor: "teal", defaultRadius: "md" });
const TABS: { value: string; label: string; icon: typeof IconPalette; Panel: ComponentType<{ notify: Notify }> }[] = [
  { value: "appearance", label: "Appearance", icon: IconPalette, Panel: AppearanceTab },
  { value: "display", label: "Display", icon: IconTypography, Panel: DisplayTab },
  { value: "weather", label: "Weather", icon: IconCloud, Panel: WeatherTab },
  { value: "general", label: "General", icon: IconSettings, Panel: GeneralTab },
];

// Settings window. Changes are written to the shared atoms; the clock window picks them up via storage events.
export default function StylingMenu() {
  const [tab, setTab] = useState<string | null>("appearance");
  const [notice, setNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const noticeTimer = useRef(0);
  const viewport = useRef<HTMLDivElement>(null);
  const notify = useCallback<Notify>((type, message) => {
    setNotice({ type, message });
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  return <MantineProvider theme={theme} defaultColorScheme="auto">
    <Tabs value={tab} onChange={value => { setTab(value); viewport.current?.scrollTo({ top: 0 }); }} className="settings-tabs">
      <Tabs.List grow>
        {TABS.map(({ value, label, icon: Icon }) =>
          <Tabs.Tab key={value} value={value} leftSection={<Icon size={16} />}>{label}</Tabs.Tab>)}
      </Tabs.List>
      <ScrollArea className="settings-scroll" viewportRef={viewport} type="auto" scrollbarSize={8}>
        <Box px="md" pt="md" pb="xl">
          {TABS.map(({ value, Panel }) => <Tabs.Panel key={value} value={value}><Panel notify={notify} /></Tabs.Panel>)}
        </Box>
      </ScrollArea>
    </Tabs>
    {notice && <Notification color={notice.type === "success" ? "teal" : "red"} onClose={() => setNotice(null)}
      withBorder className="settings-notice" role="status">{notice.message}</Notification>}
  </MantineProvider>;
}
