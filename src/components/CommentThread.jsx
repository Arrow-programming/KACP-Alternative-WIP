/**
 * A comment and its replies.
 * @module components/CommentThread
 */
import Comment from './Comment';
import { useState } from 'react';
import { useProfileStatus } from '../App.jsx';

/**
 * @param {string} value
 * @returns {string} Such as '3 days ago', or ''.
 * @function formatTimeAgo
 * @memberof module:components/CommentThread~
 */
function formatTimeAgo(value) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';

  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return 'just now';

  const units = [
    ['year', 31536000],
    ['month', 2592000],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];

  for (const [unit, duration] of units) {
    const count = Math.floor(seconds / duration);
    if (count >= 1) return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
  }

  return 'just now';
}

/**
 * @param {Object|Object[]} profiles
 * @returns {Object}
 * @function getProfile
 * @memberof module:components/CommentThread~
 */
function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

/**
 * Renders a comment and, recursively, its replies.
 * @param {Object} props The comment, the viewer's permissions, pending states and action handlers.
 * @function CommentThread
 * @memberof module:components/CommentThread~
 */
export default function CommentThread({
  currentProfile,
  comment,
  level = 0,
  rootComment = comment,
  isModerator,
  currentUserId,
  pendingVoteId,
  deletingCommentId,
  editingCommentId,
  editingCommentText,
  submittingEdit,
  pendingPinId,
  canPin,
  replyToId,
  replyText,
  replyAvatarUrl,
  submittingReply,
  onReply,
  onReplyTextChange,
  onReplySubmit,
  onReplyCancel,
  onVote,
  onDelete,
  onEdit,
  onEditTextChange,
  onEditSubmit,
  onEditCancel,
  onTogglePin,
  userInfoCache,
  focusId,
  onFocusedLoaded,
}) {
  const profile = getProfile(comment.profiles);
  const vote = comment.project_comment_votes?.[0]?.value ?? 0;
  const voteCount = comment.upvotes - comment.downvotes;

  const focused = comment.id == focusId;

  let expand = false;
  for(let i = 0; i < comment.replies.length; i++){
    if(focusId == comment.replies[i].id){
      expand = true;
    }
  }
  if(focused){
    expand = true;
  }

  const [repliesExpanded, setRepliesExpanded] = useState(expand);
  const showReplies = repliesExpanded || replyToId === comment.id;

  return (
    <article
      className="comment-thread"
      style={{ '--thread-level': Math.min(level, 4) }}
    >
      <Comment
        currentProfile={currentProfile}
        profile={profile}
        comment={comment}
        userInfoCache={userInfoCache}
        focused={focused}
        onFocusedLoaded={onFocusedLoaded}
        edit={{
          onEdit,
          showEdit: comment.author_id === currentUserId,
          onEditSubmit,
          onEditTextChange,
          onEditCancel,
          submittingEdit,
          editingCommentId,
          editingCommentText
        }}
        delete={{
          onDelete,
          showDelete: isModerator || comment.author_id === currentUserId,
          deletingCommentId
        }}
        pin={{
          onTogglePin,
          showPin: canPin,
          pendingPinId
        }}
        vote={{
          onVote,
          vote,
          pendingVoteId,
          voteCount
        }}
        reply={{
          onReply,
          rootComment,
          level,
          repliesExpanded,
          setRepliesExpanded
        }}
      />
      {showReplies && (comment.replies?.length > 0 || replyToId === comment.id) && (
        <div className="comment-replies">
          {comment.replies.map(reply => (
            <CommentThread
              currentProfile={currentProfile}
              key={reply.id}
              comment={reply}
              level={level + 1}
              rootComment={rootComment}
              isModerator={isModerator}
              currentUserId={currentUserId}
              pendingVoteId={pendingVoteId}
              deletingCommentId={deletingCommentId}
              editingCommentId={editingCommentId}
              editingCommentText={editingCommentText}
              submittingEdit={submittingEdit}
              pendingPinId={pendingPinId}
              canPin={canPin}
              replyToId={replyToId}
              replyText={replyText}
              replyAvatarUrl={replyAvatarUrl}
              submittingReply={submittingReply}
              onReply={onReply}
              onReplyTextChange={onReplyTextChange}
              onReplySubmit={onReplySubmit}
              onReplyCancel={onReplyCancel}
              onVote={onVote}
              onDelete={onDelete}
              onEdit={onEdit}
              onEditTextChange={onEditTextChange}
              onEditSubmit={onEditSubmit}
              onEditCancel={onEditCancel}
              onTogglePin={onTogglePin}
              userInfoCache={userInfoCache}
              focusId={focusId}
              onFocusedLoaded={onFocusedLoaded}
            />
          ))}
          {replyToId === comment.id && (
            <Comment
              currentProfile={currentProfile}
              profile={currentProfile}
              userInfoCache={userInfoCache}
              comment={{ author_id: currentProfile.userId }}
              isForm
              form={{
                formPrompt: "Comment",
                formAriaLabel: "Write a comment",
                formId: `reply-${comment.id}`,
                formPlaceholder: "Post a comment...",
                onSubmit: onReplySubmit,
                onCancel: onReplyCancel,
                onTextChange: onReplyTextChange,
                text: replyText,
                submitting: submittingReply
              }}
            />
          )}
        </div>
      )}
    </article>
  );
}
