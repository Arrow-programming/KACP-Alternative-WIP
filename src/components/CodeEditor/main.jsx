/**
 * The editor: file state, preview source and saving.
 * @module components/CodeEditor/main
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import buildJs, { getJsRenderer, setJsRenderer } from '../../lib/JSCodeBuilder';
import useUnsavedWarning from "../../lib/useUnsavedWarning";
import useLivePreview from '../../lib/useLivePreview';
import {
  bundleProjectFiles,
  getStarterContent,
  isHtmlFile,
  normalizeFileName,
  parseHtmlProjectFiles,
  sortFilesForTabs,
} from '../../lib/projectFiles';
import {
  getShaderPassStarter,
  getShaderProjectFiles,
  getShaderRuntimeUrl,
  DEFAULT_SHADER_BUFFER_OPTIONS,
  SHADER_ASSETS,
} from '../../lib/shaderProject';

import { useAuth } from '../../lib/AuthContext';
import { supabase } from '../../lib/supabase';
import { uploadDataUrl } from '../../lib/storage';
import { getEditorSettings } from '../../lib/editorSettings';
import { getCanvasDimension } from '../../lib/canvasDimensions';
import { getDocumentationSection } from '../../lib/documentationSections';

// Components
import Heading from './Heading';
import ActionBar from './ActionBar';
import Workspace from './Workspace';
import DraftSettings from './DraftSettings';

// Save
import saveProgram from './save-program';

function buildPreviewCode(input) {
  return {
    format: 'single',
    source: input.projectType === 'js'
      ? buildJs(input.canvasWidth, input.canvasHeight, input.editorTitle, input.editedSource, input.livePlan)
      : bundleProjectFiles(
        input.isShaderMode ? input.liveShaderProjectFiles : input.files,
        input.safePreviewEntry,
      ),
  };
}

/**
 * Converts older html/css/js code into one HTML page.
 * @param {Object} code
 * @returns {string}
 * @function toSingleHtml
 * @memberof module:components/CodeEditor/main~
 */
function toSingleHtml(code) {
  if (code?.format === 'single') return code?.source;
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <style>
      ${code?.css ?? ""}
    </style>
  </head>
  <body>
    ${code?.html ?? ""}
    <script>
    ${code?.js ?? ""}
    </script>
  </body>
</html>`;
}

/**
 * Recovers the sketch from any saved format, including wrapped PJS pages. Falls back to the sample.
 * @param {Object|string} code
 * @returns {string}
 * @function getJsSource
 * @memberof module:components/CodeEditor/main~
 */
function getJsSource(code) {
  if (typeof code === "string") return code;
  if (code?.format === "pjs" && typeof code.source === "string") return code.source;
  if (code?.format === "single" && typeof code.source === "string") {
    const scriptMatch = [...code.source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].at(-1);
    if (!scriptMatch) return code.source;

    const wrappedCode = scriptMatch[1].trim();
    const pjsMatch = wrappedCode.match(/^const\s+Program\s*=\s*\(\)\s*=>\s*\{([\s\S]*)\};\s*try\s*\{\s*runPJS\(Program(?:\)|,)/);
    if (pjsMatch) return pjsMatch[1].trim();
    return wrappedCode;
  }
  return sampleP5;
}

/**
 * @param {Object} code
 * @returns {boolean}
 * @function isPjsCode
 * @memberof module:components/CodeEditor/main~
 */
function isPjsCode(code) {
  if (code?.format === 'multifile') return false;
  return code?.format === 'pjs'
    || (code?.format === 'single' && typeof code.source === 'string'
      && (/processing\.js/.test(code.source) || /runPJS\(Program\)/.test(code.source)));
}

const sampleP5 = `// you can load fonts using "///font:font name" (case sensitive).
// ANY font from Google Fonts is supported.
///font:Jura

// setup runs once on program start
function setup() {
  createCanvas(400, 400);
  textAlign(LEFT, TOP);
  textFont("Jura", 20)
}

// draw runs once per frame
function draw() {
  background(0, 0, 0);
  fill(255, 0, 0);
  ellipse(200, 200, 100, 100);
  fill(255);
  text("Never dig straight down.\\n    -- Sun Tzu, probably", 10, 10);
}`;

/**
 * @param {Object} props Project, current user, dialog openers and documentation entry.
 * @function CodeEditor
 * @memberof module:components/CodeEditor/main~
 */
export default function CodeEditor({ project, setProject, currentUserId, openHelpRequests, openSettings, openCollab, documentation, onDocumentationSectionChange, headingActions, authorSubscription, contestRules }) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const isShaderMode = project?.type === 'shader' || project?.code?.kind === 'shader';
  const projectType = isShaderMode ? 'shader' : project?.type ?? (isPjsCode(project?.code) ? 'js' : 'html');
  const editorReady = Boolean(project);
  const canvasWidth = getCanvasDimension(project?.canvas_width ?? project?.code?.canvasWidth);
  const canvasHeight = getCanvasDimension(project?.canvas_height ?? project?.code?.canvasHeight);

  const editorSettings = useMemo(() => getEditorSettings(currentUserId), [currentUserId]);
  // Tab width affects the code itself, so it only applies to the user's own programs.
  const isOwnProgram = Boolean(currentUserId) && currentUserId === project?.author_id;
  const tabWidth = isOwnProgram ? editorSettings.tabWidth : undefined;

  const initialHtmlState = useMemo(() => parseHtmlProjectFiles(project?.code), [project?.code]);
  const [files, setFiles] = useState(initialHtmlState.files);
  const [entryFile, setEntryFile] = useState(initialHtmlState.entry);
  const [activeFileName, setActiveFileName] = useState(() => (
    isShaderMode && initialHtmlState.files.some(file => file.name === 'image.glsl')
      ? 'image.glsl'
      : initialHtmlState.entry
  ));
  const [previewEntry, setPreviewEntry] = useState(initialHtmlState.entry);

  const [editedSource, setEditedSource] = useState(() =>
    projectType === 'js' ? getJsSource(project?.code) : ''
  );

  const [savingProject, setSavingProject] = useState(false);
  const saveInProgress = useRef(false);
  const saveShortcutRef = useRef(() => {});
  const [draftDialog, setDraftDialog] = useState(null);
  const closeDraftDialog = useCallback(() => setDraftDialog(null), []);
  const [editorTitle, setEditorTitle] = useState(project?.title ?? 'New Project');
  const previewRef = useRef(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [saveProjectError, setSaveProjectError] = useState('');
  const [saveProjectStatus, setSaveProjectStatus] = useState('');
  const [shaderBufferOptions, setShaderBufferOptions] = useState(
    () => project?.code?.shaderBufferOptions ?? {},
  );
  const [shaderPaused, setShaderPaused] = useState(false);

  const jsRenderer = projectType === 'js' ? getJsRenderer(editedSource) : 'p5';
  const documentationSection = getDocumentationSection(project, {
    renderer: projectType === 'js' ? jsRenderer : undefined,
    activeFileName,
  });
  useEffect(() => {
    onDocumentationSectionChange?.(documentationSection);
  }, [documentationSection, onDocumentationSectionChange]);
  const shaderFiles = useMemo(
    () => isShaderMode
      ? files.filter(file => file.name.toLowerCase().endsWith('.glsl')).map(file => file.name)
      : [],
    [files, isShaderMode],
  );
  const hiddenFileNames = isShaderMode
    ? files.filter(file => !file.name.toLowerCase().endsWith('.glsl')).map(file => file.name)
    : [];
  const shaderRuntimeUrl = useMemo(
    () => getShaderRuntimeUrl(window.location.origin, import.meta.env.BASE_URL),
    [],
  );
  const liveShaderProjectFiles = useMemo(
    () => isShaderMode ? getShaderProjectFiles(files, shaderFiles, shaderRuntimeUrl) : files,
    [files, isShaderMode, shaderFiles, shaderRuntimeUrl],
  );
  const savedShaderProjectFiles = useMemo(
    () => isShaderMode
      ? getShaderProjectFiles(files, shaderFiles, shaderRuntimeUrl, shaderBufferOptions)
      : files,
    [files, isShaderMode, shaderBufferOptions, shaderFiles, shaderRuntimeUrl],
  );

  const safePreviewEntry = useMemo(() => {
    if (projectType !== 'html') return entryFile;
    if (files.some(file => file.name.toLowerCase() === previewEntry.toLowerCase() && isHtmlFile(file.name))) {
      return files.find(file => file.name.toLowerCase() === previewEntry.toLowerCase()).name;
    }
    return entryFile;
  }, [entryFile, files, previewEntry, projectType]);

  const projectKey = project?.id ?? (project?.newly_made ? '__new__' : '');
  const previewInput = useMemo(() => ({
    canvasHeight, canvasWidth, editedSource, editorTitle, files,
    isShaderMode, liveShaderProjectFiles, projectType, safePreviewEntry, projectKey,
  }), [canvasHeight, canvasWidth, editedSource, editorTitle, files, isShaderMode, liveShaderProjectFiles, projectType, safePreviewEntry, projectKey]);
  const [settledPreview, flushPreview] = useLivePreview(previewInput, previewRef);
  const liveCode = useMemo(() => buildPreviewCode(settledPreview), [settledPreview]);

  // null means "take a fresh snapshot of the saved code on the next render"
  const snapshot = JSON.stringify([editedSource, files, shaderBufferOptions,
    project?.newly_made ? [editorTitle, project.canvas_width, project.canvas_height,
      project.tags, project.is_published, project.pendingContributors] : null]);
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);
  if (savedSnapshot === null) setSavedSnapshot(snapshot);
  useUnsavedWarning(savedSnapshot !== null && snapshot !== savedSnapshot);

  // Keep local editor state in step with the `project` prop. This runs during render
  // (React's "adjusting state when a prop changes" pattern) instead of in an effect, so
  // the editor never paints one frame of stale files.
  const [syncedTitle, setSyncedTitle] = useState(project?.title);
  if (syncedTitle !== project?.title) {
    setSyncedTitle(project?.title);
    setEditorTitle(project?.title || 'New Project');
  }

  const [syncedProject, setSyncedProject] = useState({
    key: projectKey,
    code: project?.code,
    type: projectType,
  });
  if (
    syncedProject.key !== projectKey
    || syncedProject.code !== project?.code
    || syncedProject.type !== projectType
  ) {
    const switchedProject = syncedProject.key !== projectKey;
    setSyncedProject({ key: projectKey, code: project?.code, type: projectType });
    setShaderBufferOptions(project?.code?.shaderBufferOptions ?? {});
    setShaderPaused(false);
    setSavedSnapshot(null);

    if (projectType === 'js') {
      setEditedSource(getJsSource(project?.code));
    } else {
      const parsed = parseHtmlProjectFiles(project?.code);
      const defaultActiveFile = isShaderMode
        ? parsed.files.find(file => file.name === 'image.glsl')?.name ?? parsed.entry
        : parsed.entry;
      const keepName = (current, predicate = () => true, fallback = defaultActiveFile) => {
        const match = parsed.files.find(file =>
          file.name.toLowerCase() === current.toLowerCase() && predicate(file));
        return !switchedProject && match ? match.name : fallback;
      };
      setFiles(parsed.files);
      setEntryFile(parsed.entry);
      setActiveFileName(current => keepName(current));
      setPreviewEntry(current => keepName(current, file => isHtmlFile(file.name), parsed.entry));
    }
  }

  // Allow clicking local <a href="about.html"> links inside the HTML preview iframe
  useEffect(() => {
    if (projectType !== 'html') return undefined;

    /**
     * Follows links between HTML files clicked in the preview.
     * @param {MessageEvent} event
     * @function handlePreviewMessage
     * @memberof module:components/CodeEditor/main~
     */
    function handlePreviewMessage(event) {
      if (!previewRef.current?.isMessageFromPreview(event.source)) return;
      if (!event.data || event.data.type !== 'kacl:navigate-file') return;
      const targetName = event.data.file;
      if (typeof targetName !== 'string') return;
      const match = files.find(file => file.name.toLowerCase() === targetName.toLowerCase() && isHtmlFile(file.name));
      if (match) {
        setPreviewEntry(match.name);
        setPreviewVersion(version => version + 1);
      }
    }

    window.addEventListener('message', handlePreviewMessage);
    return () => window.removeEventListener('message', handlePreviewMessage);
  }, [files, projectType]);

  /**
   * Clears the save error and status messages.
   * @function clearSaveNotices
   * @memberof module:components/CodeEditor/main~
   */
  function clearSaveNotices() {
    setSaveProjectError('');
    setSaveProjectStatus('');
  }

  /**
   * @param {string} fileName
   * @param {string} content
   * @function updateFileContent
   * @memberof module:components/CodeEditor/main~
   */
  function updateFileContent(fileName, content) {
    setFiles(current => current.map(file => (file.name === fileName ? { ...file, content } : file)));
    clearSaveNotices();
  }

  /**
   * Adds a file. Shader projects accept only .glsl.
   * @param {string} rawName
   * @returns {Object} `ok` with `name` or `error`.
   * @function addFile
   * @memberof module:components/CodeEditor/main~
   */
  function addFile(rawName) {
    if (isShaderMode && !/\.glsl$/i.test(rawName.trim())) {
      return { ok: false, error: 'Shader passes must use the .glsl file extension.' };
    }

    const normalized = normalizeFileName(rawName);
    if (!normalized.ok) return normalized;

    const exists = files.some(file => file.name.toLowerCase() === normalized.name.toLowerCase());
    if (exists) {
      return { ok: false, error: `A file named "${normalized.name}" already exists.` };
    }

    const newFile = {
      name: normalized.name,
      content: isShaderMode
        ? getShaderPassStarter(normalized.name)
        : getStarterContent(normalized.name),
    };
    setFiles(current => sortFilesForTabs([...current, newFile], entryFile));
    setActiveFileName(newFile.name);
    clearSaveNotices();
    return { ok: true, name: newFile.name };
  }

  /**
   * Renames a file. The entry file cannot be renamed.
   * @param {string} oldName
   * @param {string} rawNewName
   * @returns {Object} `ok` with `name` or `error`.
   * @function renameFile
   * @memberof module:components/CodeEditor/main~
   */
  function renameFile(oldName, rawNewName) {

    //Check this before any possible ok returns.  Note to Bearkirb: If statement forest could be trimmed later.
    if (isShaderMode && !/\.glsl$/i.test(rawNewName.trim())) {
      return { ok: false, error: 'Shader passes must use the .glsl file extension.' };
    }

    if (oldName.toLowerCase() === entryFile.toLowerCase()) {
      return { ok: false, error: `The entry file "${entryFile}" cannot be renamed.` };
    }

    const normalized = normalizeFileName(rawNewName);
    if (!normalized.ok) return normalized;

    if (normalized.name.toLowerCase() === oldName.toLowerCase() && normalized.name === oldName) {
      return { ok: true, name: oldName };
    }

    const conflict = files.some(
      file => file.name !== oldName && file.name.toLowerCase() === normalized.name.toLowerCase(),
    );
    if (conflict) {
      return { ok: false, error: `A file named "${normalized.name}" already exists.` };
    }

    

    setFiles(current =>
      sortFilesForTabs(
        current.map(file => (file.name === oldName ? { ...file, name: normalized.name } : file)),
        entryFile,
      ),
    );
    if (activeFileName === oldName) setActiveFileName(normalized.name);
    if (previewEntry === oldName) {
      setPreviewEntry(isHtmlFile(normalized.name) ? normalized.name : entryFile);
    }
    clearSaveNotices();
    return { ok: true, name: normalized.name };
  }

  /**
   * Deletes a file. The entry file cannot be deleted.
   * @param {string} fileName
   * @returns {Object} `ok`, and `error` on failure.
   * @function deleteFile
   * @memberof module:components/CodeEditor/main~
   */
  function deleteFile(fileName) {
    if (fileName.toLowerCase() === entryFile.toLowerCase()) {
      return { ok: false, error: `The entry file "${entryFile}" cannot be deleted.` };
    }

    const index = files.findIndex(file => file.name === fileName);
    if (index === -1) return { ok: true };
    const next = files.filter(file => file.name !== fileName);

    setFiles(next);
    if (activeFileName === fileName) {
      const fallback = next[Math.max(0, index - 1)] ?? next[0];
      setActiveFileName(fallback ? fallback.name : entryFile);
    }
    if (previewEntry === fileName) {
      setPreviewEntry(entryFile);
    }
    clearSaveNotices();
    return { ok: true };
  }

  /**
   * @param {'p5'|'pjs'} nextRenderer
   * @function changeJsRenderer
   * @memberof module:components/CodeEditor/main~
   */
  function changeJsRenderer(nextRenderer) {
    if (projectType !== 'js') return;
    setEditedSource(current => setJsRenderer(current, nextRenderer));
    setPreviewVersion(version => version + 1);
    clearSaveNotices();
  }

  /**
   * Reloads the preview.
   * @function restartProgram
   * @memberof module:components/CodeEditor/main~
   */
  function restartProgram() {
    flushPreview(previewInput);
    setPreviewVersion(version => version + 1);
  }

  /**
   * @param {boolean} [spinoff] Save as a copy.
   * @returns {Promise<void>}
   * @function save
   * @memberof module:components/CodeEditor/main~
   */
  async function save(spinoff = false) {
    if (saveInProgress.current || savingProject) return;
    saveInProgress.current = true;
    try {
      await saveProgram({
        session, project, supabase,

        previewRef, editorTitle,
        liveCode: buildPreviewCode(previewInput),
        editedSource, shouldSaveAsSpinOff: spinoff,

        // Without these, saving an HTML project flattened every file into one bundled page.
        editedFiles: projectType !== 'js' ? (isShaderMode ? savedShaderProjectFiles : files) : undefined,
        shaderBufferOptions: isShaderMode ? shaderBufferOptions : undefined,
        entryFile,

        setSavingProject, setSaveProjectError, setSaveProjectStatus, setProject, editorReady, uploadThumbnail: uploadDataUrl, setEditorTitle,
        navigate: path => navigate(path, { state: { saved: true } }),
      });
    } finally {
      saveInProgress.current = false;
    }
  }

  useLayoutEffect(() => {
    saveShortcutRef.current = () => {
      if (editorReady && currentUserId && currentUserId === project?.author_id) void save();
    };
  });

  const saveFromShortcut = useCallback(() => saveShortcutRef.current(), []);

  useEffect(() => {
    const onKeyDown = event => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey
        || !(event.code === 'KeyS' || event.key?.toLowerCase() === 's' || event.key === '\u0013')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) saveFromShortcut();
    };
    const onPreviewSave = event => {
      if (event.data?.type !== 'clover:save-program' || !previewRef.current?.isMessageFromPreview(event.source)) return;
      saveFromShortcut();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('message', onPreviewSave);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('message', onPreviewSave);
    };
  }, [saveFromShortcut]);

  return (
    <div>
      <Heading project={{ ...project, title: editorTitle }} documentation={documentation} actions={headingActions} subscription={authorSubscription} contestRules={contestRules} />
      <Workspace
        type={projectType}
        data={{
          editorTitle,
          setEditorTitle,
          editorReady,
          saveFromShortcut,
          editedSource,
          setEditedSource,
          setSaveProjectError,
          setSaveProjectStatus,
          previewVersion,
          previewRef,
          projectId: project?.id,
          viewerId: currentUserId,
          liveCode,
          // HTML multi-file state
          files,
          entryFile,
          activeFileName,
          hiddenFileNames,
          lockedFileNames: isShaderMode ? ['image.glsl'] : [],
          allowFileAdd: true,
          fileAddTitle: isShaderMode ? 'Add a GLSL buffer pass' : undefined,
          fileNamePlaceholder: isShaderMode ? 'buffer-name.glsl' : undefined,
          editorLabel: isShaderMode ? 'GLSL ES 3' : undefined,
          shaderAssets: isShaderMode ? SHADER_ASSETS : [],
          shaderBufferOptions,
          setShaderBufferOptions,
          shaderPaused,
          setShaderPaused,
          defaultShaderBufferOptions: DEFAULT_SHADER_BUFFER_OPTIONS,
          setActiveFileName,
          updateFileContent,
          addFile,
          renameFile,
          deleteFile,
          // JS renderer dropdown state
          jsRenderer,
          changeJsRenderer,
          canvasWidth,
          canvasHeight,
          tabWidth,
          lineWrap: editorSettings.lineWrap,
        }}
      />
      <ActionBar
        data={{
          currentUserId, project,
          openSettings: project?.newly_made ? () => setDraftDialog('settings') : openSettings,
          openCollab: project?.newly_made ? () => setDraftDialog('contributors') : openCollab,
          openHelpRequests, savingProject, save, editorReady, restartProgram, documentation,
          saveProjectError, saveProjectStatus,
        }}
      />
      {project?.newly_made && draftDialog && <DraftSettings
        key={draftDialog}
        project={project}
        title={editorTitle}
        contributorsOnly={draftDialog === 'contributors'}
        onClose={closeDraftDialog}
        onApply={settings => {
          if (settings.title !== undefined) setEditorTitle(settings.title);
          setProject(current => ({ ...current, ...settings }));
        }}
      />}
    </div>
  );
}
