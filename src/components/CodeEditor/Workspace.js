
import CodeMirror from '@uiw/react-codemirror';
import SandboxPreview from '../SandboxPreview';
import { html as htmlLang } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import FullscreenButton from './Buttons/FullscreenButton';

export default function Workspace({ type, data }) {
  const editorTitle = data.editorTitle;
  const setEditorTitle = data.setEditorTitle;
  const editorReady = data.editorReady;
  const editedSource = data.editedSource;

  const setEditedSource = data.setEditedSource;
  const setSaveProjectError = data.setSaveProjectError;
  const setSaveProjectStatus = data.setSaveProjectStatus;

  const previewVersion = data.previewVersion;
  const previewRef = data.previewRef;

  const liveCode = data.liveCode;

  return (
    <section className="project-workspace" aria-label="Program">
      <section className="workspace-panel project-editor-panel" aria-label="HTML editor">
        <div className="panel-heading">
          <label className="panel-title" htmlFor="project-editor-title">{type === "js" ? "JS" : "HTML"}</label>
          <input
            id="project-editor-title"
            className="project-editor-title"
            aria-label="Saved program title"
            value={editorTitle}
            disabled={!editorReady}
            onChange={event => setEditorTitle(event.target.value)}
          />
        </div>
        <CodeMirror
          value={editedSource}
          height="55vh"
          extensions={[type === "js" ? javascript() : htmlLang()]}
          editable={editorReady}
          onChange={value => {
            setEditedSource(value);
            setSaveProjectError('');
            setSaveProjectStatus('');
          }}
        />
      </section>

      <section className="workspace-panel preview-panel" aria-label="Preview">
        <div className="panel-heading">
          <div className="panel-title">Preview</div>
          {type === "html" && (
            <FullscreenButton html={editedSource} disabled={!editorReady} />
          )}
        </div>
        <div className="preview-frame">
          <SandboxPreview
            key={previewVersion}
            ref={previewRef}
            {...liveCode}
            captureEnabled
          />
        </div>
      </section>
    </section>
  )
}