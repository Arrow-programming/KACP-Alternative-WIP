import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../lib/AuthContext'
import ContestCard from '../components/ContestCard'
import ContestEntryModal from '../components/ContestEntryModal'
import { supabase } from '../lib/supabase'

export default function Contests() {
  const { session } = useAuth()
  const [contests, setContests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [entryContest, setEntryContest] = useState(null)
  const [submittedEntries, setSubmittedEntries] = useState([])
  const [entryRevision, setEntryRevision] = useState(0)

  useEffect(() => {
    let active = true
    supabase
      .from('contests')
      .select('id,rules,status,description,project_id,created_at,projects(id,title,thumbnail:code->>thumbnail)')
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
      .select('id,contest_id,project_id,projects(id,title,author_id,thumbnail:code->>thumbnail,profiles(username))')
      .then(async ({ data, error: entriesError }) => {
        if (!active) return
        if (entriesError) {
          setSubmittedEntries([])
          return
        }
        const entries = data ?? []
        if (entries.length === 0) {
          setSubmittedEntries([])
          return
        }
        const projectIds = [...new Set(entries.map(entry => entry.project_id))]
        const { data: ownedProjects } = await supabase
          .from('projects')
          .select('id,author_id')
          .in('id', projectIds)
          .eq('author_id', session.user.id)
        if (!active) return
        const ownedIds = new Set((ownedProjects ?? []).map(project => project.id))
        setSubmittedEntries(entries.filter(entry => ownedIds.has(entry.project_id)))
      })

    return () => { active = false }
  }, [session?.user.id, entryRevision])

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
            <ContestCard
              key={contest.id}
              contest={contest}
              onSubmitEntry={setEntryContest}
            />
          ))}
        </div>

        {entryContest && (
          <ContestEntryModal
            contest={{
              ...entryContest,
              title: entryContest.title || entryContest.projects?.title,
            }}
            entries={submittedEntries.filter(entry => entry.contest_id === entryContest.id)}
            hasEntriesData={true}
            entriesError=""
            session={session}
            currentUserId={session?.user.id ?? null}
            refreshEntries={() => setEntryRevision(value => value + 1)}
            open={Boolean(entryContest)}
            onClose={() => setEntryContest(null)}
            standalone
          />
        )}

      </section>
    </main>
  )
}
