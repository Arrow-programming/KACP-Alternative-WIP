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
import ContestEntryModal from '../../components/ContestEntryModal';
import ProjectSectionSkeleton from '../../components/ProjectSectionSkeleton';
import Discussion from './Discussion';
import SpinOffs from './SpinOffs';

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
  contest: {
    contest,
    entries,
    hasEntriesData,
    entriesError,
    refreshEntries,
  }={},
}) {
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [removingEntryId, setRemovingEntryId] = useState('');
  const [entryActionError, setEntryActionError] = useState('');
  
  const contestNow = Date.now();
  const contestIsActive = Boolean(contest)
    && (!contest.start_date || contestNow >= new Date(contest.start_date).getTime())
    && (!contest.end_date || contestNow <= new Date(contest.end_date).getTime());

  if (contest && !projectTabs.some(tab => tab.id === 'entries')) {
    projectTabs.splice(3, 0, { id: 'entries', label: 'Entries' });
  }

  /**
   * Removes the user's entry from the current contest.
   * @param {string} entryId
   * @function removeContestEntry
   * @memberof module:pages/project-editor/ProjectLowerSection~
   * @returns {Promise<void>}
   */
  async function removeContestEntry(entryId) {
    if (removingEntryId) return;
    setRemovingEntryId(entryId);
    setEntryActionError('');
    const { error } = await supabase
      .from('contest_entries')
      .delete()
      .eq('id', entryId);
    setRemovingEntryId('');
    if (error) {
      setEntryActionError(error.message);
      return;
    }
    refreshEntries?.();
  }

  return (
  <section className="project-lower-section">
    <div className="project-main-tabs" role="tablist" aria-label="Program information">
      {projectTabs.map(tab => (((tab.id !== "discussion" || isPublished) &&
        (tab.id !== "spin-offs" || !isNew) &&
        (tab.id !== "entries" || contest)) &&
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
      {projectTab === 'spin-offs'  && (
        <SpinOffs
          session={session}
          project={project}
        />
      )}
      {projectTab === 'entries' && contest && (
        <section className="project-spin-offs contest-entries-section">
          <div className="spin-offs-intro">
            <p>Programs submitted to this contest.</p>
            {session && contestIsActive
              ? <button className="button-primary" type="button" onClick={() => setEntryModalOpen(true)}>Submit entry</button>
              : <p className="state-message">
                {!session
                  ? 'Sign in to submit an entry.'
                  : contest.start_date && contestNow < new Date(contest.start_date).getTime()
                    ? 'This contest is not open for entries yet.'
                    : 'This contest is no longer accepting entries.'}
              </p>}
          </div>
          {entryActionError && <p className="state-message state-error" role="alert">{entryActionError}</p>}
          {session && (
            <>
              <div className="spin-offs-heading">
                <h2>Your entries</h2>
                <span>{entries?.filter(entry => entry.projects?.author_id === session.user.id).length ?? 0}</span>
              </div>
              {entries?.filter(entry => entry.projects?.author_id === session.user.id).length === 0 && (
                <p className="state-message">You have not submitted a program to this contest.</p>
              )}
              {entries?.filter(entry => entry.projects?.author_id === session.user.id).length > 0 && (
                <div className="project-grid" aria-label="Your contest entries">
                  {entries.filter(entry => entry.projects?.author_id === session.user.id).map(entry => (
                    <article className="project-card" key={`your-${entry.id}`}>
                      <Link className="project-card-preview" to={`/project/${entry.projects.id}`}>
                        {entry.projects.thumbnail && <img src={entry.projects.thumbnail} alt="" loading="lazy" />}
                      </Link>
                      <div className="project-card-details">
                        <h3><Link to={`/project/${entry.projects.id}`}>{entry.projects.title}</Link></h3>
                        <button
                          className="button-secondary contest-remove-entry"
                          type="button"
                          disabled={removingEntryId === entry.id}
                          onClick={() => removeContestEntry(entry.id)}
                        >
                          {removingEntryId === entry.id ? 'Removing...' : 'Remove from contest'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
          <div className="spin-offs-heading">
            <h2>All entries</h2>
            <span>{entries?.length ?? 0}</span>
          </div>
          {!hasEntriesData && <ProjectSectionSkeleton cards label="Loading entries" />}
          {hasEntriesData && entriesError && <p className="state-message state-error" role="alert">{entriesError}</p>}
          {hasEntriesData && !entriesError && entries.length === 0 && <p className="state-message">No entries yet.</p>}
          {hasEntriesData && !entriesError && entries.length > 0 && (
            <div className="project-grid">
              {entries.map(entry => {
                const entryProject = entry.projects;
                if (!entryProject) return null;
                const author = getProfile(entryProject.profiles);
                return (
                  <article className="project-card" key={entry.id}>
                    <Link className="project-card-preview" to={`/project/${entryProject.id}`} aria-label={entryProject.title}>
                      {entryProject.thumbnail && <img src={entryProject.thumbnail} alt="" loading="lazy" />}
                    </Link>
                    <div className="project-card-details">
                      <h3><Link to={`/project/${entryProject.id}`}>{entryProject.title}</Link></h3>
                      <Link className="project-card-author" to={`/profile/${entryProject.author_id}`}>
                        {author?.username || 'Member'}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
      {entryModalOpen && contest && (
        <ContestEntryModal
          contest={contest}
          entries={entries}
          session={session}
          open={entryModalOpen}
          onClose={() => setEntryModalOpen(false)}
          refreshEntries={refreshEntries}
        />
      )}
    </div>
  </section>
  );
}
