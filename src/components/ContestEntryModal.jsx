import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export default function ContestEntryModal({
  contest,
  entries,
  session,
  open,
  onClose,
  refreshEntries,
}) {
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [projectsError, setProjectsError] = useState('');
  const [actionError, setActionError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Get the projects for submitting
  useEffect(() => {
    if (!open) return;
    setSearch('');
    setSelectedProjectId('');
    setActionError('');

    if (!session?.user.id) {
      setProjects([]);
      setProjectsError('Sign in to submit a project.');
      return;
    }

    let active = true;
    setLoadingProjects(true);
    setProjectsError('');
    supabase
      .from('projects')
      .select('id,title,thumbnail:code->>thumbnail')
      .eq('author_id', session.user.id)
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        setLoadingProjects(false);
        if (error) {
          setProjects([]);
          setProjectsError(error.message);
        } else {
          setProjects(data ?? []);
        }
      });

    return () => { active = false; };
  }, [open, session?.user.id]);

  function closeModal() {
    if (submitting) return;
    onClose?.();
  }

  async function submitEntry(event) {
    event.preventDefault();
    if (submitting || !contest?.id) return;
    const now = Date.now();
    
    // Bunch of error checking
    if (contest.start_date && now < new Date(contest.start_date).getTime()) {
      setActionError('This contest is not open for entries yet.');
      return;
    }
    if (contest.end_date && now > new Date(contest.end_date).getTime()) {
      setActionError('This contest is no longer accepting entries.');
      return;
    }
    if (!session?.user.id) {
      setActionError('Sign in to submit a project.');
      return;
    }
    if (!selectedProjectId) {
      setActionError('Select a project to submit.');
      return;
    }

    // Submit the entry
    setSubmitting(true);
    setActionError('');
    const { error } = await supabase
      .from('contest_entries')
      .insert({
        id: crypto.randomUUID(),
        contest_id: contest.id,
        project_id: selectedProjectId,
      });
    setSubmitting(false);

    if (error) {
      setActionError(error.message);
      return;
    }
    closeModal();
    refreshEntries?.();
  }

  if (!open) return null;

  const filteredProjects = projects.filter(project =>
    project.title?.toLowerCase().includes(search.trim().toLowerCase())
  );
  const visibleProjects = search.trim()
    ? filteredProjects
    : filteredProjects.slice(0, 9);

  return (
    <div
      className="contest-entry-backdrop"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) closeModal();
      }}
    >
      <section className="contest-entry-modal" role="dialog" aria-modal="true" aria-labelledby="contest-entry-title">
        <div className="contest-entry-heading">
          <h2 id="contest-entry-title">Submit to {contest.title || 'contest'}</h2>
          <button
            className="contest-entry-close"
            type="button"
            aria-label="Close"
            disabled={submitting}
            onClick={closeModal}
          >
            ✕
          </button>
        </div>
        <form className="contest-entry-form" onSubmit={submitEntry}>
          <label className="contest-entry-search">
            <span>Search your programs</span>
            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search published projects"
            />
          </label>
          {loadingProjects && <p className="state-message">Loading projects...</p>}
          {projectsError && <p className="state-message state-error" role="alert">{projectsError}</p>}
          {!loadingProjects && !projectsError && visibleProjects.length === 0 && (
            <p className="state-message">
              {projects.length ? 'No matching projects.' : 'You need a published project first.'}
            </p>
          )}
          {!loadingProjects && !projectsError && visibleProjects.length > 0 && (
            <div className="contest-entry-projects" role="radiogroup" aria-label="Project to submit">
              {visibleProjects.map(project => {
                const alreadySubmitted = entries?.some(entry => entry.project_id === project.id);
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
                );
              })}
            </div>
          )}
          {actionError && <p className="state-message state-error" role="alert">{actionError}</p>}
          {!search.trim() && projects.length > 9 && (
            <p className="state-message contest-message">
              Showing 9 most recent projects. Search to find older projects.
            </p>
          )}
          <div className="contest-entry-actions">
            <button className="button-secondary" type="button" disabled={submitting} onClick={closeModal}>
              Cancel
            </button>
            <button className="button-primary" type="submit" disabled={submitting || !selectedProjectId}>
              {submitting ? 'Submitting...' : 'Submit entry'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
