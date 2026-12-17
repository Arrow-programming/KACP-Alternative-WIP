import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import CodeMirror from '@uiw/react-codemirror'
import { html as htmlLang } from '@codemirror/lang-html'
import SandboxPreview from '../components/SandboxPreview'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'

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
</html>`

export default function Editor() {
  const { session, loading: authLoading } = useAuth()
  const nav = useNavigate()
  const [title, setTitle] = useState('Untitled')
  const [singleHtml, setSingleHtml] = useState(starterHtml)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const previewRef = useRef(null)
  const previewCode = { format: 'single', source: singleHtml }
  const editorReady = !authLoading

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

  return (
    <main className="editor-page">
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
          <SandboxPreview ref={previewRef} {...previewCode} captureEnabled />
        </section>
      </div>
    </main>
  )
}