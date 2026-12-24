import { Link } from 'react-router-dom'

export default function ContestCard({ contest, onSubmitEntry }) {
    return (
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
                onClick={() => onSubmitEntry?.(contest)}
              >
                Submit entry
              </button>
            </div>
          </div>
          
        </article>
    )
}