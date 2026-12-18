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

// Buttons
import SettingsButton from './Buttons/SettingsButton';
import HelpRequestButton from './Buttons/HelpRequestButton';
import RestartButton from './Buttons/RestartButton';
import SpinoffButton from './Buttons/SpinoffButton';
import SaveButton from './Buttons/SaveButton';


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