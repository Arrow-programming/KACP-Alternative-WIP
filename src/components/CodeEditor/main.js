import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '../../lib/AuthContext';
import { supabase } from '../../lib/supabase';
import { hostDataUrl } from '../../lib/storage';
import buildJs, { STARTER_HTML, STARTER_P5, STARTER_PJS } from '../../lib/JSCodeBuilder';

// Components
import Heading from './Heading';
import ActionBar from './ActionBar';
import Workspace from './Workspace';

// Save
import saveProgram from './save-program';

function toSingleHtml(code) {
  if (code?.format === 'single') return code?.source ?? STARTER_HTML;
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

function getInitialMode(project) {
  const mode = project?.code?.mode;
  if (mode === 'pjs' || mode === 'p5' || mode === 'html') return mode;
  return 'html';
}

function getInitialDrafts(project) {
  const mode = getInitialMode(project);
  const raw = typeof project?.code?.rawSource === 'string' ? project.code.rawSource : null;
  return {
    html: mode === 'html' ? toSingleHtml(project?.code) : STARTER_HTML,
    pjs: mode === 'pjs' ? (raw ?? STARTER_PJS) : STARTER_PJS,
    p5: mode === 'p5' ? (raw ?? STARTER_P5) : STARTER_P5,
  };
}

export default function CodeEditor({ project, setProject, currentUserId, openHelpRequests, openSettings }) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [savingProject, setSavingProject] = useState(false);
  const [editorMode, setEditorMode] = useState(() => getInitialMode(project));
  const [drafts, setDrafts] = useState(() => getInitialDrafts(project));
  const editedSource = drafts[editorMode] ?? '';
  const editorReady = Boolean(project);
  const [editorTitle, setEditorTitle] = useState(project?.title ?? 'New Project');
  const previewRef = useRef(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [saveProjectError, setSaveProjectError] = useState('');
  const [saveProjectStatus, setSaveProjectStatus] = useState('');

  useEffect(() => {
    setEditorTitle(project?.title || 'New Project');
  }, [project?.title]);

  const builtPreviewSource = useMemo(() => {
    if (editorMode === 'pjs') {
      return buildJs(400, 400, editorTitle, editedSource, 'pjs');
    }
    if (editorMode === 'p5') {
      return buildJs(400, 400, editorTitle, editedSource, 'p5');
    }
    return editedSource;
  }, [editorMode, editorTitle, editedSource]);

  const [debouncedPreviewSource, setDebouncedPreviewSource] = useState(builtPreviewSource);
  const lastModeRef = useRef(editorMode);

  useEffect(() => {
    // Update immediately when switching modes so the new canvas appears without delay
    if (lastModeRef.current !== editorMode || editorMode === 'html') {
      lastModeRef.current = editorMode;
      setDebouncedPreviewSource(builtPreviewSource);
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setDebouncedPreviewSource(builtPreviewSource);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [builtPreviewSource, editorMode]);

  const liveCode = useMemo(() => {
    if (editorMode === 'html') {
      return { format: 'single', mode: 'html', source: builtPreviewSource };
    }
    return {
      format: 'single',
      mode: editorMode,
      rawSource: editedSource,
      source: builtPreviewSource,
    };
  }, [editorMode, editedSource, builtPreviewSource]);

  const previewCode = useMemo(
    () => ({ format: 'single', source: debouncedPreviewSource }),
    [debouncedPreviewSource],
  );

  function setEditedSource(value) {
    setDrafts(current => ({ ...current, [editorMode]: value }));
  }

  function handleModeChange(nextMode) {
    if (nextMode === editorMode) return;
    setEditorMode(nextMode);
    setSaveProjectError('');
    setSaveProjectStatus('');
    setPreviewVersion(version => version + 1);
  }

  function restartProgram() {
    setDebouncedPreviewSource(builtPreviewSource);
    setPreviewVersion(version => version + 1);
  }

  function save(spinoff = false) {
    return saveProgram({
      session, project, supabase,
      previewRef, editorTitle, liveCode, shouldSaveAsSpinOff: spinoff,
      setSavingProject, setSaveProjectError, setSaveProjectStatus, setProject, editorReady, hostDataUrl, navigate, setEditorTitle,
    });
  }

  function getActionBarData() {
    return {
      currentUserId, project, openSettings, openHelpRequests, savingProject, save, editorReady, restartProgram,
    };
  }

  function getWorkspaceData() {
    return {
      editorTitle,
      setEditorTitle,
      editorMode,
      onModeChange: handleModeChange,
      editorReady,
      editedSource,
      setEditedSource,
      setSaveProjectError,
      setSaveProjectStatus,
      previewVersion,
      previewRef,
      liveCode: previewCode,
    };
  }

  return (
    <div>
      <Heading project={project} />
      <Workspace data={getWorkspaceData()} />
      <ActionBar data={getActionBarData()} />
      {saveProjectError && <p className="editor-save-error" role="alert">{saveProjectError}</p>}
      {saveProjectStatus && <p className="project-save-status" role="status">{saveProjectStatus}</p>}
    </div>
  );
}