import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import SandboxPreview from '../components/SandboxPreview'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabase'

const discussionTabs = [
  { id: 'questions', label: 'Questions' },
  { id: 'help', label: 'Help' },
  { id: 'tips', label: 'Tips' },
  { id: 'thanks', label: 'Thanks' },
]

const codeLanguages = ['html', 'css', 'js']

function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles
}

function isProjectRecord(value) {
  if (!value || typeof value !== 'object') return false
  const project = value
  if (typeof project.id !== 'string' || typeof project.title !== 'string') return false
  if (typeof project.author_id !== 'string' || typeof project.is_published !== 'boolean') return false
  if (!project.code || typeof project.code !== 'object') return false
  const code = project.code
  return typeof code.html === 'string' && typeof code.css === 'string' && typeof code.js === 'string'
}

export default function Project() {
  const { id } = useParams()
  const { session, loading: authLoading } = useAuth()
  const [project, setProject] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [discussionTab, setDiscussionTab] = useState('questions')

  useEffect(() => {
    if (authLoading) return
    let active = true

    async function loadProject() {
      if (!id) {
        setError('This project link is missing an ID.')
        setLoading(false)
        return
      }

      const { data, error: queryError } = await supabase.from('projects')
        .select('id,title,author_id,is_published,code,profiles(id,username)')
        .eq('id', id)
        .maybeSingle()

      if (!active) return
      if (queryError) {
        setError(queryError.message)
      } else if (!data || !isProjectRecord(data) ||
        (!data.is_published && data.author_id !== session?.user.id)) {
        setError('This project doesn’t exist or isn’t available to you.')
      } else {
        setProject(data)
      }
      setLoading(false)
    }

    void loadProject()
    return () => { active = false }
  }, [authLoading, id, session?.user.id])

  if (loading) {
    return <main className="project-page"><p className="state-message">Loading project…</p></main>
  }
  if (error || !project) {
    return (
      <main className="project-page">
        <Link className="back-link" to="/">Browse</Link>
        <section className="project-error">
          <h1>Unavailable</h1>
          <p role="alert">{error || 'This project doesn’t exist or isn’t available to you.'}</p>
          <Link className="button-primary" to="/">Browse</Link>
        </section>
      </main>
    )
  }

  return (
    <main className="project-page">
      <Link className="back-link" to="/">Browse</Link>
      <section className="project-heading">
        <div>
          {!project.is_published && <span className="draft-badge">Draft</span>}
          <h1>{project.title}</h1>
          <Link className="project-byline" to={`/profile/${project.author_id}`}>
            {getProfile(project.profiles)?.username || 'Member'}
          </Link>
        </div>
      </section>

      <section className="project-workspace" aria-label="Program">
        <div className="workspace-panel preview-panel">
          <div className="panel-heading">
            <div className="panel-title">Preview</div>
          </div>
          <div className="preview-frame">
            <SandboxPreview {...project.code} />
          </div>
        </div>

        <div className="source-grid" aria-label="HTML, CSS, and JavaScript">
          {codeLanguages.map(language => (
            <section className="source-column" key={language}>
              <h2 className="source-label">{language.toUpperCase()}</h2>
              <pre className="code-content">
                <code>{project.code[language]}</code>
              </pre>
            </section>
          ))}
        </div>
      </section>

      <section className="discussion-section">
        <div className="discussion-heading">
          <h2>Posts</h2>
        </div>
        <div className="discussion-tabs" role="tablist" aria-label="Posts">
          {discussionTabs.map(tab => (
            <button
              className={`discussion-tab${discussionTab === tab.id ? ' is-active' : ''}`}
              id={`discussion-tab-${tab.id}`}
              key={tab.id}
              onClick={() => setDiscussionTab(tab.id)}
              role="tab"
              aria-selected={discussionTab === tab.id}
              aria-controls="discussion-content"
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="discussion-empty" id="discussion-content" role="tabpanel" aria-labelledby={`discussion-tab-${discussionTab}`}>
          <p>No posts.</p>
        </div>
      </section>
    </main>
  )
}
