import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Contests() {
  const [contests, setContests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    supabase
      .from('contests')
      .select('id,title,status,description,project_id,created_at,projects(id,title,thumbnail:code->>thumbnail)')
      .order('created_at', { ascending: false })
      .then(({ data, error: loadError }) => {
        if (!active) return
        setLoading(false)
        if (loadError) {
          setError(loadError.message)
          setContests([])
          return
        }
        setContests(data ?? [])
      })

    return () => { active = false }
  }, [])

  return (
    <main className="home-page">
      <section className="project-list-section">
        <div className="program-discovery">
          <div className="program-discovery-heading">
            <h1>Contests</h1>
          </div>
        </div>

        <div className="section-heading">
          
          <div className="program-results-heading">
            <h2>Active contests</h2>
            <span>{contests.length} {contests.length === 1 ? 'contest' : 'contests'}</span>
          </div>
          <Link className="button-primary" to="/contests/new">
            Create contest
          </Link>
        </div>

        {loading && <p className="state-message">Loading contests...</p>}
        {error && <p className="state-message state-error" role="alert">{error}</p>}
        {!loading && !error && contests.length === 0 && (
          <p className="state-message">No contests have been created yet.</p>
        )}

        <div className="project-grid" aria-label="Contests">
          {contests.map(contest => (
            <article className="project-card" key={contest.id}>
              <span className="project-card-tag">{contest.status}</span>
              {contest.projects?.thumbnail
                ? <img className="project-card-preview" src={contest.projects.thumbnail} alt="" />
                : <div className="project-card-preview" aria-hidden="true" />}
              <div className="project-card-details">
                <div className="project-card-title-row">
                  <h2>{contest.title}</h2>
                </div>
                <p>{contest.description}</p>
                <div className="project-card-author-row">
                  <Link className="button-primary" to="/new/html">
                    Create entry
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}
