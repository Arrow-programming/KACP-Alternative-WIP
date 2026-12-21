/**
 * Hacks p5.js to remove unwanted features and rework some other things.
 */
(()=>{
    /**
     * The names of every p5 method that gets disabled.
     */
    const disabledMethods = [
        "close",
        "createWriter",
        "httpDo",
        "httpGet",
        "httpPost",
        "loadBlob",
        "loadBytes",
        "loadJSON",
        "loadStrings",
        "loadTable",
        "loadXML",
        "save",
        "saveCanvas",
        "saveFrames",
        "saveJSON",
        "saveStrings",
        "saveTable",
        "setContent",
        "saveObj",
        "saveStl",
        "saveSVG",
        "saveGif",
        "write",

        // methods to create html elements -- i can see some of these being useful to enable
        "addElement",
        "createA",
        "createAudio",
        "createButton",
        "createCapture",
        "createCheckbox",
        "createColorPicker",
        "createDiv",
        "createElement",
        "createFileInput",
        "createImg",
        "createInput",
        "createP",
        "createRadio",
        "createSelect",
        "createSpan",
        "createVideo",
        "removeElements",
        "select",
        "selectAll",

        // localStorage methods if we want to disable them later
        // "clearStorage",
        // "getItem",
        // "removeItem",
        // "storeItem",

        "registerAddon",
        "remove",
        "getURL", // url getters might be safe to enable?
        "getURLParams",
        "getURLPath"
    ];

    /**
     * Disables some p5 methods and changes how canvases are created.
     */
    window.hackP5 = (p5) => {
        const canvas = document.getElementById("canvas");

        // override createCanvas to be only callable once and to always lock onto the canvas element
        const _createCanvas = p5.createCanvas;
        let numCalls = 0;
        p5.createCanvas = (width, height, renderer = p5.P2D) => {
            // createCanvas gets called an extra time as soon as the editor initializes and i have
            // no idea why
            if (numCalls > 1) {
                throw new UserJSError("createCanvas can only be called once.");
            }

            ++numCalls;

            if (width > 600 || height > 600) {
                throw new UserJSError(
                    `Maximum canvas size is 600x600 (recieved ${width}x${height})`
                );
            }

            _createCanvas.apply(p5, [width, height, renderer, canvas]);
            // console.log(`${width}, ${height}, ${canvas.offsetWidth}, ${canvas.offsetHeight}`);
        };

        for (const methodName of disabledMethods) {
            p5[methodName] = () => {
                throw new UserJSError(`p5.${methodName}() has been disabled.`);
            };
        }
    };
})();