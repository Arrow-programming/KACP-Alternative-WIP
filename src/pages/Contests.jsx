import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'

const contests = [
  {
    id: 'community-challenge',
    title: 'Community Challenge',
    status: 'Open',
    description: 'Build a creative program for the community to explore and vote on.',
  },
]

export default function Contests() {
  const [contests, setContests] = useState([])

  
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

        <div className="project-grid" aria-label="Contests">
          {contests.map(contest => (
            <article className="project-card" key={contest.id}>
              <span className="project-card-tag">{contest.status}</span>
              <div className="project-card-preview" aria-hidden="true" />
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
