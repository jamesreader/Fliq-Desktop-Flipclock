import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ColorInput, Group, Slider, Stack, Text, convertHsvaTo, isColorValid, parseColor } from '@mantine/core';
import { useAtom } from 'jotai';
import { ATOMS } from '../atoms';

export type StringAtom = typeof ATOMS.TEXT_COLOR;
export type NumberAtom = typeof ATOMS.CLOCK_PADDING;
export type Notify = (type: 'success' | 'error', message: string) => void;

export function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return <Stack gap="sm">
    <Group justify="space-between" mih={22} wrap="nowrap">
      <Text size="xs" c="dimmed" tt="uppercase" fw={600}>{title}</Text>
      {right}
    </Group>
    {children}
  </Stack>;
}

// A text draft that commits ~300ms after typing stops, at once on flush (blur), and before the page goes away.
export function useDraft(atom: StringAtom, delay = 300) {
  const [value, setValue] = useAtom(atom);
  const [draft, setDraft] = useState(value);
  const committed = useRef(value);
  const pending = useRef<string | null>(null);
  const timer = useRef(0);
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    if (pending.current === null) return;
    committed.current = pending.current;
    setValue(pending.current);
    pending.current = null;
  }, [setValue]);
  // Follow outside changes (theme, import, the other window) of this atom only.
  useEffect(() => {
    if (value === committed.current) return;
    committed.current = value;
    pending.current = null;
    window.clearTimeout(timer.current);
    setDraft(value);
  }, [value]);
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, [flush]);
  const change = (next: string, now = false) => {
    setDraft(next);
    pending.current = next;
    window.clearTimeout(timer.current);
    if (now) flush(); else timer.current = window.setTimeout(flush, delay);
  };
  return { draft, change, flush };
}

// Local draft so hex values can be typed; only valid colors reach the atom.
export function ColorField({ label, atom, description }: { label: string; atom: StringAtom; description?: string }) {
  const [value, setValue] = useAtom(atom);
  const [draft, setDraft] = useState(value);
  const committed = useRef(value);
  const typed = useRef(value);
  useEffect(() => {
    if (value !== committed.current) { committed.current = value; typed.current = value; setDraft(value); }
  }, [value]);
  const commit = (color: string) => {
    if (!isColorValid(color) || color === committed.current) return;
    committed.current = color;
    setValue(color);
  };
  const change = (next: string) => { typed.current = next; setDraft(next); };
  // Mantine fires onChangeEnd for short #rgb/#rgba while typing; wait for the full form or blur.
  const changeEnd = (color: string) => { if (!/^#?[0-9a-f]{3,5}$/i.test(typed.current.trim())) commit(color); };
  // On blur apply what was typed (normalized), or fall back to the saved color.
  const blur = () => {
    if (!isColorValid(typed.current)) return change(committed.current);
    const color = convertHsvaTo('hexa', parseColor(typed.current));
    commit(color);
    change(color);
  };
  return <ColorInput label={label} description={description} value={draft} onChange={change}
    onChangeEnd={changeEnd} onBlur={blur} fixOnBlur={false} format="hexa" />;
}

type SliderFieldProps = {
  label: string; value: number; onChange: (value: number) => void; onChangeEnd?: (value: number) => void;
  min?: number; max?: number; unit?: string; disabled?: boolean;
};
export function SliderField({ label, value, onChange, onChangeEnd, min = 0, max = 100, unit = '', disabled }: SliderFieldProps) {
  return <Stack gap={6}>
    <Group justify="space-between" wrap="nowrap">
      <Text size="sm" fw={500} c={disabled ? 'dimmed' : undefined}>{label}</Text>
      <Text size="sm" c="dimmed">{value}{unit}</Text>
    </Group>
    <Slider value={value} onChange={onChange} onChangeEnd={onChangeEnd} min={min} max={max} disabled={disabled}
      label={null} aria-label={label} />
  </Stack>;
}

export function AtomSlider({ atom, ...props }: Omit<SliderFieldProps, 'value' | 'onChange'> & { atom: NumberAtom }) {
  const [value, setValue] = useAtom(atom);
  return <SliderField value={value} onChange={setValue} {...props} />;
}
