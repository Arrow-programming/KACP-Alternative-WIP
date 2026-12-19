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
            console.warn("Missing canvas for the KA Project Exporter to save the thumbnail to. Saving blank screen instead.")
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

    // i'm not even storing what eval normally does
    window.eval = () => {
        throw new UserJSError(`do you realize how bad eval() is?? no. just no.`);
    };

    for (const functionName of disabledFunctions) {
        window[functionName] = () => {
            throw new UserJSError(`${functionName}() has been disabled.`);
        };
    }

    window.UserJSError = UserJSError;
})();