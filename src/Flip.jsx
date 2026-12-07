import { memo, useEffect, useState } from 'react';
import { flapSound } from './flipSound';
import Glyph from './Glyph';

const DIGITS = '0123456789';
const isDigit = char => char.length === 1 && DIGITS.includes(char);
// Flap timings: an ordinary flip, one fast step of a roll, and the roll's last step (it lands with the bounce).
export const FLIP_MS = { tick: 560, roll: 90, land: 300 };
// The flap first lands at 78% of its animation (see scripts/flip-motion.mjs).
const LAND_AT = .78;

// The next flip for a card that shows state.face and should show value, or the same state if none starts.
// Rolling, digits step forward through the drum (…8, 9, 0, 1…); otherwise a card flips straight to the value.
export function advance(state, value, roll) {
  if (state.animating || state.face === value) return state;
  const rolling = (state.rolling || roll) && isDigit(state.face) && isDigit(value);
  const face = rolling ? DIGITS[(DIGITS.indexOf(state.face) + 1) % 10] : value;
  return {
    face, previous: state.face, revision: state.revision + 1, animating: true,
    kind: !rolling ? 'tick' : face === value ? 'land' : 'roll',
    rolling: rolling && face !== value,
    first: !state.rolling, // the flip that starts a change waits for the ripple delay; later roll steps don't
  };
}

function initial(value, roll) {
  const face = roll && isDigit(value) ? '0' : value;
  return advance({ face, previous: face, revision: 0, animating: false, rolling: false }, value, roll);
}

// One split-flap card. roll: digits roll through to a new value; delay: ms before the flip starts (ripple);
// volume: flap sound level, 0 = silent; voice: which sound (FLIP_VOICES); glyph: how figures are drawn
// (FINISH_GLYPH).
export default memo(function Flip({ value, roll = false, delay = 0, volume = 0, voice, glyph = 'text' }) {
  const [state, setState] = useState(() => initial(value, roll));
  const next = advance(state, value, roll);
  if (next !== state) setState(next);
  const ms = FLIP_MS[state.kind], wait = state.first ? delay : 0;
  const done = revision => setState(current => current.revision === revision ? { ...current, animating: false } : current);

  useEffect(() => {
    if (!state.animating) return undefined;
    flapSound({ land: (wait + ms * LAND_AT) / 1000, settle: ms * (1 - LAND_AT) / 1000, volume, voice, light: state.kind === 'roll' });
    // animationend can be lost (an animation suspended while the window is hidden): finish anyway.
    const fallback = setTimeout(() => done(state.revision), wait + ms + 400);
    return () => clearTimeout(fallback);
  }, [state.revision]); // eslint-disable-line react-hooks/exhaustive-deps

  const half = (position, content, extra = '') => <span className={`flip-half flip-${position} ${extra}`} aria-hidden="true">{content}</span>;
  const draw = char => <Glyph char={char} mode={glyph} />;
  return <span className={`clock-character${state.animating ? ' flipping' : ''}`} role="img" aria-label={value}
    style={state.animating ? { '--flip-duration': `${ms}ms`, '--flip-delay': `${wait}ms` } : undefined}>
    {half('top', <span>{draw(state.face)}</span>)}
    {half('bottom', <><span className="old-glyph">{state.animating ? draw(state.previous) : ''}</span><span className="new-glyph">{draw(state.face)}</span></>)}
    {state.animating && <span key={state.revision} className="flip-flap" onAnimationEnd={event => {
      if (event.target === event.currentTarget) done(state.revision);
    }}>
      {half('top', <span>{draw(state.previous)}</span>, 'flap-front')}
      {half('bottom', <span>{draw(state.face)}</span>, 'flap-back')}
    </span>}
  </span>;
});

// A card at rest, for previews (the theme tiles).
export function StaticCard({ char, glyph = 'text' }) {
  return <span className="clock-character" aria-hidden="true">
    <span className="flip-half flip-top"><span><Glyph char={char} mode={glyph} /></span></span>
    <span className="flip-half flip-bottom"><span className="new-glyph"><Glyph char={char} mode={glyph} /></span></span>
  </span>;
}
