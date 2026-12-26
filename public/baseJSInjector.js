(()=>{
    /**
     * The names of every JavaScript function that gets disabled.
     */
    const disabledFunctions = [
        "fetch",
        "fetchLater"
    ];

    // Credit to Bluebird for their thumbnail script
    // https://www.khanacademy.org/computer-programming/spin-off-of-the-thumbnail-script-20/4798504312684544
    window.parent.html2canvas = function() {
        let thumbnailCanvas = document.createElement("canvas");
        let context = thumbnailCanvas.getContext("2d");
        thumbnailCanvas.width = "600";
        thumbnailCanvas.height = "600";
        if (window.__globalCanvas) {
                context.drawImage(window.__globalCanvas, 0, 0, window.__globalCanvas.width, window.__globalCanvas.height, 0, 0, 600, 600);
                console.log("Saving canvas data from ", window.__globalCanvas);
        } else {
            console.warn("Missing canvas for the KA Project Exporter to save the thumbnail to. Saving blank screen instead.");
        }
        window.top.postMessage(thumbnailCanvas.toDataURL(), "*");
    };

    /**
     * Represents an error thrown by JS in the editor.
     */
    class UserJSError extends Error {
        constructor(message) {
            super(message);
            this.name = "UserJSError";
        }
    }
    window.UserJSError = UserJSError;

    window.eval = () => {
        throw new UserJSError(`do you realize how bad eval is?? no. just no.`);
    };

    for (const functionName of disabledFunctions) {
        window[functionName] = () => {
            throw new UserJSError(`${functionName} has been disabled.`);
        };
    }

    // i have no idea if the counter animation frame will persist across editor re renders, but
    // cancel everything just to be safe
    let id = requestAnimationFrame(() => {});
    while (id > 0) {
        window.cancelAnimationFrame(id);
        --id;
    }

    // loop protection stuff
    /**
     * @type {number}
     */
    let lastFrameTime = performance.now();
    const tick = () => {
        lastFrameTime = performance.now();
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    window.__loopProtect = () => {
        if (performance.now() > lastFrameTime + 250) {
            throw new UserJSError("Loop timed out");
        }
        return true; // keep while loops moving
    };

    window.trimErrorStack = (e) => {
        return e.stack.split("\n").slice(0, -3).join("\n");
    };

    const consoleClear = console.clear;
    console.clear = () => {
        consoleClear();
        window.clearPreviewConsole();
    };

    const consoleInfo = console.info;
    console.info = (message) => {
        consoleInfo(message);
        window.writeToPreviewConsole({ level: "info", message: message.toString() });
    }
    
    const consoleLog = console.log;
    console.log = (message) => {
        consoleLog(message);
        window.writeToPreviewConsole({ level: "log", message: message.toString() });
    }

    const consoleWarn = console.warn;
    console.warn = (message) => {
        consoleWarn(message);
        window.writeToPreviewConsole({ level: "warn", message: message.toString() });
    }

    const consoleError = console.error;
    console.error = (message) => {
        consoleError(message);
        window.writeToPreviewConsole({ level: "error", message: message.toString() });
    }
})();