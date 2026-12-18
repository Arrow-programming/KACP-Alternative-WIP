import ProfileAvatar from './ProfileAvatar';
import MentionText from './MentionText';
import MentionTextarea from './MentionTextarea';
import RoleBadges from './RoleBadges';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../lib/AuthContext'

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
      <ProfileAvatar
        avatarUrl={profile?.avatar_url}
        size="comment"
        isLink
        profileId={comment.author_id}
      />
      <div className="comment-main">
        <header className="comment-header">
          <Link to={`/profile/${comment.author_id}`}>
            {profile?.username || 'Member'}
            <RoleBadges roles={profile?.project_moderators} />
          </Link>
          <time dateTime={comment.created_at}>{formatTimeAgo(comment.created_at)}</time>
        </header>
        {editingCommentId === comment.id
          ? (
              <form className="comment-edit-form" onSubmit={event => onEditSubmit(event, comment)}>
                <textarea
                  aria-label="Edit comment"
                  maxLength={5000}
                  onChange={event => onEditTextChange(event.target.value)}
                  required
                  rows={4}
                  value={editingCommentText}
                />
                <div className="comment-edit-actions">
                  <button className="button-primary" disabled={submittingEdit} type="submit">
                    {submittingEdit ? 'Saving…' : 'Save'}
                  </button>
                  <button className="comment-action" disabled={submittingEdit} onClick={onEditCancel} type="button">
                    Cancel
                  </button>
                </div>
              </form>
            )
          : <p className="comment-body"><MentionText body={comment.body} /></p>}
        <div className="comment-actions">
          {level < 5 && <button className="comment-action" onClick={() => onReply(rootComment)}>Comment</button>}
          {comment.replies?.length > 0 && (
            <button
              className="comment-reply-count"
              type="button"
              aria-expanded={repliesExpanded}
              aria-label={`${repliesExpanded ? 'Collapse' : 'Expand'} ${comment.replies.length} ${comment.replies.length === 1 ? 'reply' : 'replies'}`}
              onClick={() => setRepliesExpanded(expanded => !expanded)}
            >
              {comment.replies.length} {comment.replies.length === 1 ? 'comment' : 'comments'}
            </button>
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
        {showReplies && (comment.replies?.length > 0 || replyToId === comment.id) && (
          <div className="comment-replies">
            {comment.replies.map(reply => (
              <CommentThread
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
              <form className="thread-reply-composer" onSubmit={onReplySubmit}>
                <ProfileAvatar avatarUrl={replyAvatarUrl} size="comment" />
                <div className="thread-reply-composer-main">
                  <label htmlFor={`reply-${comment.id}`}>Comment</label>
                  <MentionTextarea
                    aria-label="Write a comment"
                    id={`reply-${comment.id}`}
                    maxLength={5000}
                    onChange={onReplyTextChange}
                    placeholder="Post a comment…"
                    required
                    rows={3}
                    value={replyText}
                  />
                  <div className="thread-reply-actions">
                    <button className="button-primary" disabled={submittingReply} type="submit">
                      {submittingReply ? 'Posting…' : 'Comment'}
                    </button>
                    <button className="reply-cancel" onClick={onReplyCancel} type="button">Cancel</button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
