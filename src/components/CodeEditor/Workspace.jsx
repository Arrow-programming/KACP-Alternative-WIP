/**
 * Code editor, file tabs, preview and shader tools.
 * @module components/CodeEditor/Workspace
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import CodeMirror from './SourceEditor';
import SandboxPreview from '../SandboxPreview';
import ConsolePanel from './ConsolePanel';
import { css as cssLang } from '@codemirror/lang-css';
import { html as htmlLang } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import {glsl as glslLang} from 'codemirror-lang-glsl';
import FullscreenButton from './Buttons/FullscreenButton';
import { getFileExtension } from '../../lib/projectFiles';
import useEditorTheme from '../../lib/useEditorTheme';
import { editorValueTools } from '../../lib/editorValueToolsExtension';
import { editorSearch } from '../../lib/editorSearch';
import { editorControlIcon } from '../../lib/editorControlIcon';
import { editorCommentFolding } from '../../lib/editorCommentFolding';
import { foldAll, foldGutter } from '@codemirror/language';
import { Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { getSearchQuery, openSearchPanel, searchPanelOpen, setSearchQuery } from '@codemirror/search';

const editorBasicSetup = { foldGutter: false };
const editorFoldKeymap = Prec.highest(keymap.of([
  { key: 'Ctrl-Alt-0', run: foldAll, preventDefault: true },
]));
const editorFoldGutter = foldGutter({
  markerDOM(open) {
    const marker = document.createElement('span');
    marker.title = open ? 'Fold line' : 'Unfold line';
    marker.append(editorControlIcon(open ? 'down' : 'right'));
    return marker;
  },
});

// Picks the CodeMirror language support for a file. Unknown types (txt, md, csv, ...)
// fall back to plain text instead of being mis-highlighted.
/**
 * CodeMirror language support for a file. Unknown types are plain text.
 * @param {string} fileName
 * @param {boolean} isJsMode
 * @returns {Array}
 * @function getExtensionsForFile
 * @memberof module:components/CodeEditor/Workspace~
 */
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
    case 'glsl':
    case 'vglsl':
    case 'fglsl':
    case 'vert':
    case 'frag':
      return [glslLang()];
    default:
      return [];
  }
}

/**
 * @param {Object} props `type` ('js', 'html' or 'shader') and `data` from CodeEditor.
 * @function Workspace
 * @memberof module:components/CodeEditor/Workspace~
 */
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
    projectId,
    viewerId,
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
    shaderBufferOptions = {},
    setShaderBufferOptions,
    defaultShaderBufferOptions,
    shaderPaused = false,
    setShaderPaused,
  } = data;

  const editorTheme = useEditorTheme();
  const consoleRef = useRef(null);
  const codeRef = useRef(null);
  const workspaceId = useId();
  const titleId = `${workspaceId}-title`;
  const workspaceActive = data.workspaceActive ?? true;
  const [mobilePanel, setMobilePanel] = useState('preview');
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(max-width: 760px)').matches));
  const previewContainerRef = useRef(null);
  const [previewAvailableWidth, setPreviewAvailableWidth] = useState(null);
  const finderRef = useRef({ open: false, query: null });
  useEffect(() => {
    try {
      // remove legacy fold settings without touching other saved data
      for (let index = localStorage.length - 1; index >= 0; index--) {
        const key = localStorage.key(index);
        if (key?.startsWith('clover:editor-folds:')) localStorage.removeItem(key);
      }
    } catch {
      // storage may be disabled
    }
  }, []);
  const handleConsole = useCallback((entries, reset) => consoleRef.current?.push(entries, reset), []);
  const isJsMode = type === 'js';
  const hiddenFileNames = new Set((data.hiddenFileNames ?? []).map(name => name.toLowerCase()));
  const lockedFileNames = new Set((data.lockedFileNames ?? []).map(name => name.toLowerCase()));
  const visibleFiles = files.filter(file => !hiddenFileNames.has(file.name.toLowerCase()));
  const canvasWidth = data.canvasWidth ?? 400;
  const canvasHeight = data.canvasHeight ?? 400;
  const wideCanvas = canvasWidth > 600;
  const previewScale = isMobile && previewAvailableWidth ? Math.min(1, previewAvailableWidth / canvasWidth) : 1;

  useEffect(() => {
    const query = window.matchMedia('(max-width: 760px)');
    const update = () => setIsMobile(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const container = previewContainerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(entries => {
      const width = entries[0]?.contentRect.width;
      if (width > 0) setPreviewAvailableWidth(width);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (workspaceActive && (!isMobile || mobilePanel === 'code')) codeRef.current?.view?.requestMeasure();
  }, [isMobile, mobilePanel, workspaceActive]);
  const [addingFile, setAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [renamingFile, setRenamingFile] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [shaderBufferMenu, setShaderBufferMenu] = useState(null);
  const [shaderGuideOpen, setShaderGuideOpen] = useState(false);
  const [shaderPreviewOpen, setShaderPreviewOpen] = useState(false);
  const [shaderPreviewWidth, setShaderPreviewWidth] = useState(String(canvasWidth));
  const [shaderPreviewHeight, setShaderPreviewHeight] = useState(String(canvasHeight));
  const [shaderPreviewFrames, setShaderPreviewFrames] = useState('');
  const [shaderPreviewTime, setShaderPreviewTime] = useState('');
  const [shaderPreviewLoading, setShaderPreviewLoading] = useState(false);
  const [shaderPreviewError, setShaderPreviewError] = useState('');
  const [shaderScreenshot, setShaderScreenshot] = useState(null);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const shaderGuideButtonRef = useRef(null);
  const shaderGuideCloseRef = useRef(null);
  const shaderPreviewButtonRef = useRef(null);
  const shaderPreviewCloseRef = useRef(null);
  const shaderBufferMenuRef = useRef(null);

  useEffect(() => {
    if (!shaderBufferMenu) return undefined;
    const closeMenu = event => {
      if (event.type === 'keydown' && event.key === 'Escape') {
        setShaderBufferMenu(null);
      } else if (event.type === 'pointerdown' && !shaderBufferMenuRef.current?.contains(event.target)) {
        setShaderBufferMenu(null);
      }
    };
    window.addEventListener('keydown', closeMenu);
    window.addEventListener('pointerdown', closeMenu);
    return () => {
      window.removeEventListener('keydown', closeMenu);
      window.removeEventListener('pointerdown', closeMenu);
    };
  }, [shaderBufferMenu]);

  /**
   * @param {string} fileName
   * @param {'filter'|'mipmap'|'wrap'} key
   * @param {string|boolean} value
   * @function updateShaderBufferOption
   * @memberof module:components/CodeEditor/Workspace~
   */
  function updateShaderBufferOption(fileName, key, value) {
    const defaults = defaultShaderBufferOptions ?? { filter: 'linear', mipmap: false, wrap: 'clamp' };
    setShaderBufferOptions(current => ({
      ...current,
      [fileName]: {
        ...defaults,
        ...current[fileName],
        [key]: value,
      },
    }));
    setSaveProjectError('');
    setSaveProjectStatus('');
  }

  useEffect(() => {
    if (type !== 'shader' || !shaderGuideOpen) return undefined;
    const guideButton = shaderGuideButtonRef.current;
    shaderGuideCloseRef.current?.focus();
    const closeOnEscape = event => {
      if (event.key === 'Escape') setShaderGuideOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      guideButton?.focus();
    };
  }, [shaderGuideOpen, type]);

  useEffect(() => {
    if (type !== 'shader' || !shaderPreviewOpen) return undefined;
    const previewButton = shaderPreviewButtonRef.current;
    shaderPreviewCloseRef.current?.focus();
    const closeOnEscape = event => {
      if (event.key === 'Escape' && !shaderPreviewLoading) setShaderPreviewOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      previewButton?.focus();
    };
  }, [shaderPreviewLoading, shaderPreviewOpen, type]);

  /**
   * Validates the form and asks the preview to render a PNG.
   * @param {Event} event
   * @returns {Promise<void>}
   * @function captureShaderScreenshot
   * @memberof module:components/CodeEditor/Workspace~
   */
  async function captureShaderScreenshot(event) {
    event.preventDefault();
    const width = Number(shaderPreviewWidth);
    const height = Number(shaderPreviewHeight);
    const frames = shaderPreviewFrames.trim() === '' ? null : Number(shaderPreviewFrames);
    const time = shaderPreviewTime.trim() === '' ? null : Number(shaderPreviewTime);

    //Fixed the pixel count on this side to match the 4K
    if (!Number.isInteger(width) || !Number.isInteger(height)
      || width < 1 || height < 1 || width * height > 8_294_400) {
      setShaderPreviewError('Enter a valid image size (1–8,294,400 total pixels).');
      return;
    }
    if (frames !== null && (!Number.isInteger(frames) || frames < 1 || frames > 600)) {
      setShaderPreviewError('Frame count must be between 1 and 600.');
      return;
    }
    if (time !== null && (!Number.isFinite(time) || time < 0 || time > 3600)) {
      setShaderPreviewError('Time must be between 0 and 3600 seconds.');
      return;
    }

    setShaderPreviewLoading(true);
    setShaderPreviewError('');
    setShaderScreenshot(null);
    try {
      if (typeof previewRef.current?.captureShaderPreview !== 'function') {
        throw new Error('Shader preview capture is unavailable.');
      }
      const dataUrl = await previewRef.current.captureShaderPreview({ width, height, frames, time });
      setShaderScreenshot({ dataUrl, width, height });
    } catch (error) {
      setShaderPreviewError(error instanceof Error ? error.message : String(error));
    } finally {
      setShaderPreviewLoading(false);
    }
  }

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
  const saveFromShortcut = data.saveFromShortcut;
  const saveKeymap = useMemo(() => Prec.highest(keymap.of([
    { key: 'Ctrl-s', preventDefault: true, run: () => { saveFromShortcut?.(); return true; } },
    { key: 'Meta-s', preventDefault: true, run: () => { saveFromShortcut?.(); return true; } },
  ])), [saveFromShortcut]);
  const editorExtensions = useMemo(
    () => [
      ...getExtensionsForFile(activeName, isJsMode), editorValueTools, editorSearch,
      editorFoldGutter, editorFoldKeymap, editorCommentFolding, EditorView.lineWrapping, saveKeymap,
    ],
    [activeName, isJsMode, saveKeymap],
  );

  const hasConsole = type !== 'shader';
  const lintSource = isJsMode || /\.(js|mjs|cjs)$/i.test(activeName ?? '') ? editorValue ?? '' : null;

  /**
   * Moves the cursor to a line and column.
   * @param {number} line
   * @param {number} column
   * @function jumpToProblem
   * @memberof module:components/CodeEditor/Workspace~
   */
  function jumpToProblem(line, column) {
    setMobilePanel('code');
    const view = codeRef.current?.view;
    if (!view) return;
    const target = view.state.doc.line(Math.min(Math.max(line, 1), view.state.doc.lines));
    const position = Math.min(target.from + Math.max(column - 1, 0), target.to);
    view.dispatch({ selection: { anchor: position }, scrollIntoView: true });
    view.focus();
  }

  /**
   * Resets the add, rename and delete forms.
   * @function closeFileForms
   * @memberof module:components/CodeEditor/Workspace~
   */
  function closeFileForms() {
    setAddingFile(false);
    setNewFileName('');
    setRenamingFile(null);
    setRenameDraft('');
    setPendingDelete(null);
    setFileError('');
  }

  /**
   * @param {Event} event
   * @function handleAddSubmit
   * @memberof module:components/CodeEditor/Workspace~
   */
  function handleAddSubmit(event) {
    event.preventDefault();
    const result = addFile(newFileName);
    if (!result?.ok) {
      setFileError(result?.error || 'Could not create file.');
      return;
    }
    closeFileForms();
  }

  /**
   * @param {string} fileName
   * @function startRename
   * @memberof module:components/CodeEditor/Workspace~
   */
  function startRename(fileName) {
    if (fileName.toLowerCase() === entryFile.toLowerCase()) return;
    setAddingFile(false);
    setPendingDelete(null);
    setFileError('');
    setRenamingFile(fileName);
    setRenameDraft(fileName);
  }

  /**
   * @param {Event} event
   * @function handleRenameSubmit
   * @memberof module:components/CodeEditor/Workspace~
   */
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

  /**
   * Deletes the file awaiting confirmation.
   * @function confirmDeleteFile
   * @memberof module:components/CodeEditor/Workspace~
   */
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
    <>
    <div className="workspace-mobile-tabs" role="tablist" aria-label="Program workspace" hidden={!isMobile}>
      {['preview', 'code'].map(panel => <button key={panel} type="button" role="tab"
        id={`${workspaceId}-${panel}-tab`} aria-controls={`${workspaceId}-${panel}`}
        aria-selected={mobilePanel === panel} tabIndex={mobilePanel === panel ? 0 : -1}
        onClick={() => setMobilePanel(panel)} onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 'preview' : event.key === 'End' ? 'code'
            : mobilePanel === 'preview' ? 'code' : 'preview';
          setMobilePanel(next);
          document.getElementById(`${workspaceId}-${next}-tab`)?.focus();
        }}>
        {panel === 'preview' ? 'Preview' : 'Code'}
      </button>)}
    </div>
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
        id={`${workspaceId}-code`}
        hidden={isMobile && mobilePanel !== 'code'}
        role={isMobile ? 'tabpanel' : undefined}
        aria-labelledby={isMobile ? `${workspaceId}-code-tab` : undefined}
        className="workspace-panel project-editor-panel"
        aria-label={isJsMode ? 'JavaScript editor' : type === 'shader' ? 'Shader editor' : 'HTML project editor'}
      >
        <div className="panel-heading">
          <div className="panel-heading-left">
            <label className="panel-title" htmlFor={titleId}>
              {data.editorLabel ?? (isJsMode ? 'JS' : type === 'shader' ? 'GLSL ES 3' : 'HTML')}
            </label>
            {isJsMode && (
              <select
                id={`${workspaceId}-renderer`}
                className="renderer-select"
                aria-label="JavaScript renderer"
                value={jsRenderer}
                disabled={!editorReady}
                onChange={event => changeJsRenderer(event.target.value)}
              >
                <option value="p5">p5.js</option>
                <option value="pjs">Processing.js</option>
                <option value="ctx2d">Canvas 2D</option>
              </select>
            )}
          </div>
          <input
            id={titleId}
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
              {visibleFiles.map((file, tabIndex) => {
                const isActive = file.name === activeFile?.name;
                const isEntry = file.name.toLowerCase() === entryFile.toLowerCase();
                const isLocked = lockedFileNames.has(file.name.toLowerCase());
                const isShaderBuffer = type === 'shader'
                  && file.name.toLowerCase().endsWith('.glsl')
                  && file.name.toLowerCase() !== 'image.glsl';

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
                      title={isShaderBuffer
                        ? `${file.name} (right-click for buffer settings)`
                        : isEntry ? `${file.name} (entry file)` : `${file.name} (double-click to rename)`}
                      onClick={() => {
                        setShaderBufferMenu(null);
                        setActiveFileName(file.name);
                        setPendingDelete(null);
                        setFileError('');
                      }}
                      onContextMenu={event => {
                        if (!isShaderBuffer) return;
                        event.preventDefault();
                        setActiveFileName(file.name);
                        setShaderBufferMenu({
                          fileName: file.name,
                          x: Math.max(8, Math.min(event.clientX, window.innerWidth - 292)),
                          y: Math.max(8, Math.min(event.clientY, window.innerHeight - 242)),
                        });
                      }}
                      onDoubleClick={() => {
                        if (!isEntry && !isLocked && editorReady) startRename(file.name);
                      }}
                    >
                      <span className={`file-tab-dot file-tab-dot-color-${tabIndex % 8}`} aria-hidden="true" />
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
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </button>
              )}
              {type === 'shader' && (
                <div className="file-tab shader-guide-tab">
                  <button
                    ref={shaderGuideButtonRef}
                    type="button"
                    className="file-tab-select"
                    aria-haspopup="dialog"
                    aria-expanded={shaderGuideOpen}
                    onClick={() => setShaderGuideOpen(true)}
                  >
                    Guide
                  </button>
                </div>
              )}
              {type === 'shader' && (
                <div className="file-tab shader-preview-tab">
                  <button
                    ref={shaderPreviewButtonRef}
                    type="button"
                    className="file-tab-select"
                    aria-haspopup="dialog"
                    aria-expanded={shaderPreviewOpen}
                    onClick={() => {
                      setShaderPreviewError('');
                      setShaderScreenshot(null);
                      setShaderPreviewOpen(true);
                    }}
                  >
                    Shader preview
                  </button>
                </div>
              )}
            </div>

            {shaderBufferMenu && (
              <section
                ref={shaderBufferMenuRef}
                className="shader-buffer-menu"
                role="dialog"
                aria-label={`${shaderBufferMenu.fileName} buffer settings`}
                style={{ left: shaderBufferMenu.x, top: shaderBufferMenu.y }}
              >
                <header>
                  <strong>{shaderBufferMenu.fileName}</strong>
                  <button
                    type="button"
                    aria-label="Close buffer settings"
                    onClick={() => setShaderBufferMenu(null)}
                  >
                    ×
                  </button>
                </header>
                <label>
                  Filter
                  <select
                    value={shaderBufferOptions[shaderBufferMenu.fileName]?.filter ?? 'linear'}
                    onChange={event => updateShaderBufferOption(shaderBufferMenu.fileName, 'filter', event.target.value)}
                  >
                    <option value="nearest">Nearest</option>
                    <option value="linear">Linear</option>
                  </select>
                </label>
                <label className="shader-buffer-mipmap">
                  <input
                    type="checkbox"
                    checked={shaderBufferOptions[shaderBufferMenu.fileName]?.mipmap ?? false}
                    onChange={event => updateShaderBufferOption(shaderBufferMenu.fileName, 'mipmap', event.target.checked)}
                  />
                  Generate mipmaps
                </label>
                <label>
                  Wrap
                  <select
                    value={shaderBufferOptions[shaderBufferMenu.fileName]?.wrap ?? 'clamp'}
                    onChange={event => updateShaderBufferOption(shaderBufferMenu.fileName, 'wrap', event.target.value)}
                  >
                    <option value="clamp">Clamp to edge</option>
                    <option value="repeat">Repeat</option>
                    <option value="mirror">Mirrored repeat</option>
                  </select>
                </label>
              </section>
            )}

            {shaderGuideOpen && (
              <div
                className="shader-guide-backdrop"
                role="presentation"
                onMouseDown={event => {
                  if (event.target === event.currentTarget) setShaderGuideOpen(false);
                }}
              >
                <section
                  className="shader-guide-dialog"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="shader-guide-title"
                >
                  <header className="shader-guide-heading">
                    <div>
                      <h2 id="shader-guide-title">Shader workspace guide</h2>
                      <p>GLSL ES 3.00 - multipass rendering - named texture channels</p>
                    </div>
                    <button
                      ref={shaderGuideCloseRef}
                      type="button"
                      className="shader-guide-close"
                      aria-label="Close shader guide"
                      onClick={() => setShaderGuideOpen(false)}
                    >
                      ×
                    </button>
                  </header>
                  <div className="shader-guide-content">
                    <h3>Shader passes</h3>
                    <p>
                      <code>image.glsl</code> draws the final picture. Add a <code>.glsl</code> tab to
                      create a buffer pass, which is a shader run before Image. (In the order that the tabs are arranged.) Each shader
                      writes its result to <code>fragColor</code>.
                    </p>
                    <p>
                      A pass named <code>blur.glsl</code> can be sampled from another pass with:
                    </p>
                    <pre><code>{'uniform sampler2D channel_blur;\nvec4 blurred = texture(channel_blur, uv);'}</code></pre>
                    <p>
                      Pass channel names use the filename without <code>.glsl</code>, lowercased,
                      with path separators and punctuation converted to underscores. Buffer passes read the previous
                      frame's buffers; Image reads the latest framebuffers because it is strictly run last.
                    </p>
                    <p>
                      Right click a buffer tab to change its filter, mipmap generation, and wrap mode.
                    </p>
                    <h3>Provided image textures</h3>
                    <p>Declare a texture uniform to use an image. Only referenced images are loaded.</p>
                    <pre><code>{'uniform sampler2D asset_blue_noise_rgba;\nvec4 noise = texture(asset_blue_noise_rgba, uv);'}</code></pre>
                    <ul className="shader-guide-assets">
                      {(data.shaderAssets ?? []).map(asset => (
                        <li key={asset.channel}>
                          <code>{asset.channel}</code>
                          <span>{asset.name} ({asset.filename})</span>
                        </li>
                      ))}
                    </ul>
                    <p>
                      These are ordinary 2D textures (including <code>cubemap.png</code>); sample
                      them with <code>sampler2D</code>.
                    </p>

                    <h3>Built-in values</h3>
                    <ul>
                      <li><code>uv</code>: normalized pixel coordinates from 0 to 1.</li>
                      <li><code>uResolution</code>: render size in pixels.</li>
                      <li><code>uTime</code>, <code>uDeltaTime</code>, <code>uFrame</code>: animation clock.</li>
                      <li><code>uMouse</code>: pointer position and last click position in pixels.</li>
                    </ul>
                    <p>Fix shader compile messages in the preview status area.</p>
                  </div>
                </section>
              </div>
            )}

            {shaderPreviewOpen && (
              <div
                className="shader-guide-backdrop"
                role="presentation"
                onMouseDown={event => {
                  if (event.target === event.currentTarget && !shaderPreviewLoading) {
                    setShaderPreviewOpen(false);
                  }
                }}
              >
                <section
                  className="shader-guide-dialog shader-preview-dialog"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="shader-preview-title"
                >
                  <header className="shader-guide-heading">
                    <div>
                      <h2 id="shader-preview-title">Shader preview</h2>
                      <p>Render a PNG at a chosen size and animation state.</p>
                    </div>
                    <button
                      ref={shaderPreviewCloseRef}
                      type="button"
                      className="shader-guide-close"
                      aria-label="Close shader preview"
                      disabled={shaderPreviewLoading}
                      onClick={() => setShaderPreviewOpen(false)}
                    >
                      ×
                    </button>
                  </header>
                  <form className="shader-preview-form" onSubmit={captureShaderScreenshot}>
                    <div className="shader-preview-fields">
                      <label>
                        Width
                        <input
                          type="number"
                          min="1"
                          max="4096"
                          step="1"
                          required
                          value={shaderPreviewWidth}
                          onChange={event => setShaderPreviewWidth(event.target.value)}
                        />
                      </label>
                      <label>
                        Height
                        <input
                          type="number"
                          min="1"
                          max="4096"
                          step="1"
                          required
                          value={shaderPreviewHeight}
                          onChange={event => setShaderPreviewHeight(event.target.value)}
                        />
                      </label>
                      <label>
                        Frames <span>(optional, 1–600)</span>
                        <input
                          type="number"
                          min="1"
                          max="600"
                          step="1"
                          value={shaderPreviewFrames}
                          onChange={event => setShaderPreviewFrames(event.target.value)}
                          placeholder="1"
                        />
                      </label>
                      <label>
                        Time in seconds <span>(optional)</span>
                        <input
                          type="number"
                          min="0"
                          max="3600"
                          step="any"
                          value={shaderPreviewTime}
                          onChange={event => setShaderPreviewTime(event.target.value)}
                          placeholder="0"
                        />
                      </label>
                    </div>
                    <p className="shader-preview-help">
                      Editing frames will step through actual shader loops, use this only for pingponged or iterative shaders. 
                      Time sets the uTime uniform; if both are set, frames advance evenly from 0 to that time.
                      Leaving both blank captures the initial frame.
                    </p>
                    {shaderPreviewError && (
                      <p className="file-tab-error" role="alert">{shaderPreviewError}</p>
                    )}
                    <div className="shader-preview-actions">
                      <button className="button-primary" type="submit" disabled={shaderPreviewLoading}>
                        {shaderPreviewLoading ? 'Rendering…' : 'Render screenshot'}
                      </button>
                    </div>
                    {shaderScreenshot && (
                      <div className="shader-preview-result">
                        <img
                          src={shaderScreenshot.dataUrl}
                          alt={`Shader screenshot at ${shaderScreenshot.width} by ${shaderScreenshot.height} pixels`}
                        />
                        <a
                          className="button-secondary"
                          href={shaderScreenshot.dataUrl}
                          download={`shader-preview-${shaderScreenshot.width}x${shaderScreenshot.height}.png`}
                        >
                          Download PNG ({shaderScreenshot.width} × {shaderScreenshot.height})
                        </a>
                      </div>
                    )}
                  </form>
                </section>
              </div>
            )}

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
          ref={codeRef}
          key={editorKey}
          value={editorValue}
          height={`${canvasHeight}px`}
          extensions={editorExtensions}
          basicSetup={editorBasicSetup}
          theme={editorTheme}
          editable={editorReady}
          onCreateEditor={view => {
            const { open, query } = finderRef.current;
            if (query) view.dispatch({ effects: setSearchQuery.of(query) });
            if (open) openSearchPanel(view);
          }}
          onUpdate={update => {
            finderRef.current = {
              open: searchPanelOpen(update.state),
              query: getSearchQuery(update.state),
            };
          }}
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

      <section className="workspace-panel preview-panel" aria-label="Preview"
        id={`${workspaceId}-preview`} hidden={isMobile && mobilePanel !== 'preview'}
        role={isMobile ? 'tabpanel' : undefined}
        aria-labelledby={isMobile ? `${workspaceId}-preview-tab` : undefined}>
        <div className="panel-heading">
          <div className="panel-title">{type === 'shader' ? 'Shader preview' : 'Preview'}</div>
          {type === 'shader' && (
            <div className="shader-playback-controls">
              <button
                type="button"
                className="shader-control-button"
                aria-label={shaderPaused ? 'Play shader' : 'Pause shader'}
                title={shaderPaused ? 'Play shader' : 'Pause shader'}
                onClick={() => setShaderPaused(paused => !paused)}
                disabled={!editorReady}
              >
                {shaderPaused ? 'Play' : 'Pause'}
              </button>
              <button
                type="button"
                className="shader-control-button"
                aria-label="Reset shader without recompiling"
                title="Reset animation and buffers without recompiling"
                onClick={() => {
                  try {
                    previewRef.current?.resetShader();
                  } catch (error) {
                    setSaveProjectError(error instanceof Error ? error.message : String(error));
                  }
                }}
                disabled={!editorReady}
              >
                Reset
              </button>
            </div>
          )}
          {type === 'html' && (
            <FullscreenButton
              onClick={() => {
                try {
                  previewRef.current?.openInNewPage();
                } catch (error) {
                  setSaveProjectError(error instanceof Error ? error.message : 'Could not open the preview in a new page.');
                }
              }}
              disabled={!editorReady}
            />
          )}
        </div>
        <div className="preview-frame preview-frame-canvas" ref={previewContainerRef}
          style={isMobile ? { height: canvasHeight * previewScale } : undefined}>
          <div className="workspace-preview-scaler" style={isMobile ? {
            width: canvasWidth * previewScale, height: canvasHeight * previewScale,
          } : undefined}>
          <div style={isMobile ? {
            width: canvasWidth, height: canvasHeight,
            transform: `scale(${previewScale})`, transformOrigin: 'top left',
          } : undefined}>
          <SandboxPreview
            key={previewVersion}
            ref={previewRef}
            projectId={projectId}
            viewerId={viewerId}
            {...liveCode}
            captureEnabled
            onConsole={hasConsole ? handleConsole : undefined}
            programCode={isJsMode ? editedSource : undefined}
            viewportWidth={canvasWidth}
            viewportHeight={canvasHeight}
            shaderBufferOptions={type === 'shader' ? shaderBufferOptions : undefined}
            shaderPaused={type === 'shader' ? shaderPaused : false}
          />
          </div>
          </div>
        </div>
        {consoleOpen && (
          <section
            className={`preview-console`}
            id="preview-console"
            aria-label="Program console"
            style={{ height: `${consoleHeight}px` }}
          >
            <div
              className="preview-console-handle"
              role="separator"
              aria-orientation="horizontal"
              aria-label="Drag to resize console"
              onPointerDown={startConsoleResize}
            >
              <span />
            </div>
            <div className="preview-console-toolbar">
              <select
                className="preview-console-filter"
                aria-label="Filter console messages"
                value={consoleFilter}
                onChange={event => setConsoleFilter(event.target.value)}
              >
                <option value="all">All</option>
                <option value="log">Log</option>
                <option value="info">Info</option>
                <option value="warn">Warn</option>
                <option value="error">Error</option>
              </select>
              <div>
                <button
                  type="button"
                  className="discrete-btn clear-console-btn"
                  aria-label="Clear console"
                  onClick={() => setConsoleEntries([])}
                >
                  ⟳
                </button>
                <button
                  type="button"
                  className="discrete-btn close-console-btn"
                  aria-label="Close console"
                  onClick={() => setConsoleOpen(false)}
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="preview-console-output">
              {consoleEntries.filter(entry => consoleFilter === 'all' || entry.level === consoleFilter).map((entry, index) => (
                <div className={`preview-console-entry preview-console-${entry.level}`} key={index}>
                  <span className="preview-console-message">{entry.message}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </section>
    </section>
    {hasConsole && <ConsolePanel ref={consoleRef} lintSource={lintSource} onJump={jumpToProblem} onCommand={code => previewRef.current?.runCommand(code)} />}
    </>
  );
}
