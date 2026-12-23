/**
 * Data for the in-app ProcessingJS reference.
 * @module lib/processingDocs
 */
/**
 * Builds one reference entry.
 * @param {string} id
 * @param {string} signature
 * @param {string} description
 * @param {string} example Sketch code.
 * @param {string} [note]
 * @returns {Object}
 */
const entry = (id, signature, description, example, note = '') => ({ id, signature, description, example, note });

export const processingCategories = [
  {
    id: 'shapes', title: 'Shapes', related: ['ellipseMode', 'rectMode', 'imageMode', 'strokeCap', 'bezierPoint', 'bezierTangent', 'curve', 'curvePoint', 'curveTangent', 'curveTightness'],
    entries: [
      entry('rect', 'rect(x, y, w, h)', 'Draw a rectangle from its top-left corner, with the given width and height.', 'rect(70, 110, 260, 180);'),
      entry('ellipse', 'ellipse(x, y, w, h)', 'Draw an ellipse centered at x and y. Equal width and height make a circle.', 'ellipse(200, 200, 220, 140);'),
      entry('triangle', 'triangle(x1, y1, x2, y2, x3, y3)', 'Connect three points to make a filled triangle.', 'triangle(200, 60, 60, 330, 340, 330);'),
      entry('line', 'line(x1, y1, x2, y2)', 'Draw a line between two points using the current stroke.', 'strokeWeight(8);\nline(70, 310, 330, 90);'),
      entry('point', 'point(x, y)', 'Draw a point. Increase strokeWeight to make it easier to see.', 'strokeWeight(18);\npoint(200, 200);'),
      entry('arc', 'arc(x, y, w, h, start, stop)', 'Draw part of an ellipse between two angles.', 'arc(200, 200, 240, 240, 0, 150);', 'The CloverCode ProcessingJS adapter starts in degrees.'),
      entry('bezier', 'bezier(x1, y1, cx1, cy1, cx2, cy2, x2, y2)', 'Draw a curve between two endpoints, shaped by two control points.', 'noFill();\nstrokeWeight(5);\nbezier(40, 300, 80, 20, 320, 20, 360, 300);'),
      entry('quad', 'quad(x1, y1, x2, y2, x3, y3, x4, y4)', 'Draw a shape with four corners.', 'quad(100, 80, 320, 130, 280, 330, 60, 260);'),
      entry('image', 'image(image, x, y, width*, height*)', 'Draw a loaded image, optionally resizing it.', 'var picture = getImage("avatars/cloverGreen");\ndraw = function() {\n    background(240, 248, 245);\n    image(picture, 120, 120, 160, 160);\n};', 'Click the image name inside getImage to browse Clover’s bundled avatars. Selecting a thumbnail updates the code and preview. These sketch images are independent of profile-avatar unlocks.'),
    ],
  },
  {
    id: 'complex-shapes', title: 'Complex Shapes', related: ['strokeJoin', 'curveTightness'],
    entries: [
      entry('beginShape', 'beginShape() / endShape() / vertex(x, y)', 'Build a custom outline one vertex at a time. CLOSE joins the last point to the first.', 'beginShape();\nvertex(200, 50);\nvertex(340, 170);\nvertex(270, 340);\nvertex(90, 290);\nvertex(60, 130);\nendShape(CLOSE);'),
      entry('curveVertex', 'curveVertex(x, y)', 'Build a smooth curve from control vertices inside beginShape and endShape.', 'noFill();\nstrokeWeight(5);\nbeginShape();\ncurveVertex(50, 300);\ncurveVertex(50, 300);\ncurveVertex(150, 90);\ncurveVertex(280, 290);\ncurveVertex(350, 100);\ncurveVertex(350, 100);\nendShape();'),
      entry('bezierVertex', 'bezierVertex(cx1, cy1, cx2, cy2, x, y)', 'Add a cubic curve to a custom shape after its first vertex.', 'beginShape();\nvertex(70, 300);\nbezierVertex(60, 30, 340, 30, 330, 300);\nendShape(CLOSE);'),
    ],
  },
  {
    id: 'colors', title: 'Colors', related: ['colorMode', 'red', 'green', 'blue', 'alpha', 'hue', 'saturation', 'brightness'],
    entries: [
      entry('background', 'background(r, g, b)', 'Paint the entire canvas. In an animation, call this each frame to clear old drawings.', 'background(30, 70, 95);'),
      entry('fill', 'fill(r, g, b)', 'Choose the color used inside shapes drawn afterward.', 'fill(245, 180, 65);\nellipse(200, 200, 200, 200);'),
      entry('noFill', 'noFill()', 'Leave shapes empty so only their outlines are drawn.', 'noFill();\nstrokeWeight(5);\nrect(90, 90, 220, 220);'),
      entry('stroke', 'stroke(r, g, b)', 'Choose the color for lines and shape outlines.', 'stroke(210, 70, 100);\nstrokeWeight(10);\nrect(90, 90, 220, 220);'),
      entry('strokeWeight', 'strokeWeight(thickness)', 'Set the thickness of points, lines, and outlines in pixels.', 'for (var i = 1; i <= 5; i++) {\n    strokeWeight(i * 3);\n    line(80, i * 60, 320, i * 60);\n}'),
      entry('noStroke', 'noStroke()', 'Draw filled shapes without outlines.', 'noStroke();\nfill(225, 100, 80);\nellipse(200, 200, 220, 220);'),
      entry('color', 'color(r, g, b)', 'Create a color value you can save and reuse.', 'var leaf = color(60, 150, 100);\nfill(leaf);\nellipse(200, 200, 230, 140);'),
      entry('blendColor', 'blendColor(c1, c2, MODE)', 'Combine two colors using a blend mode such as MULTIPLY.', 'var mixed = blendColor(color(240, 120, 90), color(90, 160, 240), MULTIPLY);\nfill(mixed);\nrect(90, 90, 220, 220);'),
      entry('lerpColor', 'lerpColor(c1, c2, amount)', 'Find a color between two colors. Use an amount from 0 to 1.', 'var a = color(245, 150, 60);\nvar b = color(60, 140, 220);\nnoStroke();\nfor (var i = 0; i < 10; i++) {\n    fill(lerpColor(a, b, i / 9));\n    rect(40 + i * 32, 100, 32, 200);\n}'),
    ],
  },
  {
    id: 'text', title: 'Text', related: ['textWidth', 'textAscent', 'textDescent', 'textLeading', 'textAlign'],
    entries: [
      entry('text', 'text(value, x, y)', 'Draw text at a position. The default y coordinate is the text baseline.', 'textSize(30);\ntext("Hello, CloverCode!", 50, 200);'),
      entry('textFont', 'textFont(font, size*)', 'Set a font created with createFont, and optionally its size.', 'var font = createFont("serif", 32);\ntextFont(font);\ntext("A different font", 65, 200);'),
      entry('textSize', 'textSize(size)', 'Set the size of subsequent text in pixels.', 'textSize(18);\ntext("Small", 60, 140);\ntextSize(42);\ntext("Large", 60, 230);'),
    ],
  },
  {
    id: 'transform', title: 'Transform', related: ['pushMatrix', 'popMatrix', 'resetMatrix', 'printMatrix'],
    entries: [
      entry('rotate', 'rotate(angle)', 'Rotate the coordinate system around its origin. Translate first to choose a pivot.', 'translate(200, 200);\nrotate(35);\nrect(-80, -80, 160, 160);', 'Angles start in degrees. Use pushMatrix and popMatrix to isolate a transformation.'),
      entry('scale', 'scale(amount)', 'Scale subsequent coordinates and shapes. A value of 2 doubles their size.', 'translate(80, 100);\nscale(2);\nrect(0, 0, 100, 80);'),
      entry('translate', 'translate(x, y)', 'Move the origin used by subsequent drawing commands.', 'translate(200, 200);\nellipse(0, 0, 160, 160);\nline(-100, 0, 100, 0);'),
    ],
  },
  {
    id: 'environment', title: 'Environment', related: ['frameRate', 'frameCount', 'loop', 'noLoop'],
    entries: [
      entry('width', 'width / height', 'Read the canvas dimensions. Change canvas size through project settings.', 'textSize(24);\ntext(width + " × " + height, 120, 80);\nellipse(width / 2, height / 2, 140, 140);'),
      entry('draw', 'draw = function() { }', 'Assign a function that runs each frame to animate your program.', 'var x = 0;\ndraw = function() {\n    background(240, 248, 245);\n    ellipse(x, 200, 60, 60);\n    x = (x + 2) % width;\n};'),
      entry('playSound', 'playSound(sound)', 'Play an audio asset loaded with getSound. Trigger playback with a user interaction.', 'textSize(22);\ntext("Click the canvas for a sound", 35, 200);\nmouseClicked = function() {\n    playSound(getSound("retro/coin"));\n};', 'Load an effect with getSound(name). Click its quoted name for the searchable sound picker and preview player. playSound(sound, volume) accepts a volume from 0 to 1. Local effects are included in generated programs.'),
      entry('playMusic', 'playMusic(music, options*) / pauseMusic(music*)', 'Play or resume background music. Options are loop, volume (0–1), and restart.', 'var music = getMusic("piano/bluebonnet");\ntextSize(22);\ntext("Click to play or resume", 55, 180);\ntext("Press a key to pause", 65, 220);\nmouseClicked = function() {\n    playMusic(music, { loop: true, volume: 0.4 });\n};\nkeyPressed = function() {\n    pauseMusic(music);\n};', 'Load a track with getMusic(name); click its quoted name for the music picker. Search arcade, battle, menu, ambient, or piano in the picker. pauseMusic(music) pauses, playMusic(music) resumes, and stopMusic(music) stops and rewinds. Omit the track from pauseMusic/stopMusic to control the active track. loop: true repeats when the track ends; loop: false plays to the end once. Looping is off initially. Omitted options keep their previous values. restart: true rewinds before playing. Starting a different track pauses the previous one. If the browser blocks autoplay, playback retries on the next click or keypress. Avoid calling it every frame in draw().'),
      entry('Program.restart', 'Program.restart()', 'Reload the preview to restart the program.', 'textSize(22);\ntext("Click to restart", 115, 200);\nmouseClicked = function() {\n    Program.restart();\n};'),
    ],
  },
  {
    id: 'mouse', title: 'Mouse', related: [],
    entries: [
      entry('mouseX', 'mouseX / mouseY', 'Read the pointer position relative to the canvas.', 'draw = function() {\n    background(240, 248, 245);\n    ellipse(mouseX, mouseY, 50, 50);\n};'),
      entry('pmouseX', 'pmouseX / pmouseY', 'Read the pointer position from the previous frame.', 'draw = function() {\n    if (mouseIsPressed) {\n        line(pmouseX, pmouseY, mouseX, mouseY);\n    }\n};', 'Hold a mouse button while moving to draw.'),
      entry('mouseButton', 'mouseButton', 'Identify the mouse button involved in a mouse event.', 'textSize(22);\nmouseClicked = function() {\n    background(240, 248, 245);\n    text("Button: " + mouseButton, 90, 200);\n};'),
      entry('mouseIsPressed', 'mouseIsPressed', 'Check whether a mouse button is held down.', 'draw = function() {\n    background(240, 248, 245);\n    fill(mouseIsPressed ? color(230, 100, 80) : color(60, 150, 100));\n    ellipse(200, 200, 160, 160);\n};'),
      ...['Clicked', 'Pressed', 'Released', 'Moved', 'Dragged', 'Over', 'Out'].map(event => entry(
        `mouse${event}`, `mouse${event} = function() { }`,
        ({ Clicked: 'Handle a mouse click.', Pressed: 'Handle a mouse button being pressed.', Released: 'Handle a mouse button being released.', Moved: 'Handle pointer movement without a button held.', Dragged: 'Handle pointer movement with a button held.', Over: 'Handle the pointer entering the canvas.', Out: 'Handle the pointer leaving the canvas.' })[event],
        `textSize(22);\ntext("Try mouse${event}", 65, 80);\nmouse${event} = function() {\n    background(random(180, 255), 230, 210);\n    text("mouse${event}", 65, 200);\n};`,
        'Use mouseIsPressed to read the held-button state independently of callbacks.',
      )),
    ],
  },
  {
    id: 'keyboard', title: 'Keyboard', related: [],
    entries: [
      entry('key', 'key', 'Read the last character key. Use keyCode for special keys.', 'textSize(26);\nkeyTyped = function() {\n    background(240, 248, 245);\n    text("Key: " + key, 100, 200);\n};', 'Click the preview before typing so it receives keyboard input.'),
      entry('keyCode', 'keyCode', 'Read a numeric code for a key, including arrow keys.', 'textSize(26);\nkeyReleased = function() {\n    background(240, 248, 245);\n    text("Code: " + keyCode, 100, 200);\n};'),
      entry('keyIsPressed', 'keyIsPressed', 'Check whether a key is held down.', 'draw = function() {\n    background(240, 248, 245);\n    textSize(26);\n    text(keyIsPressed ? "Key held" : "Hold a key", 100, 200);\n};', 'Click the preview first so it receives keyboard input.'),
      ...['Pressed', 'Released', 'Typed'].map(event => entry(`key${event}`, `key${event} = function() { }`, `Run a callback when a key is ${event.toLowerCase()}.`, `textSize(22);\ntext("Click here, then type", 60, 90);\nkey${event} = function() {\n    background(240, 248, 245);\n    text("key${event}: " + key, 60, 200);\n};`, 'Click the preview first. Use keyIsPressed to read the held-key state.')),
    ],
  },
  {
    id: 'math', title: 'Math', related: ['mag', 'exp', 'map', 'norm', 'lerp', 'noise', 'noiseDetail', 'Random'],
    entries: [
      entry('random', 'random(low, high)', 'Return a random number at least low and less than high.', 'for (var i = 0; i < 20; i++) {\n    ellipse(random(30, 370), random(30, 370), 25, 25);\n}'),
      entry('dist', 'dist(x1, y1, x2, y2)', 'Calculate the straight-line distance between two points.', 'var distance = dist(50, 80, 300, 280);\nline(50, 80, 300, 280);\ntextSize(22);\ntext(round(distance) + " pixels", 100, 330);'),
      entry('constrain', 'constrain(value, min, max)', 'Keep a value inside an inclusive range.', 'draw = function() {\n    background(240, 248, 245);\n    ellipse(constrain(mouseX, 80, 320), 200, 60, 60);\n};'),
      ...[
        ['min', 'min(a, b)', 'Return the smaller value.', 'min(40, 90)'],
        ['max', 'max(a, b)', 'Return the larger value.', 'max(40, 90)'],
        ['abs', 'abs(value)', 'Return the distance of a number from zero.', 'abs(-25)'],
        ['log', 'log(value)', 'Return the natural logarithm of a positive number.', 'log(10)'],
        ['pow', 'pow(value, exponent)', 'Raise a number to a power.', 'pow(2, 8)'],
        ['sq', 'sq(value)', 'Multiply a number by itself.', 'sq(12)'],
        ['sqrt', 'sqrt(value)', 'Return the square root of a nonnegative number.', 'sqrt(144)'],
        ['round', 'round(value)', 'Round to the nearest integer.', 'round(4.6)'],
        ['ceil', 'ceil(value)', 'Round upward to an integer.', 'ceil(4.2)'],
        ['floor', 'floor(value)', 'Round downward to an integer.', 'floor(4.8)'],
      ].map(([id, signature, description, expression]) => entry(id, signature, description, `textSize(28);\ntext("Result: " + ${expression}, 70, 200);`)),
      entry('PVector', 'new PVector(x, y)', 'Create a vector with x and y components.', 'var position = new PVector(100, 200);\nvar velocity = new PVector(1, 0);\ndraw = function() {\n    background(240, 248, 245);\n    position.add(velocity);\n    if (position.x > width) { position.x = 0; }\n    ellipse(position.x, position.y, 50, 50);\n};'),
    ],
  },
  {
    id: 'trigonometry', title: 'Trigonometry', related: ['acos', 'asin', 'atan', 'atan2', 'radians', 'degrees', 'angleMode'],
    entries: ['cos', 'sin', 'tan'].map(name => entry(name, `${name}(angle)`, `Calculate the ${{ cos: 'cosine', sin: 'sine', tan: 'tangent' }[name]} of an angle.`, `var result = ${name}(45);\ntextSize(24);\ntext("${name}(45) = " + result.toFixed(3), 55, 200);`, 'The CloverCode ProcessingJS adapter starts in degrees; p5.js uses a different default.')),
  },
  {
    id: 'date-time', title: 'Date & Time', related: [],
    entries: [
      entry('day', 'day() / month() / year()', 'Read the current local calendar date.', 'textSize(28);\ntext(year() + "-" + month() + "-" + day(), 80, 200);'),
      entry('hour', 'hour() / minute() / second()', 'Read the current local time.', 'draw = function() {\n    background(240, 248, 245);\n    textSize(28);\n    text(hour() + ":" + minute() + ":" + second(), 100, 200);\n};'),
      entry('millis', 'millis()', 'Read milliseconds elapsed since the program started.', 'draw = function() {\n    background(240, 248, 245);\n    textSize(28);\n    text(round(millis() / 1000) + " seconds", 100, 200);\n};'),
    ],
  },
  {
    id: 'debugging', title: 'Debugging', related: [],
    entries: [
      entry('debug', 'debug(value, ...)', 'Send values to the browser developer console.', 'debug("Canvas dimensions", width, height);\ntextSize(22);\ntext("Open your browser console", 45, 200);'),
      entry('println', 'println(value)', 'Write a value with a newline using the ProcessingJS logger.', 'println("Hello from ProcessingJS");\ntextSize(20);\ntext("Inspect the ProcessingJS log output", 20, 200);', 'CloverCode does not currently provide an in-page canvas console panel.'),
      entry('print', 'print(value)', 'Write a value without adding a newline using the ProcessingJS logger.', 'print("Hello ");\nprint("world");\ntextSize(20);\ntext("Inspect the ProcessingJS log output", 20, 200);', 'CloverCode does not currently provide an in-page canvas console panel.'),
    ],
  },
  {
    id: 'javascript', title: 'JavaScript', related: [],
    entries: [
      entry('function', 'var drawFlower = function() { };', 'Store a reusable function in a variable, then call it by name.', 'var drawFlower = function(x, y) {\n    ellipse(x, y, 80, 80);\n    line(x, y + 40, x, y + 130);\n};\ndrawFlower(110, 150);\ndrawFlower(290, 180);'),
      entry('array', 'var values = [0, 1, 2, 3, 4];', 'Store an ordered list. The first item is at index zero.', 'var sizes = [30, 50, 70, 90];\nfor (var i = 0; i < sizes.length; i++) {\n    ellipse(65 + i * 90, 200, sizes[i], sizes[i]);\n}'),
      entry('if', 'if (condition) { }', 'Run a block only when its condition is true.', 'draw = function() {\n    background(240, 248, 245);\n    if (mouseX < width / 2) {\n        fill(230, 140, 70);\n    } else {\n        fill(60, 140, 220);\n    }\n    ellipse(200, 200, 180, 180);\n};'),
      entry('for', 'for (var i = 0; i < 8; i++) { }', 'Repeat a block with an initializer, condition, and update.', 'for (var i = 0; i < 8; i++) {\n    ellipse(40 + i * 45, 200, 30, 30);\n}'),
      entry('while', 'while (condition) { }', 'Repeat while a condition is true. Update the condition to avoid an infinite loop.', 'var x = 40;\nwhile (x < 370) {\n    rect(x, 150, 25, 100);\n    x += 45;\n}'),
    ],
  },
];

/**
 * Entries from all categories in one list, each with `categoryId` and `categoryTitle`.
 * @type {Object[]}
 */
export const processingEntries = processingCategories.flatMap(category =>
  category.entries.map(item => ({ ...item, categoryId: category.id, categoryTitle: category.title })),
);

/**
 * @param {string} id
 * @returns {Object|undefined} The matching entry.
 */
export function findProcessingEntry(id) {
  return processingEntries.find(item => item.id === id);
}

/**
 * Keeps entries whose category, signature, description or note contains the search text.
 * @param {string} search
 * @returns {Object[]} Categories with at least one match.
 */
export function filterProcessingCategories(search) {
  const term = search.trim().toLowerCase();
  return processingCategories.map(category => ({
    ...category,
    entries: category.entries.filter(item =>
      `${category.title} ${item.signature} ${item.description} ${item.note}`.toLowerCase().includes(term)),
  })).filter(category => category.entries.length > 0);
}

/**
 * Turns an entry's example into a runnable PJS sketch.
 * @param {Object} item
 * @returns {string}
 */
export function processingExampleSource(item) {
  const background = item.id === 'background' ? '' : 'background(240, 248, 245);\n';
  const textFill = /\btext\s*\(/.test(item.example) ? 'fill(30, 60, 45);\n' : '';
  return `///renderer:pjs\n${background}${textFill}${item.example}\n`;
}