// How a card draws its figure: plain text, a slanted 7-segment digit (LCD, LED, VFD), a 5x7 dot-matrix
// character or a nixie tube's stack of cathodes. Unlit segments, dots and cathodes stay faintly visible, as
// on the real displays. Characters a display cannot show fall back to text.

// Segments a-g, clockwise from the top, g in the middle.
const SEGMENTS = {
  0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg',
  9: 'abcdfg', A: 'abcefg', P: 'abefg', '-': 'g', ' ': '',
};

// The cell is 56 x 100, segments 10 thick with hexagonal ends that meet at the corners.
const T = 10, H = T / 2, GAP = 1.6;
const horizontal = (y, x0, x1) => `${x0},${y} ${x0 + H},${y - H} ${x1 - H},${y - H} ${x1},${y} ${x1 - H},${y + H} ${x0 + H},${y + H}`;
const vertical = (x, y0, y1) => `${x},${y0} ${x + H},${y0 + H} ${x + H},${y1 - H} ${x},${y1} ${x - H},${y1 - H} ${x - H},${y0 + H}`;
const [LEFT, RIGHT, TOP, MIDDLE, BOTTOM] = [H, 56 - H, H, 50, 100 - H];
const SEGMENT_SHAPES = {
  a: horizontal(TOP, LEFT + GAP, RIGHT - GAP),
  b: vertical(RIGHT, TOP + GAP, MIDDLE - GAP),
  c: vertical(RIGHT, MIDDLE + GAP, BOTTOM - GAP),
  d: horizontal(BOTTOM, LEFT + GAP, RIGHT - GAP),
  e: vertical(LEFT, MIDDLE + GAP, BOTTOM - GAP),
  f: vertical(LEFT, TOP + GAP, MIDDLE - GAP),
  g: horizontal(MIDDLE, LEFT + GAP, RIGHT - GAP),
};

// HD44780-style 5x7 characters, one string of five bits per row.
const DOTS = {
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110',
  2: '01110 10001 00001 00010 00100 01000 11111', 3: '11111 00010 00100 00010 00001 10001 01110',
  4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000',
  8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100',
  A: '01110 10001 10001 11111 10001 10001 10001', P: '11110 10001 10001 11110 10000 10000 10000',
  M: '10001 11011 10101 10101 10001 10001 10001', '-': '00000 00000 00000 11111 00000 00000 00000',
  ' ': '00000 00000 00000 00000 00000 00000 00000',
};

function Segments({ char }) {
  const lit = SEGMENTS[char];
  const shapes = Object.entries(SEGMENT_SHAPES);
  return <svg className="glyph glyph-segments" viewBox="-8 -2 72 104" aria-hidden="true">
    <g transform="translate(0 50) skewX(-6) translate(0 -50)">
      <g className="glyph-unlit">{shapes.filter(([name]) => !lit.includes(name)).map(([name, points]) => <polygon key={name} points={points} />)}</g>
      <g className="glyph-lit">{shapes.filter(([name]) => lit.includes(name)).map(([name, points]) => <polygon key={name} points={points} />)}</g>
    </g>
  </svg>;
}

function Dots({ char }) {
  const rows = DOTS[char].split(' ');
  const dots = rows.flatMap((row, y) => [...row].map((bit, x) => ({ x, y, on: bit === '1' })));
  const draw = on => dots.filter(dot => dot.on === on)
    .map(({ x, y }) => <circle key={`${x}-${y}`} cx={x * 10 + 5} cy={y * 10 + 5} r="4.2" />);
  // Ten units a dot: at one unit a dot, WebKitGTK clipped the lit dots' shadow filter (and the dots with it).
  return <svg className="glyph glyph-dots" viewBox="-3 -3 56 76" aria-hidden="true">
    <g className="glyph-unlit">{draw(false)}</g>
    <g className="glyph-lit">{draw(true)}</g>
  </svg>;
}

// A nixie tube holds all ten cathodes, front to back in this order; the unlit ones are a tangle of wire
// around the lit one. Drawn as outlines of the same text, so they line up with it in any font.
const CATHODES = '1627504983';

function Cathodes({ char }) {
  return <>
    <span className="glyph-cathodes" aria-hidden="true">
      {[...CATHODES].filter(digit => digit !== char).map(digit => <span key={digit}>{digit}</span>)}
    </span>
    <span className="glyph-cathode-lit">{char}</span>
  </>;
}

// mode: 'text' | 'segments' | 'dots' | 'cathodes' (FINISH_GLYPH).
export default function Glyph({ char, mode = 'text' }) {
  if (mode === 'segments' && char in SEGMENTS) return <Segments char={char} />;
  if (mode === 'dots' && char in DOTS) return <Dots char={char} />;
  if (mode === 'cathodes' && /^[0-9 ]$/.test(char)) return <Cathodes char={char} />;
  return char;
}

// The filters the finishes give lit segments and dots (finishes.css). Rendered once per page.
export function GlyphDefs() {
  return <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
    <defs>
      {/* Vacuum-fluorescent and LED light: the segment over two blurs of itself. */}
      <filter id="fliq-glow" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="2.2" result="near" />
        <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="far" />
        <feMerge><feMergeNode in="far" /><feMergeNode in="near" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
      {/* LCD: each segment casts a soft shadow on the reflector behind the liquid crystal. */}
      <filter id="fliq-lcd-shadow" x="-20%" y="-20%" width="150%" height="150%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="1.4" />
        <feOffset dx="2.6" dy="3.2" />
        <feComponentTransfer><feFuncA type="linear" slope=".22" /></feComponentTransfer>
        <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
      <filter id="fliq-dot-shadow" x="-20%" y="-20%" width="150%" height="150%">
        <feGaussianBlur in="SourceAlpha" stdDeviation=".8" />
        <feOffset dx="1.2" dy="1.4" />
        <feComponentTransfer><feFuncA type="linear" slope=".25" /></feComponentTransfer>
        <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </defs>
  </svg>;
}
