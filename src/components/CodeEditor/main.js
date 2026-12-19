
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';


import CommentThread from '../CommentThread';
import MentionTextarea from '../MentionTextarea';
import ProfileAvatar from '../ProfileAvatar';

import { signIn, useAuth } from '../../lib/AuthContext';
import { supabase } from '../../lib/supabase';
import { hostDataUrl } from '../../lib/storage';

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

export default function CodeEditor({ project, setProject, currentUserId, openHelpRequests, openSettings }) {
  
  const { session } = useAuth();
  const navigate = useNavigate();
  const [savingProject, setSavingProject] = useState(false);
  const [editedSource, setEditedSource] = useState(toSingleHtml(project?.code));
  const liveCode = { format: 'single', source: editedSource };
  const editorReady = Boolean(project);
  const [editorTitle, setEditorTitle] = useState(project?.title ?? "New Project");
  const previewRef = useRef(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [saveProjectError, setSaveProjectError] = useState('');
  const [saveProjectStatus, setSaveProjectStatus] = useState('');

  useEffect(() => {
    setEditorTitle(project?.title || "New Project");
  }, [project?.title]);

  function restartProgram() {
    // When the restart button is clicked, run this
    setPreviewVersion(version => version + 1);
  }

  function save (spinoff = false) {
    return saveProgram({
      session, project, supabase,

      previewRef, editorTitle, liveCode, shouldSaveAsSpinOff: spinoff,

      setSavingProject, setSaveProjectError, setSaveProjectStatus, setProject, editorReady, hostDataUrl, navigate, setEditorTitle,
    });
  }

  function getActionBarData () {
    return {
      currentUserId, project, openSettings, openHelpRequests, savingProject, save, editorReady, restartProgram,
    };
  }

  function getWorkspaceData () {
    return {
      editorTitle, setEditorTitle, editorReady, editedSource, setEditedSource, setSaveProjectError, setSaveProjectStatus, previewVersion, previewRef, liveCode,
    };
  }

  return (
    <div>
      
      <Heading project={project} />     

      <Workspace data={ getWorkspaceData() } />

      <ActionBar data={ getActionBarData() } />

      {saveProjectError && <p className="editor-save-error" role="alert">{saveProjectError}</p>}
      {saveProjectStatus && <p className="project-save-status" role="status">{saveProjectStatus}</p>}
    </div>
  );
}