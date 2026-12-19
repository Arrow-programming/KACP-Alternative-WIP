import CodeMirror from '@uiw/react-codemirror';
import SandboxPreview from '../SandboxPreview';
import { html as htmlLang } from '@codemirror/lang-html';
import { javascript as jsLang } from '@codemirror/lang-javascript';

export default function Workspace({ data }) {
  const editorTitle = data.editorTitle;
  const editorMode = data.editorMode || 'html';
  const onModeChange = data.onModeChange;
  const editorReady = data.editorReady;
  const editedSource = data.editedSource;

  const setEditedSource = data.setEditedSource;
  const setSaveProjectError = data.setSaveProjectError;
  const setSaveProjectStatus = data.setSaveProjectStatus;

  const previewVersion = data.previewVersion;
  const previewRef = data.previewRef;

  const liveCode = data.liveCode;
  const setEditorTitle = data.setEditorTitle;

  const extensions = editorMode === 'html' ? [htmlLang()] : [jsLang()];
  const editorLabel = editorMode === 'pjs'
    ? 'Processing.js editor'
    : editorMode === 'p5'
      ? 'p5.js editor'
      : 'HTML editor';

  return (
    <section className="project-workspace" aria-label="Program">
      <section className="workspace-panel project-editor-panel" aria-label={editorLabel}>
        <div className="panel-heading">
          <select
            id="project-editor-mode"
            className="project-editor-mode"
            aria-label="Program type"
            value={editorMode}
            disabled={!editorReady}
            onChange={event => onModeChange?.(event.target.value)}
          >
            <option value="html">HTML</option>
            <option value="pjs">PJS</option>
            <option value="p5">p5.js</option>
          </select>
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
          extensions={extensions}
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
  );
}