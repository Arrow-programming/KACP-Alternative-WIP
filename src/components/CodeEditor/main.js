
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import buildJs from '../../lib/JSCodeBuilder';


import CommentThread from '../CommentThread';
import MentionTextarea from '../MentionTextarea';
import ProfileAvatar from '../ProfileAvatar';

import { signIn, useAuth } from '../../lib/AuthContext';
import { supabase } from '../../lib/supabase';
import { uploadDataUrl } from '../../lib/storage';

// Components
import Heading from './Heading';
import ActionBar from './ActionBar';
import Workspace from './Workspace';

// Save
import saveProgram from './save-program';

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

function getJsSource(code) {
  if (typeof code === "string") return code;
  if (code?.format === "pjs" && typeof code.source === "string") return code.source;
  if (code?.format === "single" && typeof code.source === "string") {
    const scriptMatch = [...code.source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].at(-1);
    if (!scriptMatch) return code.source;

    const wrappedCode = scriptMatch[1].trim();
    const pjsMatch = wrappedCode.match(/^const\s+Program\s*=\s*\(\)\s*=>\s*\{([\s\S]*)\};\s*try\s*\{\s*runPJS\(Program\);/);
    if (pjsMatch) return pjsMatch[1].trim();
    return wrappedCode;
  }
  return sampleP5;
}

function isPjsCode(code) {
  return code?.format === "pjs"
    || (code?.format === "single" && typeof code.source === "string"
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



export default function CodeEditor({ project, setProject, currentUserId, openHelpRequests, openSettings, openCollab }) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const projectType = project?.type ?? (isPjsCode(project?.code) ? "js" : "html");
  const [savingProject, setSavingProject] = useState(false);
  const initialEditedSource = projectType === "js"
    ? getJsSource(project.code)
    : toSingleHtml(project?.code);
  const [editedSource, setEditedSource] = useState(initialEditedSource);
  const editorReady = Boolean(project);
  const [editorTitle, setEditorTitle] = useState(project?.title ?? "New Project");
  const previewRef = useRef(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [saveProjectError, setSaveProjectError] = useState('');
  const [saveProjectStatus, setSaveProjectStatus] = useState('');
  
  const liveCode = {
    format: 'single',
    source: projectType === "js" ? buildJs(400, 400, editorTitle, editedSource) : editedSource
  };

  useEffect(() => {
    setEditorTitle(project?.title || "New Project");
  }, [project?.title]);

  useEffect(() => {
    setEditedSource(projectType === "js" ? getJsSource(project.code) : toSingleHtml(project?.code));
  }, [project?.id, projectType, project?.code]);

  function restartProgram() {
    // When the restart button is clicked, run this
    setPreviewVersion(version => version + 1);
  }

  function save(spinoff = false) {
    return saveProgram({
      session, project, supabase,

      previewRef, editorTitle, liveCode, editedSource, shouldSaveAsSpinOff: spinoff,

      setSavingProject, setSaveProjectError, setSaveProjectStatus, setProject, editorReady, uploadThumbnail: uploadDataUrl, navigate, setEditorTitle,
    });
  }

  function getActionBarData() {
    return {
      currentUserId, project, openSettings, openHelpRequests, openCollab, savingProject, save, editorReady, restartProgram,
    };
  }

  function getWorkspaceData() {
    return {
      editorTitle, setEditorTitle, editorReady, editedSource, setEditedSource, setSaveProjectError, setSaveProjectStatus, previewVersion, previewRef, liveCode,
    };
  }

  return (
    <div>
      <Heading project={project} />     
      <Workspace type={projectType} data={getWorkspaceData()} />
      <ActionBar data={getActionBarData()} />
      {saveProjectError && <p className="editor-save-error" role="alert">{saveProjectError}</p>}
      {saveProjectStatus && <p className="project-save-status" role="status">{saveProjectStatus}</p>}
    </div>
  );
}
