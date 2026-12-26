/**
 * Builds the preview page for p5.js and PJS programs.
 * @module lib/JSCodeBuilder
 */
import { programImageSources } from './programImages.js';
import { programSoundSources } from './programSounds.js';
import { programMusicSources } from './programMusic.js';
import { compilePjs } from './compilePjs.js';
import { liveValuesScript } from './livePreviewValues.js';

/**
 * Reads `///type:value` lines from the comment block at the top of a program.
 * @param {string} baseCode
 * @returns {Object} `directives` and `lines`.
 */
function parseDirectives(baseCode) {
    const directives = [];
    const lines = String(baseCode ?? '').split('\n');

    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i].replace(/\r$/, '');
        if (!line.startsWith('//')) {
            break;
        }
        if (line.startsWith('///')) {
            const [rawType, ...rest] = line.slice(3).split(':');
            directives.push({
                index: i,
                type: rawType.trim().toLowerCase(),
                arg: rest.join(':').trim(),
            });
        }
    }

    return { directives, lines };
}

/**
 * Returns the active JS renderer ('p5', 'pjs', or 'ctx2d') based on leading ///renderer directives.
 * @param {string} baseCode
 * @returns {'p5' | 'pjs' | 'ctx2d'}
 */
export function getJsRenderer(baseCode) {
    const { directives } = parseDirectives(baseCode);
    let renderer = 'p5';
    for (const directive of directives) {
        if (directive.type === 'renderer') {
            const arg = directive.arg.toLowerCase();
            if (arg === 'pjs' || arg === 'legacy') renderer = 'pjs';
            else if (arg === 'p5') renderer = 'p5';
            else if (arg === 'ctx2d') renderer = 'ctx2d';
        }
    }
    return renderer;
}

/**
 * Updates or inserts the leading ///renderer directive to match the selected renderer.
 * @param {string} baseCode
 * @param {'p5' | 'pjs' | 'ctx2d'} renderer
 * @returns {string}
 */
export function setJsRenderer(baseCode, renderer) {
    const target = renderer;
    const { directives, lines } = parseDirectives(baseCode);
    const directiveLine = `///renderer:${target}`;
    const rendererDirectives = directives.filter(d => d.type === 'renderer');

    if (rendererDirectives.length > 0) {
        // Update the last renderer directive (the effective one) and remove any duplicates
        const keepIndex = rendererDirectives[rendererDirectives.length - 1].index;
        const removeSet = new Set(rendererDirectives.slice(0, -1).map(d => d.index));
        const nextLines = [];
        for (let i = 0; i < lines.length; i += 1) {
            if (removeSet.has(i)) continue;
            nextLines.push(i === keepIndex ? directiveLine : lines[i]);
        }
        return nextLines.join('\n');
    }

    if (directives.length > 0) {
        const insertAt = directives[directives.length - 1].index + 1;
        const nextLines = [...lines];
        nextLines.splice(insertAt, 0, directiveLine);
        return nextLines.join('\n');
    }

    if (!lines.length || (lines.length === 1 && lines[0] === '')) {
        return directiveLine + '\n';
    }
    return `${directiveLine}\n${baseCode}`;
}

/**
 * @param {string} text
 * @returns {string} Text safe to put in HTML content.
 */
function escapeHtml(text) {
    return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Parses user code, determines what needs to be imported, and returns both code and imports wrapped
 * in an html document.
 * @param {number} width The configured canvas width.
 * @param {number} height The configured canvas height.
 * @param {string} title The program title.
 * @param {string} baseCode The base code.
 * @returns {string}
*/
export default function buildJs(width, height, title, baseCode, livePlan = null) {
    if (livePlan) baseCode = livePlan.source;
    const baseURL = `${window.location.origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '');
    const { directives } = parseDirectives(baseCode);

    let renderer = 'p5.js';
    /** @type {string[]} */
    let fontNames = [];

    for (const directive of directives) {
        switch (directive.type) {
            case 'renderer': {
                const arg = directive.arg.toLowerCase();
                switch (arg) {
                    case "pjs":
                    case "processing":
                    case "processing.js":
                    case "legacy":
                        renderer = 'pjs'; break;
                    case "p5":
                    case "p5.js":
                        renderer = 'p5'; break;
                    case "ctx2d":
                        renderer = 'ctx2d'; break;
                    default:
                        console.error(`Invalid renderer type: must be "pjs", "p5", or "ctx2d"; recieved "${directive.arg}"`);
                        renderer = 'p5'; break;
                }
                break;
            }
            case 'font':
                if (fontNames.includes(directive.arg)) {
                    console.warn(`Duplicate font import "${directive.arg}"`);
                } else if (directive.arg) {
                    fontNames.push(directive.arg);
                }
                break;
            default:
                console.error(`Unknown import type "${directive.type}"`);
        }
    }

    let imports =
        `<script src="https://cdn.jsdelivr.net/npm/p5@2.3.0/lib/p5.min.js"></script>`;
        
    let codeWithBackend;
    
    // pjs code requires different imports, a premade canvas element, and some backend wrapping
    if (renderer === "pjs") {
        imports = `<canvas class="sketch" width="${width}" height="${height}"></canvas>
                          <script>window.__cloverImages = ${JSON.stringify(programImageSources).replace(/</g, '\\u003c')};</script>
                          <script>window.__cloverSounds = ${JSON.stringify(programSoundSources).replace(/</g, '\\u003c')};</script>
                          <script>window.__cloverMusic = ${JSON.stringify(Object.fromEntries(Object.entries(programMusicSources).map(([name, src]) => [name, new URL(src, `${baseURL}/`).href]))).replace(/</g, '\\u003c')};</script>
                         <script type="text/javascript" src="${baseURL}/processing.js"></script>
                         <script type="text/javascript" src="${baseURL}/exporter.js"></script>`;
        codeWithBackend = `const Program = () => {
            ${baseCode}
        };
        try {
            runPJS(Program, ${JSON.stringify(compilePjs(baseCode))}).catch(err => {
                console.error(err);
                window.__cloverPreviewFailed?.();
            });
        } catch (err) {
            console.error(err);
            window.__cloverPreviewFailed?.();
        }`;
    } else if (renderer === "ctx2d") {
        imports = `<canvas class="sketch" width="${width}" height="${height}"></canvas>`;
        const workerCode = `
            self.onmessage = ({ data }) => {
                const println = (...args) => console.log(...args);
                const canvas = data.canvas;
                const ctx = canvas.getContext("2d");
                const width = ${width}, height = ${height};

                ${baseCode}
            };
        `;
        codeWithBackend = `
            const workerCode = ${JSON.stringify(workerCode)}

            const blob = new Blob([workerCode], {
                type: "application/javascript"
            });

            const workerURL = URL.createObjectURL(blob);
            const worker = new Worker(workerURL);

            const canvas = document.getElementsByClassName("sketch")[0];
            const offscreen = canvas.transferControlToOffscreen();

            worker.postMessage({ canvas: offscreen }, [offscreen]);
            requestAnimationFrame(() => window.__cloverPreviewReady?.());
        `;
    } else {
        codeWithBackend = `(() => {
            window.println = (...values) => console.log(...values);
            const originalCreateCanvas = p5.prototype.createCanvas;
            let configuredCanvas = false;
            p5.prototype.createCanvas = function (...args) {
                if (configuredCanvas) return originalCreateCanvas.apply(this, args);
                configuredCanvas = true;
                const canvas = originalCreateCanvas.call(this, ${width}, ${height}, ...args.slice(2));
                requestAnimationFrame(() => window.__cloverPreviewReady?.());
                return canvas;
            };
        })();
        ${baseCode}`;
    } 

    if (fontNames.length > 0) {
        const linkArg = `family=${fontNames.map((n) => n.split(' ').join('+')).join('&family=')}`;

        imports += `
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?${linkArg}&display=swap" rel="stylesheet">`;
    }

    const safeCode = codeWithBackend.replace(/<\/script/gi, '<\\/script');

    const wrapped = `
<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="clover-runtime" content="${renderer}">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${escapeHtml(title)}</title>

        <style>
            html {
                width: 100%;
                height: 100%;
            }

            body {
                margin: 0;
                padding: 0;
                width: 100%;
                height: 100%;
                overflow: hidden;
                width: 100vw;
                height: 100vh;
            }

            .sketch {
                display: block;
                transform-origin: top left;
            }
        </style>
    </head>
    <body>
        <!-- load graphics library -->
        ${liveValuesScript(livePlan)}
        ${imports}
        
        <!-- disable scrolling, context menu, etc. -->
        <script>
            window.addEventListener("keydown", e => e.preventDefault());
            //window.addEventListener("mousedown", e => e.preventDefault());
            window.addEventListener("oncontextmenu", e => {
                console.log("context menu");
                e.preventDefault();
            });
            window.runUserCode = () => {};
        </script>

        <script>
            ${safeCode}
        </script>
    </body>
</html>
    `;
    return wrapped;
}