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
import { loadProjectComments } from '../lib/community-comments';
import { saveCommentVote } from '../lib/comment-votes';
import { createComment, removeComment, updateComment, setCommentPin } from '../lib/comment-actions';
import { deleteProjectCode, getPublishedProjectCode } from '../lib/project-storage';
import { loadProject, ProjectNotFoundError } from '../lib/loadProject';
import NotFound from './NotFound';
import CloverLoading from '../components/CloverLoading';
import { saveProjectSettings } from '../lib/projectSettings';
import { useProfileStatus } from '../App';
import FlagForm from '../components/FlagForm'
import ProfileAvatar from '../components/ProfileAvatar';
import '../styles/project-skeleton.css';
import {
  getCanvasDimension,
  isValidCanvasDimension,
  MIN_CANVAS_DIMENSION,
  MAX_CANVAS_DIMENSION,
} from '../lib/canvasDimensions';
import handleSubscribe from './profile/subscribe';

// Comments, documentation and other tabs download after the program, so they never hold it up.
const ProjectLowerSection = lazy(() => import('./project-editor/ProjectLowerSection'));

const discussionTabs = [
  { id: 'help', label: 'Help Requests' },
  { id: 'questions', label: 'Questions' },
  { id: 'tips_thanks', label: 'Comments' },
];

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
 * Groups comments under their top-level comment. Threads with pinned replies sort those first.
 * @param {Object[]} comments
 * @returns {Object[]}
 * @function buildThreads
 * @memberof module:pages/Project~
 */
function buildThreads(comments) {
  const threads = comments.map(comment => ({ ...comment, replies: [] }));
  const byId = new Map(threads.map(comment => [comment.id, comment]));
  const roots = [];

  for (const comment of threads) {
    let root = comment;
    const visited = new Set();
    while (root.parent_id && byId.has(root.parent_id) && !visited.has(root.id)) {
      visited.add(root.id);
      root = byId.get(root.parent_id);
    }

    if (root.id === comment.id) roots.push(comment);
    else root.replies.push(comment);
  }

  /**
   * @param {Object} comment
   * @returns {boolean}
   * @function containsPinned
   * @memberof module:pages/Project~
   */
  function containsPinned(comment) {
    return comment.is_pinned || comment.replies.some(containsPinned);
  }

  /**
   * Pinned first, then oldest.
   * @param {Object} comment
   * @function sortReplies
   * @memberof module:pages/Project~
   */
  function sortReplies(comment) {
    comment.replies.sort((left, right) => {
      const leftPinned = containsPinned(left);
      const rightPinned = containsPinned(right);
      if (leftPinned !== rightPinned) return leftPinned ? -1 : 1;
      return new Date(left.created_at).getTime() - new Date(right.created_at).getTime();
    });
    comment.replies.forEach(sortReplies);
  }

  roots.forEach(sortReplies);
  return roots;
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
  const [discussionData, setDiscussionData] = useState({ key: '', comments: [], error: '' });
  const [spinOffData, setSpinOffData] = useState({ key: '', projects: [], error: '' });
  const [contestData, setContestData] = useState({ key: '', contest: null, error: '' });
  const [contestEntryData, setContestEntryData] = useState({ key: '', entries: [], error: '' });
  const [contestEntryRevision, setContestEntryRevision] = useState(0);
  const [commentSort, setCommentSort] = useState('recent');
  const [commentText, setCommentText] = useState('');
  const [replyText, setReplyText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [discussionActionError, setDiscussionActionError] = useState('');
  const [discussionRefresh, setDiscussionRefresh] = useState(0);
  const [moderatorCheck, setModeratorCheck] = useState({ userId: null, isModerator: false, error: '' });
  const [submittingComment, setSubmittingComment] = useState(false);
  const [pendingVote, setPendingVote] = useState('');
  const [deletingCommentId, setDeletingCommentId] = useState('');
  const [editingCommentId, setEditingCommentId] = useState('');
  const [editingCommentText, setEditingCommentText] = useState('');
  const [submittingEdit, setSubmittingEdit] = useState(false);
  const [pendingPinId, setPendingPinId] = useState('');
  const [settingOpen, setSettingOpen] = useState(false);
  const [settingTitle, setSettingTitle] = useState('');
  const [settingPublished, setSettingPublished] = useState(false);
  const [settingHidden, setSettingHidden] = useState(false);
  const [settingTag, setSettingTag] = useState('other');
  const [settingCanvasWidth, setSettingCanvasWidth] = useState('400');
  const [settingCanvasHeight, setSettingCanvasHeight] = useState('400');
  const [settingSaving, setSettingSaving] = useState(false);
  const [settingDeleting, setSettingDeleting] = useState(false);
  const [settingError, setSettingError] = useState('');
  const [flagFormIsOpen, setFlagFormIsOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const [contributorUsername, setContributorUsername] = useState('');
  const [contributorSuggestions, setContributorSuggestions] = useState([]);
  const [contributorSuggestionIndex, setContributorSuggestionIndex] = useState(0);
  const [contributorLookupError, setContributorLookupError] = useState('');
  const [contributors, setContributors] = useState([]);
  const [collabSaving, setCollabSaving] = useState(false);
  const [collabError, setCollabError] = useState('');
  const [collabStatus, setCollabStatus] = useState('');
  const [userInfoCache] = useState({}); // Cache for storing user info on discussions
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
  const canStartHelpRequest = Boolean(currentUserId && project?.author_id === currentUserId);
  // Excludes discussionRefresh so the current comments stay visible while they reload.
  const discussionKey = `${projectId ?? ''}:${discussionTab}`;
  const hasDiscussionData = discussionData.key === discussionKey;
  const hasSpinOffData = spinOffData.key === projectId;
  const comments = hasDiscussionData ? discussionData.comments : [];
  const commentsLoading = Boolean(projectId && canDiscuss && !hasDiscussionData);
  const discussionLoadError = hasDiscussionData ? discussionData.error : '';
  const discussionError = discussionActionError || discussionLoadError;
  const isModerator = Boolean(currentUserId && moderatorCheck.userId === currentUserId && moderatorCheck.isModerator);
  const moderatorError = currentUserId && moderatorCheck.userId === currentUserId ? moderatorCheck.error : '';
  const isProjectOwner = Boolean(currentUserId && project?.author_id === currentUserId);
  const canPinComments = isProjectOwner;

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
    if (!settingOpen) return;

    /**
     * Closes settings on Escape unless saving.
     * @param {KeyboardEvent} event
     * @function handleEscape
     * @memberof module:pages/Project~
     */
    function handleEscape(event) {
      if (event.key === 'Escape' && !settingSaving) setSettingOpen(false);
    }

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [settingOpen, settingSaving]);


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
    if (!supplementalReady || !canDiscuss || projectTab !== 'discussion') return;
    let active = true;

    loadProjectComments(projectId, discussionTab, session)
      .then(comments => {
        if (!active) return;
        setDiscussionData({
          key: discussionKey,
          comments,
          error: '',
        });
      })
      .catch(loadError => {
        if (!active) return;
        setDiscussionData({
          key: discussionKey,
          comments: [],
          error: loadError instanceof Error ? loadError.message : String(loadError),
        });
      })
      .finally(() => {
        if (!active) return;
        // Kept pending until now so nobody can act on outdated comments.
        setPendingVote('');
        setDeletingCommentId('');
      });

    return () => { active = false; };
  }, [projectId, canDiscuss, discussionTab, discussionRefresh, discussionKey, session, supplementalReady, projectTab]);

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
      await startDiscussionSignIn();
      return;
    }

    setStarSaving(true);
    setDiscussionActionError('');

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
      setDiscussionActionError(error.message);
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
      await startDiscussionSignIn();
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
      setDiscussionActionError(voteError.message);
    }
  }

  /**
   * Posts a comment or reply after checking account status.
   * @param {Event} event
   * @param {boolean} [isReply]
   * @function submitComment
   * @memberof module:pages/Project~
   */
  async function submitComment(event, isReply = false) {
    event.preventDefault();
    if (!session) {
      await startDiscussionSignIn();
      return;
    }

    const body = (isReply ? replyText : commentText).trim();
    if (!body) return;
    setSubmittingComment(true);
    setDiscussionActionError('');

    try {
      if (!profile || profile.userId !== session.user.id) {
        setDiscussionActionError('Could not verify your account status. Please try again.');
        return;
      }
      if (profile.error) {
        setDiscussionActionError(`Could not verify your account status: ${profile.error}`);
        return;
      }
      if (profile.standing !== 'outstanding') {
        setDiscussionActionError('Your account is suspended or banned and cannot post right now.');
        return;
      }
      await createComment({
        projectId: project.id, parent: isReply ? replyTo : null,
        category: isReply && replyTo
          ? replyTo.category
          : discussionTab === 'tips_thanks' ? 'tips' : discussionTab,
        body, session, supabase, contentRequest,
      });
      if (isReply) {
        setReplyText('');
        setReplyTo(null);
      } else {
        setCommentText('');
      }
      setDiscussionRefresh(version => version + 1);
    } catch (insertError) {
      setDiscussionActionError(insertError instanceof Error ? insertError.message : String(insertError));
    } finally {
      setSubmittingComment(false);
    }
  }

  /**
   * @param {Object} comment
   * @param {number} value
   * @function voteOnComment
   * @memberof module:pages/Project~
   */
  async function voteOnComment(comment, value) {
    if (!session) {
      await startDiscussionSignIn();
      return;
    }

    setPendingVote(comment.id);
    setDiscussionActionError('');
    try {
      await saveCommentVote(comment, value, session, supabase, contentRequest);
      setDiscussionRefresh(version => version + 1);
    } catch (voteError) {
      setDiscussionActionError(voteError instanceof Error ? voteError.message : String(voteError));
      setPendingVote('');
    }

  }

  /**
   * For the author or a moderator, after confirmation.
   * @param {Object} comment
   * @function deleteComment
   * @memberof module:pages/Project~
   */
  async function deleteComment(comment) {
    if (!isModerator && comment.author_id !== currentUserId) return;
    if (!window.confirm('Delete this comment and its replies?')) return;

    setDeletingCommentId(comment.id);
    setDiscussionActionError('');
    try {
      await removeComment(comment, session, supabase, contentRequest);
      setDiscussionRefresh(version => version + 1);
    } catch (deleteError) {
      setDiscussionActionError(deleteError instanceof Error ? deleteError.message : String(deleteError));
      setDeletingCommentId('');
    }
  }

  /**
   * Starts editing your own comment.
   * @param {Object} comment
   * @function editComment
   * @memberof module:pages/Project~
   */
  async function editComment(comment) {
    if (comment.author_id !== currentUserId) return;
    setEditingCommentId(comment.id);
    setEditingCommentText(comment.body);
  }

  /**
   * Leaves edit mode.
   * @function cancelCommentEdit
   * @memberof module:pages/Project~
   */
  function cancelCommentEdit() {
    setEditingCommentId('');
    setEditingCommentText('');
  }

  /**
   * @param {Event} event
   * @param {Object} comment
   * @function submitCommentEdit
   * @memberof module:pages/Project~
   */
  async function submitCommentEdit(event, comment) {
    event.preventDefault();
    const body = editingCommentText.trim();
    if (!body || comment.author_id !== currentUserId) return;

    setSubmittingEdit(true);
    setDiscussionActionError('');
    try {
      await updateComment(comment, body, session, supabase, contentRequest);
      setDiscussionData(current => ({
        ...current,
        comments: current.comments.map(item => item.id === comment.id ? { ...item, body } : item),
      }));
      cancelCommentEdit();
      setDiscussionRefresh(version => version + 1);
    } catch (updateError) {
      setDiscussionActionError(updateError instanceof Error ? updateError.message : String(updateError));
    } finally {
      setSubmittingEdit(false);
    }
  }

  /**
   * @param {Object} comment
   * @function toggleCommentPin
   * @memberof module:pages/Project~
   */
  async function toggleCommentPin(comment) {
    if (!canPinComments) return;

    setPendingPinId(comment.id);
    setDiscussionActionError('');
    try {
      await setCommentPin(comment, session, supabase, contentRequest);
      setDiscussionRefresh(version => version + 1);
    } catch (pinError) {
      setDiscussionActionError(pinError instanceof Error ? pinError.message : String(pinError));
    } finally {
      setPendingPinId('');
    }
  }

  /**
   * Opens the reply form.
   * @param {Object} comment
   * @function replyToComment
   * @memberof module:pages/Project~
   */
  function replyToComment(comment) {
    if (!session) {
      void startDiscussionSignIn();
      return;
    }
    setReplyTo(comment);
    setReplyText('');
  }

  /**
   * Switches to the help tab and scrolls to it.
   * @function openHelpRequests
   * @memberof module:pages/Project~
   */
  function openHelpRequests() {
    setDiscussionTab('help');
    setReplyTo(null);
    setCommentText('');
    setReplyText('');
    setDiscussionActionError('');
    window.requestAnimationFrame(() => {
      discussionSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /**
   * Fills and opens the settings dialog.
   * @function openSettings
   * @memberof module:pages/Project~
   */
  function openSettings() {
    setSettingTitle(project.title);
    setSettingPublished(project.is_published);
    setSettingHidden(Boolean(project.is_hidden));
    setSettingTag(project.tags ?? 'other');
    setSettingCanvasWidth(String(getCanvasDimension(project.canvas_width ?? project.code?.canvasWidth)));
    setSettingCanvasHeight(String(getCanvasDimension(project.canvas_height ?? project.code?.canvasHeight)));
    setSettingError('');
    setSettingOpen(true);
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

  /**
   * Closes settings unless saving or deleting.
   * @function closeSettings
   * @memberof module:pages/Project~
   */
  function closeSettings() {
    if (!settingSaving && !settingDeleting) setSettingOpen(false);
  }

  /**
   * Validates and saves project settings. Owner only.
   * @param {Event} event
   * @function saveSettings
   * @memberof module:pages/Project~
   */
  async function saveSettings(event) {
    event.preventDefault();

    if (!session || currentUserId !== project.author_id) {
      setSettingError('Only the project owner can change these settings.');
      return;
    }

    if (!isValidCanvasDimension(settingCanvasWidth) || !isValidCanvasDimension(settingCanvasHeight)) {
      setSettingError(`Canvas width and height must be whole numbers from ${MIN_CANVAS_DIMENSION} to ${MAX_CANVAS_DIMENSION}px.`);
      return;
    }

    if (!settingPublished && projectTab === "discussion") setProjectTab("documentation");

    const title = settingTitle.trim() || project.title;
    const canvasWidth = Number(settingCanvasWidth);
    const canvasHeight = Number(settingCanvasHeight);
    setSettingSaving(true);
    setSettingError('');

    try {
      const savedSettings = await saveProjectSettings(supabase, project, session, {
        title,
        is_published: settingPublished,
        is_hidden: !settingPublished && settingHidden,
        canvas_width: canvasWidth,
        canvas_height: canvasHeight,
        tags: settingTag,
      });

      setProject(current => ({
        ...current,
        ...savedSettings,
      }));
      setSettingOpen(false);
    } catch (saveError) {
      setSettingError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setSettingSaving(false);
    }
  }

  /**
   * Deletes the project after confirmation. Owner only.
   * @function deleteProject
   * @memberof module:pages/Project~
   */
  async function deleteProject() {
    if (!session || currentUserId !== project.author_id) {
      setSettingError('Only the project owner can delete this project.');
      return;
    }
    if (!window.confirm(`Delete "${project.title}"? This cannot be undone.`)) return;

    setSettingDeleting(true);
    setSettingError('');

    try {
      const { data, error: deleteError } = await supabase.from('projects')
        .delete()
        .eq('id', project.id)
        .eq('author_id', session.user.id)
        .select('id')
        .maybeSingle();

      if (deleteError) throw new Error(deleteError.message);
      if (!data) throw new Error('The project could not be deleted.');

      if (project.code_storage === 'spektor') {
        try {
          await deleteProjectCode(project.id, session);
        } catch (storageError) {
          console.warn('Project code cleanup failed:', storageError);
        }
      }

      setSettingOpen(false);
      navigate('/');
    } catch (deleteError) {
      setSettingError(deleteError instanceof Error ? deleteError.message : String(deleteError));
    } finally {
      setSettingDeleting(false);
    }
  }

  const threads = buildThreads(comments);
  /**
   * @param {Object} comment
   * @returns {boolean}
   * @function containsPinnedComment
   * @memberof module:pages/Project~
   */
  const containsPinnedComment = comment => (
    comment.is_pinned || comment.replies.some(containsPinnedComment)
  );
  const sortedThreads = [...threads].sort((left, right) => {
    const leftPinned = containsPinnedComment(left);
    const rightPinned = containsPinnedComment(right);
    if (leftPinned !== rightPinned) return leftPinned ? -1 : 1;
    const leftTime = new Date(left.created_at).getTime();
    const rightTime = new Date(right.created_at).getTime();
    if (commentSort === 'top') {
      const voteDifference = (right.upvotes - right.downvotes) - (left.upvotes - left.downvotes);
      return voteDifference || rightTime - leftTime;
    }
    if (commentSort === 'trending') {
      /**
       * Vote score that decays with age.
       * @param {Object} comment
       * @returns {number}
       * @function trendScore
       * @memberof module:pages/Project~
       */
      const trendScore = comment => {
        const ageHours = Math.max(0, (Date.now() - new Date(comment.created_at).getTime()) / 3600000);
        return (comment.upvotes - comment.downvotes + 1) / Math.pow(ageHours + 2, 0.6);
      };
      return trendScore(right) - trendScore(left) || rightTime - leftTime;
    }
    return rightTime - leftTime;
  });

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

      {settingOpen && (
        <div
          className="project-settings-backdrop"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeSettings();
          }}
        >
          <section
            className="project-settings-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-settings-title"
          >
            <div className="project-settings-heading">
              <h2 id="project-settings-title">Project settings</h2>
              <button
                className="discrete-btn project-settings-close"
                type="button"
                aria-label="Close settings"
                onClick={closeSettings}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            {currentUserId === project.author_id ? (
              <form className="project-settings-form" onSubmit={saveSettings} noValidate>
                <label htmlFor="project-settings-name">Project title</label>
                <input
                  id="project-settings-name"
                  type="text"
                  value={settingTitle}
                  onChange={event => setSettingTitle(event.target.value)}
                  disabled={settingSaving}
                />

                <div className="project-settings-dimensions">
                  <label htmlFor="project-settings-canvas-width">
                    Canvas width
                    <input
                      id="project-settings-canvas-width"
                      type="number"
                      min={MIN_CANVAS_DIMENSION}
                      max={MAX_CANVAS_DIMENSION}
                      step="1"
                      required
                      value={settingCanvasWidth}
                      onChange={event => setSettingCanvasWidth(event.target.value)}
                      disabled={settingSaving}
                    />
                  </label>
                  <label htmlFor="project-settings-canvas-height">
                    Canvas height
                    <input
                      id="project-settings-canvas-height"
                      type="number"
                      min={MIN_CANVAS_DIMENSION}
                      max={MAX_CANVAS_DIMENSION}
                      step="1"
                      required
                      value={settingCanvasHeight}
                      onChange={event => setSettingCanvasHeight(event.target.value)}
                      disabled={settingSaving}
                    />
                  </label>
                </div>
                <p className="project-settings-dimensions-note">
                  Use values from {MIN_CANVAS_DIMENSION} to {MAX_CANVAS_DIMENSION}px. Sets the JS canvas size or the HTML preview viewport.
                </p>

                <label className="project-settings-visibility">
                  <span>
                    <strong>Published</strong>
                    <small>Publish this project to the hot list for the community to see.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={settingPublished}
                    onChange={event => setSettingPublished(event.target.checked)}
                  />
                </label>

                {!settingPublished && <label className="project-settings-visibility">
                  <span><strong>Hide project</strong><small>Keep this unpublished program off your profile.</small></span>
                  <input type="checkbox" checked={settingHidden} onChange={event => setSettingHidden(event.target.checked)} />
                </label>}

                <label className="project-settings-visibility">
                  <span>
                    <strong>Project Tags</strong>
                    <small>Tags help other users find your project.</small>
                  </span>
                  <select
                    name="tag"
                    id="tag-select"
                    className="project-tag-select"
                    value={settingTag}
                    onChange={event => setSettingTag(event.target.value)}
                  >
                    <option value="other">Other</option>
                    <option value="game">Game</option>
                    <option value="animation">Animation</option>
                    <option value="graphic">Graphic</option>
                    <option value="simulation">Simulation</option>
                    <option value="mathematics">Mathematics</option>
                    <option value="demo">Demo</option>
                  </select>
                </label>

                {settingError && <p className="project-settings-error" role="alert">{settingError}</p>}

                <div className="project-settings-actions">
                  <button
                    className="project-delete-button"
                    type="button"
                    onClick={deleteProject}
                    disabled={settingSaving || settingDeleting}
                  >
                    {settingDeleting ? 'Deleting…' : 'Delete project'}
                  </button>
                  <button
                    className="button-secondary"
                    type="button"
                    onClick={closeSettings}
                    disabled={settingSaving || settingDeleting}
                  >
                    Cancel
                  </button>
                  <button className="button-primary" type="submit" disabled={settingSaving || settingDeleting}>
                    {settingSaving ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="project-settings-form">
                <p>Only the project owner can change project settings.</p>
                <div className="project-settings-actions">
                  <button className="button-secondary" type="button" onClick={closeSettings}>
                    Close
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}



      <CodeEditor
        onDocumentationSectionChange={setDocumentationSection}
        project={project}
        setProject={setProject}
        currentUserId={currentUserId}
        openHelpRequests={openHelpRequests}
        openSettings={openSettings}
        openCollab={openCollab}
        headingActions={project.is_published && <ProjectHeaderActions
          isAuthor={currentUserId === authorId} voted={voted} voteCount={project.vote_count ?? 0}
          onVote={voteUpProject} starred={starred} starSaving={starSaving} starredSource={starredSource} onStar={toggleStar}
          onFlag={() => setFlagFormIsOpen(true)}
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

      <Suspense fallback={null}>
        <ProjectLowerSection
          documentationSection={documentationSection}
          isNew={false}
          isPublished={project.is_published}
          identity={{ project, currentUserId, session, profile }}
          tabs={{ projectTab, setProjectTab }}
          discussion={{
            discussionTabs,
            discussionSectionRef,
            discussionTab,
            setDiscussionTab,
            discussionError,
            moderatorError,
            discussionLoadError,
            commentsLoading,
            canStartHelpRequest,
            startDiscussionSignIn,
            commentSort,
            setCommentSort,
            threads,
            sortedThreads,
            commentText,
            setCommentText,
            submittingComment,
            submitComment,
            replyTo,
            setReplyTo,
            replyText,
            setReplyText,
            replyToComment,
            setDiscussionActionError,
            isModerator,
            pendingVote,
            voteOnComment,
            deletingCommentId,
            deleteComment,
            editingCommentId,
            editingCommentText,
            setEditingCommentText,
            submittingEdit,
            submitCommentEdit,
            editComment,
            cancelCommentEdit,
            pendingPinId,
            canPinComments,
            toggleCommentPin,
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
      </Suspense>
      {flagFormIsOpen && <FlagForm target={{ ...project }} targetType='program' setFlagFormIsOpen={setFlagFormIsOpen} />}
    </main>
  );
}
