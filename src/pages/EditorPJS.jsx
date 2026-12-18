import { useState, useRef, useCallback } from 'react'
import SandboxPreview from '../components/SandboxPreview'
import CodeMirror from '@uiw/react-codemirror'
import { javascript } from "@codemirror/lang-javascript";
import { supabase } from '../lib/supabase'

const samplePJS = `background(0, 0, 0);

fill(255, 0, 0);
ellipse(200, 200, 100, 100);
`;

/*
    Wrap PJS code in HTML and return the 

    @returns {string}
*/
const wrapPJS = (width, height, title, pjs) => {
    const baseURL = `${window.location.origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '');
    console.log(baseURL);
    return `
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
        <canvas class="sketch" width="${width}" height="${height}"></canvas>
        
        <!-- Load PJS -->
        <script type="text/javascript" src="${baseURL}/processing.js"></script>
        <script type="text/javascript" src="${baseURL}/exporter.js"></script>
        
        <script>
            const Program = () => {
                ${pjs}
            };
            try {
                runPJS(Program);
            } catch (err) {
                console.error(err);
            }
        </script>
    </body>
</html>
    `;
};
export const EditorPJS = () => {
    const [PJSCode, setPJSCode] = useState(samplePJS);
    const [title, setTitle] = useState("Untitled");
    const [wrappedPJS, setWrappedPJS] = useState(wrapPJS(320, 320, title, samplePJS));

    const previewCode = { format: 'single', source: wrappedPJS };
    const previewRef = useRef(null);

    const updateHtml = useCallback((val) => {
        setPJSCode(val);
        setWrappedPJS(wrapPJS(320, 320, title, val));
    }, []);

    // console.log(wrapPJS(title, samplePJS));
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
                          <section className="editor-language-panel editor-single-panel" aria-label="Single HTML editor">
                            <h2 className="editor-language-label">PJS</h2>
                            <CodeMirror
                              value={PJSCode}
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