import '../styles/styles.css';
import { useEffect, useRef, useState } from 'react';
import FlipClock from './FlipClock';
import { invoke } from '@tauri-apps/api/core';
import { LogicalPosition, getCurrentWindow, PhysicalSize } from '@tauri-apps/api/window';
import { CheckMenuItem, Menu, MenuItem, Submenu } from '@tauri-apps/api/menu';
import { enable, disable, isEnabled } from '@tauri-apps/plugin-autostart';
import { saveWindowState, StateFlags, restoreStateCurrent } from '@tauri-apps/plugin-window-state';
import { ATOMS } from './atoms';
import { FLIP_VOICES, SCALE_OPTIONS } from '../definitions';
import { stepScale } from '../settingsTools';
import { previewFlap } from '../flipSound';
import { getDefaultStore, useAtomValue } from 'jotai';

const report = (error: unknown) => console.error('Window operation failed:', error);
const store = getDefaultStore();

// The OS registration is the source of truth, not the stored flag.
async function toggleAutostart() {
  const on = await isEnabled();
  if (on) await disable(); else await enable();
  store.set(ATOMS.AUTOSTART, !on);
}

type ContextMenu = { menu: Menu; dateRow: CheckMenuItem; weather: CheckMenuItem; sound: CheckMenuItem; voices: CheckMenuItem[]; startup: CheckMenuItem; taskbar: CheckMenuItem; top: CheckMenuItem; lock: CheckMenuItem; sizes: CheckMenuItem[] };

// One flap with the current sound settings, on their output.
const hearSound = () => previewFlap({ voice: store.get(ATOMS.FLIP_VOICE), volume: store.get(ATOMS.FLIP_VOLUME), output: store.get(ATOMS.FLIP_OUTPUT) }).catch(report);
// Built once and reused; actions read the store at click time, never render-time closures.
async function buildContextMenu(): Promise<ContextMenu> {
  const settings = await MenuItem.new({ text: 'Styling', action: () => { invoke('open_stylingmenu_window').catch(report); } });
  const sizes = await Promise.all(SCALE_OPTIONS.map(({ value, label }) => CheckMenuItem.new({
    text: label, checked: false, action: () => store.set(ATOMS.CLOCK_SCALE, value),
  })));
  const size = await Submenu.new({ text: 'Size', items: sizes });
  const dateRow = await CheckMenuItem.new({ text: 'Show Date Row', checked: false,
    action: () => store.set(ATOMS.SECOND_ROW_ENABLED, !store.get(ATOMS.SECOND_ROW_ENABLED)) });
  const weather = await CheckMenuItem.new({ text: 'Show Weather', checked: false,
    action: () => store.set(ATOMS.SIDE_WEATHER, !store.get(ATOMS.SIDE_WEATHER)) });
  const sound = await CheckMenuItem.new({ text: 'Flip Sound', checked: false, action: () => {
    const on = !store.get(ATOMS.FLIP_SOUND);
    store.set(ATOMS.FLIP_SOUND, on);
    if (on) hearSound();
  } });
  // Picking a sound turns sound on and plays it once.
  const voices = await Promise.all(FLIP_VOICES.map(({ id, name }) => CheckMenuItem.new({ text: name, checked: false, action: () => {
    store.set(ATOMS.FLIP_VOICE, id);
    store.set(ATOMS.FLIP_SOUND, true);
    hearSound();
  } })));
  const voice = await Submenu.new({ text: 'Sound', items: voices });
  const startup = await CheckMenuItem.new({ text: 'Start on login', checked: false, action: () => { toggleAutostart().catch(report); } });
  const taskbar = await CheckMenuItem.new({ text: 'Hide in Taskbar', checked: false,
    action: () => store.set(ATOMS.HIDE_IN_TASKBAR, !store.get(ATOMS.HIDE_IN_TASKBAR)) });
  const top = await CheckMenuItem.new({ text: 'Always on Top', checked: false,
    action: () => store.set(ATOMS.ALWAYS_ON_TOP, !store.get(ATOMS.ALWAYS_ON_TOP)) });
  const lock = await CheckMenuItem.new({ text: 'Lock Position', checked: false,
    action: () => store.set(ATOMS.LOCK_POSITION, !store.get(ATOMS.LOCK_POSITION)) });
  const exit = await MenuItem.new({ text: 'Exit', action: () => {
    // Closing the main window exits the app (lib.rs); save the position first.
    saveWindowState(StateFlags.POSITION).catch(report)
      .finally(() => { getCurrentWindow().close().catch(report); });
  } });
  const menu = await Menu.new({ items: [settings, size, dateRow, weather, sound, voice, startup, taskbar, top, lock, exit] });
  return { menu, dateRow, weather, sound, voices, startup, taskbar, top, lock, sizes };
}

function App() {
  const hideInTaskbar = useAtomValue(ATOMS.HIDE_IN_TASKBAR);
  const alwaysOnTop = useAtomValue(ATOMS.ALWAYS_ON_TOP);
  const format = useAtomValue(ATOMS.TIME_FORMAT);
  const secondRowTimeFormat = useAtomValue(ATOMS.SECOND_ROW_TIME_FORMAT);
  const menuOpen = useRef(false);
  const contextMenu = useRef<Promise<ContextMenu> | null>(null);
  // The window starts hidden (tauri.conf.json) and appears once it has its size and saved position,
  // instead of popping up small in a corner and jumping into place.
  const [ready, setReady] = useState(false);
  const positioned = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    positioned.current = restoreStateCurrent(StateFlags.POSITION).catch(report);
    // Self-heal: if the user turned start on login on but the OS entry has gone missing
    // (installer upgrade, cleanup tool, moved binary), put it back pointing at this exe.
    isEnabled().then(async on => {
      if (!on && store.get(ATOMS.AUTOSTART)) {
        await enable();
        on = await isEnabled();
      }
      store.set(ATOMS.AUTOSTART, on);
    }).catch(report);
  }, []);
  useEffect(() => { getCurrentWindow().setSkipTaskbar(hideInTaskbar).catch(report); }, [hideInTaskbar]);
  useEffect(() => { getCurrentWindow().setAlwaysOnTop(alwaysOnTop).catch(report); }, [alwaysOnTop]);

  useEffect(() => {
    // The frame includes the drop-shadow margin; the window is sized to it.
    const container = document.getElementById('flipclock-frame');
    if (!container) return;
    const appWindow = getCurrentWindow();
    let timer = 0;
    let disposed = false;
    let lastSize = '';
    let pending = false;
    let changed = false;
    let unlistenResized: (() => void) | undefined;
    let revealed = false;
    async function reveal() {
      if (revealed || disposed) return;
      revealed = true;
      await positioned.current;
      await appWindow.show().catch(report);
      setReady(true);
    }
    const revealAnyway = setTimeout(() => { void reveal(); }, 2500);
    async function resize() {
      if (disposed) return;
      if (pending) { changed = true; return; }
      // CSS px times devicePixelRatio: covers display scaling AND Windows text scaling,
      // which WebView2 applies as zoom without changing the window's scale factor.
      const rect = container!.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.ceil(Math.max(rect.width, container!.scrollWidth) * ratio));
      const height = Math.max(1, Math.ceil(Math.max(rect.height, container!.scrollHeight) * ratio));
      const size = `${width}:${height}`;
      if (size === lastSize) return;
      pending = true;
      try {
        await appWindow.setSize(new PhysicalSize(width, height));
        lastSize = size;
        void reveal();
      } catch (error) { report(error); }
      finally {
        pending = false;
        if (changed && !disposed) { changed = false; schedule(); }
      }
    }
    function schedule() {
      // A timer, not requestAnimationFrame: the window starts hidden, and rAF doesn't run until it shows.
      clearTimeout(timer);
      timer = window.setTimeout(() => { void resize(); }, 16);
    }
    // Border box, so padding changes resize the window too.
    const observer = new ResizeObserver(schedule);
    observer.observe(container, { box: 'border-box' });
    // Anything else that resizes the window (snap, DPI change) gets corrected back to the content.
    appWindow.onResized(({ payload: { width, height } }) => {
      const [expectedWidth, expectedHeight] = lastSize.split(':').map(Number);
      // Ignore the echo of our own setSize (rounding can differ by a pixel).
      if (Math.abs(width - expectedWidth) <= 1 && Math.abs(height - expectedHeight) <= 1) return;
      lastSize = '';
      schedule();
    }).then(unlisten => { if (disposed) unlisten(); else unlistenResized = unlisten; }).catch(report);
    document.fonts.ready.then(() => { if (!disposed) schedule(); });
    // Zoom/DPI changes (moving monitors, text size) change the ratio without resizing the box.
    let ratioQuery: MediaQueryList | undefined;
    function onRatio() { if (!disposed) { watchRatio(); schedule(); } }
    function watchRatio() {
      ratioQuery?.removeEventListener('change', onRatio);
      ratioQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      ratioQuery.addEventListener('change', onRatio);
    }
    watchRatio();
    schedule();
    return () => {
      disposed = true; observer.disconnect(); clearTimeout(timer); unlistenResized?.(); clearTimeout(revealAnyway);
      ratioQuery?.removeEventListener('change', onRatio);
    };
  }, []);

  useEffect(() => {
    const save = () => { saveWindowState(StateFlags.POSITION).catch(report); };
    window.addEventListener('beforeunload', save);
    return () => { window.removeEventListener('beforeunload', save); };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey || event.metaKey) return;
      const direction = event.key === '=' || event.key === '+' ? 1 : event.key === '-' ? -1 : 0;
      if (!direction) return;
      event.preventDefault();
      store.set(ATOMS.CLOCK_SCALE, stepScale(store.get(ATOMS.CLOCK_SCALE), direction));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => { window.removeEventListener('keydown', onKeyDown); };
  }, []);

  useEffect(() => () => {
    contextMenu.current?.then(({ menu, dateRow, weather, startup, taskbar, top, lock, sizes }) => Promise.all(
      [menu, dateRow, weather, startup, taskbar, top, lock, ...sizes].map(resource => resource.close()))).catch(report);
  }, []);

  async function openContextMenu(x: number, y: number) {
    if (menuOpen.current) return;
    menuOpen.current = true;
    try {
      contextMenu.current ??= buildContextMenu();
      const built = await contextMenu.current.catch(error => { contextMenu.current = null; throw error; });
      const autostart = await isEnabled().catch(() => store.get(ATOMS.AUTOSTART));
      store.set(ATOMS.AUTOSTART, autostart);
      const scale = store.get(ATOMS.CLOCK_SCALE);
      // Native check items toggle themselves on click; re-sync them to the real state each time.
      await Promise.all([
        built.dateRow.setChecked(store.get(ATOMS.SECOND_ROW_ENABLED)),
        built.weather.setChecked(store.get(ATOMS.SIDE_WEATHER)),
        built.sound.setChecked(store.get(ATOMS.FLIP_SOUND)),
        ...built.voices.map((item, index) => item.setChecked(FLIP_VOICES[index].id === store.get(ATOMS.FLIP_VOICE))),
        built.startup.setChecked(autostart),
        built.taskbar.setChecked(store.get(ATOMS.HIDE_IN_TASKBAR)),
        built.top.setChecked(store.get(ATOMS.ALWAYS_ON_TOP)),
        built.lock.setChecked(store.get(ATOMS.LOCK_POSITION)),
        ...built.sizes.map((item, index) => item.setChecked(SCALE_OPTIONS[index].value === scale)),
      ]);
      await built.menu.popup(new LogicalPosition(x, y));
    } finally {
      menuOpen.current = false;
    }
  }
  return <div id="maindiv"
    onMouseDown={event => {
      if (event.button === 0 && !store.get(ATOMS.LOCK_POSITION)) getCurrentWindow().startDragging().catch(report);
    }}
    onContextMenu={event => { event.preventDefault(); openContextMenu(event.clientX, event.clientY).catch(report); }}>
    <FlipClock format={format} secondRowTimeFormat={secondRowTimeFormat} ready={ready} />
  </div>;
}
export default App;
