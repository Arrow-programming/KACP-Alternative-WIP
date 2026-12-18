import { useState, useRef, useCallback } from 'react'
import SandboxPreview from '../components/SandboxPreview'
import CodeMirror from '@uiw/react-codemirror'
import { javascript } from "@codemirror/lang-javascript";
import { supabase } from '../lib/supabase'

const samplePJS = `// renderer:pjs or renderer:legacy makes the environment use PJS for rendering,
// which is outdated but will always be compatible with programs from KA.
// You MUST use three slashes and no space to enable it.
///renderer:pjs

background(0, 0, 0);

fill(255, 0, 0);
ellipse(200, 200, 100, 100);`;

const sampleP5 = `// you can load fonts using "///font:font name" (case sensitive).
// ANY font from Google Fonts is supported.
///font:Jura

// setup runs once on program start
function setup() {
    createCanvas(400, 400);
    textAlign(LEFT, TOP);
    textFont("Jura", 20)
}

// draw runs once per frame
function draw() {
    background(0, 0, 0);
    fill(255, 0, 0);
    ellipse(200, 200, 100, 100);
    fill(255);
    text("Never dig straight down.\\n    -- Sun Tzu, probably", 10, 10);
}`;

/**
 * Parses user code, determines what needs to be imported, and returns both code and imports wrapped
 * in an html document.
 * @param {number} width The width of the canvas. Only applies to PJS programs, since p5 programs
 *      create their own canvas.
 * @param {number} height The height of the canvas. Only applies to PJS programs, since p5 programs
 *      create their own canvas.
 * @param {string} title The program title.
 * @param {string} baseCode The base code.
 * @returns {string}
*/
const wrapUserCode = (width, height, title, baseCode) => {
    const baseURL = `${window.location.origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '');
    console.log(baseURL);

    console.log("[JS Editor] checking for imports...");
    
    let useLegacyRenderer = false;

    /** @type {string[]} */
    let fontNames = [];

    for (const line of baseCode.split("\n")) {
        if (!line.startsWith("//")) {
            break;
        }

        // imports are declared with triple slashes at the very start of the code
        if (line.startsWith("///")) {
            // imports are formatted as "type:argument"
            const [type, arg] = line.slice(3).split(":");
            switch (type) {
                case "renderer":
                    if (arg === "pjs" || arg === "legacy") {
                        useLegacyRenderer = true;
                    }
                    else if (arg === "p5") {
                        useLegacyRenderer = false;
                    }
                    else {
                        console.error(
                            `Invalid renderer type: must be "pjs", "p5", or "legacy", recieved `
                            `"${arg}"`
                        );
                    }
                    break;
                case "font":
                    if (fontNames.includes(arg)) {
                        console.warn(`Duplicate font import "${arg}"`);
                    }
                    else {
                        fontNames.push(arg);
                    }
                    break;
                default:
                    console.error(`Unknown import type "${type}"`);
            }
        }
    }

    let imports =
        `<script src="https://cdn.jsdelivr.net/npm/p5@2.3.0/lib/p5.min.js"></script>`;
    let codeWithBackend = baseCode;

    // pjs code requires different imports, a premade canvas element, and some backend wrapping
    if (useLegacyRenderer) {
        console.log("[JS Editor] Using legacy (PJS) rendering");

        imports = `<canvas class="sketch" width="${width}" height="${height}"></canvas>
                         <script type="text/javascript" src="${baseURL}/processing.js"></script>
                         <script type="text/javascript" src="${baseURL}/exporter.js"></script>`
        codeWithBackend = `const Program = () => {
            ${baseCode}
        };
        try {
            runPJS(Program);
        } catch (err) {
            console.error(err);
        }`;
    }

    if (fontNames.length > 0) {
        console.log(`[JS Editor] Loading fonts: ${fontNames.join(", ")}`);
        const linkArg = `family=${fontNames.map((n) => n.split(" ").join("+")).join("&family=")}`;

        imports += `
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?${linkArg}&display=swap" rel="stylesheet">`;
    }

    const wrapped = `
<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${title}</title>

        <style>
            body {
                margin: 0;
                padding: 0;
                overflow: hidden;
            }

            .sketch {
                display: block;
                transform-origin: top left;
            }
        </style>
    </head>
    <body>
        <!-- load graphics library -->
        ${imports}
        
        <script>
            ${codeWithBackend}
        </script>
    </body>
</html>
    `;

    // console.log(wrapped);
    return wrapped;
};

export const EditorPJS = () => {
    const [JSCode, setJSCode] = useState(sampleP5);
    const [title, setTitle] = useState("Untitled");
    const [wrappedUserCode, setWrappedUserCode] =
        useState(wrapUserCode(400, 400, title, sampleP5));
    const previewCode = { format: 'single', source: wrappedUserCode };
    const previewRef = useRef(null);

    const updateHtml = useCallback((val) => {
        setJSCode(val);
        setWrappedUserCode(wrapUserCode(400, 400, title, val));
    }, []);

    return (
        <main className="editor-page">
            <div className="editor-workspace">
                <section className="editor-code-panel">
                    <div className="editor-toolbar">
                        <input
                             className="editor-title-input"
                             aria-label="Project title"
                            //   disabled={!editorReady}
                             value={title}
                             onChange={e => setTitle(e.target.value)}
                            />
                        <div className="editor-actions">
                          {/* <button className="button-primary" disabled={saving || !editorReady} onClick={saveProject}>
                            {saving ? 'Saving…' : 'Save'}
                          </button> */}
                        </div>
                      </div>
                          {/* {saveError && <p className="editor-save-error" role="alert">{saveError}</p>} */}
                          <section className="editor-language-panel editor-single-panel"
                                   aria-label="Single JavaScript editor">
                            <h2 className="editor-language-label">JS</h2>
                            <CodeMirror
                              value={JSCode}
                              height="55vh"
                              extensions={[javascript()]}
                            //   editable={editorReady}
                              onChange={updateHtml}
                            />
                          </section>
                        </section>
            <section className="editor-preview-panel" aria-label="Preview">
                <h2>Preview</h2>
                <SandboxPreview ref={previewRef} {...previewCode} captureEnabled />
            </section>
            </div>
        </main>
        );
};

export default EditorPJS;