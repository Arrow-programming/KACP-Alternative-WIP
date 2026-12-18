import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import RoleBadges from '../components/RoleBadges'
import { supabase } from '../lib/supabase'

const CONTEST_PREFIXES = ['contest:']

function isContestProject(title) {
  const normalized = (title || '').trim().toLowerCase()
  return CONTEST_PREFIXES.some(prefix => normalized.startsWith(prefix))
}

export default function Home() {
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [searchType, setSearchType] = useState('project')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('newest')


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

  const term = search.trim().toLowerCase()
  const visibleProj = projects
    .filter(project => {
      const contest = isContestProject(project.title)
      if (category === 'contests' && !contest) return false
      if (category === 'regular' && contest) return false

      if (!term) return true
      const profile = Array.isArray(project.profiles) ? project.profiles[0] : project.profiles
      const author = (profile?.username || 'Member').toLowerCase()
      if (searchType === 'project') {
        return (project.title || '').toLowerCase().includes(term)
      }
      return author.includes(term)
    })
    .sort((a, b) => {
      if (sort === 'oldest') return new Date(a.created_at) - new Date(b.created_at)
      if (sort === 'title') return (a.title || '').localeCompare(b.title || '')
      return new Date(b.created_at) - new Date(a.created_at)
    })


  return (
    <main className="home-page">
        <section className="project-list-section">
          <div className="section-heading">
            <h1>Programs</h1>
            <div className="project-controls">
              <input
                type="search"
                placeholder={"Search " + searchType + "s"}
                aria-label="Search programs"
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
              <select 
                aria-label="Search type"
                value={searchType}
                onChange={event => setSearchType(event.target.value)}
              >
                <option value="project">Project</option>
                <option value="author">Author</option>  
              </select>
              <select
                aria-label="Filter category"
                value={category}
                onChange={event => setCategory(event.target.value)}
              >
                <option value="all">All Programs</option>
                <option value="regular">Non-Contest</option>
                <option value="contests">Contests</option>
              </select>
              <select
                aria-label="Sort programs"
                value={sort}
                onChange={event => setSort(event.target.value)}
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="title">A–Z</option>
              </select>
            </div>

          </div>
          {loading && <p className="state-message">Loading…</p>}
          {error && <p className="state-message state-error" role="alert">{error}</p>}
          {!loading && !error && projects.length === 0 && (
            <p className="state-message">No programs.</p>
          )}

          {!loading && !error && projects.length > 0 && visibleProj.length === 0 && (
            <p className="state-message">No matching programs.</p>
          )}


          <div className="project-grid">
            {visibleProj.map(project => {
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
