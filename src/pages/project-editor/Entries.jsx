/**
 * The entries section. Contest entries.
 * @module pages/project-editor/Entries
 */

import { useState, useEffect } from "react";
import ContestEntryModal from "../../components/ContestEntryModal";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/AuthContext";
import ProjectSectionSkeleton from "../../components/ProjectSectionSkeleton";
import { supabase } from "../../lib/supabase";

/**
 * @param {Object|Object[]} profiles
 * @returns {Object}
 * @function getProfile
 * @memberof module:pages/project-editor/Entries~
 */
function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

export default function Entries({
  project,
  contestData,
}) {
  const { session } = useAuth();

  const [contestEntryData, setContestEntryData] = useState({ hasLoaded: false, entries: [], error: '' });
  const [contestEntryRevision, setContestEntryRevision] = useState(0);
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [removingEntryId, setRemovingEntryId] = useState('');
  const [entryActionError, setEntryActionError] = useState('');

  const entries = contestEntryData.hasLoaded ? contestEntryData.entries : [];
  const contestNow = Date.now();
  const contestIsActive = contestData.contest
    && (!contestData.contest.start_date || contestNow >= new Date(contestData.contest.start_date).getTime())
    && (!contestData.contest.end_date || contestNow <= new Date(contestData.contest.end_date).getTime());
  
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
    setContestEntryRevision(value => value + 1);
  }

  useEffect(() => {
    const contest = contestData.hasLoaded ? contestData.contest : null;
    if (!project) return;
    if (!contest?.id) {
      setContestEntryData({ hasLoaded: false, entries: [], error: '' });
      return;
    }

    let active = true;
    supabase
      .from('contest_entries')
      .select('id,contest_id,project_id,projects(id,title,author_id,thumbnail:code->>thumbnail,profiles(username))')
      .eq('contest_id', contest.id)
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setContestEntryData({
          hasLoaded: true,
          entries: queryError ? [] : data ?? [],
          error: queryError?.message ?? '',
        });
      })
      .catch(queryError => {
        if (!active) return;
        setContestEntryData({
          hasLoaded: true,
          entries: [],
          error: queryError instanceof Error ? queryError.message : String(queryError),
        });
      });
    return () => { active = false; };
  }, [project?.id, contestData, contestEntryRevision]);

  return (
    <>
      <section className="project-spin-offs contest-entries-section">
        <div className="spin-offs-intro">
          <p>Programs submitted to this contest.</p>
          {session && contestIsActive
            ? <button className="button-primary" type="button" onClick={() => setEntryModalOpen(true)}>Submit entry</button>
            : <p className="state-message">
              {!session
                ? 'Sign in to submit an entry.'
                : contestData.contest?.start_date && contestNow < new Date(contestData.contest?.start_date).getTime()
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
        {!contestEntryData.hasLoaded && <ProjectSectionSkeleton cards label="Loading entries" />}
        {contestEntryData.hasLoaded && contestEntryData.error && <p className="state-message state-error" role="alert">{contestEntryData.error}</p>}
        {contestEntryData.hasLoaded && !contestEntryData.error && entries.length === 0 && <p className="state-message">No entries yet.</p>}
        {contestEntryData.hasLoaded && !contestEntryData.error && entries.length > 0 && (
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
      {entryModalOpen && contestData.hasLoaded && (
        <ContestEntryModal
          contest={contestData.contest}
          entries={entries}
          session={session}
          open={entryModalOpen}
          onClose={() => setEntryModalOpen(false)}
          refreshEntries={() => setContestEntryRevision(value => value + 1)}
        />
      )}
    </>
  );
}