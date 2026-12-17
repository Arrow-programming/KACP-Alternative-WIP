import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import RoleBadges from '../components/RoleBadges'
import { supabase } from '../lib/supabase'

export default function Home() {
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.from('projects')
      .select('id,title,created_at,thumbnail:code->>thumbnail,profiles(id,username,project_moderators(role))')
      .eq('is_published', true)
      .order('created_at', { ascending: false }).limit(50)
      .then(({ data, error: queryError }) => {
        if (queryError) {
          setError(queryError.message)
        } else {
          setProjects(data ?? [])
        }
        setLoading(false)
      })
  }, [])

  return (
    <main className="home-page">
      <section className="project-list-section">
        <div className="section-heading">
          <h1>Programs</h1>
        </div>
        {loading && <p className="state-message">Loading…</p>}
        {error && <p className="state-message state-error" role="alert">{error}</p>}
        {!loading && !error && projects.length === 0 && (
          <p className="state-message">No programs.</p>
        )}
        <div className="project-grid">
          {projects.map(project => {
            const profile = Array.isArray(project.profiles) ? project.profiles[0] : project.profiles
            const username = profile?.username || 'Member'

            return (
              <article className="project-card" key={project.id}>
                <Link
                  className="project-card-preview"
                  to={`/project/${project.id}`}
                  aria-label={project.title}
                >
                  {project.thumbnail && <img src={project.thumbnail} alt="" loading="lazy" />}
                </Link>
                <div className="project-card-details">
                  <h2><Link to={`/project/${project.id}`}>{project.title}</Link></h2>
                  {profile?.id
                    ? <Link className="project-card-author" to={`/profile/${profile.id}`}>
                        {username}
                        <RoleBadges roles={profile.project_moderators} />
                      </Link>
                    : <span className="project-card-author">{username}</span>}
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </main>
  )
}
