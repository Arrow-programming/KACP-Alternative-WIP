export const PROCESSING_JS_VERSION = '1.6.6';
const PROCESSING_JS_CDN = `https://cdnjs.cloudflare.com/ajax/libs/processing.js/${PROCESSING_JS_VERSION}/processing.min.js`;

export const STARTER_HTML = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    h1 { color: tomato; }
  </style>
</head>
<body>
  <h1>Hello!</h1>
</body>
</html>`;

export const STARTER_PJS = '';

export const STARTER_P5 = `// you can load fonts using "///font:font name" (case sensitive).
// ANY font from Google Fonts is supported.
///font:Jura

// setup runs once on program start
function setup() {
    createCanvas(400, 400);
    textAlign(LEFT, TOP);
    textFont("Jura", 20);
}

// draw runs once per frame
function draw() {
    background(0, 0, 0);
    fill(255, 0, 0);
    ellipse(200, 200, 100, 100);
    fill(255);
    text("Never dig straight down.\\n    -- Sun Tzu, probably", 10, 10);
}`;

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeScriptContent(code) {
  return String(code ?? '').replace(/<\/script/gi, '<\\/script');
}

function parseDirectives(baseCode) {
  let useLegacyRenderer = null;
  const fontNames = [];

  for (const line of String(baseCode ?? '').split('\n')) {
    if (!line.startsWith('//')) {
      break;
    }

    if (line.startsWith('///')) {
      const [rawType, ...rest] = line.slice(3).split(':');
      const type = rawType.trim().toLowerCase();
      const arg = rest.join(':').trim();

      switch (type) {
        case 'renderer':
          if (arg === 'pjs' || arg === 'legacy') {
            useLegacyRenderer = true;
          } else if (arg === 'p5') {
            useLegacyRenderer = false;
          } else {
            console.error(
              `Invalid renderer type: must be "pjs", "p5", or "legacy", received "${arg}"`
            );
          }
          break;
        case 'font':
          if (arg && !fontNames.includes(arg)) {
            fontNames.push(arg);
          }
          break;
        default:
          break;
      }
    }
  }

  return { useLegacyRenderer, fontNames };
}

function buildFontLinks(fontNames) {
  if (!fontNames.length) return '';
  const linkArg = `family=${fontNames.map(n => encodeURIComponent(n).replace(/%20/g, '+')).join('&family=')}`;
  return `
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?${linkArg}&display=swap" rel="stylesheet">`;
}

export function buildPJSDocument(title, baseCode, width = 400, height = 400) {
  const baseURL = `${window.location.origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '');
  const { fontNames } = parseDirectives(baseCode);
  const fontLinks = buildFontLinks(fontNames);
  const safeTitle = escapeHtml(title || 'CloverCode PJS Sketch');
  // Serialize user code as a JSON string literal so quotes, newlines, and </script> stay safe.
  const serializedCode = JSON.stringify(String(baseCode ?? '')).replace(/<\/script/gi, '<\\/script');
  const fallbackScriptUrl = JSON.stringify(`${baseURL}/processing.js`);

  return `<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${safeTitle}</title>
        ${fontLinks}
        <style>
            html, body {
                margin: 0;
                padding: 0;
                width: 100%;
                height: 100%;
                overflow: hidden;
                display: flex;
                align-items: center;
                justify-content: center;
                background: #e9efec;
            }

            canvas.sketch {
                display: block;
                width: ${width}px;
                height: ${height}px;
                max-width: 100%;
                max-height: 100%;
                outline: none;
                background: #fff;
                box-shadow: 0 2px 12px rgba(9, 35, 40, 0.12);
            }

            #pjs-error {
                display: none;
                position: fixed;
                left: 12px;
                right: 12px;
                bottom: 12px;
                max-height: 45vh;
                overflow: auto;
                padding: 10px 12px;
                border-radius: 8px;
                border: 1px solid rgba(255, 138, 128, 0.55);
                background: rgba(25, 14, 14, 0.92);
                color: #ffd7d4;
                font: 12px/1.45 Consolas, 'Cascadia Code', Menlo, monospace;
                white-space: pre-wrap;
                z-index: 10;
            }
        </style>
        <script src="${PROCESSING_JS_CDN}"></script>
    </head>
    <body>
        <canvas id="pjs-canvas" class="sketch" width="${width}" height="${height}" tabindex="0"></canvas>
        <pre id="pjs-error" role="alert"></pre>
        <script>
            (function () {
                var userCode = ${serializedCode};
                var fallbackUrl = ${fallbackScriptUrl};
                var errorBox = document.getElementById('pjs-error');

                function showError(err) {
                    var message = err && err.message ? err.message : String(err);
                    errorBox.textContent = message;
                    errorBox.style.display = 'block';
                    console.error('[PJS]', err);
                }

                function clearError() {
                    errorBox.textContent = '';
                    errorBox.style.display = 'none';
                }

                function applyKhanCompat(p, canvas) {
                    var KA_IMG_BASE = 'https://cdn.kastatic.org/third_party/javascript-khansrc/live-editor/build/images/';
                    var KA_SND_BASE = 'https://cdn.kastatic.org/third_party/javascript-khansrc/live-editor/sounds/';
                    var imageCache = {};
                    var soundCache = {};

                    // Default to degrees like Khan Academy when running vanilla Processing.js 1.6.6
                    if (typeof p.angleMode === 'undefined') {
                        p.angleMode = 'degrees';
                        var toRad = function (a) { return p.angleMode === 'degrees' ? (a * Math.PI / 180) : a; };
                        var fromRad = function (a) { return p.angleMode === 'degrees' ? (a * 180 / Math.PI) : a; };
                        var origSin = p.sin.bind(p);
                        var origCos = p.cos.bind(p);
                        var origTan = p.tan.bind(p);
                        var origAsin = p.asin.bind(p);
                        var origAcos = p.acos.bind(p);
                        var origAtan = p.atan.bind(p);
                        var origAtan2 = p.atan2.bind(p);
                        var origRotate = p.rotate.bind(p);
                        var origArc = p.arc.bind(p);

                        p.sin = function (a) { return origSin(toRad(a)); };
                        p.cos = function (a) { return origCos(toRad(a)); };
                        p.tan = function (a) { return origTan(toRad(a)); };
                        p.asin = function (v) { return fromRad(origAsin(v)); };
                        p.acos = function (v) { return fromRad(origAcos(v)); };
                        p.atan = function (v) { return fromRad(origAtan(v)); };
                        p.atan2 = function (y, x) { return fromRad(origAtan2(y, x)); };
                        p.rotate = function (a) { return origRotate(toRad(a)); };
                        p.arc = function (x, y, w, h, start, stop) {
                            return origArc(x, y, w, h, toRad(start), toRad(stop));
                        };
                    } else {
                        p.angleMode = 'degrees';
                    }

                    // Ensure mouseIsPressed & keyIsPressed match Khan Academy
                    if (typeof p.mouseIsPressed === 'undefined') {
                        p.mouseIsPressed = false;
                        canvas.addEventListener('mousedown', function () { p.mouseIsPressed = true; });
                        window.addEventListener('mouseup', function () { p.mouseIsPressed = false; });
                        canvas.addEventListener('touchstart', function () { p.mouseIsPressed = true; }, { passive: true });
                        window.addEventListener('touchend', function () { p.mouseIsPressed = false; }, { passive: true });
                    }
                    if (typeof p.keyIsPressed === 'undefined') {
                        p.keyIsPressed = false;
                        window.addEventListener('keydown', function () { p.keyIsPressed = true; });
                        window.addEventListener('keyup', function () { p.keyIsPressed = false; });
                    }

                    // Khan Academy asset helpers
                    var origLoadImage = p.loadImage.bind(p);
                    function resolveImageUrl(src) {
                        if (!src || /^(https?:|data:|blob:|\\/)/i.test(src)) return src;
                        return KA_IMG_BASE + src + (/\\.[a-z0-9]+$/i.test(src) ? '' : '.png');
                    }
                    function resolveSoundUrl(src) {
                        if (!src || /^(https?:|data:|blob:|\\/)/i.test(src)) return src;
                        return KA_SND_BASE + src + (/\\.[a-z0-9]+$/i.test(src) ? '' : '.mp3');
                    }
                    p.getImage = function (name) {
                        var url = resolveImageUrl(name);
                        if (!imageCache[url]) {
                            var img = origLoadImage(url);
                            if (img && img.sourceImg) img.sourceImg.crossOrigin = 'anonymous';
                            imageCache[url] = img;
                        }
                        return imageCache[url];
                    };
                    p.getSound = function (name) {
                        var url = resolveSoundUrl(name);
                        if (!soundCache[url]) {
                            var audio = new Audio(url);
                            audio.crossOrigin = 'anonymous';
                            soundCache[url] = audio;
                        }
                        return soundCache[url];
                    };
                    p.playSound = function (sound, volume) {
                        if (!sound || typeof sound.play !== 'function') return;
                        try {
                            sound.volume = typeof volume === 'number' ? Math.max(0, Math.min(1, volume)) : 1;
                            sound.currentTime = 0;
                            var playPromise = sound.play();
                            if (playPromise && typeof playPromise.catch === 'function') {
                                playPromise.catch(function (e) { console.warn(e); });
                            }
                        } catch (e) {
                            console.warn(e);
                        }
                    };

                    // Khan Academy utility helpers
                    p.debug = console.log.bind(console);
                    if (typeof p.println !== 'function') p.println = console.log.bind(console);
                    p.Program = {
                        restart: function () { window.location.reload(); },
                        assertEqual: function (a, b) {
                            if (a !== b) console.warn('Assertion failed:', a, '!==', b);
                        }
                    };
                    p.KAInfiniteLoopSetTimeout = function () {};
                    if (typeof p.noCursor !== 'function') {
                        p.noCursor = function () { canvas.style.cursor = 'none'; };
                    }
                }

                function startSketch() {
                    clearError();
                    var canvas = document.getElementById('pjs-canvas');
                    if (!canvas) {
                        showError('Canvas element not found.');
                        return;
                    }
                    if (typeof window.Processing !== 'function') {
                        showError('Processing.js 1.6.6 failed to load.');
                        return;
                    }

                    var instance = null;

                    function sketchProc(p) {
                        applyKhanCompat(p, canvas);

                        var origSize = p.size.bind(p);
                        p.size = function (w, h, renderer) {
                            var result = renderer !== undefined ? origSize(w, h, renderer) : origSize(w, h);
                            canvas.style.width = w + 'px';
                            canvas.style.height = h + 'px';
                            return result;
                        };

                        // Fixed 400x400 Khan Academy canvas by default
                        p.size(${width}, ${height});

                        p.background(255, 255, 255);
                        p.strokeCap(p.ROUND);
                        p.frameRate(30);

                        // Keep mouseX/mouseY accurate if CSS scales the canvas on narrow viewports
                        canvas.addEventListener('mousemove', function (e) {
                            var rect = canvas.getBoundingClientRect();
                            if (rect.width > 0 && rect.height > 0 && (rect.width !== p.width || rect.height !== p.height)) {
                                p.mouseX = Math.round(((e.clientX - rect.left) / rect.width) * p.width);
                                p.mouseY = Math.round(((e.clientY - rect.top) / rect.height) * p.height);
                            }
                        });

                        // Prevent arrow keys and space from scrolling inside the preview iframe
                        window.addEventListener('keydown', function (e) {
                            if (document.activeElement === canvas &&
                                ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(e.key) !== -1) {
                                e.preventDefault();
                            }
                        });

                        // Run user code with Processing.js instance in scope and re-bind lifecycle hooks
                        var runner;
                        try {
                            runner = new Function(
                                '__p',
                                'with (__p) {\\n' +
                                '  var __origDraw = __p.draw;\\n' +
                                userCode +
                                '\\n' +
                                '  return {\\n' +
                                '    draw: (typeof draw === "function" && draw !== __origDraw) ? draw : (typeof __p.draw === "function" && __p.draw !== __origDraw ? __p.draw : null),\\n' +
                                '    setup: typeof setup === "function" ? setup : null,\\n' +
                                '    mouseClicked: typeof mouseClicked === "function" ? mouseClicked : null,\\n' +
                                '    mousePressed: typeof mousePressed === "function" ? mousePressed : null,\\n' +
                                '    mouseReleased: typeof mouseReleased === "function" ? mouseReleased : null,\\n' +
                                '    mouseMoved: typeof mouseMoved === "function" ? mouseMoved : null,\\n' +
                                '    mouseDragged: typeof mouseDragged === "function" ? mouseDragged : null,\\n' +
                                '    mouseOut: typeof mouseOut === "function" ? mouseOut : null,\\n' +
                                '    mouseOver: typeof mouseOver === "function" ? mouseOver : null,\\n' +
                                '    mouseScrolled: typeof mouseScrolled === "function" ? mouseScrolled : null,\\n' +
                                '    keyPressed: typeof keyPressed === "function" ? keyPressed : null,\\n' +
                                '    keyReleased: typeof keyReleased === "function" ? keyReleased : null,\\n' +
                                '    keyTyped: typeof keyTyped === "function" ? keyTyped : null\\n' +
                                '  };\\n' +
                                '}'
                            );
                        } catch (syntaxErr) {
                            showError(syntaxErr);
                            return;
                        }

                        var hooks;
                        try {
                            hooks = runner.call(p, p) || {};
                        } catch (runtimeErr) {
                            showError(runtimeErr);
                            return;
                        }

                        var eventNames = [
                            'mouseClicked', 'mousePressed', 'mouseReleased', 'mouseMoved',
                            'mouseDragged', 'mouseOut', 'mouseOver', 'mouseScrolled',
                            'keyPressed', 'keyReleased', 'keyTyped'
                        ];
                        for (var i = 0; i < eventNames.length; i++) {
                            var name = eventNames[i];
                            if (typeof hooks[name] === 'function') {
                                (function (fnName, fn) {
                                    p[fnName] = function () {
                                        try {
                                            return fn.apply(p, arguments);
                                        } catch (eventErr) {
                                            showError(eventErr);
                                        }
                                    };
                                })(name, hooks[name]);
                            }
                        }

                        if (typeof hooks.setup === 'function') {
                            try {
                                hooks.setup.call(p);
                            } catch (setupErr) {
                                showError(setupErr);
                            }
                        }

                        if (typeof hooks.draw === 'function') {
                            var userDraw = hooks.draw;
                            p.draw = function () {
                                try {
                                    userDraw.call(p);
                                } catch (drawErr) {
                                    showError(drawErr);
                                    p.noLoop();
                                }
                            };
                        } else {
                            p.noLoop();
                        }
                    }

                    try {
                        instance = new window.Processing(canvas, sketchProc);
                        window.__pjsInstance = instance;
                    } catch (initErr) {
                        showError(initErr);
                    }
                }

                window.addEventListener('error', function (e) {
                    if (e && e.message) showError(e.error || e.message);
                });

                if (typeof window.Processing === 'function') {
                    startSketch();
                } else {
                    var fallback = document.createElement('script');
                    fallback.src = fallbackUrl;
                    fallback.onload = startSketch;
                    fallback.onerror = function () {
                        showError('Could not load Processing.js 1.6.6.');
                    };
                    document.head.appendChild(fallback);
                }
            })();
        </script>
    </body>
</html>`;
}

/**
 * Parses user code, determines what needs to be imported, and returns both code and imports wrapped
 * in an html document.
 * @param {number} width The width of the canvas fallback.
 * @param {number} height The height of the canvas fallback.
 * @param {string} title The program title.
 * @param {string} baseCode The base code.
 * @param {'pjs' | 'p5'} [modeOverride] Optional explicit mode override.
 * @returns {string}
 */
export default function buildJs(width, height, title, baseCode, modeOverride) {
  const { useLegacyRenderer, fontNames } = parseDirectives(baseCode);
  const usePJS = modeOverride === 'pjs'
    ? true
    : modeOverride === 'p5'
      ? false
      : Boolean(useLegacyRenderer);

  if (usePJS) {
    return buildPJSDocument(title, baseCode, width, height);
  }

  const fontLinks = buildFontLinks(fontNames);
  const safeTitle = escapeHtml(title || 'CloverCode p5.js Sketch');
  const safeCode = escapeScriptContent(baseCode);

  return `<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${safeTitle}</title>
        <style>
            html, body {
                margin: 0;
                padding: 0;
                width: 100%;
                height: 100%;
                overflow: hidden;
            }
            canvas {
                display: block;
            }
        </style>
        <script src="https://cdn.jsdelivr.net/npm/p5@2.3.0/lib/p5.min.js"></script>
        ${fontLinks}
    </head>
    <body>
        <script>
            ${safeCode}
        </script>
    </body>
</html>`;
}