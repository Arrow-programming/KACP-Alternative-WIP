import { useEffect, useMemo, useRef, useState } from 'react';
import SandboxPreview from '../components/SandboxPreview';
import CodeMirror from '@uiw/react-codemirror';
import { html as htmlLang } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import buildJs, { STARTER_HTML, STARTER_P5, STARTER_PJS } from '../lib/JSCodeBuilder';

const MODE_LABELS = {
  html: 'HTML',
  pjs: 'PJS (Processing.js 1.6.6)',
  p5: 'JS (p5.js)',
};

export default function EditorJS() {
  const [mode, setMode] = useState('pjs');
  const [title, setTitle] = useState('Untitled');
  const [drafts, setDrafts] = useState({
    html: STARTER_HTML,
    pjs: STARTER_PJS,
    p5: STARTER_P5,
  });
  const previewRef = useRef(null);
  const currentCode = drafts[mode] ?? '';

  const builtSource = useMemo(() => {
    if (mode === 'html') return currentCode;
    return buildJs(400, 400, title, currentCode, mode);
  }, [mode, title, currentCode]);

  const [previewSource, setPreviewSource] = useState(builtSource);
  const lastModeRef = useRef(mode);
  const [previewKey, setPreviewKey] = useState(0);

  useEffect(() => {
    if (lastModeRef.current !== mode || mode === 'html') {
      lastModeRef.current = mode;
      setPreviewSource(builtSource);
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setPreviewSource(builtSource);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [builtSource, mode]);

  const previewCode = useMemo(
    () => ({ format: 'single', source: previewSource }),
    [previewSource],
  );

  const extensions = mode === 'html' ? [htmlLang()] : [javascript()];

  function handleModeChange(event) {
    const nextMode = event.target.value;
    setMode(nextMode);
    setPreviewKey(k => k + 1);
  }

  function handleCodeChange(val) {
    setDrafts(current => ({ ...current, [mode]: val }));
  }

  return (
    <main className="editor-page">
      <div className="editor-workspace">
        <section className="editor-code-panel">
          <div className="editor-toolbar">
            <select
              className="project-editor-mode"
              aria-label="Program type"
              value={mode}
              onChange={handleModeChange}
            >
              <option value="html">HTML</option>
              <option value="pjs">PJS</option>
              <option value="p5">p5.js</option>
            </select>
            <input
              className="editor-title-input"
              aria-label="Project title"
              value={title}
              onChange={e => setTitle(e.target.value)}
            />
          </div>
          <section
            className="editor-language-panel editor-single-panel"
            aria-label={`${MODE_LABELS[mode]} editor`}
          >
            <h2 className="editor-language-label">{MODE_LABELS[mode]}</h2>
            <CodeMirror
              value={currentCode}
              height="55vh"
              extensions={extensions}
              onChange={handleCodeChange}
            />
          </section>
        </section>
        <section className="editor-preview-panel" aria-label="Preview">
          <h2>Preview</h2>
          <SandboxPreview key={previewKey} ref={previewRef} {...previewCode} captureEnabled />
        </section>
      </div>
    </main>
  );
}