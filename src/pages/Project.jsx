/**
 * A project page: editor, discussion, spin-offs, contributors and settings.
 * @module pages/Project
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import CodeEditor from '../components/CodeEditor/main';
import ProjectHeaderActions from '../components/ProjectHeaderActions';
import { useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { contentId, contentRequest } from '../lib/content-api';
import { loadProjectComments } from '../lib/community-comments';
import { loadProject, ProjectNotFoundError } from '../lib/loadProject';
import NotFound from './NotFound';
import CloverLoading from '../components/CloverLoading';
import { useProfileStatus } from '../App';
import ProfileAvatar from '../components/ProfileAvatar';
import ProjectLowerSection from './project-editor/ProjectLowerSection';
import '../styles/project-skeleton.css';
import handleSubscribe from './profile/subscribe';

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
  const [discussionTab, setDiscussionTab] = useState('tips_thanks');
  const [projectTab, setProjectTab] = useState('documentation');
  const [documentationSection, setDocumentationSection] = useState();
  const [spinOffData, setSpinOffData] = useState({ key: '', projects: [], error: '' });
  const [contestData, setContestData] = useState({ key: '', contest: null, error: '' });
  const [contestEntryData, setContestEntryData] = useState({ key: '', entries: [], error: '' });
  const [contestEntryRevision, setContestEntryRevision] = useState(0);
  const [projectActionError, setProjectActionError] = useState('');
  const [discussionRefresh, setDiscussionRefresh] = useState(0);
  const [moderatorCheck, setModeratorCheck] = useState({ userId: null, isModerator: false, error: '' });
  const [collabOpen, setCollabOpen] = useState(false);
  const [contributorUsername, setContributorUsername] = useState('');
  const [contributorSuggestions, setContributorSuggestions] = useState([]);
  const [contributorSuggestionIndex, setContributorSuggestionIndex] = useState(0);
  const [contributorLookupError, setContributorLookupError] = useState('');
  const [contributors, setContributors] = useState([]);
  const [collabSaving, setCollabSaving] = useState(false);
  const [collabError, setCollabError] = useState('');
  const [collabStatus, setCollabStatus] = useState('');
  const userInfoCache = useRef({}); // Cache for storing user info on discussions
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
  const canDiscuss = Boolean(project?.is_published);
  // Excludes discussionRefresh so the current comments stay visible while they reload.
  const discussionKey = `${projectId ?? ''}:${discussionTab}`;
  const hasDiscussionData = discussionData.key === discussionKey;
  const hasSpinOffData = spinOffData.key === projectId;
  const commentsLoading = Boolean(projectId && canDiscuss && !hasDiscussionData);
  const discussionLoadError = hasDiscussionData ? discussionData.error : '';
  const isModerator = Boolean(currentUserId && moderatorCheck.userId === currentUserId && moderatorCheck.isModerator);
  const moderatorError = currentUserId && moderatorCheck.userId === currentUserId ? moderatorCheck.error : '';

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
    const query = contributorUsername.trim().replace(/^@/, '');
    if (!collabOpen || query.length === 0) {
      return;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const pattern = query.replace(/[\\%_]/g, '\\$&');
        const { data, error } = await supabase
          .from('profiles')
          .select('id,username,avatar_url')
          .ilike('username', `${pattern}%`)
          .order('username')
          .limit(8);

        if (active) {
          const unavailableIds = new Set([
            project.author_id,
            ...contributors.map(contributor => contributor.id),
          ]);
          setContributorSuggestions(error
            ? []
            : (data ?? []).filter(profile => !unavailableIds.has(profile.id)));
          setContributorLookupError(error?.message ?? '');
          setContributorSuggestionIndex(0);
        }
      } catch {
        if (active) {
          setContributorSuggestions([]);
          setContributorLookupError('Could not load username suggestions.');
        }
      }
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [collabOpen, contributorUsername, contributors, project?.author_id]);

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
        const loaded = await loadProject(supabase, id, currentUserId, undefined, { deferDetails: true });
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
    if (!currentUserId) return;
    let active = true;

    supabase.rpc('is_project_moderator')
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setModeratorCheck({
          userId: currentUserId,
          isModerator: data === true,
          error: queryError?.message ?? '',
        });
      })
      .catch(checkError => {
        if (active) {
          setModeratorCheck({
            userId: currentUserId,
            isModerator: false,
            error: checkError instanceof Error ? checkError.message : String(checkError),
          });
        }
      });

    return () => { active = false; };
  }, [currentUserId]);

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
    setDiscussionTab('help');
    //setReplyTo(null);
    //setCommentText('');
    //setReplyText('');
    setProjectActionError('');
    window.requestAnimationFrame(() => {
      discussionSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /**
   * Opens the contributors dialog for the owner or a contributor.
   * @function openCollab
   * @memberof module:pages/Project~
   */
  async function openCollab() {
    const isOwner = Boolean(project && currentUserId === project.author_id);
    const isContributor = Boolean(project?.project_contributors?.some(contributor =>
      contributor.user_id === currentUserId));
    if (!project || (!isOwner && !isContributor)) return;
    setContributorUsername('');
    setContributorSuggestions([]);
    setCollabError('');
    setCollabStatus('');
    setCollabOpen(true);

    const { data, error } = await supabase
      .from('project_contributors')
      .select('user_id,profiles(id,username,avatar_url)')
      .eq('project_id', project.id)
      .order('created_at', { ascending: true });

    if (error) {
      setCollabError(error.message);
      setContributors([]);
    } else {
      const profiles = (data ?? []).map(contributor => getProfile(contributor.profiles)).filter(Boolean);
      setContributors(isOwner
        ? profiles
        : profiles.filter(contributor => contributor.id === currentUserId));
    }
  }

  /**
   * Closes the contributors dialog unless saving.
   * @function closeCollab
   * @memberof module:pages/Project~
   */
  function closeCollab() {
    if (!collabSaving) {
      setCollabOpen(false);
      setContributorSuggestions([]);
      setContributorLookupError('');
    }
  }

  /**
   * @param {Object} profile
   * @function chooseContributor
   * @memberof module:pages/Project~
   */
  function chooseContributor(profile) {
    setContributorUsername(`@${profile.username}`);
    setContributorSuggestions([]);
  }

  /**
   * Keyboard control of username suggestions.
   * @param {KeyboardEvent} event
   * @function handleContributorKeyDown
   * @memberof module:pages/Project~
   */
  function handleContributorKeyDown(event) {
    if (!contributorSuggestions.length) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setContributorSuggestionIndex(index => (index + 1) % contributorSuggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setContributorSuggestionIndex(index =>
        (index + contributorSuggestions.length - 1) % contributorSuggestions.length);
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      chooseContributor(contributorSuggestions[contributorSuggestionIndex]);
    } else if (event.key === 'Escape') {
      setContributorSuggestions([]);
    }
  }

  /**
   * Owner only.
   * @param {Event} event
   * @function addContributor
   * @memberof module:pages/Project~
   */
  async function addContributor(event) {
    event.preventDefault();
    const username = contributorUsername.trim().replace(/^@/, '');
    if (!username) return;
    if (!session || currentUserId !== project.author_id) {
      setCollabError('Only the project owner can add contributors.');
      return;
    }

    setCollabSaving(true);
    setCollabError('');
    setCollabStatus('');

    try {
      const pattern = username.replace(/[\\%_]/g, '\\$&');
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('id,username,avatar_url')
        .ilike('username', pattern)
        .maybeSingle();

      if (profileError) throw new Error(profileError.message);
      if (!profile) throw new Error(`No user named @${username} was found.`);
      if (profile.id === project.author_id) throw new Error('The project owner is already a contributor.');
      if (contributors.some(contributor => contributor.id === profile.id)) {
        throw new Error(`@${profile.username} is already a contributor.`);
      }

      await contentRequest(`/api/v2/projects/${contentId(project.id)}/invitations`, {
        method: 'POST', session, body: { recipientId: profile.id },
      });
      setCollabStatus(`Invitation sent to @${profile.username}.`);
      setContributorUsername('');
      setContributorSuggestions([]);
    } catch (addError) {
      setCollabError(addError instanceof Error ? addError.message : String(addError));
    } finally {
      setCollabSaving(false);
    }
  }

  /**
   * The owner can remove anyone; contributors can remove themselves.
   * @param {string} profileId
   * @function removeContributor
   * @memberof module:pages/Project~
   */
  async function removeContributor(profileId) {
    if (!session) return;
    const isOwner = currentUserId === project.author_id;
    if (!isOwner && profileId !== currentUserId) return;
    setCollabSaving(true);
    setCollabError('');

    const { error } = await supabase
      .from('project_contributors')
      .delete()
      .eq('project_id', project.id)
      .eq('user_id', profileId);

    if (error) {
      setCollabError(error.message);
    } else {
      setContributors(current => current.filter(contributor => contributor.id !== profileId));
      setProject(current => current ? {
        ...current,
        project_contributors: (current.project_contributors ?? []).filter(contributor =>
          getProfile(contributor.profiles)?.id !== profileId),
      } : current);
      if (profileId === currentUserId) {
        setCollabStatus('You are no longer a contributor to this project.');
      } else {
        setCollabStatus('Contributor removed.');
      }
    }
    setCollabSaving(false);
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
      {collabOpen && (
        <div
          className="project-settings-backdrop"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeCollab();
          }}
        >
          <section
            className="project-settings-modal project-collab-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-collab-title"
          >
            <div className="project-settings-heading">
              <h2 id="project-collab-title">Manage contributors</h2>
              <button
                className="discrete-btn project-settings-close"
                type="button"
                aria-label="Close contributors"
                onClick={closeCollab}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className="project-settings-form">
              {currentUserId === project.author_id && (
                <form onSubmit={addContributor}>
                  <label htmlFor="project-collab-username">Add contributor</label>
                  <div className="project-collab-input">
                    <div className="project-collab-input-row">
                      <input
                        id="project-collab-username"
                        type="text"
                        value={contributorUsername}
                        onChange={event => {
                          setContributorUsername(event.target.value);
                          setContributorSuggestions([]);
                          setContributorLookupError('');
                        }}
                        onKeyDown={handleContributorKeyDown}
                        placeholder="@username"
                        autoComplete="off"
                        disabled={collabSaving}
                      />
                      <button className="button-primary" type="submit" disabled={collabSaving}>
                        {collabSaving ? 'Adding…' : 'Add'}
                      </button>
                    </div>
                    {contributorLookupError && (
                      <p className="project-settings-error" role="alert">
                        Couldn’t load username suggestions: {contributorLookupError}
                      </p>
                    )}
                    {contributorSuggestions.length > 0 && (
                      <div className="project-collab-suggestions" role="listbox" aria-label="Username suggestions">
                        {contributorSuggestions.map((profile, index) => (
                          <button
                            aria-selected={index === contributorSuggestionIndex}
                            className={`project-collab-suggestion${index === contributorSuggestionIndex ? ' is-active' : ''}`}
                            type="button"
                            role="option"
                            key={profile.id}
                            onMouseDown={event => event.preventDefault()}
                            onMouseEnter={() => setContributorSuggestionIndex(index)}
                            onClick={() => chooseContributor(profile)}
                          >
                            <ProfileAvatar avatarUrl={profile.avatar_url} size="small" />
                            <span>@{profile.username}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </form>
              )}

              {collabError && <p className="project-settings-error" role="alert">{collabError}</p>}
              {collabStatus && <p className="project-collab-status" role="status">{collabStatus}</p>}

              <div className="project-collab-list" aria-label="Current contributors">
                {contributors.length === 0 ? (
                  <p className="project-collab-empty">No contributors yet.</p>
                ) : contributors.map(contributor => (
                  <div className="project-collab-person" key={contributor.id}>
                    <span>@{contributor.username || 'member'}</span>
                    {(currentUserId === project.author_id || contributor.id === currentUserId) && (
                      <button
                        className="discrete-btn project-collab-remove"
                        type="button"
                        onClick={() => removeContributor(contributor.id)}
                        disabled={collabSaving}
                        aria-label={currentUserId === project.author_id ? `Remove @${contributor.username || 'member'} as a contributor` : 'Leave this project'}
                      >
                        {currentUserId === project.author_id ? 'Remove' : 'Leave'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      <CodeEditor
        onDocumentationSectionChange={setDocumentationSection}
        project={project}
        setProject={setProject}
        projectTab={projectTab}
        setProjectTab={setProjectTab}
        currentUserId={currentUserId}
        openHelpRequests={openHelpRequests}
        openCollab={openCollab}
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

      <ProjectLowerSection
        documentationSection={documentationSection}
        isNew={false}
        isPublished={project.is_published}
        identity={{ project, session, profile }}
        tabs={{ projectTab, setProjectTab }}
        discussion={{
          discussionData,
          setDiscussionRefresh,
          discussionSectionRef,
          discussionTab,
          setDiscussionTab,
          moderatorError,
          discussionLoadError,
          commentsLoading,
          startDiscussionSignIn,
          isModerator,
          userInfoCache,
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
    </main>
  );
}
