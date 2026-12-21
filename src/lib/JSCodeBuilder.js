import { JSHINT } from "jshint";
import { P5_GLOBALS, PJS_GLOBALS } from "./jshintGlobals";

/**
 * Represents an error thrown by JS in the editor.
 */
class UserJSHintErrorList extends Error {
    /**
     * @param {[number, number, string][]} errors 
     */
    constructor(errors) {
        super("One or more jshint error(s) occured.");
        this.name = "UserJSError";
        this.errors = errors;
    }
}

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

/**
 * Parses user code, determines what needs to be imported, and returns both code and imports wrapped
 * in an html document.
 * @param {number} width The width of the canvas.
 * @param {number} height The height of the canvas.
 * @param {string} title The program title.
 * @param {string} baseCode The base code.
 * @returns {string}
*/
export function buildJs(width, height, title, baseCode) {
    const baseURL = `${window.location.origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '');

    // console.log("[JS Editor] checking for imports...");
    
    let useLegacyRenderer = false;

    /** @type {string[]} */
    let fontNames = [];

    // user code gets wrapped in a try-catch block, so strip that off it if it's there
    let trimmedLines = baseCode.split("\n");
    if (trimmedLines[0] === "try {") {
        trimmedLines = trimmedLines.slice(1, -4);
    }
    for (const line of trimmedLines) {
        let trimmed = line.trimStart();
        if (!trimmed.startsWith("//") && trimmed != "") {
            break;
        }

        // imports are declared with triple slashes at the very start of the code
        if (trimmed.startsWith("///")) {
            // imports are formatted as "type:argument"
            const [type, arg] = trimmed.slice(3).split(":");
            switch (type) {
                case "renderer":
                    if (arg === "pjs" || arg === "legacy") {
                        useLegacyRenderer = true;
                    }
                    else if (arg === "p5") {
                        useLegacyRenderer = false;
                    }
                    else {
                        // console.error(
                        //     `Invalid renderer type: must be "pjs", "p5", or "legacy", recieved `
                        //     `"${arg}"`
                        // );
                    }
                    break;
                case "font":
                    if (fontNames.includes(arg)) {
                        // console.warn(`Duplicate font import "${arg}"`);
                    }
                    else {
                        fontNames.push(arg);
                    }
                    break;
                default:
                    // console.error(`Unknown import type "${type}"`);
            }
        }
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

    // only check user code without the try/catch
    JSHINT(trimmedLines, JSHINT_OPTIONS, globals);
    // throw a single error with every failed check
    const errors = JSHINT.data().errors;
    if (errors != undefined && errors.length > 0) {
        /**
         * @type {[number, number, string][]}
         */
        const errorMessages = [];
        for (const error of errors) {
            errorMessages.push([error.line, error.character, error.reason]);
        }
        
        // throw new UserJSHintErrorList(errorMessages);
        console.error(`jshint checks failed:\n${errorMessages.map(e => e[2]).join("\n")}`);
    }

    // if the jshint checks pass, inject loop protection
    // i should really use a proper AST parser for this, but regex should work unless you do some
    // really weird stuff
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

    /** @type {string} */
    let imports;
    /** @type {string} */
    let codeWithBackend;

    if (useLegacyRenderer) {
        console.log("[JS Editor] Using legacy (PJS) rendering");

        imports = `<script type="text/javascript" src="${baseURL}/processing.js"></script>
            <script type="text/javascript" src="${baseURL}/pjsHacker.js"></script>`
        codeWithBackend = `const Program = () => {
            ${baseCode}
        };
        runPJS(Program);`;
    }
    else {
        imports = `<script src="https://cdn.jsdelivr.net/npm/p5@2.3.0/lib/p5.min.js"></script>
        <script type="text/javascript" src="${baseURL}/p5Hacker.js"></script>`;
        codeWithBackend = `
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
                // console.log(\`${methodName}(): \${${methodName}}\`);
                p5.${methodName} = ${methodName};
            }
            `
        }

        codeWithBackend += `
        };
        new p5(sketch);`
    }

    // console.log(codeWithBackend);

    if (fontNames.length > 0) {
        // console.log(`[JS Editor] Loading fonts: ${fontNames.join(", ")}`);
        const linkArg = `family=${fontNames.map((n) => n.split(" ").join("+")).join("&family=")}`;

        imports += `
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?${linkArg}&display=swap" rel="stylesheet">`;
    }

    // both pjs and p5 get the canvas element and the common hacker
    imports += `\n<canvas id="canvas" class="sketch" width="${width}" height="${height}"></canvas>
            <script type="text/javascript" src="${baseURL}/baseJSHacker.js"></script>`;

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
        console.error(\`uncaught error in user code: \\n\${e}\`);
    }`;
    // console.log(s);
    return s;
}