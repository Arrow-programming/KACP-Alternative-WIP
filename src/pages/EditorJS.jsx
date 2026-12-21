import { useState, useRef, useCallback } from 'react'
import SandboxPreview from '../components/SandboxPreview'
import CodeMirror from '@uiw/react-codemirror'
import { javascript } from "@codemirror/lang-javascript";
import { addErrorHandler, buildJs } from '../lib/JSCodeBuilder';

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
setup = () => {
    createCanvas(400, 400);
    textAlign(LEFT, TOP);
    textFont("Jura", 20);
};

// draw runs once per frame
draw = () => {
    background(0, 0, 0);
    fill(255, 0, 0);
    ellipse(200, 200, 100, 100);
    fill(255);
    text("Never dig straight down.\\n    -- Sun Tzu, probably", 10, 10);
};`;

export default function EditorJS() {
    const codeRef = useRef(sampleP5);

    const [JSCode, setJSCode] = useState(codeRef.current);
    const [title, setTitle] = useState("Untitled");
    const [wrappedUserCode, setWrappedUserCode] =
        useState(buildJs(400, 400, title, addErrorHandler(codeRef.current)));

    const previewCode = { format: 'single', source: wrappedUserCode };
    const previewRef = useRef(null);

    const updateHtml = useCallback((val) => {
        codeRef.current = val;
        setJSCode(codeRef.current);
        setWrappedUserCode(buildJs(400, 400, title, addErrorHandler(codeRef.current)));
    }, []);

    try {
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
    }
    catch (e) {
        console.error(e);
    }
};