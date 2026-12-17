import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import CodeMirror from '@uiw/react-codemirror'
import { html as htmlLang } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { javascript } from '@codemirror/lang-javascript'
import SandboxPreview from '../components/SandboxPreview'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'

const languages = [
  { id: 'html', extension: htmlLang() },
  { id: 'css', extension: css() },
  { id: 'js', extension: javascript() },
]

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
  const { session } = useAuth()
  const nav = useNavigate()
  const [title, setTitle] = useState('Untitled')
  const [code, setCode] = useState({ html: '<h1>Hello!</h1>', css: 'h1 { color: tomato; }', js: '' })
  const [singleHtml, setSingleHtml] = useState(starterHtml)
  const [editorMode, setEditorMode] = useState('split')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const previewRef = useRef(null)
  const previewCode = editorMode === 'single'
    ? { format: 'single', source: singleHtml }
    : code

  async function save(publish) {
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
          code: editorMode === 'single'
            ? { ...previewCode, thumbnail }
            : { ...code, thumbnail },
          is_published: publish,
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
            <input className="editor-title-input" aria-label="Project title" value={title} onChange={e => setTitle(e.target.value)} />
            <div className="editor-actions">
              <button className="button-secondary" disabled={saving} onClick={() => save(false)}>
                {saving ? 'Saving…' : 'Save draft'}
              </button>
              <button className="button-primary" disabled={saving} onClick={() => save(true)}>
                {saving ? 'Saving…' : 'Publish'}
              </button>
            </div>
          </div>
          {saveError && <p className="editor-save-error" role="alert">{saveError}</p>}
          <label className="editor-mode-toggle">
            <input
              type="checkbox"
              checked={editorMode === 'single'}
              onChange={event => setEditorMode(event.target.checked ? 'single' : 'split')}
            />
            <span>Use one HTML file for HTML, CSS, and JavaScript</span>
          </label>
          {editorMode === 'single'
            ? <section className="editor-language-panel editor-single-panel" aria-label="Single HTML editor">
                <h2 className="editor-language-label">HTML</h2>
                <CodeMirror
                  value={singleHtml}
                  height="42vh"
                  extensions={[htmlLang()]}
                  onChange={setSingleHtml}
                />
              </section>
            : <div className="editor-code-grid">
                {languages.map(({ id, extension }) => (
                  <section className="editor-language-panel" key={id} aria-label={`${id.toUpperCase()} editor`}>
                    <h2 className="editor-language-label">{id.toUpperCase()}</h2>
                    <CodeMirror
                      value={code[id]}
                      height="42vh"
                      extensions={[extension]}
                      onChange={value => setCode(current => ({ ...current, [id]: value }))}
                    />
                  </section>
                ))}
              </div>}
        </section>
        <section className="editor-preview-panel" aria-label="Preview">
          <h2>Preview</h2>
          <SandboxPreview ref={previewRef} {...previewCode} captureEnabled />
        </section>
      </div>
    </main>
  )
}