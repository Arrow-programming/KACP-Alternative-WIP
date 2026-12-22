import { JSHINT } from "jshint";
import { P5_GLOBALS, PJS_GLOBALS } from "./jshintGlobals";

const p5MethodNames = [
    "setup",
    "draw",
    "deviceMoved",
    "deviceShaken",
    "deviceTurned",
    "doubleClicked",
    "mouseClicked",
    "mouseDragged",
    "mousePressed",
    "mouseReleased",
    "mouseWheel",
    "keyPressed",
    "keyReleased",
    "keyTyped"
];

const JSHINT_OPTIONS = {
    esversion: 6,  // why do i even have to specify this?
    bitwise: true, // prohibits bitwise operators
    curly: true,   // requires curly braces for loops and conditionals
    eqeqeq: true,  // prohibits == and !=
    freeze: true,  // prohibits overwriting prototypes of native objects (Array, Date, etc.)
    latedef: true, // prohibits accessing variables before defining them
    noarg: true,   // prohibits use of arguments.caller and arguments.callee
    nocomma: true, // prohibits the comma operator
    nonew: true,   // prohibits using constructors without "new"
    undef: true,   // prohibits using undeclared variables

    // predefines a bunch of standard library global variables
    browser: true,
    devel: true

    // enabled for p5 only
    // varstmt: true // only allows let and const to be used for variables, not var
};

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
 * Returns the active JS renderer ('p5' or 'pjs') based on leading ///renderer directives.
 * @param {string} baseCode
 * @returns {'p5' | 'pjs'}
 */
export function getJsRenderer(baseCode) {
    const { directives } = parseDirectives(baseCode);
    let renderer = 'p5';
    for (const directive of directives) {
        if (directive.type === 'renderer') {
            const arg = directive.arg.toLowerCase();
            if (arg === 'pjs' || arg === 'legacy') renderer = 'pjs';
            else if (arg === 'p5') renderer = 'p5';
        }
    }
    return renderer;
}

/**
 * Updates or inserts the leading ///renderer directive to match the selected renderer.
 * @param {string} baseCode
 * @param {'p5' | 'pjs'} renderer
 * @returns {string}
 */
export function setJsRenderer(baseCode, renderer) {
    const target = renderer === 'pjs' ? 'pjs' : 'p5';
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

function escapeHtml(text) {
    return String(text ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Wraps code and imports in a full html document.
 * @param {string} title
 * @param {string} imports 
 * @param {string} code 
 */
function wrapHtml(title, imports, code) {
    return `
<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="UTF-8">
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
        ${imports}
        
        <script>window.runUserCode = () => {};</script>

        <script>
            ${code}
        </script>
    </body>
</html>`;
}

/**
 * Parses user code, determines what needs to be imported, and returns both code and imports wrapped
 * in an html document. Also returns any jshint or directive errors.
 * @param {number} width The configured canvas width.
 * @param {number} height The configured canvas height.
 * @param {string} title The program title.
 * @param {string} baseCode The base code.
 * @returns {[string, string[]]}
*/
export default function buildJs(width, height, title, baseCode) {
    const baseURL = `${window.location.origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '');
    
    /** @type {string[]} */
    const errors = [];

    let useLegacyRenderer = false;
    /** @type {string[]} */
    let fontNames = [];
    let loopProtector = true;

    const { directives } = parseDirectives(baseCode);
    for (const d of directives) {
        switch (d.type) {
            case "renderer":
                if (d.arg === "pjs") {
                    useLegacyRenderer = true;
                }
                else if (d.arg === "p5") {
                    useLegacyRenderer = false;
                }
                else {
                    errors.push(`Invalid renderer mode (must be "p5" or "pjs", but recieved `
                                `"${arg}")`);
                }
                break;
            case "font":
                fontNames.push(d.arg);
                break;
            case "loopProtector":
                if (d.arg !== "true" && d.arg !== "false") {
                    errors.push(`Invalid loop protector mode (must be "true" or "false", but `
                                `recieved "${arg}")`);
                }
                else {
                    loopProtector = (d.arg === "true");
                }
                break;
            default:
                errors.push(`Unknown directive "${d.type}"`);
        }
    }

    // user code gets wrapped in a try-catch block, so strip that off it if it's there
    let trimmedLines = baseCode.split("\n");
    if (trimmedLines[0] === "try {") {
        trimmedLines = trimmedLines.slice(1, -4);
    }

    // a few options depend on whether p5 or pjs is being used
    const options = structuredClone(JSHINT_OPTIONS);
    let globals;
    if (useLegacyRenderer) {
        globals = PJS_GLOBALS;
    }
    else {
        // p5 only allows let and const to be used for variables
        options.varstmt = true;
        globals = P5_GLOBALS;
    }

    JSHINT(trimmedLines, JSHINT_OPTIONS, globals);
    // throw a single error with every failed check
    const jshintErrors = JSHINT.data().errors;
    if (jshintErrors != undefined && jshintErrors.length > 0) {
        for (const error of jshintErrors) {
            // errors.push([error.line, error.character, error.reason]);
            errors.push(`${error.line}:${error.character} | ${error.reason}`);
        }
    }

    if (errors.length > 0) {
        console.log(errors.map(e => e.toString()).join(","));
        return wrapHtml(title,
            `<script type="text/javascript" src="${baseURL}/baseJSInjector.js"></script>`, `
            window.runUserCode = () => {
                const errors = [${errors.map(e => `"${e}"`).join(",")}];
                console.error(\`found syntax errors:\\n\${errors.join("\\n")}\`);
            };
        `);
    }

    // if the jshint checks pass, inject loop protection
    // i should really use a proper AST parser for this, but regex should work unless you do
    // some really weird stuff
    if (loopProtector) {
        const allLines = baseCode.split("\n");
        const forRegex = /for \(.*\)\s*{/gm;
        const whileRegex = /while \(.*\)/gm;

        for (let i = 0; i < allLines.length; ++i) {
            let match = forRegex.exec(allLines[i]);
            if (match != null) {
                const matchIndex = match.index + match[0].length;
                allLines[i] = allLines[i].slice(0, matchIndex) + " __loopProtect(); " +
                            allLines[i].slice(matchIndex);
            }
            match = whileRegex.exec(allLines[i]);
            if (match != null) {
                // don't include the last parenthesis
                const matchIndex = match.index + match[0].length - 1;
                allLines[i] = allLines[i].slice(0, matchIndex) + " && __loopProtect()" +
                            allLines[i].slice(matchIndex);
            }
        }

        baseCode = allLines.join("\n");
    }
    else {
        console.warn("Loop protector disabled. I hope you know what you're doing...");
    }

    /** @type {string} */
    let imports = `<script type="text/javascript" src="${baseURL}/baseJSInjector.js"></script>`;
    /** @type {string} */
    let codeWithBackend;
    if (useLegacyRenderer) {
        console.log("[JS Editor] Using legacy (PJS) rendering");

        imports += `<canvas class="sketch" width=${width} height=${height}></canvas>
            <script type="text/javascript" src="${baseURL}/processing.js"></script>
            <script type="text/javascript" src="${baseURL}/pjsInjector.js"></script>`
        codeWithBackend = `
        window.runUserCode = () => {
            const Program = () => {
            ${baseCode}
            };
            runPJS(Program);
        };`;
    }
    else {
        imports += `<script type="text/javascript" src="${baseURL}/p5.min.js"></script>
        <script type="text/javascript" src="${baseURL}/p5Injector.js"></script>`;
        codeWithBackend = `
        window.runUserCode = () => {
            try {
                const sketch = (p5) => {
                    hackP5(p5);
                    let ${p5MethodNames.join(", ")};
                    with (p5) {
                        (()=>{
                            "use strict";
                            ${baseCode}
                        })();
                    }
                `;

        for (const methodName of p5MethodNames) {
            codeWithBackend += `if (typeof ${methodName} === "function") {
                        p5.${methodName} = () => {
                            try {
                                ${methodName}();
                            }
                            catch (e) {
                                console.error(\`\${e.message}\n\${trimErrorStack(e)}\`);
                            }
                        };
                    }`
        }

        codeWithBackend += `
                };
                new p5(sketch);
            }
            catch (e) {
                console.error(\`\${e.message}\n\${trimErrorStack(e)}\`);
            }
        };`

        // console.log(codeWithBackend);

        if (fontNames.length > 0) {
            const linkArg = `family=${fontNames.map((n) => n.split(' ').join('+')).join('&family=')}`;

            imports += `
            <link rel="preconnect" href="https://fonts.googleapis.com">
            <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
            <link href="https://fonts.googleapis.com/css2?${linkArg}&display=swap" rel="stylesheet">`;
        }
    }

    const safeCode = codeWithBackend.replace(/<\/script/gi, '<\\/script');
    return wrapHtml(title, imports, safeCode);
}

/**
 * Wraps code in a try/catch block for error handling.
 * @param {string} str
 * @returns {string}
 */
export function addErrorHandler(str) {
    const s = `try {
        ${str}
    }
    catch (e) {
        console.error("caught error");
        console.error(e);
    }`;
    // console.log(s);
    return s;
}