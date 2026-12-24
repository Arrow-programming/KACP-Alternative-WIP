import { useState } from "react";
import FlagForm from "./FlagForm";

export default function ProjectHeaderActions({ project, isAuthor, voted, voteCount, onVote, starred, starSaving, starredSource, onStar }) {
  const [flagFormIsOpen, setFlagFormIsOpen] = useState(false);
  return (
    <>
      <div className="project-heading-actions" aria-label="Program actions">
        <button type="button" className="button-secondary project-heading-flag" onClick={() => setFlagFormIsOpen(val => !val)}
          aria-label="Report this program" title="Report this program">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 21V4m0 2c4-3 9 3 14 0v10c-5 3-10-3-14 0" />
          </svg>
          <span>Flag</span>
        </button>
        <button type="button" className="button-secondary project-heading-star" onClick={onStar}
          disabled={starSaving || (starred && starredSource === 'legacy')}
          title={starred && starredSource === 'legacy' ? 'Older favorites are temporarily read-only' : starred ? 'Remove star' : 'Star this program'}
          aria-pressed={starred} aria-label={starred ? 'Remove this program from starred programs' : 'Star this program'}>
          <svg className="project-star-icon" aria-hidden="true" viewBox="0 0 24 24">
            <path d="M12 2.8l2.78 5.63 6.22.9-4.5 4.39 1.06 6.2L12 17.02l-5.56 2.9 1.06-6.2L3 9.33l6.22-.9L12 2.8z" />
          </svg>
          <span>{starred ? 'Starred' : 'Star'}</span>
        </button>
        <button type="button" className="button-primary project-heading-vote" disabled={voted || isAuthor} onClick={onVote}>
          {isAuthor ? 'Votes' : voted ? 'Voted Up!' : 'Vote Up'} · {voteCount}
        </button>
      </div>
      {flagFormIsOpen && <FlagForm target={{ ...project }} targetType='program' setFlagFormIsOpen={setFlagFormIsOpen} />}
    </>
  );
}