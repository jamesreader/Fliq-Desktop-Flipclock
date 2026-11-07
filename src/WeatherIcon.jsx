// Colorful weather icons drawn inline (no image files, crisp at every clock size).
// Colors are fixed on purpose: a sun is yellow on any theme. Clouds carry a soft outline
// so they read on both dark and light backgrounds.
const CLOUD = 'M9 25h14.5a5.5 5.5 0 0 0 .7-10.96A7.6 7.6 0 0 0 9.4 15.1 5 5 0 0 0 9 25z';
const cloud = (fill, stroke = '#64748b', transform) =>
  <path d={CLOUD} fill={fill} stroke={stroke} strokeWidth="1" strokeLinejoin="round" transform={transform} />;
const rays = (cx, cy, inner, outer, color, width = 2.2) => [0, 45, 90, 135, 180, 225, 270, 315].map(angle => {
  const r = angle * Math.PI / 180, cos = Math.cos(r), sin = Math.sin(r);
  return <line key={angle} x1={cx + cos * inner} y1={cy + sin * inner} x2={cx + cos * outer} y2={cy + sin * outer}
    stroke={color} strokeWidth={width} strokeLinecap="round" />;
});
const sun = (cx, cy, r) => <g>
  {rays(cx, cy, r + 2.2, r + 5, '#f59e0b', r > 5 ? 2.2 : 1.8)}
  <circle cx={cx} cy={cy} r={r} fill="#fbbf24" stroke="#f59e0b" strokeWidth="1" />
</g>;
const moon = (transform = '') => <path d="M19.5 4.5a11 11 0 1 0 8 17.6A9 9 0 0 1 19.5 4.5z"
  fill="#fde68a" stroke="#d6a91f" strokeWidth="1" strokeLinejoin="round" transform={transform} />;
const drops = color => [11, 16, 21].map(x =>
  <line key={x} x1={x} y1="25.5" x2={x - 1.5} y2="29.5" stroke={color} strokeWidth="2" strokeLinecap="round" />);
const halfSun = (color, rim) => <g>
  <path d="M8.5 22a7.5 7.5 0 0 1 15 0z" fill={color} stroke={rim} strokeWidth="1" />
  {[-60, -30, 0, 30, 60].map(a => {
    const r = (a - 90) * Math.PI / 180;
    return <line key={a} x1={16 + Math.cos(r) * 9.5} y1={22 + Math.sin(r) * 9.5} x2={16 + Math.cos(r) * 12}
      y2={22 + Math.sin(r) * 12} stroke={rim} strokeWidth="1.8" strokeLinecap="round" />;
  })}
  <line x1="3" y1="22.5" x2="29" y2="22.5" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
</g>;
const arrow = (up, color) => <path d={up ? 'M16 31v-5m-2.5 2.5L16 26l2.5 2.5' : 'M16 25.5v5m-2.5-2.5L16 30.5l2.5-2.5'}
  fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />;

const ICONS = {
  sun: sun(16, 16, 6.5),
  moon: moon(),
  'partly-day': <g>{sun(11, 11, 4.6)}{cloud('#f1f5f9', '#64748b', 'translate(3 2)')}</g>,
  'partly-night': <g>{moon('translate(-3 -1) scale(.75)')}{cloud('#e2e8f0', '#64748b', 'translate(3 2)')}</g>,
  cloud: cloud('#e2e8f0'),
  rain: <g>{cloud('#cbd5e1', '#64748b', 'translate(0 -4)')}{drops('#38bdf8')}</g>,
  storm: <g>{cloud('#94a3b8', '#475569', 'translate(0 -4)')}
    <path d="M17 19l-4.5 6.5h3.5L14 31l6-8h-3.8l2.3-4z" fill="#facc15" stroke="#ca8a04" strokeWidth=".8" strokeLinejoin="round" /></g>,
  snow: <g>{cloud('#f1f5f9', '#64748b', 'translate(0 -4)')}
    {[[11, 26], [16, 29], [21, 26]].map(([x, y]) => <g key={x} stroke="#38bdf8" strokeWidth="1.4" strokeLinecap="round">
      <line x1={x - 2} y1={y} x2={x + 2} y2={y} /><line x1={x} y1={y - 2} x2={x} y2={y + 2} /></g>)}</g>,
  hail: <g>{cloud('#cbd5e1', '#64748b', 'translate(0 -4)')}
    {[[11, 26.5], [16, 29], [21, 26.5]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.6" fill="#a5f3fc" stroke="#0891b2" strokeWidth=".8" />)}</g>,
  fog: <g>{cloud('#e2e8f0', '#64748b', 'translate(0 -5)')}
    {[[6, 24, 26], [8, 28, 24]].map(([x1, y, x2]) =>
      <line key={y} x1={x1} y1={y} x2={x2} y2={y} stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />)}</g>,
  sunrise: <g>{halfSun('#fdba74', '#f97316')}{arrow(true, '#f97316')}</g>,
  sunset: <g>{halfSun('#fb923c', '#ea580c')}{arrow(false, '#ea580c')}</g>,
  thermometer: <g><rect x="13.5" y="4" width="5" height="18" rx="2.5" fill="#f1f5f9" stroke="#64748b" />
    <rect x="15" y="11" width="2" height="12" fill="#ef4444" /><circle cx="16" cy="25" r="4.5" fill="#ef4444" stroke="#b91c1c" /></g>,
};

export default function WeatherIcon({ kind, label }) {
  return <svg className="weather-icon" viewBox="0 0 32 32" role="img" aria-label={label ?? kind}>
    {ICONS[kind] ?? ICONS.thermometer}
  </svg>;
}
