import { memo, useState } from 'react';

// CSS owns the animation: one flap, hinged at the middle, falls from the top half to the bottom half.
// Its front face is the old top half and its back face the new bottom half, like a real split-flap.
export default memo(function Flip({ value }) {
  const [state, setState] = useState({ value, previous: value, revision: 0, animating: false });
  if (value !== state.value) {
    setState({ value, previous: state.value, revision: state.revision + 1, animating: true });
  }
  const half = (position, text, extra = '') => <span
    className={`flip-half flip-${position} ${extra}`} aria-hidden="true">
    <span>{text}</span>
  </span>;
  return <span className={`clock-character${state.animating ? ' flipping' : ''}`} role="img" aria-label={value}>
    {half('top', value)}
    {half('bottom', state.animating ? state.previous : value)}
    {state.animating && <span key={state.revision} className="flip-flap" onAnimationEnd={event => {
      // Shading animations on the faces bubble up too; only the flap's own fall ends the flip.
      if (event.target === event.currentTarget) {
        setState(current => current.revision === state.revision ? { ...current, animating: false } : current);
      }
    }}>
      {half('top', state.previous, 'flap-front')}
      {half('bottom', value, 'flap-back')}
    </span>}
  </span>;
});
