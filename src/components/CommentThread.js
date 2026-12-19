import Comment from './Comment';
import { useState } from 'react';
import { useProfileStatus } from '../App.js';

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

function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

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
}) {
  const profile = getProfile(comment.profiles);
  const vote = comment.project_comment_votes?.[0]?.value ?? 0;
  const voteCount = comment.upvotes + comment.downvotes;
  const [repliesExpanded, setRepliesExpanded] = useState(true);
  const showReplies = repliesExpanded || replyToId === comment.id;

  const { session } = useAuth();

  return (
    <article
      className="comment-thread"
      style={{ '--thread-level': Math.min(level, 4) }}
    >
      <Comment
        profile={profile}
        comment={comment}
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
            />
          ))}
          {replyToId === comment.id && (
            <Comment
              profile={currentProfile}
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
          <span className="comment-vote-total">({voteCount} {voteCount === 1 ? 'vote' : 'votes'})</span>
          {comment.author_id !== session?.user.id && (
            <>
              <button
                className={`comment-vote${vote === 1 ? ' is-selected' : ''}`}
                aria-label="Upvote"
                aria-pressed={vote === 1}
                disabled={pendingVoteId === comment.id && comment.author_id !== session?.user.id}
                onClick={() => onVote(comment, 1)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 4 3.5 19h17L12 4Z" /></svg>
                <span>Upvote</span>
              </button>
              <button
                className={`comment-vote${vote === -1 ? ' is-selected' : ''}`}
                aria-label="Downvote"
                aria-pressed={vote === -1}
                disabled={pendingVoteId === comment.id && comment.author_id !== session?.user.id}
                onClick={() => onVote(comment, -1)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m3.5 5 8.5 15L20.5 5h-17Z" /></svg>
                <span>Downvote</span>
              </button>
            </>
          )}
          
          {comment.author_id === currentUserId && (
            <button
              className="comment-action"
              type="button"
              onClick={() => onEdit(comment)}
            >
              Edit
            </button>
          )}
          {(isModerator || comment.author_id === currentUserId) && (
            <button
              className="comment-action comment-delete"
              disabled={deletingCommentId === comment.id}
              title="Delete comment"
              onClick={() => onDelete(comment)}
              type="button"
            >
              {deletingCommentId === comment.id ? 'Deleting…' : 'Delete'}
            </button>
          )}

        </div>
      )}
    </article>
  );
}
