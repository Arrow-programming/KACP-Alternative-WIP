// A small pixel animation studio built with HTML, CSS, and JavaScript.
export const arcadeStarter = [
  { name: 'index.html', content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pixel studio</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main>
    <header>
      <h1>Pixel studio</h1>
      <button id="play" aria-pressed="false">Play animation</button>
    </header>
    <div id="pixels" aria-label="Pixel drawing canvas"></div>
    <div class="tools">
      <div id="palette" aria-label="Paint colors"></div>
      <button id="erase" aria-pressed="false">Eraser</button>
    </div>
    <footer>
      <div id="frames" aria-label="Animation frames"></div>
      <button id="remix">Remix</button>
      <button id="clear">Clear frame</button>
    </footer>
    <p>Paint a pixel, switch frames, then press play.</p>
  </main>
  <script src="script.js"></script>
</body>
</html>` },
  { name: 'style.css', content: `/* Change the palette in script.js, or style your studio here. */
* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: #171b29;
  color: #e9edf7;
  font-family: system-ui, sans-serif;
}

main {
  max-width: 420px;
  margin: auto;
  padding: 18px;
}

header, .tools, footer, #palette, #frames {
  display: flex;
  align-items: center;
  gap: 8px;
}

header, .tools {
  justify-content: space-between;
}

h1 {
  margin: 0;
  font-size: 20px;
  letter-spacing: -1px;
}

button {
  padding: 7px 9px;
  border: 1px solid #49506c;
  border-radius: 6px;
  background: #252b40;
  color: #e9edf7;
  font: 11px system-ui, sans-serif;
  cursor: pointer;
}

button:hover, button[aria-pressed="true"] {
  border-color: #b5a2ed;
  background: #3c365b;
}

button:focus-visible {
  outline: 2px solid #b5a2ed;
  outline-offset: 2px;
}

#pixels {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 3px;
  width: min(100%, 260px);
  margin: 18px auto;
  padding: 8px;
  border: 1px solid #49506c;
  border-radius: 10px;
  background: #111522;
  touch-action: none;
}

.pixel {
  padding: 0;
  aspect-ratio: 1;
  border: 0;
  border-radius: 3px;
}

#palette button {
  width: 22px;
  height: 22px;
  padding: 0;
  border: 2px solid transparent;
}

#palette button[aria-pressed="true"] {
  border-color: white;
}

footer {
  flex-wrap: wrap;
  margin-top: 14px;
}

#frames {
  margin-right: auto;
}

p {
  margin: 14px 0 0;
  color: #aab2cc;
  font-size: 11px;
  text-align: center;
}` },
  { name: 'script.js', content: `// Each frame is an 8 x 8 array. Try adding your own colors!
const colors = ['#96d6bb', '#b5a2ed', '#f4bc87', '#ec89ad'];
const blank = '#242c42';
const pattern = [
  '00100100',
  '00011000',
  '00111100',
  '01111110',
  '11011011',
  '11111111',
  '00100100',
  '01000010'
];
let frames = [];
let frame = 0;
let paint = colors[0];
let playing = false;
const canvas = document.querySelector('#pixels');
const palette = document.querySelector('#palette');
const frameButtons = document.querySelector('#frames');
const play = document.querySelector('#play');
const erase = document.querySelector('#erase');

function remix() {
  const color = colors[Math.floor(Math.random() * colors.length)];
  frames = [0, 1, 2].map(step => Array.from({ length: 64 }, (_, index) => {
    const row = Math.floor(index / 8);
    const column = index % 8;
    const wave = row > 5 ? (column + step) % 8 : column;
    return pattern[row][wave] === '1' ? color : blank;
  }));
}

function setPlaying(value) {
  playing = value;
  play.textContent = playing ? 'Pause animation' : 'Play animation';
  play.setAttribute('aria-pressed', String(playing));
}

const pixels = Array.from({ length: 64 }, (_, index) => {
  const pixel = document.createElement('button');
  pixel.className = 'pixel';
  pixel.setAttribute('aria-label', 'Paint pixel ' + (index + 1));
  const draw = () => {
    setPlaying(false);
    frames[frame][index] = paint;
    render();
  };
  pixel.addEventListener('click', draw);
  pixel.addEventListener('pointerenter', event => {
    if (event.buttons === 1) draw();
  });
  canvas.append(pixel);
  return pixel;
});

colors.forEach(color => {
  const swatch = document.createElement('button');
  swatch.style.background = color;
  swatch.setAttribute('aria-label', 'Paint ' + color);
  swatch.addEventListener('click', () => { paint = color; render(); });
  palette.append(swatch);
});

[0, 1, 2].forEach(index => {
  const button = document.createElement('button');
  button.textContent = index + 1;
  button.setAttribute('aria-label', 'Edit frame ' + (index + 1));
  button.addEventListener('click', () => {
    setPlaying(false);
    frame = index;
    render();
  });
  frameButtons.append(button);
});

function render() {
  pixels.forEach((pixel, index) => { pixel.style.background = frames[frame][index]; });
  Array.from(frameButtons.children).forEach((button, index) => {
    button.setAttribute('aria-pressed', String(index === frame));
  });
  Array.from(palette.children).forEach((button, index) => {
    button.setAttribute('aria-pressed', String(colors[index] === paint));
  });
  erase.setAttribute('aria-pressed', String(paint === blank));
}

play.addEventListener('click', () => setPlaying(!playing));
erase.addEventListener('click', () => { paint = blank; render(); });
document.querySelector('#clear').addEventListener('click', () => {
  setPlaying(false);
  frames[frame].fill(blank);
  render();
});
document.querySelector('#remix').addEventListener('click', () => {
  remix();
  render();
});
setInterval(() => {
  if (!playing) return;
  frame = (frame + 1) % frames.length;
  render();
}, 220);
remix();
render();` },
];
