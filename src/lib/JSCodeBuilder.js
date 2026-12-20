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
export default function buildJs(width, height, title, baseCode) {
    const baseURL = `${window.location.origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '');
    // console.log(baseURL);

    // console.log("[JS Editor] checking for imports...");
    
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
        // console.log("[JS Editor] Using legacy (PJS) rendering");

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
        // console.log(`[JS Editor] Loading fonts: ${fontNames.join(", ")}`);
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
                width: 100vw;
                height: 100vh;
            }

            .sketch {
                display: block;
                width: 100vw;
                height: 100vh;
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