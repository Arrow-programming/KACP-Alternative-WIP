import { useState } from 'react';
import { supabase } from '../../lib/supabase';

const MAX_UPDATE_LENGTH = 500;

export default function ProfileUpdates({ profile, initialPosts = [], isOwnProfile }) {
  const [posts, setPosts] = useState(initialPosts);
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function submitUpdate(event) {
    event.preventDefault();
    const trimmedBody = body.trim();
    if (!trimmedBody || saving) return;

    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const { data, error: insertError } = await supabase.from('profile_posts')
        .insert({ author_id: profile.id, body: trimmedBody })
        .select('id,author_id,body,created_at')
        .single();
      if (insertError) throw new Error(insertError.message);
      if (!data) throw new Error('Your update could not be published.');

      setPosts(current => [data, ...current.filter(post => post.id !== data.id)].slice(0, 5));
      setBody('');
      setSaved(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : String(submitError));
    } finally {
      setSaving(false);
    }
  }

  if (!isOwnProfile && posts.length === 0) return null;

  return (
    <section className="profile-updates" aria-labelledby="profile-updates-heading">
      <div className="profile-updates-feed">
        <h2 id="profile-updates-heading">{isOwnProfile ? 'Your updates' : 'Creator updates'}</h2>
        {posts.length > 0 ? (
          <ul className="profile-update-list">
            {posts.map(post => (
              <li className="profile-update" key={post.id}>
                <p>{post.body}</p>
                <time dateTime={post.created_at}>{new Date(post.created_at).toLocaleString()}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="profile-updates-empty">Your subscriber updates will appear here.</p>
        )}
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
            <button className="button-primary" type="submit" disabled={saving || !body.trim()}>
              {saving ? 'Posting…' : 'Post update'}
            </button>
          </div>
          <p className="profile-update-hint">Your update will appear here and notify your subscribers.</p>
          {error && <p className="profile-update-message profile-update-error" role="alert">{error}</p>}
          {saved && <p className="profile-update-message" role="status">Update posted.</p>}
        </form>
      )}
    </section>
  );
}
