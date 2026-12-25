/**
 * A project page: editor, discussion, spin-offs, contributors and settings.
 * @module pages/Project
 */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import CodeEditor from '../components/CodeEditor/main';
import ProjectHeaderActions from '../components/ProjectHeaderActions';
import { useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { contentId, contentRequest } from '../lib/content-api';
import { getPublishedProjectCode } from '../lib/project-storage';
import { loadProject, ProjectNotFoundError } from '../lib/loadProject';
import NotFound from './NotFound';
import CloverLoading from '../components/CloverLoading';
import { useProfileStatus } from '../App';
import ProfileAvatar from '../components/ProfileAvatar';
import '../styles/project-skeleton.css';
import handleSubscribe from './profile/subscribe';

// Comments, documentation and other tabs download after the program, so they never hold it up.
const ProjectLowerSection = lazy(() => import('./project-editor/ProjectLowerSection'));

/**
 * @param {Object|Object[]} profiles
 * @returns {Object}
 * @function getProfile
 * @memberof module:pages/Project~
 */
function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

/**
 * Checks that a loaded row has a usable code format.
 * @param {*} value
 * @returns {boolean}
 * @function isProjectRecord
 * @memberof module:pages/Project~
 */
function isProjectRecord(value) {
  if (!value || typeof value !== 'object') return false;
  const project = value;
  if (typeof project.id !== 'string' || typeof project.title !== 'string') return false;
  if (typeof project.author_id !== 'string' || typeof project.is_published !== 'boolean') return false;
  if (!project.code || typeof project.code !== 'object') return false;
  const code = project.code;
  if (code.format === 'pjs') return typeof code.source === 'string';
  if (code.format === 'single') return typeof code.source === 'string';
  if (code.format === 'multifile') {
    return Array.isArray(code.files)
      && code.files.length > 0
      && code.files.every(file => file && typeof file.name === 'string' && typeof file.content === 'string');
  }
  return typeof code.html === 'string' && typeof code.css === 'string' && typeof code.js === 'string';
}

/**
 * The project page.
 * @function Project
 * @memberof module:pages/Project~
 */
export default function Project() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { session, loading: authLoading } = useAuth();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadedFor, setLoadedFor] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [loadRevision, setLoadRevision] = useState(0);
  const [error, setError] = useState('');
  const [projectTab, setProjectTab] = useState('documentation');
  const [documentationSection, setDocumentationSection] = useState();
  const [spinOffData, setSpinOffData] = useState({ key: '', projects: [], error: '' });
  const [contestData, setContestData] = useState({ key: '', contest: null, error: '' });
  const [contestEntryData, setContestEntryData] = useState({ key: '', entries: [], error: '' });
  const [contestEntryRevision, setContestEntryRevision] = useState(0);
  const [projectActionError, setProjectActionError] = useState('');
  const discussionSectionRef = useRef(null);
  const currentUserId = session?.user.id ?? null;
  const projectId = project?.id;
  const [supplementalProjectId, setSupplementalProjectId] = useState(null);
  const supplementalReady = Boolean(projectId && supplementalProjectId === projectId);
  // const votes = project?.votes ?? []; (contains users that )
  // const vote_count = votes.length || 0;
  const [votedProjectId, setVotedProjectId] = useState(null);
  const [starredProjectId, setStarredProjectId] = useState(null);
  const [starredSource, setStarredSource] = useState(null);
  const [starSaving, setStarSaving] = useState(false);
  const voted = Boolean(currentUserId && projectId && votedProjectId === projectId);
  const starred = Boolean(currentUserId && projectId && starredProjectId === projectId);
  const [subscribedAuthorId, setSubscribedAuthorId] = useState(null);
  const [authorSubscription, setAuthorSubscription] = useState(null);
  const [subscriptionSaving, setSubscriptionSaving] = useState(false);
  const authorId = project?.author_id;
  const subscribed = Boolean(currentUserId && authorId && subscribedAuthorId === authorId);
  const hasSpinOffData = spinOffData.key === projectId;

  const profile = useProfileStatus(session?.user?.id);

  useEffect(() => {
    if (!projectId) return;
    let timer;
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => setSupplementalProjectId(projectId), 0);
    });
    return () => { window.cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [projectId]);

  useEffect(() => {
    if (!supplementalReady || !project?.detailsLoading) return;
    let active = true;
    const timeout = window.setTimeout(() => {
      active = false;
      setProject(current => current?.id === projectId ? { ...current, detailsLoading: false } : current);
    }, 10000);
    const ids = [...new Set([project.author_id, ...(project.project_contributors ?? []).map(item => item.user_id)])];
    supabase.from('profiles').select('id,username,avatar_url,project_moderators(role)').in('id', ids)
      .then(({ data }) => {
        if (!active) return;
        window.clearTimeout(timeout);
        const profiles = new Map((data ?? []).map(profile => [profile.id, profile]));
        setProject(current => current?.id !== projectId ? current : ({
          ...current, detailsLoading: false, profiles: profiles.get(current.author_id) ?? null,
          project_contributors: (current.project_contributors ?? []).map(item => ({ ...item, profiles: profiles.get(item.user_id) ?? null })),
        }));
      }).catch(() => {
        window.clearTimeout(timeout);
        if (active) setProject(current => current?.id === projectId ? { ...current, detailsLoading: false } : current);
      });
    return () => { active = false; window.clearTimeout(timeout); };
  }, [supplementalReady, projectId, project?.detailsLoading, project?.author_id, project?.project_contributors]);

  useEffect(() => {
    if (authLoading) return;
    let active = true;

    /**
     * Loads the project, showing not found where appropriate.
     * @function fetchProject
     * @memberof module:pages/Project~
     */
    async function fetchProject() {
      setLoading(true);
      setError('');
      setNotFound(false);
      setProject(null);
      try {
        const loaded = await loadProject(supabase, id, currentUserId, undefined, {
          deferDetails: true, prefetchCode: getPublishedProjectCode,
        });
        if (!active) return;
        if (!isProjectRecord(loaded)) throw new Error('This project has invalid code.');
        setProjectTab(loaded.is_published ? 'discussion' : 'documentation');
        setProject(loaded);
      } catch (loadError) {
        if (!active) return;
        if (loadError instanceof ProjectNotFoundError) setNotFound(true);
        else setError(loadError instanceof Error ? loadError.message : String(loadError));
      } finally {
        if (active) {
          setLoadedFor(`${id}:${currentUserId ?? 'guest'}:${loadRevision}`);
          setLoading(false);
        }
      }
    }

    void fetchProject();
    return () => { active = false; };
  }, [authLoading, id, currentUserId, loadRevision]);

  useEffect(() => {
    if (!supplementalReady || projectTab !== 'spin-offs') return;
    let active = true;

    supabase.from('projects')
      .select('id,title,author_id,created_at,thumbnail:code->>thumbnail,profiles(username)')
      .eq('parent_project_id', projectId)
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setSpinOffData({
          key: projectId,
          projects: queryError ? [] : data ?? [],
          error: queryError?.message ?? '',
        });
      })
      .catch(loadError => {
        if (!active) return;
        setSpinOffData({
          key: projectId,
          projects: [],
          error: loadError instanceof Error ? loadError.message : String(loadError),
        });
      });

    return () => { active = false; };
  }, [projectId, projectTab, supplementalReady]);

  useEffect(() => {
    if (!supplementalReady) return;
    let active = true;
    setContestData({ key: projectId, contest: null, error: '' });

    supabase
      .from('contests')
      .select('id,rules,status,description,project_id,start_date,end_date,created_at')
      .eq('project_id', projectId)
      .maybeSingle()
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setContestData({
          key: projectId,
          contest: queryError ? null : data,
          error: queryError?.message ?? '',
        });
      })
      .catch(queryError => {
        if (!active) return;
        setContestData({
          key: projectId,
          contest: null,
          error: queryError instanceof Error ? queryError.message : String(queryError),
        });
      });

    return () => { active = false; };
  }, [projectId, supplementalReady]);

  useEffect(() => {
    const contest = contestData.key === projectId ? contestData.contest : null;
    if (!supplementalReady || projectTab !== 'entries') return;
    if (!contest?.id) {
      setContestEntryData({ key: projectId ?? '', entries: [], error: '' });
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
          key: contest.id,
          entries: queryError ? [] : data ?? [],
          error: queryError?.message ?? '',
        });
      })
      .catch(queryError => {
        if (!active) return;
        setContestEntryData({
          key: contest.id,
          entries: [],
          error: queryError instanceof Error ? queryError.message : String(queryError),
        });
      });

    return () => { active = false; };
  }, [projectId, contestData, contestEntryRevision, supplementalReady, projectTab]);

  useEffect(() => {
    if (!supplementalReady || !project?.is_published) return;
    let active = true;
    contentRequest(`/api/v2/projects/${contentId(projectId)}/vote`, { session })
      .then(data => {
        if (!active) return;
        setVotedProjectId(data.viewerVoted ? projectId : null);
        setProject(current => current?.id === projectId
          ? { ...current, vote_count: data.count } : current);
      }).catch(() => {});
    return () => { active = false; };
  }, [projectId, session, project?.is_published, supplementalReady]);

  useEffect(() => {
    if (!supplementalReady || !currentUserId) return;
    let active = true;
    Promise.all([
      supabase.from('project_favorites').select('project_id')
        .eq('project_id', projectId).eq('user_id', currentUserId).maybeSingle(),
      contentRequest(`/api/v2/projects/${contentId(projectId)}/favorite`, { session }),
    ]).then(([old, fresh]) => {
      if (!active) return;
      setStarredProjectId(old.data || fresh.viewerFavorite ? projectId : null);
      setStarredSource(old.data ? 'legacy' : fresh.viewerFavorite ? 'v2' : null);
    }).catch(() => {});
    return () => { active = false; };
  }, [projectId, currentUserId, session, supplementalReady]);
  useEffect(() => {
    if (!supplementalReady || !authorId) return;
    let active = true;
    const timeout = window.setTimeout(() => {
      active = false;
      setAuthorSubscription({ authorId, count: null });
    }, 10000);

    contentRequest(`/api/v2/profiles/${contentId(authorId)}/subscription`, { session })
      .then(data => {
        if (active) {
          window.clearTimeout(timeout);
          setSubscribedAuthorId(data.viewerSubscribed ? authorId : null);
          setAuthorSubscription({ authorId, count: data.subscriberCount ?? null });
        }
      }).catch(() => {
        window.clearTimeout(timeout);
        if (active) setAuthorSubscription({ authorId, count: null });
      });

    return () => { active = false; window.clearTimeout(timeout); };
  }, [authorId, currentUserId, session, supplementalReady]);

  /**
   * Opens the login page.
   * @function startDiscussionSignIn
   * @memberof module:pages/Project~
   */
  function startDiscussionSignIn() {
    navigate('/login');
  }

  async function subscribeToAuthor() {
    if (!session) { startDiscussionSignIn(); return; }
    if (subscriptionSaving || subscribed || currentUserId === authorId) return;
    setSubscriptionSaving(true);
    try {
      await handleSubscribe(session, { id: authorId }, supabase,
        count => setAuthorSubscription({ authorId, count }),
        value => setSubscribedAuthorId(value ? authorId : null));
    } finally {
      setSubscriptionSaving(false);
    }
  }

  /**
   * Adds or removes a favorite. Older favorites are read-only.
   * @function toggleStar
   * @memberof module:pages/Project~
   */
  async function toggleStar() {
    if (!project || starSaving) return;
    if (!session) {
      startDiscussionSignIn();
      return;
    }

    setStarSaving(true);
    setProjectActionError('');

    try {
      if (starred && starredSource === 'legacy') {
        throw new Error('Older favorites are temporarily read-only. Your saved program is preserved.');
      } else {
        await contentRequest(`/api/v2/projects/${contentId(project.id)}/favorite`, {
          method: starred ? 'DELETE' : 'PUT', session,
        });
      }
      setStarredProjectId(starred ? null : project.id);
      setStarredSource(starred ? null : 'v2');
    } catch (error) {
      setProjectActionError(error.message);
    }
    setStarSaving(false);
  }

  /**
   * Votes once, locking the button before the server confirms.
   * @function voteUpProject
   * @memberof module:pages/Project~
   */
  async function voteUpProject() {
    if (!project) return;
    if (!session) {
      startDiscussionSignIn();
      return;
    }
    if (voted) return;

    // Optimistic: the button locks right away, then we confirm with the database
    setVotedProjectId(project.id);
    try {
      const updated = await contentRequest(`/api/v2/projects/${contentId(project.id)}/vote`, {
        method: 'PUT', session,
      });
      setProject(current => current && ({ ...current, vote_count: updated.count }));
    } catch (voteError) {
      setVotedProjectId(null);
      setProjectActionError(voteError.message);
    }
  }

  /**
   * Switches to the help tab and scrolls to it.
   * @function openHelpRequests
   * @memberof module:pages/Project~
   */
  function openHelpRequests() {
    //setDiscussionTab('help');
    //setReplyTo(null);
    //setCommentText('');
    //setReplyText('');
    //setProjectActionError('');
    window.requestAnimationFrame(() => {
      discussionSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  if (authLoading || loading || loadedFor !== `${id}:${currentUserId ?? 'guest'}:${loadRevision}`) {
    return <main className="project-page"><CloverLoading label="Loading project…" /></main>;
  }
  if (notFound) return <NotFound />;
  if (error || !project) {
    return (
      <main className="project-page">
        <section className="project-error">
          <h1>Unavailable</h1>
          <p role="alert">{error || 'This project doesn’t exist or isn’t available to you.'}</p>
          <button className="button-secondary" type="button" onClick={() => setLoadRevision(value => value + 1)}>Try again</button>
          <Link className="button-primary" to="/">Browse</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="project-page">
      <CodeEditor
        onDocumentationSectionChange={setDocumentationSection}
        project={project}
        setProject={setProject}
        projectTab={projectTab}
        setProjectTab={setProjectTab}
        currentUserId={currentUserId}
        openHelpRequests={openHelpRequests}
        headingActions={project.is_published && <ProjectHeaderActions
          project={project} isAuthor={currentUserId === authorId} voted={voted} voteCount={project.vote_count ?? 0}
          onVote={voteUpProject} starred={starred} starSaving={starSaving} starredSource={starredSource} onStar={toggleStar}
        />}
        authorSubscription={<>
          {authorSubscription?.authorId !== authorId ? <span role="status" aria-label="Loading subscribers" aria-busy="true">
            <span className="loading project-subscribers-placeholder" aria-hidden="true" />
          </span> : <span className="project-author-subscribers">
            {authorSubscription.count === null ? 'Subscribers unavailable'
              : `${authorSubscription.count.toLocaleString()} ${authorSubscription.count === 1 ? 'subscriber' : 'subscribers'}`}
          </span>}
          {currentUserId !== authorId && (authorSubscription?.authorId !== authorId
            ? <span className="loading project-subscribe-placeholder" aria-hidden="true" />
            : <button type="button" className="button-primary project-author-subscribe"
            onClick={subscribeToAuthor} disabled={subscriptionSaving || subscribed}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
            </svg>
            {subscriptionSaving ? 'Subscribing…' : subscribed ? 'Subscribed' : 'Subscribe'}
          </button>)}
        </>}
        contestRules={contestData.key === projectId ? contestData.contest?.rules : null}
      />
      {projectActionError && <p className="discussion-error" role="alert">{projectActionError}</p>}

      <Suspense fallback={null}>
        <ProjectLowerSection
          documentationSection={documentationSection}
          isNew={false}
          isPublished={project.is_published}
          identity={{ project, session, profile }}
          tabs={{ projectTab, setProjectTab }}
          discussion={{
            discussionSectionRef,
            startDiscussionSignIn,
          }}
          spinOffs={{ hasSpinOffData, spinOffData }}
          contest={{
            contest: contestData.key === projectId ? contestData.contest : null,
            entries: contestEntryData.key === contestData.contest?.id ? contestEntryData.entries : [],
            hasEntriesData: contestEntryData.key === contestData.contest?.id,
            entriesError: contestEntryData.key === contestData.contest?.id ? contestEntryData.error : '',
            refreshEntries: () => setContestEntryRevision(value => value + 1),
          }}
        />
      </Suspense>
    </main>
  );
}
