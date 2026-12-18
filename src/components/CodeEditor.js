import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { html as htmlLang } from '@codemirror/lang-html';
import CommentThread from './CommentThread';
import MentionTextarea from './MentionTextarea';
import ProfileAvatar from './ProfileAvatar';
import RoleBadges from './RoleBadges';
import SandboxPreview from './SandboxPreview';
import { signIn, useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { hostDataUrl } from '../lib/storage';

function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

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

function formatHtml(source) {
  if (!source.trim()) return '';

  const voidElements = new Set([
    'area', 'base', 'br', 'col', 'doctype', 'embed', 'hr', 'img', 'input',
    'link', 'meta', 'param', 'source', 'track', 'wbr',
  ]);
  const tokens = source
    .replace(/>\s+</g, '><')
    .split(/(<[^>]+>)/g)
    .map(token => token.trim())
    .filter(Boolean);
  let depth = 0;
  const lines = [];

  for (const token of tokens) {
    if (!token.startsWith('<')) {
      lines.push(`${'  '.repeat(depth)}${token}`);
      continue;
    }

    if (/^<!--/.test(token)) {
      lines.push(`${'  '.repeat(depth)}${token}`);
      continue;
    }

    const tagMatch = /^<\s*(\/?)\s*([a-zA-Z0-9-]+)/.exec(token);
    if (!tagMatch) continue;

    const isClosing = Boolean(tagMatch[1]);
    const tagName = tagMatch[2].toLowerCase();
    if (isClosing) depth = Math.max(0, depth - 1);
    lines.push(`${'  '.repeat(depth)}${token}`);
    if (!isClosing && !voidElements.has(tagName) && !/^<[^>]+\/>$/.test(token)) {
      depth += 1;
    }
  }

  return lines.join('\n');
}

// Display the settings button, with conditions
function SettingsButton({ userId, project, openSettings }) {
  
  if (!project) return null;
  if (project.newly_made) return null;
  if (userId !== project.author_id) return null;

  return (
    <button className="project-reload-action" onClick={() => console.log(openSettings())}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="
          M10 2
          H14
          L14.5 4.1
          Q15.3 4.3 16 4.7
          L18 3.5
          L20.5 6
          L19.3 8
          Q19.7 8.7 19.9 9.5
          L22 10
          V14
          L19.9 14.5
          Q19.7 15.3 19.3 16
          L20.5 18
          L18 20.5
          L16 19.3
          Q15.3 19.7 14.5 19.9
          L14 22
          H10
          L9.5 19.9
          Q8.7 19.7 8 19.3
          L6 20.5
          L3.5 18
          L4.7 16
          Q4.3 15.3 4.1 14.5
          L2 14
          V10
          L4.1 9.5
          Q4.3 8.7 4.7 8
          L3.5 6
          L6 3.5
          L8 4.7
          Q8.7 4.3 9.5 4.1
          Z
        "/>
        <circle cx="12" cy="12" r="3.5" />
      </svg>
    </button>
  );
}

// Display the help request button, with conditions
function HelpRequestButton({ userId, project, openHelpRequests }) {

  if (!project) return null;
  if (!project.is_published) return null;
  if (userId !== project.author_id) return null;

  return (
    <button className="project-help-action" onClick={openHelpRequests}>Request help</button>
  );
}

// Display the restart button, with conditions
function RestartButton({ restartProgram }) {

  const [spinning, setSpinning] = useState(false);

  function handleRestart() {

    // Restart the program
    restartProgram();

    // Start spinning, then stop
    setSpinning(true);
    setTimeout(() => setSpinning(false), 500);
  }

  return (
    <button className="project-reload-action" onClick={handleRestart}>
      <svg
        id="restart-icon"
        className={spinning ? "spinning" : ""} // If it's spinning make it part of the class so the animation applies
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 3v5h5M3.05 13A9 9 0 0 0 18 19.36L21 16m0 5v-5h-5m4.95-5A9 9 0 0 0 6 4.64L3 8" />
      </svg>
      Restart
    </button>
  );
}

function FullscreenButton({ html }) {
  function openFullscreenPreview() {
    const previewWindow = window.open('about:blank', '_blank');
    if (!previewWindow) return;

    previewWindow.document.open();
    previewWindow.document.write(html);
    previewWindow.document.close();
  }

  return (
    <button
      type="button"
      className="preview-fullscreen-action"
      onClick={openFullscreenPreview}
      title="Open preview in a full screen new tab"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
      </svg>
      Full screen
    </button>
  );
}

// Display the spinoff button, with conditions
function SpinoffButton({ project, editorReady, saveProgram }) {

  if (!project) return null;
  if (!project.is_published) return null;

  return (
    <button className="project-reload-action" disabled={!editorReady} onClick={() => saveProgram(true)}>
      Spin-off
    </button>
  );
}

// Display the save button, with conditions
function SaveButton({ userId, project, savingProject, editorReady, saveProgram }) {

  if (!project) return null;
  if (userId !== project.author_id) return null;

  const disabled = savingProject || !editorReady;

  return (
    <button className="button-primary project-save-action" disabled={disabled} onClick={() => saveProgram()}>
      {savingProject ? 'Saving…' : 'Save'}
    </button>
  );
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
  const lineCount = editedSource.split(/\r\n|\r|\n/).length;

  useEffect(() => {
    setEditorTitle(project?.title || "New Project");
  }, [project?.title]);

  function restartProgram() {
    // When the restart button is clicked, run this
    setPreviewVersion(version => version + 1);
  }

  async function saveProgram(shouldSaveAsSpinOff = false) {
    if (!session) {
      setSaveProjectError('Sign in before saving this program.');
      return;
    }
    if (!editorReady) {
      setSaveProjectError('The program editor is still loading.');
      return;
    }

    setSavingProject(true);
    setSaveProjectError('');
    setSaveProjectStatus('');

    try {
      const capturedThumbnail = await previewRef.current?.captureThumbnail();
      if (!capturedThumbnail) throw new Error('Could not capture the program preview.');
      const thumbnail = await hostDataUrl('thumbnails', capturedThumbnail);
      let title = editorTitle.trim() || project.title;
      const code = { ...liveCode, thumbnail };

      if (shouldSaveAsSpinOff) {
        setSaveProjectError('');
        setSaveProjectStatus('Your changes have been saved as a new unpublished spin-off.');

        if (/^Spin-off of "(.*)"$/.test(project.title)) title = project.title;
        else title = `Spin-off of "${project.title}"`;
        setEditorTitle(title);
        const { data, error: insertError } = await supabase.from('projects')
          .insert({
            author_id: session.user.id,
            parent_project_id: project.id,
            title,
            code,
            is_published: false,
          })
          .select('id')
          .single();

        if (insertError) throw new Error(insertError.message);
        navigate(`/project/${data.id}`);
        return;
      }

      if (project.newly_made) {
        const { data, error } = await supabase.from('projects')
          .insert({
            author_id: session.user.id,
            title,
            code,
            is_published: false,
          })
          .select().single();
        if (error) throw new Error(`Couldn’t save project: ${error.message}`);
        navigate(`/project/${data.id}`);
        return;
      } else {
        const { data, error: updateError } = await supabase.from('projects')
          .update({ title, code, is_published: project.is_published })
          .eq('id', project.id)
          .eq('author_id', session.user.id)
          .select('id')
          .maybeSingle();

        if (updateError) throw new Error(updateError.message);
        if (!data) throw new Error('The program was not saved. You may not have permission to edit it.');
      }

      setProject(current => ({ ...current, title, code }));
      setSaveProjectStatus('Saved!');
    } catch (saveError) {
      console.log(saveError);
      setSaveProjectError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setSavingProject(false);
    }
  }

  return (
    <div>
      <section className="project-heading">
        <div>
          {!project.newly_made && !project.is_published && <span className="unpublished-badge" title="This project is not visible to the public. Go to the settings to publish it!">Unpublished</span>}
          <h1>{project?.title ?? "New Project"}</h1>
          <div className="project-above-bar">
            <Link className="project-byline" to={`/profile/${project?.author_id}`}>
              {getProfile(project?.profiles)?.username || 'Member'}
              <RoleBadges roles={getProfile(project?.profiles)?.project_moderators} />
            </Link>
            {project?.created_at && (
              <time className="project-created-at" dateTime={project.created_at}>
                Created {new Date(project.created_at).toLocaleString()}
              </time>
            )}
            
          </div>
          
        </div>
      </section>

      <section className="project-workspace" aria-label="Program">
        <section className="workspace-panel project-editor-panel" aria-label="HTML editor">
          <div className="panel-heading">
            <label className="panel-title" htmlFor="project-editor-title">HTML</label>
            <input
              id="project-editor-title"
              className="project-editor-title"
              aria-label="Saved program title"
              value={editorTitle}
              disabled={!editorReady}
              onChange={event => setEditorTitle(event.target.value)}
            />
            <button
              type="button"
              className="editor-format-action"
              disabled={!editorReady}
            >
              Format HTML
            </button>
          </div>
          <CodeMirror
            value={editedSource}
            height="55vh"
            extensions={[htmlLang()]}
            editable={editorReady}
            onChange={value => {
              setEditedSource(value);
              setSaveProjectError('');
              setSaveProjectStatus('');
            }}
          />
          <div className="editor-status-bar" aria-label="Editor statistics">
            <span>{lineCount} {lineCount === 1 ? 'line' : 'lines'}</span>
          </div>
        </section>

        <section className="workspace-panel preview-panel" aria-label="Preview">
          <div className="panel-heading">
            <div className="panel-title">Preview</div>
            <FullscreenButton html={editedSource} />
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

      <div className="project-action-bar">
        <HelpRequestButton userId={currentUserId} project={project} openHelpRequests={openHelpRequests}/>
        <SettingsButton userId={currentUserId} project={project} openSettings={openSettings}/>
        <div className="project-action-right">
          <RestartButton restartProgram={restartProgram}/>
          <SpinoffButton project={project} editorReady={editorReady} saveProgram={saveProgram}/>
          <SaveButton userId={currentUserId} project={project} savingProject={savingProject} editorReady={editorReady} saveProgram={saveProgram}/>
        </div>
      </div>

      {saveProjectError && <p className="editor-save-error" role="alert">{saveProjectError}</p>}
      {saveProjectStatus && <p className="project-save-status" role="status">{saveProjectStatus}</p>}
    </div>
  );
}