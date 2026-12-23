/**
 * Beginner-friendly error tips.
 * @module lib/errorBuddy
 */
/*
 * Parts adapted from BabyHint in Khan Academy's live-editor.
 * Copyright (c) 2014 Khan Academy. MIT License:
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
// Friendly tips for the error buddy. Add new rules to the lists below.
const KNOWN_NAMES = `abs arc background beginShape bezier circle color console constrain cos createCanvas curve dist draw
ellipse ellipseMode endShape fill floor frameCount frameRate height image key keyCode keyPressed keyIsPressed
lerp line loadImage map max millis min mouseClicked mouseIsPressed mousePressed mouseReleased mouseX mouseY
noFill noLoop noStroke noise point pop push quad radians random rect rectMode rotate round scale setup sin sqrt
square stroke strokeWeight text textAlign textFont textSize translate triangle vertex width Math document window`
  .split(/\s+/);

/**
 * Edit distance between two words.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/**
 * Closest declared or built-in name to a misspelled one.
 * @param {string} name
 * @param {string} source
 * @returns {string|undefined}
 */
function suggest(name, source) {
  const declared = Array.from(source.matchAll(/\b(?:var|let|const|function)\s+([A-Za-z_$][\w$]*)/g), m => m[1]);
  const names = [...declared, ...KNOWN_NAMES].filter(other => other !== name);
  const sameLetters = names.find(other => other.toLowerCase() === name.toLowerCase());
  if (sameLetters || name.length < 3) return sameLetters;
  const limit = name.length > 5 ? 2 : 1;
  return names.map(other => [distance(name, other), other])
    .filter(([score]) => score <= limit)
    .sort((a, b) => a[0] - b[0])[0]?.[1];
}

// How many values each function accepts: [fewest, most].
const ARG_COUNTS = {
  arc: [6, 8], background: [1, 4], bezier: [8, 12], color: [1, 4], constrain: [3, 3], cos: [1, 1],
  createCanvas: [0, 4], curve: [8, 12], dist: [4, 6], ellipse: [3, 4], fill: [1, 4], image: [3, 9],
  lerp: [3, 3], line: [4, 6], map: [5, 6], point: [2, 3], quad: [8, 14], radians: [1, 1], random: [0, 2],
  rect: [3, 8], rotate: [1, 2], scale: [1, 3], sin: [1, 1], sqrt: [1, 1], square: [3, 7], stroke: [1, 4],
  strokeWeight: [1, 1], text: [3, 5], textAlign: [1, 2], textFont: [1, 2], textSize: [1, 1],
  translate: [2, 3], triangle: [6, 6], vertex: [2, 5],
};

const USAGE = {
  arc: 'arc(x, y, width, height, start, stop)', background: 'background(red, green, blue)',
  ellipse: 'ellipse(x, y, width, height)', fill: 'fill(red, green, blue)', line: 'line(x1, y1, x2, y2)',
  rect: 'rect(x, y, width, height)', stroke: 'stroke(red, green, blue)', text: 'text("words", x, y)',
  triangle: 'triangle(x1, y1, x2, y2, x3, y3)', map: 'map(value, start1, stop1, start2, stop2)',
};

const KEYWORDS = 'break case catch class const continue default else false finally for function if let new null return switch this throw true try typeof undefined var while'.split(' ');
const PAIRS = { ')': '(', ']': '[', '}': '{' };

// Blanks out comments and text in quotes, keeping every position and line break.
/**
 * Blanks comments and string contents, keeping positions and line breaks.
 * @param {string} source
 * @returns {string}
 */
function strip(source) {
  return source.replace(/\/\/.*|\/\*[\s\S]*?\*\/|(["'`])(?:\\[\s\S]|(?!\1)[^\\])*\1/g, (match, quote) => {
    const blank = text => text.replace(/[^\n]/g, ' ');
    return quote ? quote + blank(match.slice(1, -1)) + quote : blank(match);
  });
}

/**
 * Attaches the line and column of a position to a message.
 * @param {string} code
 * @param {number} index
 * @param {string} message
 * @returns {Object}
 */
function at(code, index, message) {
  const before = code.slice(0, index).split('\n');
  return { message, line: before.length, column: before.at(-1).length + 1 };
}

/**
 * Finds the first unmatched bracket.
 * @param {string} code Stripped code.
 * @returns {?Object} A tip.
 */
function checkBrackets(code) {
  const open = [];
  for (let i = 0; i < code.length; i += 1) {
    const char = code[i];
    if ('([{'.includes(char)) open.push({ char, i });
    else if (PAIRS[char]) {
      if (open.at(-1)?.char !== PAIRS[char]) {
        const last = open.at(-1);
        return at(code, i, last
          ? `I found “${char}”, but the “${last.char}” on line ${at(code, last.i).line} is still open.`
          : `There’s an extra “${char}” here.`);
      }
      open.pop();
    }
  }
  return open.length ? at(code, open.at(-1).i, `This “${open.at(-1).char}” is never closed.`) : null;
}

// Splits the values of the call whose "(" is at start. Null if it never closes.
/**
 * Splits a call's arguments.
 * @param {string} code
 * @param {number} start Index of the opening parenthesis.
 * @returns {?string[]} Null if the call never closes.
 */
function readArgs(code, start) {
  const args = [''];
  let depth = 0;
  for (let i = start + 1; i < code.length; i += 1) {
    const char = code[i];
    if (depth === 0 && char === ')') {
      if (!args.at(-1).trim()) args.pop(); // nothing inside, or a trailing comma
      return args;
    }
    if ('([{'.includes(char)) depth += 1;
    else if (PAIRS[char]) depth -= 1;
    if (depth === 0 && char === ',') args.push('');
    else args[args.length - 1] += char;
  }
  return null;
}

/**
 * Checks argument counts and missing commas for known functions.
 * @param {string} code
 * @returns {?Object} A tip.
 */
function checkCalls(code) {
  // Collected once: searching the whole program for every call was very slow.
  const own = new Set(Array.from(code.matchAll(/\b(?:function|let|const|var)\s+([\w$]+)/g), m => m[1]));
  for (const match of code.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) {
    const name = match[1];
    if (!Object.hasOwn(ARG_COUNTS, name)) continue;
    // Skip the program's own functions that share a name.
    if (own.has(name)) continue;
    const args = readArgs(code, match.index + match[0].length - 1);
    if (!args) continue;
    if (args.some(arg => /^\s*(?!(new|typeof|await|void|delete)\b)[\w.]+[ \t]+[\w.]+\s*$/.test(arg))) {
      return at(code, match.index, `Did you forget a comma between two values in ${name}()?`);
    }
    const [fewest, most] = ARG_COUNTS[name];
    if (args.some(arg => arg.trim().startsWith('...'))) continue;
    if (args.length < fewest || args.length > most) {
      const wanted = fewest === most ? fewest : `${fewest} to ${most}`;
      const example = USAGE[name] ? ` For example: ${USAGE[name]}` : '';
      return at(code, match.index, `${name}() takes ${wanted} values, but you gave it ${args.length}.${example}`);
    }
  }
  return null;
}

const PATTERNS = [
  [/\bvar(?!iable)([A-Za-z]\w*)\s*=/, m => `Did you forget a space between “var” and “${m[1]}”?`],
  [/\b(?:if|while)\s*\([^()=!<>]*[^=!<>]=(?!=)[^()]*\)/, () => 'A single = changes a value. Use === to compare.'],
  [/[^=!<>+\-*/]=[ \t]*;/, () => 'There’s nothing after this =. What value should it be?'],
  [/\bfunction\s+[\w$]+\s*\{/, () => 'A function needs () after its name.'],
  [/\b(?:If|For|While|Function|Var|Let|Const|Else|Return)\b\s*[({\w]/, () => 'JavaScript words like if, for and function are all lowercase.'],
  [/\belse\s*\((?!\s*\))/, () => 'else doesn’t take a condition. Use else if (...) instead.'],
  [/\bfor\s*\([^;()]*,[^;()]*,[^;()]*\)/, () => 'The parts of a for loop are separated by semicolons, not commas.'],
];

/**
 * Matches common beginner mistakes.
 * @param {string} code
 * @returns {?Object} A tip.
 */
function checkPatterns(code) {
  for (const [pattern, write] of PATTERNS) {
    const match = pattern.exec(code);
    if (match) return at(code, match.index, write(match));
  }
  return null;
}

/**
 * Finds misspelled JavaScript keywords.
 * @param {string} code
 * @returns {?Object} A tip.
 */
function checkKeywords(code) {
  for (const match of code.matchAll(/(?<![.\w$])[a-z]{3,}(?![\w$])/g)) {
    const word = match[0];
    if (KEYWORDS.includes(word) || KNOWN_NAMES.includes(word)) continue;
    // Only swapped or missing letters in long words, to avoid flagging real names.
    const meant = KEYWORDS.find(key => key.length > 4 && word.length >= key.length - 1
      && [...word].sort().join('') === [...key].sort().join(''));
    if (meant) return at(code, match.index, `Did you mean “${meant}” instead of “${word}”?`);
  }
  return null;
}

// A word sitting by itself, usually typed by accident.
/**
 * Finds a word left alone on a line.
 * @param {string} code
 * @returns {?Object} A tip including the `word`.
 */
function checkStray(code) {
  const pattern = /(^|[;{}])([ \t]*)(?!(?:break|continue|return|debugger|else|do|try|finally)\b)([A-Za-z_$][\w$]*)[ \t]*(?:;|(?=\}))?[ \t]*$/gm;
  for (const match of code.matchAll(pattern)) {
    // Skip names that carry on from the line above, such as the last item in a list.
    const before = code.slice(0, match.index + match[1].length).trimEnd().at(-1);
    if (before && !';{}'.includes(before)) continue;
    const word = match[3];
    const index = match.index + match[1].length + match[2].length;
    return { word, ...at(code, index, `There’s a stray “${word}” here. Delete it, or finish what you meant to type.`) };
  }
  return null;
}

// Where a runtime error happened: the browser's line, or the first use of the name it mentions.
/**
 * Estimates where a runtime error happened.
 * @param {string} code
 * @param {Object} error
 * @returns {Object} `line` and `column`, or empty.
 */
function locate(code, error) {
  if (error.line) return { line: error.line, column: 1 };
  const name = /([A-Za-z_$][\w$]*) is not (?:defined|a function)/.exec(error.text)?.[1];
  const found = name && new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`).exec(code);
  if (!found) return {};
  const { line, column } = at(code, found.index, '');
  return { line, column };
}

const LINT_TIPS = {
  E021: 'A closing bracket doesn’t match. Count your {}, () and [].',
  W116: 'Use === or !== to compare values.',
  W117: 'I don’t know this name. Check its spelling.',
  W033: 'A semicolon seems to be missing at the end of this line.',
  W030: 'This line doesn’t do anything yet. Did you forget = or the () after a function name?',
  W084: 'Inside a condition, = changes a value. To compare two values, use ===.',
  W004: 'You declared this name twice. Remove the second var, let or const, or pick a new name.',
  E019: 'Something was opened but never closed. Check your {}, () and [].',
  E029: 'A piece of text is missing its closing quote.',
  E030: 'I expected a name or value here. Look for a stray comma, operator or bracket.',
};

const RUNTIME_TIPS = [
  [/(\S+) is not defined/, (m, source) => {
    const name = m[1].replace(/['"]/g, '');
    const match = suggest(name, source);
    return match
      ? `I don’t know “${name}”. Did you mean “${match}”?`
      : `I don’t know “${name}”. Check the spelling, or declare it before you use it.`;
  }],
  [/(\S+) is not a function/, m => `“${m[1]}” can’t be called like a function. Check the spelling and capital letters.`],
  [/Cannot (?:read|set) propert(?:y|ies) .*(undefined|null)/, m => `You’re using something that is ${m[1]}. Make sure it has a value first, and check your array positions.`],
  [/Cannot access ['"]?(\w+)['"]? before initialization/, m => `Move the line that creates “${m[1]}” above the line that uses it.`],
  [/already been declared/, () => 'You created the same name twice. Remove one let or const.'],
  [/Invalid array length/, () => 'An array can’t have a negative or fractional size.'],
  [/Failed to fetch|NetworkError/, () => 'A file or web address couldn’t be loaded. Check its name.'],
  [/reading ['"](\w+)['"]/, m => `You asked for “${m[1]}” from something that doesn’t exist yet. Check what comes before .${m[1]}.`],
  [/is not iterable/, () => 'A loop or [ ] expected a list here, but got something else.'],
  [/is not a constructor/, () => 'Only constructor functions can be used with new. Check the name after new.'],
  [/Illegal return/, () => 'return only works inside a function. Check your { }.'],
  [/Illegal (break|continue)/, m => `${m[1]} only works inside a loop. Check your { }.`],
  [/Invalid left-hand side/, () => 'The left side of = must be a name you can change.'],
  [/Maximum call stack/, () => 'A function keeps calling itself. Give it a way to stop.'],
  [/Assignment to constant/, () => 'A const can’t be changed. Use let if the value needs to change.'],
  [/Unexpected (token|end of input|identifier)|SyntaxError/, () => 'Something is typed wrong. Look for a missing bracket, comma or quote.'],
];

/**
 * Returns the single most useful tip, or null when nothing is wrong.
 * @param {Object[]} lintErrors JSHint errors.
 * @param {Object[]} consoleLines
 * @param {string} [source] The program's code.
 * @returns {?Object} `message`, and sometimes `line`, `column` and `detail`.
 */
export function getBuddyTip(lintErrors, consoleLines, source = '') {
  // Syntax problems come first because they stop the whole program.
  const lint = lintErrors.find(error => error.code?.startsWith('E'));
  const runtime = consoleLines.find(line => line.level === 'error');
  const warning = lintErrors[0];
  const fromLint = error => ({
    message: LINT_TIPS[error.code] ?? error.reason,
    line: error.line,
    column: error.character,
  });
  const code = strip(source);
  const stray = checkStray(code);
  if (stray && (!runtime || runtime.text.includes(`${stray.word} is not defined`))) return stray;
  if (lint) {
    // A precise clue from the code beats JSHint's general one.
    return checkKeywords(code) ?? checkBrackets(code) ?? checkCalls(code) ?? checkPatterns(code) ?? fromLint(lint);
  }
  if (runtime) {
    for (const [pattern, write] of RUNTIME_TIPS) {
      const match = pattern.exec(runtime.text);
      if (match) return { message: write(match, source), detail: runtime.text, ...locate(code, runtime) };
    }
    const where = locate(code, runtime);
    const message = where.line
      ? `Something went wrong on line ${where.line}. Check the names and values used there.`
      : 'Your program hit an error. Read the message below for a clue.';
    return { message, detail: runtime.text, ...where };
  }
  return checkCalls(code) ?? checkPatterns(code) ?? (warning ? fromLint(warning) : null);
}
