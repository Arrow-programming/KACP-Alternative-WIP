import { useState } from "react";
import FlagForm from "../FlagForm";
import StarButton from "./Buttons/StarButton";
import VoteButton from "./Buttons/VoteButton";

export default function ProjectHeaderActions({ project, setProjectActionError }) {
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
        <StarButton project={project} setProjectActionError={setProjectActionError} />
        <VoteButton project={project} setProjectActionError={setProjectActionError} />
      </div>
      {flagFormIsOpen && <FlagForm target={{ ...project }} targetType='program' setFlagFormIsOpen={setFlagFormIsOpen} />}
    </>
  );
}