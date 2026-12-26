/**
 * Everything under the editor on a project page.
 * @module pages/project-editor/ProjectLowerSection
 */
import { Link } from 'react-router-dom';
import { useState } from 'react';
import Guidelines from '../../components/Guidelines';
import DocumentationSections from '../../components/DocumentationSections';
import { getDocumentationSection } from '../../lib/documentationSections';
import { supabase } from '../../lib/supabase';
import Discussion from './Discussion';
import SpinOffs from './SpinOffs';
import Entries from './Entries';

/**
 * Returns the comment ID from the URL.
 * @function getFocusedCommentId
 * @memberof module:pages/project-editor/ProjectLowerSection~
 * @returns {?string}
 */
function getFocusedCommentId() {
  const params = new URLSearchParams(location.href.split("?")[1] || "");
  const cmt = params.get("comment");
  
  return cmt;
}

/**
 * Normalizes a joined profile relation to a profile object.
 * @param {Object|Object[]} profiles
 * @function getProfile
 * @memberof module:pages/project-editor/ProjectLowerSection~
 * @returns {Object}
 */
function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

const projectTabs = [
  { id: 'discussion', label: 'Discussion' },
  { id: 'documentation', label: 'Documentation' },
  { id: 'spin-offs', label: 'Spin-offs' },
  { id: 'guidelines', label: 'Guidelines' },
  { id: 'entries', label: 'Entries' },
];

let focused = false;
/**
 * Scrolls to and highlights a URL-linked comment once.
 * @param {HTMLElement} commentDOM
 * @param {string} commentId
 * @param {Function} setHighlighted
 * @function onFocusedLoaded
 * @memberof module:pages/project-editor/ProjectLowerSection~
 * @returns {void}
 */
const onFocusedLoaded = (commentDOM, commentId, setHighlighted) => {
  if(focused == commentId) return;
  commentDOM.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });
  setHighlighted(true);
  focused = commentId;
}

/**
 * Renders the tabs and content below a project's editor.
 * @param {Object} props
 * @function ProjectLowerSection
 * @memberof module:pages/project-editor/ProjectLowerSection~
 * @returns {JSX.Element}
 */
export default function ProjectLowerSection({
  documentationSection,
  isNew,
  isPublished,
  identity: {
    project,
    session,
    profile,
  },
  tabs: {
    projectTab,
    setProjectTab,
  },
  discussion: {
    discussionSectionRef,
    startDiscussionSignIn,
  }={},
  entries: {
    contestData
  }={},
}) {
  return (
  <section className="project-lower-section">
    <div className="project-main-tabs" role="tablist" aria-label="Program information">
      {projectTabs.map(tab => (((tab.id !== "discussion" || isPublished) &&
        (tab.id !== "spin-offs" || !isNew) &&
        (tab.id !== "entries" || contestData?.contest)) &&
        <button
          className={`project-main-tab${projectTab === tab.id ? ' is-active' : ''}`}
          id={`project-tab-${tab.id}`}
          key={tab.id}
          onClick={() => setProjectTab(tab.id)}
          role="tab"
          aria-selected={projectTab === tab.id}
          aria-controls="project-tab-content"
        >
          {tab.label}
        </button>
      ))}
    </div>
    <div id="project-tab-content" role="tabpanel" aria-labelledby={`project-tab-${projectTab}`}>
      {(projectTab === 'discussion' && isPublished) && 
        <Discussion
          session={session}
          project={project}
          profile={profile}
          discussionSectionRef={discussionSectionRef}
          startDiscussionSignIn={startDiscussionSignIn}
        />
      }
      {projectTab === 'documentation' && (
        <DocumentationSections key={documentationSection ?? getDocumentationSection(project)}
          showNavigation={false}
          initialSection={documentationSection ?? getDocumentationSection(project)} />
      )}
      {projectTab === 'guidelines' && (<section className="project-tab-message"><Guidelines /></section>)}
      {projectTab === 'spin-offs' && (
        <SpinOffs
          session={session}
          project={project}
        />
      )}
      {projectTab === 'entries' && 
        <Entries
          project={project}
          contestData={contestData}
        />
      }
    </div>
  </section>
  );
}
