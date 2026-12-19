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

    // slice off the first line because user code gets wrapped in a try-catch block
    for (const line of baseCode.split("\n").slice(1)) {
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
                console.log(\`${methodName}(): \${${methodName}}\`);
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
        if (!(e instanceof UserJSError)) {
            throw e;
        }
        console.error(\`uncaught error in user code: \\n\${e}\`);
    }`;
    // console.log(s);
    return s;
}