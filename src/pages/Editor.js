<<<<<<< HEAD
import { useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { useProfileStatus } from '../App';
=======
import { useRef, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import CodeEditor from '../components/CodeEditor'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'
import { useProfileStatus } from '../App'
import Nav from '../components/Nav'
>>>>>>> a7111d6 (refactor nav as a component, fix self-upvoting, incomplete signin)

const starterHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    h1 { color: tomato; }
  </style>
</head>
<body>
  <h1>Hello!</h1>
</body>
</html>`;

export default function Editor() {
  const { session, loading: authLoading } = useAuth();
  const nav = useNavigate();
  const [singleHtml, setSingleHtml] = useState(starterHtml);
  const previewCode = { format: 'single', source: singleHtml };
  const profileStatus = useProfileStatus(session?.user.id);

  const [project, setProject] = useState({
    author_id: session?.user.id,
    title: "New Project",
    code: previewCode,
    is_published: false,
    newly_made: true,
    type: "html",
    profiles: {
      id: session?.user.id,
      username: profileStatus?.username || "Not signed in",
      project_moderators: [],
    },
  });

  useEffect(() => {
    if (session) {
      setProject(prevProject => ({
        ...prevProject,
        author_id: session.user.id,
        profiles: {
          id: session?.user.id,
          username: profileStatus?.username || "Not signed in",
          project_moderators: [],
        },
      }));
    }
  }, [session, profileStatus]);

<<<<<<< HEAD
=======
  async function saveProject() {
    if (!session) {
      setSaveError('Sign in before saving a project.')
      return
    }

    setSaving(true)
    setSaveError('')
    try {
      const thumbnail = await previewRef.current?.captureThumbnail()
      if (!thumbnail) throw new Error('Could not capture the project preview.')

      const { data, error } = await supabase.from('projects')
        .insert({
          author_id: session.user.id,
          title,
          code: { ...previewCode, thumbnail },
          is_published: true,
        })
        .select().single()
      if (error) {
        setSaveError(`Couldn’t save project: ${error.message}`)
        return
      }
      nav(`/project/${data.id}`)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error))
    } finally {
      setSaving(false)
    }
  }

  /*
  return (
    <main className="editor-page">

      <Nav />
      <div className="editor-workspace">
        <section className="editor-code-panel">
          <div className="editor-toolbar">
            <input
              className="editor-title-input"
              aria-label="Project title"
              disabled={!editorReady}
              value={title}
              onChange={event => setTitle(event.target.value)}
            />
            <div className="editor-actions">
              <button className="button-primary" disabled={saving || !editorReady} onClick={saveProject}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
          {saveError && <p className="editor-save-error" role="alert">{saveError}</p>}
          <section className="editor-language-panel editor-single-panel" aria-label="Single HTML editor">
            <h2 className="editor-language-label">HTML</h2>
            <CodeMirror
              value={singleHtml}
              height="55vh"
              extensions={[htmlLang()]}
              editable={editorReady}
              onChange={setSingleHtml}
            />
          </section>
        </section>
        <section className="editor-preview-panel" aria-label="Preview">
          <h2>Preview</h2>
          <SandboxPreview ref={previewRef} {...previewCode} style={{ width: "600px", height: "600px" }} captureEnabled />
        </section>
      </div>
    </main>
  )
  */
>>>>>>> a7111d6 (refactor nav as a component, fix self-upvoting, incomplete signin)
  return (
    <main className="project-page">
      <CodeEditor project={project} setProject={setProject} currentUserId={session?.user.id} openHelpRequests={false} />
    </main>
  );
}