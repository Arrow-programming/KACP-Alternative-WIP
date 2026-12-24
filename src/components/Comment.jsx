/**
 * One comment or comment form.
 * @module components/Comment
 */
import ProfileAvatar from './ProfileAvatar';
import MentionText from './MentionText';
import MentionTextarea from './MentionTextarea';
import RoleBadges from './RoleBadges';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { supabase } from "../lib/supabase";
import { contentId, contentRequest } from '../lib/content-api';
import { useEffect, useRef } from "react";
import OutlinedFlagIcon from '@mui/icons-material/OutlinedFlag';
import FlagForm from './FlagForm'

/**
 * @param {string} value
 * @returns {string} Such as '3 days ago', or ''.
 * @function formatTimeAgo
 * @memberof module:components/Comment~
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
 * Pin icon.
 * @function PinIcon
 * @memberof module:components/Comment~
 */
function PinIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16">
      <path d="M5 2h6v1l-1 1v3l2 2v1H9v4l-1 1-1-1v-4H4V9l2-2V4L5 3V2Z" />
    </svg>
  );
}
//Wrap the text between two symbols and this parses it for formatting.
//Does not support nested formatting, but does support escaping with a backslash.
/**
 * Turns `*`, `_`, backtick, `~` and `|` markers into formatted elements. A backslash escapes one.
 * @param {string} text
 * @returns {Array}
 * @function parseFormatting
 * @memberof module:components/Comment~
 */
function parseFormatting(text) {
  //All the different text formatting symbols and their corresponding HTML tags.
  let delineations = {
    '*': 'strong',
    '_': 'em',
    '`': 'code',
    '~': 's',
    '|': 'span'
  }

  //Split string into fragments with tags.
  let fragments = [];
  let lastIndex = 0;

  for(let index = 0; index < text.length; index++) {
    let char = text[index];
    //If we have a backslash, remove it, and then ignore following character.
    if(char === '\\'){
      text = text.slice(0, index) + text.slice(index + 1);
      continue;  
    }
    if(delineations[char]) {
      fragments.push(text.substring(lastIndex, index));
      lastIndex = index;

      //Find where the next instance of the char is.
      let endIndex = text.indexOf(char, index + 1);
      if(endIndex !== -1) {
        let innerText = text.substring(index + 1, endIndex);
        let TagName = delineations[char];
        fragments.push( <TagName key = {index} className = {`${char==='|' ? 'spoiler' : ''}`}>{innerText}</TagName> );
        index = endIndex;
        lastIndex = index + 1;
      }
    }
  }
  fragments.push(text.substring(lastIndex, text.length));
  return fragments;
}

/**
 * Writes to the shared author cache, or removes the entry when `info` is undefined.
 * @function cacheAuthor
 * @memberof module:components/Comment~
 */
function cacheAuthor(cache, id, info) {
  if (info === undefined) delete cache[id];
  else cache[id] = info;
}

/**
 * Renders a comment with its author card, votes and actions, or the form for writing one.
 * @param {Object} props The comment plus grouped `form`, `edit`, `delete`, `pin`, `vote` and `reply` options.
 * @function Comment
 * @memberof module:components/Comment~
 */
export default function Comment({
  currentProfile,
  profile,
  userInfoCache,
  comment,
  isForm,
  focused,
  onFocusedLoaded,
  form: { formPrompt, formAriaLabel, formId, formPlaceholder, onSubmit, onCancel, onTextChange, text, submitting } = {},
  edit: { onEdit, showEdit, onEditSubmit, onEditTextChange, onEditCancel, submittingEdit, editingCommentId, editingCommentText } = {},
  delete: { onDelete, showDelete, deletingCommentId } = {},
  pin: { onTogglePin, showPin, pendingPinId } = {},
  vote: { onVote, vote, pendingVoteId, voteCount } = {},
  reply: { onReply, rootComment, level, repliesExpanded, setRepliesExpanded } = {},
}) {
  const itemRef = useRef(null);
  const [highlighted, setHighlighted] = useState(false);

  useEffect(() => {
    if(focused && itemRef.current){
      // 0ms timeout to queue the operation until rendering finishes
      requestAnimationFrame(() => {
        onFocusedLoaded(itemRef.current, comment.id, setHighlighted);
      });
    }
  }, [focused, comment.id, onFocusedLoaded]);
  
  const [pinMenuOpen, setPinMenuOpen] = useState(false);
  const [following, setFollowing] = useState(comment.viewer_subscribed);
  const [followSaving, setFollowSaving] = useState(false);

  /**
   * Follows or unfollows this thread.
   * @function toggleFollow
   * @memberof module:components/Comment~
   */
  async function toggleFollow() {
    setFollowSaving(true);
    try {
      const result = await contentRequest(`/api/v2/comments/${contentId(comment.id)}/subscription`, {
        method: following ? 'DELETE' : 'PUT',
      });
      setFollowing(result.viewerSubscribed);
    } catch (error) {
      alert(error.message);
    } finally {
      setFollowSaving(false);
    }
  }

  // Updating `updateTrigger` forces the author info to update.
  // Technically we could update the userInfoCache, but that would
  // rerender the entire discussion forums, which is super undesirable.
  const [updateTrigger, setUpdateTrigger] = useState(0);
  const forceUpdate = () => setUpdateTrigger(val => val + 1);

  /**
   * Loads the author's details once, into the shared `userInfoCache`.
   * @function loadData
   * @memberof module:components/Comment~
   */  
  function loadData() {
    if (!(comment.author_id in userInfoCache)) {
      cacheAuthor(userInfoCache, comment.author_id, null);
      Promise.all([
        supabase.from('profiles')
          .select('id,username,bio,project_moderators(role)')
          .eq('id', comment.author_id)
          .maybeSingle(),
        supabase.rpc('get_profile_subscription', { profile_id: comment.author_id })
      ]).then(([generalInfo, subInfo]) => {
        if (generalInfo.error || subInfo.error) {
          cacheAuthor(userInfoCache, comment.author_id, { error: true });
          forceUpdate();
          return;
        }
        cacheAuthor(userInfoCache, comment.author_id, {
          username: generalInfo.data.username,
          bio: generalInfo.data.bio,
          isSubscribed: subInfo.data.is_subscribed,
          subscriberCount: subInfo.data.subscriber_count,
        });
        forceUpdate();
      }).catch(() => {
        cacheAuthor(userInfoCache, comment.author_id, { error: true });
        forceUpdate();
      });
    } else {
      forceUpdate();
    }
  }

  /**
   * Clears the cached author details and loads them again.
   * @function reloadData
   * @memberof module:components/Comment~
   */
  function reloadData() {
    cacheAuthor(userInfoCache, comment.author_id);
    forceUpdate();
    loadData();
  }

  const [flagFormOpen, setFlagFormOpen] = useState(false);
  return (
    <div className={highlighted ? "focused-comment comment" : "comment"} ref={itemRef}>
      <div className="comment-author-info-wrapper">
        {!isForm && (
          <div className="comment-author-info">
            { void updateTrigger /* This is why updateTrigger forces an update */ }
            {userInfoCache[comment.author_id] ? (
              userInfoCache[comment.author_id].error ? (
                <>
                  <div className="comment-author-info-text">
                    <span className="discussion-error">There was an error loading profile data.</span><br />
                    <button className="button-primary" onClick={reloadData}>Try again</button>
                  </div>
                </>
              ) : (
                <>
                  <ProfileAvatar
                    avatarUrl={profile?.avatar_url}
                    size="medium"
                    isLink
                    profileId={comment.author_id}
                  />
                  <div className="comment-author-info-text">
                    <Link to={`/profile/${comment.author_id}`}>
                      {userInfoCache[comment.author_id].username}
                      <RoleBadges roles={profile?.project_moderators} />
                    </Link>
                    <p>{userInfoCache[comment.author_id].bio}</p>
                    <strong>{userInfoCache[comment.author_id].subscriberCount} {
                      userInfoCache[comment.author_id].subscriberCount === 1 ? "Subscriber" : "Subscribers"
                    }</strong>
                  </div>
                </>
              )
            ) : (<div className="comment-author-info-text">Loading info...</div>)}
          </div>
        )}
      </div>
      <div
        onMouseEnter={isForm ? undefined : loadData}
        className="comment-avatar"
      >
        <ProfileAvatar
          avatarUrl={profile?.avatar_url}
          size="comment"
          isLink
          profileId={comment.author_id}
        />
      </div>
      <div className="comment-contents">
        <header className="comment-header">
          {!isForm && (
            <div className="comment-info">
              <Link to={`/profile/${comment.author_id}`}>
                {profile?.username || 'Member'}
                <RoleBadges roles={profile?.project_moderators} />
              </Link>
              {comment.is_pinned && (
                <span className="comment-pinned">
                  <PinIcon />
                  Pinned by creator
                </span>
              )}
              <time dateTime={comment.created_at}>{formatTimeAgo(comment.created_at)}</time>
            </div>
          )}
          {!isForm && (
            <div className="comment-actions">
              {showEdit && (
                <button
                  className="comment-action"
                  type="button"
                  onClick={() => onEdit(comment)}
                >
                  Edit
                </button>
              )}
              {showDelete && (
                <button
                  className="comment-action comment-delete"
                  disabled={deletingCommentId === comment?.id}
                  title="Delete comment"
                  onClick={() => onDelete(comment)}
                  type="button"
                >
                  {deletingCommentId === comment?.id ? 'Deleting…' : 'Delete'}
                </button>
              )}
              {showPin && (
                <div className="comment-more-menu">
                  <button
                    aria-expanded={pinMenuOpen}
                    aria-haspopup="menu"
                    aria-label="More comment actions"
                    className="comment-more-button"
                    type="button"
                    onClick={() => setPinMenuOpen(open => !open)}
                  >
                    ⋯
                  </button>
                  {pinMenuOpen && (
                    <div className="comment-more-options" role="menu">
                      <button
                        disabled={pendingPinId === comment?.id}
                        role="menuitem"
                        type="button"
                        onClick={() => {
                          setPinMenuOpen(false);
                          onTogglePin(comment);
                        }}
                      >
                        <PinIcon />
                        {pendingPinId === comment?.id
                          ? 'Saving…'
                          : comment.is_pinned ? 'Unpin Comment' : 'Pin Comment'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {!comment.parent_id && currentProfile?.userId && following !== undefined && (
                <button
                  className={`comment-vote${following ? ' is-selected' : ''}`}
                  type="button"
                  aria-label="Notify me about replies"
                  aria-pressed={following}
                  title={following ? 'Stop reply notifications' : 'Notify me about replies'}
                  disabled={followSaving}
                  onClick={toggleFollow}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2Zm7-6v-5a7 7 0 0 0-5-6.7V3a2 2 0 0 0-4 0v1.3A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z" /></svg>
                </button>
              )}
              <button
                className={`comment-vote${vote === 1 ? ' is-selected' : ''}${pendingVoteId === comment?.id ? ' comment-vote-wait' : ''}`}
                aria-label="Upvote"
                aria-pressed={vote === 1}
                disabled={pendingVoteId === comment?.id || comment.author_id === currentProfile?.userId}
                onClick={() => onVote(comment, 1)}
              >
                {/* upvote */}
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 4 3.5 19h17L12 4Z" /></svg>
              </button>
              <span className="comment-vote-total">{voteCount}</span>
              <button
                className={`comment-vote${vote === -1 ? ' is-selected' : ''}`}
                aria-label="Downvote"
                aria-pressed={vote === -1}
                disabled={pendingVoteId === comment?.id || comment.author_id === currentProfile?.userId}
                onClick={() => onVote(comment, -1)}
              >
                {/* downvote */}
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m3.5 5 8.5 15L20.5 5h-17Z" /></svg>
              </button>

              <OutlinedFlagIcon className="comment-flag" onClick={() => setFlagFormOpen(true)} />
            </div>
          )}
        </header>
        {isForm && (
          <form className="post-composer" onSubmit={onSubmit}>
            <div className="post-composer-main">
              <label htmlFor={formId}>{formPrompt}</label>
              <MentionTextarea
                aria-label={formAriaLabel}
                id={formId}
                maxLength={5000}
                onChange={onTextChange}
                placeholder={formPlaceholder}
                required
                rows={3}
                value={text}
              />
              <div className="post-actions">
                <button className="button-primary" disabled={submitting} type="submit">
                  {submitting ? 'Posting…' : 'Post'}
                </button>
                {onCancel && <button className="post-cancel" onClick={onCancel} type="button">Cancel</button>}
              </div>
            </div>
          </form>
        )}
        {!isForm && editingCommentId === comment?.id && (
          <form className="comment-edit-form" onSubmit={event => onEditSubmit(event, comment)}>
            <textarea
              aria-label="Edit"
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
        )}
        {!isForm && editingCommentId !== comment?.id &&
          <div>
            <p className="comment-body"><MentionText body={comment.body} format={parseFormatting} /></p>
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
            </div>
          </div>
        }
      </div>
      {flagFormOpen && <FlagForm target={{ ...comment }} targetType='comment' setFlagFormIsOpen={setFlagFormOpen} />}
    </div>
  );
}
