import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabase'

export default function CreateContest() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [search, setSearch] = useState('')
  const [projects, setProjects] = useState([])
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [loadingProjects, setLoadingProjects] = useState(true)
  const [projectsError, setProjectsError] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    if (!session?.user.id) {
      setLoadingProjects(false)
      setProjectsError('Sign in to select a project.')
      return () => { active = false }
    }

    supabase.from('projects').select('id,title,thumbnail:code->>thumbnail')
      .eq('author_id', session.user.id)
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .then(({ data, error: queryError }) => {
        if (!active) return
        setLoadingProjects(false)
        if (queryError) {
          setProjectsError(queryError.message)
          setProjects([])
          return
        }
        setProjects(data ?? [])
      })

    return () => { active = false }
  }, [session?.user.id])

  function handleSubmit(event) {
    event.preventDefault()
    const cleanTitle = title.trim()
    const cleanDescription = description.trim()
    const selectedProject = projects.find(project => project.id === selectedProjectId)

    if (!cleanTitle) {
      setError('Enter a contest title.')
      return
    }
    if (!cleanDescription) {
      setError('Enter a contest description.')
      return
    }
    if (!selectedProject) {
      setError('Select a project to use as the contest homepage.')
      return
    }
    if (startDate && endDate && endDate < startDate) {
      setError('The end date cannot be before the start date.')
      return
    }

    let saved = []
    

    const contest = {
      id: crypto.randomUUID(),
      title: cleanTitle,
      description: cleanDescription,
      startDate,
      endDate,
      status: 'Open',
      homepageProject: {
        id: selectedProject.id,
        title: selectedProject.title,
      },
    }

   
    navigate('/contests')
  }

  const filteredProjects = projects.filter(project =>
    project.title?.toLowerCase().includes(search.trim().toLowerCase())
  )
  const visibleProjects = search.trim()
    ? filteredProjects
    : filteredProjects.slice(0, 8)

  return (
    <main className="home-page">
      <section className="project-list-section">
        <div className="program-discovery">
          <div className="program-discovery-heading">
            <h1>Create contest</h1>
          </div>

          <form className="program-search-panel" onSubmit={handleSubmit}>
            <div className="contest-pick-project">
              <label htmlFor="contest-program-search">Homepage project</label>
              <div className="program-search-input">
                <span className="material-symbols-outlined" aria-hidden="true">search</span>
                <input
                  id="contest-program-search"
                  type="search"
                  placeholder="Search your published projects"
                  aria-label="Search projects"
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                />
              </div>

              {loadingProjects && <p className="state-message">Loading projects...</p>}
              {projectsError && <p className="state-message state-error" role="alert">{projectsError}</p>}
              {!loadingProjects && !projectsError && visibleProjects.length === 0 && (
                <p className="state-message">
                  {projects.length ? 'No matching projects.' : 'You need a published project first.'}
                </p>
              )}

              {!loadingProjects && !projectsError && visibleProjects.length > 0 && (
                <>
                  <div className="contest-project-options" role="radiogroup" aria-label="Homepage project">
                    
                    {visibleProjects.map(project => (
                      <label
                        className={`contest-project-option${selectedProjectId === project.id ? ' is-selected' : ''}`}
                        key={project.id}
                      >
                        <input
                          type="radio"
                          name="homepage-project"
                          value={project.id}
                          checked={selectedProjectId === project.id}
                          onChange={() => setSelectedProjectId(project.id)}
                        />
                        {project.thumbnail
                          ? <img src={project.thumbnail} alt="" />
                          : <span className="contest-project-placeholder" aria-hidden="true" />}
                        <span>
                          <strong>{project.title}</strong>
                        </span>
                      </label>
                    ))}
                    
                  </div>
                    {!search.trim() && projects.length > 8 && (
                      <p className="state-message">Showing 800 most recent projects. Search to find older projects.</p>
                    )}
                </>
              )}
            </div>

            <div className="advanced-filter-grid">
              <label className="program-filter-field">
                <span>Title</span>
                <input
                  className="range-element"
                  type="text"
                  value={title}
                  onChange={event => setTitle(event.target.value)}
                  placeholder="Contest title"
                />
              </label>

              <label className="program-filter-field">
                <span>Description</span>
                <textarea
                  className="range-element contest-description"
                  value={description}
                  onChange={event => setDescription(event.target.value)}
                  placeholder="Describe the challenge"
                  rows="5"
                />
              </label>

              <label className="program-filter-field">
                <span>Start date</span>
                <input
                  className="range-element"
                  type="date"
                  value={startDate}
                  onChange={event => setStartDate(event.target.value)}
                />
              </label>

              <label className="program-filter-field">
                <span>End date</span>
                <input
                  className="range-element"
                  type="date"
                  value={endDate}
                  onChange={event => setEndDate(event.target.value)}
                />
              </label>
            </div>

            {error && <p className="state-message state-error" role="alert">{error}</p>}

            <div className="project-controls contest-create-actions">
              <Link className="button-secondary" to="/contests">Cancel</Link>
              <button className="button-primary" type="submit">Create contest</button>
            </div>
          </form>
        </div>
      </section>
    </main>
  )
}
