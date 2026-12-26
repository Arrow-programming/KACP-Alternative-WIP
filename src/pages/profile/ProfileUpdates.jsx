/**
 * Profile update posts.
 * @module pages/profile/ProfileUpdates
 */
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import MentionText from '../../components/MentionText';
import { contentId, contentRequest } from '../../lib/content-api';

const MAX_UPDATE_LENGTH = 500;
const PROFILE_UPDATES_PAGE_SIZE = 10;

/**
 * @param {Object} props `profile`, `initialPosts`, `initialHasMore` and `isOwnProfile`.
 * @function ProfileUpdates
 * @memberof module:pages/profile/ProfileUpdates~
 */
export default function ProfileUpdates({
  profile,
  initialPosts = [],
  initialHasMore = false,
  isOwnProfile,
}) {
  const [posts, setPosts] = useState(initialPosts);
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState('');
  const [nextOffset, setNextOffset] = useState(initialPosts.length);
  const [newCursor, setNewCursor] = useState(null);
  const [newHasMore, setNewHasMore] = useState(false);
  const loadingMoreRef = useRef(false);

  useEffect(() => {
    let active = true;
    contentRequest(`/api/v2/profiles/${contentId(profile.id)}/posts?limit=100`)
      .then(page => {
        if (!active) return;
        setPosts(current => {
          const byId = new Map(current.map(post => [post.id, post]));
          for (const item of page.items) byId.set(item.id, {
            id: item.id, author_id: item.authorId, body: item.body,
            created_at: item.createdAt, source: 'v2',
          });
          return [...byId.values()].sort((a, b) =>
            b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
        });
        setNewCursor(page.nextCursor);
        setNewHasMore(Boolean(page.nextCursor));
      })
      .catch(loadError => { if (active) setError(loadError.message); });
    return () => { active = false; };
  }, [profile.id]);

  /**
   * Publishes a post.
   * @param {Event} event
   * @function submitUpdate
   * @memberof module:pages/profile/ProfileUpdates~
   */
  async function submitUpdate(event) {
    event.preventDefault();
    const trimmedBody = body.trim();
    if (!trimmedBody || saving || loadingMoreRef.current || deletingPostId) return;

    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const created = await contentRequest('/api/v2/me/profile-posts', {
        method: 'POST', body: { body: trimmedBody },
      });
      const data = { id: created.id, author_id: created.authorId, body: created.body,
        created_at: created.createdAt, source: 'v2' };

      setPosts(current => [data, ...current.filter(post => post.id !== data.id)]);
      setBody('');
      setSaved(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : String(submitError));
    } finally {
      setSaving(false);
    }
  }

  /**
   * Loads the next page from the newer or older store.
   * @function loadMorePosts
   * @memberof module:pages/profile/ProfileUpdates~
   */
  async function loadMorePosts() {
    if (!(hasMore || newHasMore) || loadingMoreRef.current || saving || deletingPostId) return;

    loadingMoreRef.current = true;
    setLoadingMore(true);
    setError('');
    try {
      if (newHasMore) {
        const page = await contentRequest(
          `/api/v2/profiles/${contentId(profile.id)}/posts?limit=100&cursor=${encodeURIComponent(newCursor)}`,
        );
        setPosts(current => {
          const byId = new Map(current.map(post => [post.id, post]));
          for (const item of page.items) byId.set(item.id, {
            id: item.id, author_id: item.authorId, body: item.body,
            created_at: item.createdAt, source: 'v2',
          });
          return [...byId.values()].sort((a, b) =>
            b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
        });
        setNewCursor(page.nextCursor);
        setNewHasMore(Boolean(page.nextCursor));
        return;
      }
      const { data, error: queryError } = await supabase.from('profile_posts')
        .select('id,author_id,body,created_at')
        .eq('author_id', profile.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(nextOffset, nextOffset + PROFILE_UPDATES_PAGE_SIZE - 1);
      if (queryError) throw new Error(queryError.message);

      const nextPosts = data ?? [];
      setPosts(current => [
        ...current,
        ...nextPosts.filter(post => !current.some(existing => existing.id === post.id)),
      ]);
      setNextOffset(current => current + nextPosts.length);
      setHasMore(nextPosts.length === PROFILE_UPDATES_PAGE_SIZE);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }

  /**
   * Deletes your own post. Only v2 posts can be deleted.
   * @param {Object} post
   * @function deletePost
   * @memberof module:pages/profile/ProfileUpdates~
   */
  async function deletePost(post) {
    if (post.source !== 'v2') return;
    if (!isOwnProfile || loadingMoreRef.current || deletingPostId ||
      !window.confirm('Delete this update? This cannot be undone.')) return;

    setDeletingPostId(post.id);
    setError('');
    try {
      await contentRequest(`/api/v2/me/profile-posts/${contentId(post.id)}`, { method: 'DELETE' });
      setPosts(current => current.filter(item => item.id !== post.id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : String(deleteError));
    } finally {
      setDeletingPostId('');
    }
  }

  /**
   * Loads more near the bottom.
   * @param {Event} event
   * @function handlePostsScroll
   * @memberof module:pages/profile/ProfileUpdates~
   */
  function handlePostsScroll(event) {
    const element = event.currentTarget;
    if (element.scrollTop + element.clientHeight >= element.scrollHeight - 60) {
      void loadMorePosts();
    }
  }

  if (!isOwnProfile && posts.length === 0) return null;

  return (
    <section className="profile-updates" aria-labelledby="profile-updates-heading">
      <div className="profile-updates-feed">
        <h2 id="profile-updates-heading">{isOwnProfile ? 'Your updates' : 'Creator updates'}</h2>
        {posts.length > 0 ? (
          <>
            <ul
              className="profile-update-list"
              aria-label="Profile updates"
              tabIndex={0}
              onScroll={handlePostsScroll}
            >
              {posts.map(post => (
                <li className="profile-update" key={post.id}>
                  <p><MentionText body={post.body} /></p>
                  <div className="profile-update-meta">
                    <time dateTime={post.created_at}>{new Date(post.created_at).toLocaleString()}</time>
                    {isOwnProfile && post.source === 'v2' && (
                      <button
                        className="profile-update-delete"
                        type="button"
                        disabled={Boolean(deletingPostId) || loadingMore}
                        onClick={() => void deletePost(post)}
                      >
                        {deletingPostId === post.id ? 'Deleting…' : 'Delete'}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {(hasMore || newHasMore) && (
              <button
                className="profile-update-load-more"
                type="button"
                disabled={loadingMore || saving || Boolean(deletingPostId)}
                onClick={() => void loadMorePosts()}
              >
                {loadingMore ? 'Loading…' : 'Load older updates'}
              </button>
            )}
          </>
        ) : (
          <p className="profile-updates-empty">Your subscriber updates will appear here.</p>
        )}
        {error && <p className="profile-update-message profile-update-error" role="alert">{error}</p>}
      </div>

      {isOwnProfile && (
        <form className="profile-update-form" onSubmit={event => void submitUpdate(event)}>
          <label htmlFor="profile-update-body">Notify subscribers</label>
          <textarea
            id="profile-update-body"
            value={body}
            onChange={event => {
              setBody(event.target.value);
              setSaved(false);
            }}
            maxLength={MAX_UPDATE_LENGTH}
            rows={3}
            placeholder="Share a short update with your subscribers…"
          />
          <div className="profile-update-form-footer">
            <span>{body.length}/{MAX_UPDATE_LENGTH}</span>
            <button className="button-primary" type="submit" disabled={saving || loadingMore || Boolean(deletingPostId) || !body.trim()}>
              {saving ? 'Posting…' : 'Post update'}
            </button>
          </div>
          <p className="profile-update-hint">Your update will appear here and notify your subscribers.</p>
          {saved && <p className="profile-update-message" role="status">Update posted.</p>}
        </form>
      )}
    </section>
  );
}
