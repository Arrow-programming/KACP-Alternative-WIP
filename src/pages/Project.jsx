import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import CommentThread from '../components/CommentThread';
import Comment from '../components/Comment';
import CodeEditor from '../components/CodeEditor/main';
import { signIn, useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { deleteProjectCode, getProjectCode, isStoredProject } from '../lib/project-storage';
import { saveProjectSettings } from '../lib/projectSettings';
import Guidelines from '../components/Guidelines';
import { useProfileStatus } from '../App';
import FlagButton from '../components/FlagButton'
import FlagForm from '../components/FlagForm'
import ProfileAvatar from '../components/ProfileAvatar';
import {
  getCanvasDimension,
  isValidCanvasDimension,
  MIN_CANVAS_DIMENSION,
  MAX_CANVAS_DIMENSION,
} from '../lib/canvasDimensions';
import SubscribeButton from './profile/buttons/SubscribeButton';
import handleSubscribe from './profile/subscribe';

const discussionTabs = [
  { id: 'help', label: 'Help Requests' },
  { id: 'questions', label: 'Questions' },
  { id: 'tips_thanks', label: 'Comments' },
];

const projectTabs = [
  { id: 'about', label: 'About' },
  { id: 'documentation', label: 'Documentation' },
  { id: 'spin-offs', label: 'Spin-offs' },
  { id: 'guidelines', label: 'Guidelines' },
];

function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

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

  function containsPinned(comment) {
    return comment.is_pinned || comment.replies.some(containsPinned);
  }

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

// Declared at module level so it keeps its identity between renders of <Project />.
function VoteUpButton({ isAuthor, voted, voteCount, onVote }) {
  const label = isAuthor
    ? `Votes • ${voteCount}`
    : `${voted ? 'Voted Up!' : 'Vote Up'} • ${voteCount}`;
  return (
    <button className="button-primary" disabled={voted || isAuthor} onClick={onVote}>
      {label}
    </button>
  );
}

export default function Project() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { session, loading: authLoading } = useAuth();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [discussionTab, setDiscussionTab] = useState('tips_thanks');
  const [projectTab, setProjectTab] = useState('about');
  const [discussionData, setDiscussionData] = useState({ key: '', comments: [], error: '' });
  const [spinOffData, setSpinOffData] = useState({ key: '', projects: [], error: '' });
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
  const discussionSectionRef = useRef(null);
  const currentUserId = session?.user.id ?? null;
  const projectId = project?.id;
  // const votes = project?.votes ?? []; (contains users that )
  // const vote_count = votes.length || 0;
  const [votedProjectId, setVotedProjectId] = useState(null);
  const [starredProjectId, setStarredProjectId] = useState(null);
  const [starSaving, setStarSaving] = useState(false);
  const voted = Boolean(currentUserId && projectId && votedProjectId === projectId);
  const starred = Boolean(currentUserId && projectId && starredProjectId === projectId);
  const [subscribedAuthorId, setSubscribedAuthorId] = useState(null);
  const authorId = project?.author_id;
  const subscribed = Boolean(currentUserId && authorId && subscribedAuthorId === authorId);
  const canDiscuss = Boolean(project?.is_published);
  const canStartHelpRequest = Boolean(currentUserId && project?.author_id === currentUserId);
  const discussionKey = `${projectId ?? ''}:${discussionTab}:${discussionRefresh}`;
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
    if (!settingOpen) return;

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

    async function loadProject() {
      if (!id) {
        setError('This project link is missing an ID.');
        setLoading(false);
        return;
      }

      const { data, error: queryError } = await supabase.from('projects')
        .select('id,title,author_id,is_published,vote_count,tags,created_at,updated_at,code,profiles(id,username,avatar_url,project_moderators(role)),project_contributors(user_id,profiles(id,username,avatar_url))')
        .eq('id', id)
        .maybeSingle();

      if (!active) return;
      if (queryError) {
        setError(queryError.message);
      } else if (!data || (!data.is_published
        && data.author_id !== currentUserId
        && !(data.project_contributors ?? []).some(contributor => contributor.user_id === currentUserId))) {
        setError('This project doesn’t exist or isn’t available to you.');
      } else {
        try {
          const stored = isStoredProject(data.code);
          const storageSession = stored && !data.is_published
            ? (await supabase.auth.getSession()).data.session
            : null;
          const code = await getProjectCode(data, storageSession);
          if (!active) return;
          const loaded = {
            ...data,
            canvas_width: code.canvasWidth,
            canvas_height: code.canvasHeight,
            code,
            code_storage: stored ? 'spektor' : 'supabase',
          };
          if (!isProjectRecord(loaded)) throw new Error('This project has invalid code.');
          setProject(loaded);
        } catch (loadError) {
          if (!active) return;
          setError(loadError instanceof Error ? loadError.message : String(loadError));
        }
      }
      if (active) setLoading(false);
    }

    void loadProject();
    return () => { active = false; };
  }, [authLoading, id, currentUserId]);

  useEffect(() => {
    if (!projectId || projectTab !== 'spin-offs') return;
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
  }, [projectId, projectTab]);

  useEffect(() => {
    if (!projectId || !canDiscuss) return;
    let active = true;

    let query = supabase.from('project_comments')
      .select('id,project_id,author_id,parent_id,category,body,upvotes,downvotes,is_pinned,pinned_at,created_at,profiles(username,avatar_url,project_moderators(role)),project_comment_votes(value)')
      .eq('project_id', projectId);
    query = discussionTab === 'tips_thanks'
      ? query.in('category', ['tips', 'thanks'])
      : query.eq('category', discussionTab);

    query.order('created_at', { ascending: true })
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setDiscussionData({
          key: discussionKey,
          comments: queryError ? [] : data ?? [],
          error: queryError?.message ?? '',
        });
      })
      .catch(loadError => {
        if (!active) return;
        setDiscussionData({
          key: discussionKey,
          comments: [],
          error: loadError instanceof Error ? loadError.message : String(loadError),
        });
      });

    return () => { active = false; };
  }, [projectId, canDiscuss, discussionTab, discussionRefresh, discussionKey]);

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
    // `voted` / `starred` are derived with currentUserId && projectId, so nothing to reset when signed out.
    if (!projectId || !currentUserId) return;
    let active = true;
    supabase.from('project_votes')
      .select('project_id')
      .eq('project_id', projectId)
      .eq('user_id', currentUserId)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setVotedProjectId(data ? projectId : null);
      });

    supabase.from('project_favorites')
      .select('project_id')
      .eq('project_id', projectId)
      .eq('user_id', currentUserId)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setStarredProjectId(data ? projectId : null);
      });
    return () => { active = false; };
  }, [projectId, currentUserId]);
  useEffect(() => {
    if (!authorId || !currentUserId) return;
    let active = true;

    supabase.rpc('get_profile_subscription', { profile_id: authorId })
      .then(({ data }) => {
        if (active) setSubscribedAuthorId(data?.is_subscribed ? authorId : null);
      });

    return () => { active = false; };
  }, [authorId, currentUserId]);

  async function startDiscussionSignIn() {
    try {
      const { error: signInError } = await signIn('github');
      if (signInError) setDiscussionActionError(signInError.message);
    } catch (signInError) {
      setDiscussionActionError(signInError instanceof Error ? signInError.message : String(signInError));
    }
  }

  async function toggleStar() {
    if (!project || starSaving) return;
    if (!session) {
      await startDiscussionSignIn();
      return;
    }

    setStarSaving(true);
    setDiscussionActionError('');

    let result;
    if (starred) {
      result = await supabase.from('project_favorites')
        .delete()
        .eq('project_id', project.id)
        .eq('user_id', session.user.id);
    } else {
      result = await supabase.from('project_favorites')
        .insert({ project_id: project.id, user_id: session.user.id });
    }

    if (result.error) {
      setDiscussionActionError(result.error.message);
    } else {
      setStarredProjectId(starred ? null : project.id);
    }
    setStarSaving(false);
  }

  async function voteUpProject() {
    if (!project) return;
    if (!session) {
      await startDiscussionSignIn();
      return;
    }
    if (voted) return;

    // Optimistic: the button locks right away, then we confirm with the database
    setVotedProjectId(project.id);
    const { error: voteError } = await supabase.from('project_votes')
      .insert({ project_id: project.id, user_id: session.user.id });

    // 23505 = already voted (primary key), so the vote is there either way
    if (voteError && voteError.code !== '23505') {
      setVotedProjectId(null);
      setDiscussionActionError(voteError.message);
      return;
    }
    if (!voteError) {
      setProject(current => current && ({ ...current, vote_count: (current.vote_count ?? 0) + 1 }));
    }
  }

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
      const { error: insertError } = await supabase.from('project_comments').insert({
        project_id: project.id,
        author_id: session.user.id,
        parent_id: isReply ? replyTo?.id ?? null : null,
        category: isReply && replyTo
          ? replyTo.category
          : discussionTab === 'tips_thanks' ? 'tips' : discussionTab,
        body,
      });

      if (insertError) {
        setDiscussionActionError(insertError.message);
      } else {
        if (isReply) {
          setReplyText('');
          setReplyTo(null);
        } else {
          setCommentText('');
        }
        setDiscussionRefresh(version => version + 1);
      }
    } catch (insertError) {
      setDiscussionActionError(insertError instanceof Error ? insertError.message : String(insertError));
    } finally {
      setSubmittingComment(false);
    }
  }

  async function voteOnComment(comment, value) {
    if (!session) {
      await startDiscussionSignIn();
      return;
    }

    setPendingVote(comment.id);
    setDiscussionActionError('');
    const currentVote = comment.project_comment_votes?.[0]?.value;

    try {
      if (comment.author_id === session?.user.id) {
        console.error("You cannot upvote or downvote your own comment");
        return;
      }
      let result;
      if (currentVote === value) {
        result = await supabase.from('project_comment_votes')
          .delete()
          .eq('comment_id', comment.id)
          .eq('user_id', session.user.id);
      } else if (currentVote === 1 || currentVote === -1) {
        result = await supabase.from('project_comment_votes')
          .update({ value })
          .eq('comment_id', comment.id)
          .eq('user_id', session.user.id);
      } else {
        result = await supabase.from('project_comment_votes')
          .insert({ comment_id: comment.id, user_id: session.user.id, value });
      }

      if (result.error) {
        setDiscussionActionError(result.error.message);
      } else {
        setDiscussionRefresh(version => version + 1);
      }
    } catch (voteError) {
      setDiscussionActionError(voteError instanceof Error ? voteError.message : String(voteError));
    } finally {
      setPendingVote('');
    }

  }

  async function deleteComment(comment) {
    if (!isModerator && comment.author_id !== currentUserId) return;
    if (!window.confirm('Delete this comment and its replies?')) return;

    setDeletingCommentId(comment.id);
    setDiscussionActionError('');
    try {
      const { error: deleteError } = await supabase.from('project_comments')
        .delete()
        .eq('id', comment.id);

      if (deleteError) {
        setDiscussionActionError(deleteError.message);
      } else {
        setDiscussionRefresh(version => version + 1);
      }
    } catch (deleteError) {
      setDiscussionActionError(deleteError instanceof Error ? deleteError.message : String(deleteError));
    } finally {
      setDeletingCommentId('');
    }
  }

  async function editComment(comment) {
    if (comment.author_id !== currentUserId) return;
    setEditingCommentId(comment.id);
    setEditingCommentText(comment.body);
  }

  function cancelCommentEdit() {
    setEditingCommentId('');
    setEditingCommentText('');
  }

  async function submitCommentEdit(event, comment) {
    event.preventDefault();
    const body = editingCommentText.trim();
    if (!body || comment.author_id !== currentUserId) return;

    setSubmittingEdit(true);
    setDiscussionActionError('');
    try {
      const { error: updateError } = await supabase.from('project_comments')
        .update({ body })
        .eq('id', comment.id);

      if (updateError) {
        setDiscussionActionError(updateError.message);
      } else {
        cancelCommentEdit();
        setDiscussionRefresh(version => version + 1);
      }
    } catch (updateError) {
      setDiscussionActionError(updateError instanceof Error ? updateError.message : String(updateError));
    } finally {
      setSubmittingEdit(false);
    }
  }

  async function toggleCommentPin(comment) {
    if (!canPinComments) return;

    setPendingPinId(comment.id);
    setDiscussionActionError('');
    try {
      const { error: pinError } = await supabase.rpc('set_project_comment_pin', {
        p_comment_id: comment.id,
        p_is_pinned: !comment.is_pinned,
      });

      if (pinError) {
        setDiscussionActionError(pinError.message);
      } else {
        setDiscussionRefresh(version => version + 1);
      }
    } catch (pinError) {
      setDiscussionActionError(pinError instanceof Error ? pinError.message : String(pinError));
    } finally {
      setPendingPinId('');
    }
  }

  function replyToComment(comment) {
    if (!session) {
      void startDiscussionSignIn();
      return;
    }
    setReplyTo(comment);
    setReplyText('');
  }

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

  function openSettings() {
    setSettingTitle(project.title);
    setSettingPublished(project.is_published);
    setSettingTag(project.tags ?? 'other');
    setSettingCanvasWidth(String(getCanvasDimension(project.canvas_width ?? project.code?.canvasWidth)));
    setSettingCanvasHeight(String(getCanvasDimension(project.canvas_height ?? project.code?.canvasHeight)));
    setSettingError('');
    setSettingOpen(true);
  }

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

  function closeCollab() {
    if (!collabSaving) {
      setCollabOpen(false);
      setContributorSuggestions([]);
      setContributorLookupError('');
    }
  }

  function chooseContributor(profile) {
    setContributorUsername(`@${profile.username}`);
    setContributorSuggestions([]);
  }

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

      const { error: inviteError } = await supabase
        .from('project_notifications')
        .insert({
          recipient_id: profile.id,
          actor_id: currentUserId,
          project_id: project.id,
          comment_id: null,
          notification_type: 'contributor_invite',
        });

      if (inviteError) {
        if (inviteError.code === '23505') throw new Error(`@${profile.username} already has a pending invitation.`);
        throw new Error(inviteError.message);
      }
      setCollabStatus(`Invitation sent to @${profile.username}.`);
      setContributorUsername('');
      setContributorSuggestions([]);
    } catch (addError) {
      setCollabError(addError instanceof Error ? addError.message : String(addError));
    } finally {
      setCollabSaving(false);
    }
  }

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

  function closeSettings() {
    if (!settingSaving && !settingDeleting) setSettingOpen(false);
  }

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

    const title = settingTitle.trim() || project.title;
    const canvasWidth = Number(settingCanvasWidth);
    const canvasHeight = Number(settingCanvasHeight);
    setSettingSaving(true);
    setSettingError('');
    console.log(settingTag);
    try {
      const savedSettings = await saveProjectSettings(supabase, project, session, {
        title,
        is_published: settingPublished,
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
      const trendScore = comment => {
        const ageHours = Math.max(0, (Date.now() - new Date(comment.created_at).getTime()) / 3600000);
        return (comment.upvotes - comment.downvotes + 1) / Math.pow(ageHours + 2, 0.6);
      };
      return trendScore(right) - trendScore(left) || rightTime - leftTime;
    }
    return rightTime - leftTime;
  });

  if (loading) {
    return <main className="project-page"><p className="state-message">Loading project…</p></main>;
  }
  if (error || !project) {
    return (
      <main className="project-page">
        <section className="project-error">
          <h1>Unavailable</h1>
          <p role="alert">{error || 'This project doesn’t exist or isn’t available to you.'}</p>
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
                    <small>Allow other users to view this project.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={settingPublished}
                    onChange={event => setSettingPublished(event.target.checked)}
                  />
                </label>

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
        project={project}
        setProject={setProject}
        currentUserId={currentUserId}
        openHelpRequests={openHelpRequests}
        openSettings={openSettings}
        openCollab={openCollab}
      />

      {project.is_published && (
        <section className="project-lower-section">
          <div className="project-visitor-actions">
            <button
              type="button"
              className="button-secondary project-star-button"
              onClick={toggleStar}
              disabled={starSaving}
              aria-pressed={starred}
              aria-label={starred ? 'Remove this program from starred programs' : 'Star this program'}
            >
              <svg className="project-star-icon" aria-hidden="true" viewBox="0 0 24 24">
                <path d="M12 2.8l2.78 5.63 6.22.9-4.5 4.39 1.06 6.2L12 17.02l-5.56 2.9 1.06-6.2L3 9.33l6.22-.9L12 2.8z" />
              </svg>
              {starred ? 'Starred' : 'Star'}
            </button>
            <VoteUpButton
              isAuthor={currentUserId === project.author_id}
              voted={voted}
              voteCount={project.vote_count ?? 0}
              onVote={voteUpProject}
            />
            <SubscribeButton
              isOwnProfile={currentUserId === project.author_id}
              subscribed={subscribed}
              handleSubscribe={() => handleSubscribe(
                session,
                { id: project.author_id },
                supabase,
                () => {}, // no subscriber count shown here
                value => setSubscribedAuthorId(value ? project.author_id : null)
              )}
            />
            <FlagButton onClick={() => setFlagFormIsOpen(true)} />
          </div>
          <div className="project-main-tabs" role="tablist" aria-label="Program information">
            {projectTabs.map(tab => (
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
            {projectTab === 'about' && <section className="discussion-section" ref={discussionSectionRef}>
              <div className="discussion-tabs" role="tablist" aria-label="Project discussions">
                {discussionTabs.map(tab => (
                  <button
                    className={`discussion-tab${discussionTab === tab.id ? ' is-active' : ''}`}
                    id={`discussion-tab-${tab.id}`}
                    key={tab.id}
                    onClick={() => {
                      setDiscussionTab(tab.id);
                      setCommentSort('recent');
                      setReplyTo(null);
                      setCommentText('');
                      setReplyText('');
                      setDiscussionActionError('');
                    }}
                    role="tab"
                    aria-selected={discussionTab === tab.id}
                    aria-controls="discussion-content"
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="discussion-content" id="discussion-content" role="tabpanel" aria-labelledby={`discussion-tab-${discussionTab}`}>
                {discussionError && <p className="discussion-error" role="alert">{discussionError}</p>}
                {moderatorError && <p className="discussion-error" role="alert">Moderator check failed: {moderatorError}</p>}
                {session
                  ? (discussionTab !== 'help' || canStartHelpRequest)
                    ? <Comment
                      profile={profile}
                      comment={{ author_id: session.user.id }}
                      isForm
                      form={{
                        formPrompt: discussionTab === 'questions' ? 'Ask a question' : (
                          discussionTab === 'help' ? 'Request help' : 'Add a comment'),
                        formAriaLabel: discussionTab === 'questions' ? 'Ask a question' : (
                          discussionTab === 'help' ? 'Request help' : 'Write a comment'),
                        formId: "project-comment-input",
                        formPlaceholder: discussionTab === 'questions' ? 'Ask a question…' : (
                          discussionTab === 'help' ? 'Describe what you need help with…' : 'Write a comment…'),
                        onSubmit: submitComment,
                        onCancel: null,
                        onTextChange: setCommentText,
                        text: commentText,
                        submitting: submittingComment
                      }}
                    /> : <p className="help-request-note">Only the program owner can create a help request. You can still reply to an existing request.</p>
                  : <button className="comment-signin" onClick={() => void startDiscussionSignIn()}>Sign in</button>}
                {!discussionLoadError && !commentsLoading && threads.length > 0 && (
                  <div className="comments-toolbar">
                    <label htmlFor="comment-sort">Sort by:</label>
                    <select
                      id="comment-sort"
                      onChange={event => setCommentSort(event.target.value)}
                      value={commentSort}
                    >
                      <option value="trending">Trending</option>
                      <option value="top">Top Voted</option>
                      <option value="recent">Recent</option>
                    </select>
                  </div>
                )}
                {!discussionLoadError && (commentsLoading
                  ? <p className="comments-status">Loading…</p>
                  : threads.length === 0
                    ? <p className="comments-status">No comments.</p>
                    : <div className="comment-list">
                      {sortedThreads.map(comment => (
                        <CommentThread
                          currentProfile={profile}
                          key={comment.id}
                          comment={comment}
                          isModerator={isModerator}
                          currentUserId={currentUserId}
                          pendingVoteId={pendingVote}
                          deletingCommentId={deletingCommentId}
                          editingCommentId={editingCommentId}
                          editingCommentText={editingCommentText}
                          submittingEdit={submittingEdit}
                          pendingPinId={pendingPinId}
                          canPin={canPinComments}
                          replyToId={replyTo?.id}
                          replyText={replyText}
                          replyAvatarUrl={session?.user.user_metadata?.avatar_url || session?.user.user_metadata?.picture}
                          submittingReply={submittingComment}
                          onReply={replyToComment}
                          onReplyTextChange={setReplyText}
                          onReplySubmit={event => submitComment(event, true)}
                          onReplyCancel={() => {
                            setReplyTo(null);
                            setReplyText('');
                          }}
                          onVote={voteOnComment}
                          onDelete={deleteComment}
                          onEdit={editComment}
                          onEditTextChange={setEditingCommentText}
                          onEditSubmit={submitCommentEdit}
                          onEditCancel={cancelCommentEdit}
                          onTogglePin={toggleCommentPin}
                        />
                      ))}
                    </div>)}
              </div>
            </section>}
            {projectTab === 'documentation' && (
              <section className="project-tab-message">
                <h2>Documentation</h2>
                <p>No documentation has been added for this program yet.</p>
              </section>
            )}
            {projectTab === 'guidelines' && (
              <section className="project-tab-message">
                <h1>Guidelines</h1>
                <h2 id="1gc">1. General Conduct</h2>

                <h3 id="1gc-respectful">Treat other users respectfully.</h3>
                <p>
                  CloverCode is a place where everyone is welcome, regardless of their background. Treat everyone respectfully.
                </p>
                <ul>
                  <li>Do <strong>not</strong> use discriminatory or offensive language.</li>
                  <li>Do <strong>not</strong> attack a person because of their race, ethnicity, biological sex, gender identity, sexual orientation, religion, disability, or any other personal characteristic.</li>
                </ul>

                <h3 id="1gc-constructive">Phrase your criticism constructively.</h3>
                <p>
                  Everyone on CloverCode is learning. On a project, feel free to say something you like about it and offer suggestions, but do <strong>not</strong> be rude or condescending.
                </p>
                <ul>
                  <li>For example, instead of: "There are so many things wrong with your project: ..."</li>
                  <li>Try this: "Great work! [something you appreciate] I have a few suggestions though: ..."</li>
                </ul>

                <h3 id="1gc-appropriate">Keep all language appropriate for all ages.</h3>
                <p>
                  Do <strong>not</strong> use profanity, vulgar language, or racial slurs. Censor swearing is also not allowed. This applies to all content on CloverCode, including but not limited to:
                </p>
                <ul>
                  <li>Usernames</li>
                  <li>Project titles</li>
                  <li>Program content</li>
                  <li>Comments</li>
                  <li>Forum posts</li>
                </ul>

                <h3 id="1gc-private">Keep personal information private.</h3>
                <p>
                  Avoid sharing or requesting:
                </p>
                <ul>
                  <li>Real names</li>
                  <li>Phone numbers</li>
                  <li>Addresses</li>
                  <li>Hometowns</li>
                  <li>Any other details that may reveal details about you outside of CloverCode.</li>
                </ul>

                <h3 id="1gc-divisive">Stay away from divisive and inflammatory topics.</h3>
                <p>
                  Debating politics, religion, or other inflammatory topics only serves to divide the community, disrespecting its purpose which is to provide a welcoming environment for all programmers to flourish. As such:
                </p>
                <ul>
                  <li>Do <strong>not</strong> post projects, discussions, or any other content that may create heated debates about inflammatory topics.</li>
                  <li>If you encounter an inflammatory post, do <strong>not</strong> engage with it; simply flag it and move on.</li>
                </ul>
                <p>Religious expression is allowed on CloverCode; just remember to be respectful about it.</p>

                <h2 id="2dg">2. Discussion Guidelines</h2>

                <h3 id="2dg-respectful">Keep all discussions respectful.</h3>
                <p>All discussions must comply with the general conduct guidelines (see <a href="#1gc">1. General Conduct</a>).</p>

                <h3 id="2dg-low-quality">Do not post low-quality discussions.</h3>
                <p>
                  This includes:
                </p>
                <ul>
                  <li>Repeated posts (spamming)</li>
                  <li>Vote soliciting</li>
                  <li>Rude, offensive, or inappropriate language (see <a href="#1gc-appropriate">1. General Conduct § Keep all language appropriate for all ages</a>)</li>
                  <li>Irrelevant comments</li>
                  <li>Follow-for-follow or follow-on-request</li>
                  <li>Content that violates the AI Content guidelines (see <a href="#5ai">5. AI Content</a>)</li>
                </ul>

                <h3 id="2dg-advertising">Advertising</h3>
                <p>
                  Advertising is only permitted where it is explicitly allowed.
                </p>
                <ul>
                  <li>Do <strong>not</strong> post unsolicited advertisements on projects, profiles, or in forums.</li>
                  <li>You may advertise on a project or profile if its creator explicitly permits it.</li>
                  <li>The Show and Tell forum is specifically intended for sharing and promoting your own projects and creations.</li>
                </ul>
                <p>
                  When making a suggestion, you may link to an example project or tutorial if it is relevant to the discussion; this does not count as unsolicited advertising. Do not use these exceptions as an excuse to spam or repeatedly promote your content.
                </p>

                <h2 id="3pg">3. Project Guidelines</h2>

                <h3 id="3pg-respectful">Keep all projects respectful.</h3>
                <p>All projects must comply with the general conduct guidelines (see <a href="#1gc">1. General Conduct</a>).</p>

                <h3 id="3pg-plagiarism">Do not post plagiarized content.</h3>
                <p>
                  Plagiarism is the act of misrepresenting someone else's work as your own. This includes:
                </p>
                <ul>
                  <li>Copying code from another project without proper attribution</li>
                  <li>Copying code from a community-made tutorial in this site without proper attribution</li>
                  <li>Copying code from a third-party source without proper attribution or without accordance with its license</li>
                  <li>Using AI-generated content without proper attribution (see <a href="#5ai">5. AI Content</a>)</li>
                </ul>
                <p>
                  This site has a dedicated feature ("Spin-offs") for creating new projects based on existing ones. If you want to build on someone else's project, use the spin-off feature instead of copying their code.
                </p>

                <h3 id="3pg-copyright">Do not post content that violates copyright.</h3>
                <p>
                  Copyright infringement is the act of using someone else's copyrighted material without permission. Copyright violation can <strong>have legal consequences</strong>. This includes:
                </p>
                <ul>
                  <li>Using images, music, or other media from another source without proper attribution or without accordance with its license</li>
                  <li>Creating derivative works based on copyrighted material without proper attribution or without accordance with its license</li>
                </ul>

                <h2 id="4tg">4. Tutorial Guidelines</h2>
                <p>Left blank for now. It is undecided whether this site will have tutorials as a native feature.</p>

                <h2 id="5ai">5. AI Content</h2>
                <p>
                  AI is meant to be a tool. It's not supposed to code for you. Its purpose is to help users learn, understand, troubleshoot, and improve their work, not replace the effort that goes into creating it.
                </p>
                <p>
                  <b>Things AI CAN do:</b>
                </p>
                <ul>
                  <li>Explain code, functions, and programming concepts.</li>
                  <li>Help users understand and fix errors in their code.</li>
                  <li>Suggest improvements to existing code.</li>
                  <li>Help brainstorm project ideas and features.</li>
                  <li>Teach users new programming techniques.</li>
                  <li>Help users understand unfamiliar code.</li>
                  <li>Provide examples that users can learn from.</li>
                  <li>Help users optimize code and improve performance.</li>
                </ul>
                <p>
                  <b>Things AI SHOULDN'T do:</b>
                </p>
                <ul>
                  <li>Generate entire projects for users to publish as their own work.</li>
                  <li>Replace the user's effort in learning and understanding code.</li>
                  <li>Complete assignments or challenges without user involvement.</li>
                  <li>Generate mass quantities of low-effort content.</li>
                  <li>Cheat in contests where other users are working hard for what they have</li>
                  <li>Cheat in contests or competitions by using AI to do work that participants are expected to complete themselves.</li>
                </ul>
              </section>
            )}
            {projectTab === 'guidelines' && (<section className="project-tab-message"><Guidelines /></section>)}
            {projectTab === 'spin-offs' && (
              <section className="project-spin-offs">
                <div className="spin-offs-intro">
                  <p>If you save a spin-off of this project, you will see it here (as well as in your My Projects list).</p>
                  {session && <Link className="button-secondary" to={`/profile/${session.user.id}`}>Browse My Projects</Link>}
                </div>
                <div className="spin-offs-heading">
                  <h2>All Spin-offs</h2>
                  <span>Recent</span>
                </div>
                {!hasSpinOffData && <p className="state-message">Loading spin-offs…</p>}
                {hasSpinOffData && spinOffData.error && (
                  <p className="state-message state-error" role="alert">{spinOffData.error}</p>
                )}
                {hasSpinOffData && !spinOffData.error && spinOffData.projects.length === 0 && (
                  <p className="state-message">No spin-offs yet.</p>
                )}
                {hasSpinOffData && !spinOffData.error && spinOffData.projects.length > 0 && (
                  <div className="project-grid">
                    {spinOffData.projects.map(spinOff => {
                      const author = getProfile(spinOff.profiles);
                      return (
                        <article className="project-card" key={spinOff.id}>
                          <Link className="project-card-preview" to={`/project/${spinOff.id}`} aria-label={spinOff.title}>
                            {spinOff.thumbnail && <img src={spinOff.thumbnail} alt="" loading="lazy" />}
                          </Link>
                          <div className="project-card-details">
                            <h3><Link to={`/project/${spinOff.id}`}>{spinOff.title}</Link></h3>
                            <Link className="project-card-author" to={`/profile/${spinOff.author_id}`}>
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
          </div>
        </section>
      )}
      {flagFormIsOpen && <FlagForm program={{ ...project }} setFlagFormIsOpen={setFlagFormIsOpen} />}
    </main>
  );
}