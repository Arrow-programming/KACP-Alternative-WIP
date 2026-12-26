/**
 * Icons for reference entries.
 * @module components/DocumentationIllustration
 */
const symbols = {
  min: 'min',
  max: 'max',
  abs: '|x|',
  log: 'ln',
  pow: 'xⁿ',
  sq: 'x²',
  sqrt: '√x',
  round: '≈',
  ceil: '⌈x⌉',
  floor: '⌊x⌋',
  constrain: '[x]',
  cos: 'cos',
  sin: 'sin',
  tan: 'tan',
  text: 'Aa',
  textFont: 'Serif',
  textSize: 'A↕',
  function: 'ƒ(x)',
  array: '[ ]',
  if: 'if ?',
  for: 'i++',
  while: 'while',
  key: 'A',
  keyCode: '65',
  keyIsPressed: 'A↓',
  keyPressed: '↓',
  keyReleased: '↑',
  keyTyped: 'Ab',
  debug: '>_',
  print: 'abc',
  width: 'W×H',
  draw: '▶',
  day: '31',
  hour: '12:00',
  millis: 'ms',
};

const icons = {
  rect: <rect x="12" y="19" width="56" height="38" rx="3" />,
  ellipse: <ellipse cx="40" cy="38" rx="29" ry="20" />,
  triangle: <path d="M10 59 40 14 70 59Z" />,
  line: <path d="m12 57 56-38" fill="none" />,
  point: (
    <>
      {[1, 2, 3, 4].map((n) => (
        <circle key={n} cx={n * 16} cy="38" r={n} />
      ))}
    </>
  ),
  arc: <path d="M12 40a28 22 0 0 0 56 0M18 30a24 18 0 0 1 44 0" />,
  bezier: <path d="M10 56C18-8 62 84 70 20" fill="none" />,
  curveVertex: (
    <>
      <path d="M10 55 29 23 51 53 70 20" fill="none" strokeDasharray="3 5" opacity=".35" />
      <path d="M10 55C17 43 21 23 29 23S43 53 51 53 63 32 70 20" fill="none" strokeWidth="4" />
      {[
        [10, 55],
        [29, 23],
        [51, 53],
        [70, 20],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="3.5" fill="var(--surface)" />
      ))}
    </>
  ),
  bezierVertex: (
    <>
      <path d="M13 58V22C62 6 72 45 45 58Z" />
      <circle cx="13" cy="22" r="3" />
      <circle cx="45" cy="58" r="3" />
    </>
  ),
  quad: <path d="m18 19 41 5 13 35-63-5Z" />,
  beginShape: <path d="M10 57V20h26v15h34v22Z" />,
  image: (
    <g fill="none">
      <rect x="11" y="14" width="58" height="48" rx="5" />
      <circle cx="53" cy="28" r="5" />
      <path d="m16 55 17-20 14 16 8-10 10 14" />
    </g>
  ),
  playSound: (
    <>
      <path d="M12 30h12l18-14v44L24 46H12Z" />
      <path d="M51 27q16 11 0 22m8-31q26 20 0 40" fill="none" />
    </>
  ),
  playMusic: (
    <g fill="none">
      <path d="M30 53V22l33-7v31M30 29l33-7" />
      <ellipse cx="22" cy="54" rx="8" ry="6" fill="currentColor" />
      <ellipse cx="55" cy="47" rx="8" ry="6" fill="currentColor" />
    </g>
  ),
  random: (
    <>
      <rect x="15" y="13" width="50" height="50" rx="10" />
      {[
        [27, 25],
        [53, 25],
        [40, 38],
        [27, 51],
        [53, 51],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="3" fill="currentColor" stroke="none" />
      ))}
    </>
  ),
  noFill: (
    <>
      <circle cx="40" cy="38" r="23" fill={'none'} stroke={'currentColor'} />
      <path d="m15 63 50-50" fill="none" stroke="var(--muted)" />
    </>
  ),
  noStroke: (
    <>
      <circle cx="40" cy="38" r="23" fill={'currentColor'} stroke={'none'} />
      <path d="m15 63 50-50" fill="none" stroke="var(--muted)" />
    </>
  ),
  strokeWeight: (
    <>
      {[2, 5, 9].map((weight, i) => (
        <path key={weight} d={`M14 ${20 + i * 18}h52`} strokeWidth={weight} />
      ))}
    </>
  ),
  fill: (
    <>
      <path d="M13 35 34 14 55 35 34 56Z" fill="var(--surface)" stroke="none" />
      <path d="M13 35h42L34 56Z" fill="currentColor" stroke="none" />
      <path d="M13 35 34 14 55 35 34 56Z" fill="none" strokeWidth="3" />
      <path
        d="M64 40c-2 4-6 9-6 13a6 6 0 0 0 12 0c0-4-4-9-6-13Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M14 66h56" fill="none" strokeWidth="3" />
    </>
  ),
  stroke: (
    <>
      <rect x="16" y="14" width="48" height="48" rx="6" fill="none" strokeWidth="5" />
      <rect
        x="25"
        y="23"
        width="30"
        height="30"
        rx="2"
        fill="none"
        strokeDasharray="3 5"
        opacity=".3"
      />
    </>
  ),
  color: (
    <>
      <path d="M40 10C21 10 10 23 10 39s12 26 25 26c11 0 3-13 12-13h9c20 0 18-42-16-42Z" />
      {[
        [27, 25],
        [45, 22],
        [58, 33],
        [24, 43],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="4" fill="currentColor" />
      ))}
    </>
  ),
  blendColor: (
    <>
      <circle cx="29" cy="38" r="22" />
      <circle cx="51" cy="38" r="22" fill="currentColor" fillOpacity=".45" />
    </>
  ),
  lerpColor: (
    <>
      {[0.2, 0.4, 0.6, 0.8, 1].map((opacity, i) => (
        <rect
          key={i}
          x={10 + i * 12}
          y="18"
          width="12"
          height="40"
          fill="currentColor"
          fillOpacity={opacity}
          stroke="none"
        />
      ))}
    </>
  ),
  rotate: (
    <>
      <path d="M14 29a27 27 0 1 1 1 25M14 13v16h16" fill="none" />
      <rect x="29" y="29" width="24" height="24" rx="3" transform="rotate(30 41 41)" />
    </>
  ),
  scale: (
    <>
      <rect
        x="12"
        y="12"
        width="56"
        height="52"
        rx="4"
        fill="none"
        strokeDasharray="5 5"
        opacity=".55"
      />
      <rect x="12" y="40" width="25" height="24" rx="3" />
      <path d="M37 40 58 22M45 22h13v13" fill="none" strokeWidth="3" />
    </>
  ),
  dist: (
    <g fill="none">
      <path d="M21 38h38" />
      <circle cx="16" cy="38" r="5" />
      <circle cx="64" cy="38" r="5" />
    </g>
  ),
  PVector: (
    <>
      <path d="M16 14v46h50" fill="none" opacity=".45" />
      <path d="M16 60 59 20m-14 2 14-2-3 14" fill="none" strokeWidth="3" />
      <circle cx="16" cy="60" r="4" fill="currentColor" stroke="none" />
    </>
  ),
  translate: (
    <>
      <rect x="8" y="30" width="23" height="23" rx="3" opacity=".5" />
      <rect x="49" y="30" width="23" height="23" rx="3" />
      <path d="M20 17h41m-8-7 8 7-8 7" fill="none" />
    </>
  ),
  println: (
    <g fill="none">
      <rect x="11" y="16" width="58" height="44" rx="5" />
      <path d="m21 27 8 7-8 7M37 41h13M21 50h29" />
    </g>
  ),
  'Program.restart': (
    <path
      d="M20 27a23 23 0 1 1-2 20M20 13v14h14"
      fill="none"
      strokeWidth="3"
    />
  ),
};

const categoryIcons = {
  colors: (
    <>
      <circle cx="29" cy="31" r="19" fill="#b6d98a" />
      <circle cx="51" cy="31" r="19" fill="#81ba7d" />
      <circle cx="40" cy="49" r="19" fill="#4c9667" />
    </>
  ),
  text: (
    <text x="11" y="52" fontSize="37" fontFamily="Georgia, serif" stroke="none">
      Aa
    </text>
  ),
  mouse: <path d="M23 10v50l13-13 10 19 10-6-10-18h22Z" />,
  keyboard: (
    <>
      <rect x="8" y="19" width="64" height="39" rx="6" />
      {[20, 33, 46, 59].map((x) => (
        <path key={x} d={`M${x} 28v8m0 7v5`} />
      ))}
      <path d="M28 53h24" />
    </>
  ),
  math: (
    <>
      <path d="M10 40h60M40 9v58" fill="none" opacity=".4" />
      <path d="M9 46Q24 2 40 38T71 30" fill="none" stroke="#de9c4d" />
    </>
  ),
  trigonometry: (
    <>
      <path d="M10 40h60M40 9v58" fill="none" opacity=".4" />
      <path d="M9 46Q24 2 40 38T71 30" fill="none" stroke="#de9c4d" />
    </>
  ),
  'date-time': (
    <>
      <circle cx="40" cy="38" r="27" />
      <path d="M40 19v21l15 9" fill="none" />
    </>
  ),
  environment: (
    <>
      <circle cx="40" cy="38" r="27" />
      <path d="M40 19v21l15 9" fill="none" />
    </>
  ),
  transform: (
    <>
      <rect x="12" y="28" width="29" height="29" opacity=".4" />
      <path d="m44 12 23 23-23 23-23-23Z" />
      <path d="M12 15h16m-5-5 5 5-5 5" fill="none" />
    </>
  ),
};

/**
 * @param {Object} props `symbol`.
 * @function SymbolIcon
 * @memberof module:components/DocumentationIllustration~
 */
function SymbolIcon({ symbol }) {
  return (
    <>
      <rect x="7" y="13" width="66" height="50" rx="9" />
      <text
        x="40"
        y="47"
        textAnchor="middle"
        fontSize={symbol.length > 3 ? 18 : 26}
        fontFamily="monospace"
        fontWeight="600"
        fill="currentColor"
        stroke="none"
      >
        {symbol}
      </text>
    </>
  );
}

const fallbackIcon = (
  <path d="m25 23-15 15 15 15m30-30 15 15-15 15M46 17 34 59" fill="none" />
);

/**
 * Picks an icon for the entry, falling back to its category.
 * @param {Object} props `entry`.
 * @function DocumentationIllustration
 * @memberof module:components/DocumentationIllustration~
 */
export default function DocumentationIllustration({ entry }) {
  const symbol = symbols[entry.id];
  let drawing = icons[entry.id === 'background' ? 'fill' : entry.id];

  if (!drawing && symbol) {
    drawing = <SymbolIcon symbol={symbol} />;
  }

  if (!drawing) {
    drawing = categoryIcons[entry.categoryId] ?? fallbackIcon;
  }

  return (
    <svg
      className="docs-illustration"
      viewBox="0 0 80 76"
      aria-hidden="true"
      focusable="false"
      data-docs-icon={entry.id}
      fill="var(--docs-icon-fill)"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {drawing}
    </svg>
  );
}
