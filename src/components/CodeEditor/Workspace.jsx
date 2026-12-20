import { useMemo, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import SandboxPreview from '../SandboxPreview';
import { css as cssLang } from '@codemirror/lang-css';
import { html as htmlLang } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import FullscreenButton from './Buttons/FullscreenButton';
import { getFileExtension, getFileKindLabel } from '../../lib/projectFiles';

// Picks the CodeMirror language support for a file. Unknown types (txt, md, csv, ...)
// fall back to plain text instead of being mis-highlighted.
function getExtensionsForFile(fileName, isJsMode) {
  if (isJsMode) return [javascript()];
  switch (getFileExtension(fileName)) {
    case 'html':
    case 'htm':
    case 'svg':
    case 'xml':
      return [htmlLang()];
    case 'css':
      return [cssLang()];
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'json':
      return [javascript()];
    default:
      return [];
  }
}

export default function Workspace({ type, data }) {
  const {
    editorTitle,
    setEditorTitle,
    editorReady,
    editedSource,
    setEditedSource,
    setSaveProjectError,
    setSaveProjectStatus,
    previewVersion,
    previewRef,
    liveCode,
    files = [],
    entryFile = 'index.html',
    activeFileName = 'index.html',
    setActiveFileName,
    updateFileContent,
    addFile,
    renameFile,
    deleteFile,
    jsRenderer = 'p5',
    changeJsRenderer,
  } = data;

  const isJsMode = type === 'js';
  const hiddenFileNames = new Set((data.hiddenFileNames ?? []).map(name => name.toLowerCase()));
  const lockedFileNames = new Set((data.lockedFileNames ?? []).map(name => name.toLowerCase()));
  const visibleFiles = files.filter(file => !hiddenFileNames.has(file.name.toLowerCase()));
  const canvasWidth = data.canvasWidth ?? 400;
  const canvasHeight = data.canvasHeight ?? 400;
  const wideCanvas = canvasWidth > 600;
  const [addingFile, setAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [renamingFile, setRenamingFile] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);

  const activeFile = !isJsMode
    ? files.find(file => file.name === activeFileName) ?? files[0] ?? { name: entryFile, content: '' }
    : null;

  const editorValue = isJsMode ? editedSource : (activeFile?.content ?? '');
  const editorKey = isJsMode ? 'js-editor' : `html-file:${activeFile?.name ?? entryFile}`;
  const workspaceClassName = [
    'project-workspace',
    'sized-canvas-workspace',
    wideCanvas ? 'wide-canvas-workspace' : '',
  ].filter(Boolean).join(' ');
  // Memoised so CodeMirror isn't reconfigured with a fresh array on every keystroke.
  const activeName = activeFile?.name;
  const editorExtensions = useMemo(
    () => getExtensionsForFile(activeName, isJsMode),
    [activeName, isJsMode],
  );

  function closeFileForms() {
    setAddingFile(false);
    setNewFileName('');
    setRenamingFile(null);
    setRenameDraft('');
    setPendingDelete(null);
    setFileError('');
  }

  function handleAddSubmit(event) {
    event.preventDefault();
    const result = addFile(newFileName);
    if (!result?.ok) {
      setFileError(result?.error || 'Could not create file.');
      return;
    }
    closeFileForms();
  }

  function startRename(fileName) {
    if (fileName.toLowerCase() === entryFile.toLowerCase()) return;
    setAddingFile(false);
    setPendingDelete(null);
    setFileError('');
    setRenamingFile(fileName);
    setRenameDraft(fileName);
  }

  function handleRenameSubmit(event) {
    event.preventDefault();
    if (!renamingFile) return;
    const result = renameFile(renamingFile, renameDraft);
    if (!result?.ok) {
      setFileError(result?.error || 'Could not rename file.');
      return;
    }
    closeFileForms();
  }

  function confirmDeleteFile() {
    if (!pendingDelete) return;
    const result = deleteFile(pendingDelete);
    if (!result?.ok) {
      setFileError(result?.error || 'Could not delete file.');
      return;
    }
    closeFileForms();
  }

  return (
    <section
      className={workspaceClassName}
      aria-label="Program"
      style={{
        '--preview-width': `calc(${canvasWidth}px + 2px)`,
        '--preview-height': `${canvasHeight}px`,
        '--preview-aspect-ratio': `${canvasWidth} / ${canvasHeight}`,
      }}
    >
      <section
        className="workspace-panel project-editor-panel"
        aria-label={isJsMode ? 'JavaScript editor' : type === 'shader' ? 'Shader editor' : 'HTML project editor'}
      >
        <div className="panel-heading">
          <div className="panel-heading-left">
            <label className="panel-title" htmlFor="project-editor-title">
              {data.editorLabel ?? (isJsMode ? 'JS' : type === 'shader' ? 'GLSL ES 3' : 'HTML')}
            </label>
            {isJsMode && (
              <select
                id="js-renderer-select"
                className="renderer-select"
                aria-label="JavaScript renderer"
                value={jsRenderer}
                disabled={!editorReady}
                onChange={event => changeJsRenderer(event.target.value)}
              >
                <option value="p5">p5.js</option>
                <option value="pjs">Processing.js</option>
              </select>
            )}
          </div>
          <input
            id="project-editor-title"
            className="project-editor-title"
            aria-label="Saved program title"
            value={editorTitle}
            disabled={!editorReady}
            onChange={event => setEditorTitle(event.target.value)}
          />
        </div>

        {!isJsMode && (
          <div className="file-tabs-wrapper">
            <div className="file-tabs-bar" role="tablist" aria-label={type === 'shader' ? 'Shader passes' : 'Project files'}>
              {visibleFiles.map(file => {
                const isActive = file.name === activeFile?.name;
                const isEntry = file.name.toLowerCase() === entryFile.toLowerCase();
                const isLocked = lockedFileNames.has(file.name.toLowerCase());
                const kind = getFileKindLabel(file.name);
                const extClass = `file-kind-${kind.toLowerCase()}`;

                if (renamingFile === file.name) {
                  return (
                    <form
                      key={file.name}
                      className="file-tab-rename-form"
                      onSubmit={handleRenameSubmit}
                    >
                      <input
                        type="text"
                        className="file-tab-rename-input"
                        aria-label={`Rename ${file.name}`}
                        value={renameDraft}
                        autoFocus
                        onChange={event => {
                          setRenameDraft(event.target.value);
                          setFileError('');
                        }}
                        onKeyDown={event => {
                          if (event.key === 'Escape') {
                            setRenamingFile(null);
                            setRenameDraft('');
                            setFileError('');
                          }
                        }}
                      />
                      <button type="submit" className="file-tab-mini-btn" title="Save name">
                        Save
                      </button>
                      <button
                        type="button"
                        className="file-tab-mini-btn"
                        onClick={() => {
                          setRenamingFile(null);
                          setRenameDraft('');
                          setFileError('');
                        }}
                      >
                        Cancel
                      </button>
                    </form>
                  );
                }

                return (
                  <div
                    key={file.name}
                    className={`file-tab${isActive ? ' is-active' : ''}`}
                    role="presentation"
                  >
                    <button
                      type="button"
                      className="file-tab-select"
                      role="tab"
                      aria-selected={isActive}
                      title={isEntry ? `${file.name} (entry file)` : `${file.name} (double-click to rename)`}
                      onClick={() => {
                        setActiveFileName(file.name);
                        setPendingDelete(null);
                        setFileError('');
                      }}
                      onDoubleClick={() => {
                        if (!isEntry && !isLocked && editorReady) startRename(file.name);
                      }}
                    >
                      <span className={`file-tab-dot ${extClass}`} aria-hidden="true" />
                      <span className="file-tab-name">{file.name}</span>
                    </button>
                    {!isEntry && !isLocked && editorReady && (
                      <span className="file-tab-actions">
                        {isActive && (
                          <button
                            type="button"
                            className="file-tab-icon-btn"
                            aria-label={`Rename ${file.name}`}
                            title="Rename file"
                            onClick={() => startRename(file.name)}
                          >
                            <svg aria-hidden="true" viewBox="0 0 16 16">
                              <path d="M11.8 2.2a1.4 1.4 0 0 1 2 2L5.5 12.5 2 13.5l1-3.5 8.8-7.8Z" />
                            </svg>
                          </button>
                        )}
                        <button
                          type="button"
                          className="file-tab-icon-btn file-tab-close"
                          aria-label={`Delete ${file.name}`}
                          title="Delete file"
                          onClick={() => {
                            setAddingFile(false);
                            setRenamingFile(null);
                            setFileError('');
                            setPendingDelete(file.name);
                          }}
                        >
                          <svg aria-hidden="true" viewBox="0 0 16 16">
                            <path d="M4 4l8 8M12 4l-8 8" />
                          </svg>
                        </button>
                      </span>
                    )}
                  </div>
                );
              })}

              {data.allowFileAdd !== false && (
                <button
                  type="button"
                  className="file-tab-add"
                  aria-label="Add new file"
                  title={data.fileAddTitle ?? 'Add new file (.css, .js, .txt, .html, .json, etc.)'}
                  disabled={!editorReady}
                  onClick={() => {
                    setRenamingFile(null);
                    setPendingDelete(null);
                    setFileError('');
                    setAddingFile(open => !open);
                  }}
                >
                  +
                </button>
              )}
            </div>

            {addingFile && (
              <form className="file-tab-form" onSubmit={handleAddSubmit}>
                <input
                  type="text"
                  className="file-tab-input"
                  aria-label="New file name"
                  placeholder={data.fileNamePlaceholder ?? 'style.css, utils.js, notes.txt, css/theme.css'}
                  value={newFileName}
                  autoFocus
                  onChange={event => {
                    setNewFileName(event.target.value);
                    setFileError('');
                  }}
                  onKeyDown={event => {
                    if (event.key === 'Escape') closeFileForms();
                  }}
                />
                <button type="submit" className="file-tab-submit">Add</button>
                <button type="button" className="file-tab-cancel" onClick={closeFileForms}>Cancel</button>
              </form>
            )}

            {pendingDelete && (
              <div className="file-tab-confirm" role="alert">
                <span>Remove <strong>{pendingDelete}</strong>?</span>
                <div className="file-tab-confirm-actions">
                  <button type="button" className="file-tab-delete-btn" onClick={confirmDeleteFile}>
                    Delete
                  </button>
                  <button
                    type="button"
                    className="file-tab-cancel"
                    onClick={() => {
                      setPendingDelete(null);
                      setFileError('');
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {fileError && (
              <p className="file-tab-error" role="alert">{fileError}</p>
            )}
          </div>
        )}

        <CodeMirror
          key={editorKey}
          value={editorValue}
          height={`${canvasHeight}px`}
          extensions={editorExtensions}
          editable={editorReady}
          onChange={value => {
            if (isJsMode) {
              setEditedSource(value);
              setSaveProjectError('');
              setSaveProjectStatus('');
            } else if (activeFile) {
              updateFileContent(activeFile.name, value);
            }
          }}
        />
      </section>

      <section className="workspace-panel preview-panel" aria-label="Preview">
        <div className="panel-heading">
          <div className="panel-title">{type === 'shader' ? 'Shader preview' : 'Preview'}</div>
          {type === "html" && (
            <FullscreenButton html={liveCode.source} disabled={!editorReady} />
          )}
        </div>
        <div className="preview-frame preview-frame-canvas">
          <SandboxPreview
            key={previewVersion}
            ref={previewRef}
            {...liveCode}
            captureEnabled
            viewportWidth={canvasWidth}
            viewportHeight={canvasHeight}
          />
        </div>
      </section>
    </section>
  );
}