import { Link } from 'react-router-dom'

function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles
}

export default function CommentThread({
  comment,
  level = 0,
  isModerator,
  pendingVoteId,
  deletingCommentId,
  onReply,
  onVote,
  onDelete,
}) {
  const profile = getProfile(comment.profiles)
  const vote = comment.project_comment_votes?.[0]?.value ?? 0
  const score = comment.upvotes - comment.downvotes

  return (
    <article
      className="comment-thread"
      style={{ '--thread-level': Math.min(level, 4) }}
    >
      <header className="comment-header">
        <Link to={`/profile/${comment.author_id}`}>{profile?.username || 'Member'}</Link>
        <time dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleDateString()}</time>
      </header>
      <p className="comment-body">{comment.body}</p>
      <div className="comment-actions">
        <button
          className={`comment-vote${vote === 1 ? ' is-selected' : ''}`}
          aria-label="Upvote"
          aria-pressed={vote === 1}
          disabled={pendingVoteId === comment.id}
          onClick={() => onVote(comment, 1)}
        >
          +
        </button>
        <span className="comment-score" aria-label={`Score ${score}`}>{score}</span>
        <button
          className={`comment-vote${vote === -1 ? ' is-selected' : ''}`}
          aria-label="Downvote"
          aria-pressed={vote === -1}
          disabled={pendingVoteId === comment.id}
          onClick={() => onVote(comment, -1)}
        >
          −
        </button>
        {level < 5 && <button className="comment-action" onClick={() => onReply(comment)}>Reply</button>}
        {isModerator && (
          <button
            className="comment-action comment-delete"
            disabled={deletingCommentId === comment.id}
            onClick={() => onDelete(comment)}
          >
            {deletingCommentId === comment.id ? 'Deleting…' : 'Delete'}
          </button>
        )}
      </div>
      {comment.replies?.map(reply => (
        <CommentThread
          key={reply.id}
          comment={reply}
          level={level + 1}
          isModerator={isModerator}
          pendingVoteId={pendingVoteId}
          deletingCommentId={deletingCommentId}
          onReply={onReply}
          onVote={onVote}
          onDelete={onDelete}
        />
      ))}
    </article>
  )
}
