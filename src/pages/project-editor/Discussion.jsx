/**
 * The discussion section
 * @module pages/project-editor/Discussion
 */
import { useMemo, useRef, useState, useEffect } from 'react';
import Comment from '../../components/Comment';
import CommentThread from '../../components/CommentThread';
import { contentRequest } from '../../lib/content-api';
import { supabase } from '../../lib/supabase';
import ProjectSectionSkeleton from '../../components/ProjectSectionSkeleton';
import { buildThreads, sortThreads } from '../../lib/discussions';
import { createComment, removeComment, setCommentPin, updateComment } from '../../lib/comment-actions';
import { saveCommentVote } from '../../lib/comment-votes';
import { loadProjectComments } from '../../lib/community-comments';

/**
 * @returns {?string} The `comment` URL parameter.
 * @function getFocusedCommentId
 * @memberof module:pages/project-editor/ProjectLowerSection~
 */
function getFocusedCommentId() {
  const params = new URLSearchParams(location.href.split("?")[1] || "");
  const cmt = params.get("comment");
  
  return cmt;
}

const discussionTabs = [
  { id: 'help', label: 'Help Requests' },
  { id: 'questions', label: 'Questions' },
  { id: 'tips_thanks', label: 'Comments' },
];

let focused = false;
/**
 * Scrolls to and highlights a linked comment, once.
 * @param {HTMLElement} commentDOM
 * @param {string} commentId
 * @param {Function} setHighlighted
 * @function onFocusedLoaded
 * @memberof module:pages/project-editor/ProjectLowerSection~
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
 * Discussion tab
 * @param {Object} props
 * @function ProjectLowerSection
 * @memberof module:pages/project-editor/ProjectLowerSection~
 */
export default function Discussion({
  // TODO: clean up this crap
  session,
  project,
  profile,
  discussionSectionRef,
  startDiscussionSignIn,
}) {
  const focusId = getFocusedCommentId();
  const [discussionTab, setDiscussionTab] = useState('tips_thanks');
  const [commentSort, setCommentSort] = useState('recent');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [deletingCommentId, setDeletingCommentId] = useState('');
  const [discussionActionError, setDiscussionActionError] = useState('');
  const [discussionData, setDiscussionData] = useState({ hasLoaded: false, comments: [], error: '' });
  const [moderatorCheck, setModeratorCheck] = useState({ hasLoaded: false, isModerator: false, error: '' });
  const [discussionRefresh, setDiscussionRefresh] = useState(0);
  const userInfoCache = useRef({}); // Cache for storing user info on discussions

  const comments = discussionData.comments;
  const threads = useMemo(() => buildThreads(comments), [comments]);
  const sortedThreads = useMemo(() => sortThreads(threads, commentSort), [threads, commentSort]);

  const discussionError = discussionActionError ?? discussionLoadError;
  const isProjectOwner = project?.author_id === session?.user.id;
  const canPinComments = isProjectOwner, canStartHelpRequest = isProjectOwner;
  const commentsLoading = Boolean(project?.is_published && !discussionData.hasLoaded);
  const discussionLoadError = project.hasLoaded ? discussionData.error : null;
  const isModerator = Boolean(moderatorCheck.hasLoaded && moderatorCheck.isModerator);
  const moderatorError = moderatorCheck.hasLoaded ? moderatorCheck.error : null;

  useEffect(() => {
    if (!project || !project?.is_published) return;
    let active = true;

    loadProjectComments(project.id, discussionTab, session)
      .then(comments => {
        if (!active) return;
        setDiscussionData({
          hasLoaded: true,
          comments,
          error: '',
        });
      })
      .catch(loadError => {
        if (!active) return;
        setDiscussionData({
          hasLoaded: true,
          comments: [],
          error: loadError instanceof Error ? loadError.message : String(loadError),
        });
      });
    return () => { active = false; };
  }, [project, discussionTab, discussionRefresh, session]);

  useEffect(() => {
    if (!session?.user.id) return;
    let active = true;

    supabase.rpc('is_project_moderator')
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setModeratorCheck({
          hasLoaded: true,
          isModerator: data === true,
          error: queryError?.message ?? '',
        });
      })
      .catch(checkError => {
        if (active) {
          setModeratorCheck({
            hasLoaded: true,
            isModerator: false,
            error: checkError instanceof Error ? checkError.message : String(checkError),
          });
        }
      });
    return () => { active = false; };
  }, [session]);

  /**
   * Posts a comment or reply after checking account status.
   * @param {Event} event
   * @param {boolean} [isReply]
   * @function submitComment
   * @memberof module:pages/project-editor/ProjectLowerSection~
   */
  async function submitComment(event, isReply = false) {
    event.preventDefault();
    if (!session) {
      startDiscussionSignIn();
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
      setDiscussionRefresh(val => val + 1);
      if (isReply) {
        setReplyText('');
        setReplyTo(null);
      } else {
        setCommentText('');
      }
    } catch (insertError) {
      setDiscussionActionError(insertError instanceof Error ? insertError.message : String(insertError));
    } finally {
      setSubmittingComment(false);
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
      startDiscussionSignIn();
      return;
    }
    setReplyTo(comment);
    setReplyText('');
  }

  /**
   * For the author or a moderator, after confirmation.
   * @param {Object} comment
   * @function deleteComment
   * @memberof module:pages/Project~
   */
  async function deleteComment(comment) {
    if (!isModerator && comment.author_id !== session.user.id) return;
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
   * @param {Event} event
   * @param {Object} comment
   * @function submitCommentEdit
   * @memberof module:pages/Project~
   */
  async function submitCommentEdit(event, comment, newText, setSubmittingEdit, setIsBeingEdited) {
    event.preventDefault();
    const body = newText.trim();
    if (!body || comment.author_id !== session?.user.id) return;

    setSubmittingEdit(true);
    setDiscussionActionError('');
    try {
      await updateComment(comment, body, session, supabase, contentRequest);
      setIsBeingEdited(false);
      setDiscussionRefresh(version => version + 1);
    } catch (updateError) {
      setDiscussionActionError(updateError instanceof Error ? updateError.message : String(updateError));
    } finally {
      setSubmittingEdit(false);
    }
  }

  /**
   * @param {Object} comment
   * @param {number} value
   * @function voteOnComment
   * @memberof module:pages/Project~
   */
  async function voteOnComment(comment, value, setPendingVote) {
    if (!session) {
      startDiscussionSignIn();
      return;
    }

    setPendingVote(true);
    setDiscussionActionError('');
    try {
      await saveCommentVote(comment, value, session, supabase, contentRequest);
      setDiscussionRefresh(version => version + 1);
    } catch (voteError) {
      setDiscussionActionError(voteError instanceof Error ? voteError.message : String(voteError));
    } finally {
      setPendingVote(false);
    }
  }

  /**
   * @param {Object} comment
   * @function toggleCommentPin
   * @memberof module:pages/Project~
   */
  async function toggleCommentPin(comment, setPendingPin) {
    if (!canPinComments) return;

    setPendingPin(true);
    setDiscussionActionError('');
    try {
      await setCommentPin(comment, session, supabase, contentRequest);
      setDiscussionRefresh(version => version + 1);
    } catch (pinError) {
      setDiscussionActionError(pinError instanceof Error ? pinError.message : String(pinError));
    } finally {
      setPendingPin(false);
    }
  }

  return (
    <section className="discussion-section" ref={discussionSectionRef}>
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
              userInfoCache={userInfoCache}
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
          ? <ProjectSectionSkeleton />
          : threads.length === 0
            ? <p className="comments-status">No comments.</p>
            : <div className="comment-list">
              {sortedThreads.map(comment => (
                <CommentThread
                  currentProfile={profile}
                  key={comment.id}
                  comment={comment}
                  isModerator={isModerator}
                  currentUserId={session?.user.id}
                  deletingCommentId={deletingCommentId}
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
                  onEditSubmit={submitCommentEdit}
                  onTogglePin={toggleCommentPin}
                  userInfoCache={userInfoCache}
                  focusId={focusId}
                  onFocusedLoaded={onFocusedLoaded}
                />
              ))}
            </div>)}
      </div>
    </section>
  );
}
