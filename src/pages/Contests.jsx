import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabase'

export default function Contests() {
  const { session } = useAuth()
  const [contests, setContests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [entryContest, setEntryContest] = useState(null)
  const [projects, setProjects] = useState([])
  const [entrySearch, setEntrySearch] = useState('')
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [projectsError, setProjectsError] = useState('')
  const [entryError, setEntryError] = useState('')
  const [submittingEntry, setSubmittingEntry] = useState(false)
  const [submittedEntries, setSubmittedEntries] = useState([])

  useEffect(() => {
    let active = true
    supabase
      .from('contests')
      .select('id,status,description,project_id,created_at,projects(id,title,thumbnail:code->>thumbnail)')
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

  useEffect(() => {
    if (!session?.user.id) {
      setSubmittedEntries([])
      return
    }

    let active = true
    supabase
      .from('contest_entries')
      .select('contest_id,project_id')
      .then(({ data, error: entriesError }) => {
        if (!active) return
        if (!entriesError) setSubmittedEntries(data ?? [])
      })

    return () => { active = false }
  }, [session?.user.id])

  function openEntryPopup(contest) {
    setEntryContest(contest)
    setEntrySearch('')
    setSelectedProjectId('')
    setEntryError('')
    setProjectsError('')

    if (!session?.user.id) {
      setProjects([])
      setLoadingProjects(false)
      setProjectsError('Sign in to submit a project.')
      return
    }

    // Fetch user projects
    setLoadingProjects(true)
    supabase
      .from('projects')
      .select('id,title,thumbnail:code->>thumbnail')
      .eq('author_id', session.user.id)
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .then(({ data, error: queryError }) => {
        setLoadingProjects(false)
        if (queryError) {
          setProjectsError(queryError.message)
          setProjects([])
          return
        }
        setProjects(data ?? [])
      })
  }

  function closeEntryPopup() {
    if (submittingEntry) return
    setEntryContest(null)
  }

  async function submitEntry(event) {
    event.preventDefault()
    if (submittingEntry || !entryContest) return
    if (!session?.user.id) {
      setEntryError('Sign in to submit a project.')
      return
    }
    if (!selectedProjectId) {
      setEntryError('Select a project to submit.')
      return
    }

    // Insert the entry
    setSubmittingEntry(true)
    setEntryError('')
    const { error: submitError } = await supabase
      .from('contest_entries')
      .insert({
        id: crypto.randomUUID(),
        contest_id: entryContest.id,
        project_id: selectedProjectId,
      })
    setSubmittingEntry(false)

    if (submitError) {
      setEntryError(submitError.message)
      console.log(submitError.message)
      return
    }

    setSubmittedEntries(entries => [
      ...entries,
      { contest_id: entryContest.id, project_id: selectedProjectId },
    ])
    setEntryContest(null)
  }

  const filteredEntryProjects = projects.filter(project =>
    project.title?.toLowerCase().includes(entrySearch.trim().toLowerCase())
  )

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
              <Link
                  to={`/project/${contest.projects.id}`}
                  aria-label={contest.projects.title}
                >
              <span className="project-card-tag">{contest.status}</span>
              {contest.projects?.thumbnail
                ? <img className="project-card-preview" src={contest.projects.thumbnail} alt="" />
                : <div className="project-card-preview" aria-hidden="true" />}
              </Link>
              <div className="project-card-details">
                <div className="project-card-title-row">
                  <h2>{contest.projects.title}</h2>
                </div>
                <p>{contest.description}</p>
                <div className="project-card-author-row">
                  <button
                    className="button-primary submit-entry"
                    type="button"
                    onClick={() => openEntryPopup(contest)}
                  >
                    Submit entry
                  </button>
                </div>
              </div>
              
            </article>
          ))}
        </div>

        {entryContest && (
          <div
            className="contest-entry-backdrop"
            role="presentation"
            onMouseDown={event => {
              if (event.target === event.currentTarget) closeEntryPopup()
            }}
          >
            <section
              className="contest-entry-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="contest-entry-title"
            >
              <div className="contest-entry-heading">
                <h2 id="contest-entry-title">Submit to {entryContest.title}</h2>
                <button
                  className="contest-entry-close"
                  type="button"
                  aria-label="Close"
                  onClick={closeEntryPopup}
                  disabled={submittingEntry}
                >
                  x
                </button>
              </div>

              <form className="contest-entry-form" onSubmit={submitEntry}>
                <label className="contest-entry-search">
                  <span>Search your programs</span>
                  <input
                    type="search"
                    value={entrySearch}
                    onChange={event => setEntrySearch(event.target.value)}
                    placeholder="Search published projects"
                  />
                </label>

                {loadingProjects && <p className="state-message">Loading projects...</p>}
                {projectsError && <p className="state-message state-error" role="alert">{projectsError}</p>}
                {!loadingProjects && !projectsError && filteredEntryProjects.length === 0 && (
                  <p className="state-message">
                    {projects.length ? 'No matching projects.' : 'You need a published project first.'}
                  </p>
                )}

                {!loadingProjects && !projectsError && filteredEntryProjects.length > 0 && (
                  <div className="contest-entry-projects" role="radiogroup" aria-label="Project to submit">
                    {filteredEntryProjects.map(project => {
                      const alreadySubmitted = submittedEntries.some(entry =>
                        entry.contest_id === entryContest.id && entry.project_id === project.id
                      )
                      return (
                        <label
                          className={`contest-project-option${selectedProjectId === project.id ? ' is-selected' : ''}`}
                          key={project.id}
                        >
                          <input
                            type="radio"
                            name="contest-entry-project"
                            value={project.id}
                            checked={selectedProjectId === project.id}
                            disabled={alreadySubmitted}
                            onChange={() => setSelectedProjectId(project.id)}
                          />
                          {project.thumbnail
                            ? <img src={project.thumbnail} alt="" />
                            : <span className="contest-project-placeholder" aria-hidden="true" />}
                          <span>
                            <strong>{project.title}</strong>
                            {alreadySubmitted && <small>Already submitted</small>}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}

                {entryError && <p className="state-message state-error" role="alert">{entryError}</p>}

                <div className="contest-entry-actions">
                  <button className="button-secondary" type="button" onClick={closeEntryPopup} disabled={submittingEntry}>
                    Cancel
                  </button>
                  <button className="button-primary" type="submit" disabled={submittingEntry || !selectedProjectId}>
                    {submittingEntry ? 'Submitting...' : 'Submit entry'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </section>
    </main>
  )
}
