/**
 * Profile editing and avatar unlocks.
 * @module pages/EditProfile
 */
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ProfileAvatar from '../components/ProfileAvatar'
import { useAuth, signIn } from '../lib/AuthContext'
import { supabase } from '../lib/supabase'
import { contentId, contentRequest } from '../lib/content-api'
import EditProfileIcon from '../components/EditProfileIcon';
import EditProfileSkeleton from '../components/EditProfileSkeleton';
import { avatarOptions, avatarUnlocks, isAvatarUnlocked, unlockHint } from '../lib/avatars'

import { DEFAULT_AVATAR_VALUE } from '../lib/avatars'
const defaultAvatar = DEFAULT_AVATAR_VALUE;

const avatarColors = ['Blue', 'Red', 'Green', 'Purple', 'Yellow', 'Orange'];
/**
 * Finds the color suffix of an avatar ID.
 * @param {string} id Avatar preset ID.
 * @returns {string|undefined}
 */
const colorOf = id => avatarColors.find(c => id.endsWith(c));

const avatarGroups = (() => {
  const map = new Map();
  for (const option of avatarOptions) {
    const color = colorOf(option.id);
    if (!color) continue;
    const base = option.id.slice(0, -color.length);
    if (!map.has(base)) map.set(base, []);
    map.get(base).push({ ...option, color });
  }
  return [...map.entries()].map(([base, variants]) => {
    variants.sort((a, b) => avatarColors.indexOf(a.color) - avatarColors.indexOf(b.color));
    const label = base
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .trim()
      .replace(/^./, c => c.toUpperCase());
    return { base, label, variants };
  });
})();

// Evolution lines: stages shown in order, no colors
const evolutionFamilies = [
  { base: 'hivemind', label: 'Hivemind', ids: ['buzzlet', 'bumblet', 'hivemind'] },
  { base: 'tusker', label: 'Tusker', ids: ['grubling', 'grub', 'tusker'] },
  { base: 'beautifly', label: 'Beautifly', ids: ['catterflee', 'podapillar', 'beautifly'] },
];

/**
 * Evolution lines as avatar groups, with variants kept in stage order.
 * @type {Object[]}
 */
const evolutionGroups = evolutionFamilies.map(family => ({
  base: family.base,
  label: family.label,
  stages: true,
  variants: family.ids
    .map(id => avatarOptions.find(option => option.id === id))
    .filter(Boolean)
    .map(option => ({ ...option, caption: option.label })),
}));

/**
 * Color groups followed by evolution groups, without empty ones.
 * @type {Object[]}
 */
const allGroups = [...avatarGroups, ...evolutionGroups].filter(g => g.variants.length > 0);
/**
 * Votes and distinct repliers for the user's well-voted comments.
 * @param {string} userId
 * @returns {Promise<Object[]>}
 * @function loadCommentStats
 * @memberof module:pages/EditProfile~
 */
async function loadCommentStats(userId) {
  const { data: mine, error } = await supabase.from('project_comments')
    .select('id,upvotes,downvotes')
    .eq('author_id', userId)
    .gte('upvotes', avatarUnlocks.grub.commentVotes);
  if (error) throw error;
  if (!mine.length) return [];

  const { data: replies, error: replyError } = await supabase.from('project_comments')
    .select('parent_id,author_id')
    .in('parent_id', mine.map(comment => comment.id))
    .neq('author_id', userId);
  if (replyError) throw replyError;

  return mine.map(comment => ({
    votes: comment.upvotes - comment.downvotes,
    repliers: new Set(replies
      .filter(reply => reply.parent_id === comment.id)
      .map(reply => reply.author_id)).size,
  }));
}
/**
 * @param {Object} rule An entry of avatarUnlocks.
 * @param {Object} stats
 * @returns {boolean}
 * @function isEarned
 * @memberof module:pages/EditProfile~
 */
function isEarned(rule, { userId, createdAt, projects, comments }) {
  if (rule.months) {
    const due = new Date(createdAt);
    due.setMonth(due.getMonth() + rule.months);
    return Date.now() >= due.getTime();
  }
  if (rule.repliers) {
    // one comment must meet both numbers
    return comments.some(c => c.votes >= rule.commentVotes && c.repliers >= rule.repliers);
  }
  return projects.slice(0, rule.rank).some(p =>
    p.profiles?.id === userId && p.vote_count >= rule.votes);
}

/**
 * Works out unlocked avatars and saves new ones to the user's metadata, so they stay unlocked.
 * @param {string} userId
 * @returns {Promise<string[]>}
 * @function loadUnlockStats
 * @memberof module:pages/EditProfile~
 */
async function loadUnlockStats(userId) {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  const saved = auth.user.user_metadata?.unlocked_avatars ?? [];

  const { items: projects } = await contentRequest('/api/v2/discovery/projects?page=1&sort=hot');

  const comments = await loadCommentStats(userId);
  const stats = { userId, createdAt: auth.user.created_at, projects: projects.slice(0, 4), comments };

  const earned = Object.keys(avatarUnlocks).filter(id => isEarned(avatarUnlocks[id], stats));
  const unlocked = [...new Set([...saved, ...earned])];
  if (unlocked.length > saved.length) {
    const { error: saveError } = await supabase.auth.updateUser({
      data: { unlocked_avatars: unlocked },
    });
    if (saveError) throw saveError;
  }
  return unlocked;
}


/**
 * The edit profile page.
 * @function EditProfile
 * @memberof module:pages/EditProfile~
 */
export default function EditProfile() {
  const { session, loading: authLoading, refreshProfile } = useAuth();
  const [profile, setProfile] = useState({
    username: '',
    bio: '',
    avatar_url: defaultAvatar,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [loadedForUser, setLoadedForUser] = useState();

  // Avatar picker state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [expandedGroup, setExpandedGroup] = useState(null); // group object or null

  const navigate = useNavigate();
  const [unlockStats, setUnlockStats] = useState(null);
  const userId = session?.user.id;

  useEffect(() => {
    setUnlockStats(null);
    if (!userId) return;
    let active = true;
    loadUnlockStats(userId)
      .then(stats => { if (active) setUnlockStats(stats); })
      .catch(error => console.error('Could not load unlock stats', error));
    return () => { active = false; };
  }, [userId]);

  /**
   * Opens the avatar picker.
   * @function openPicker
   * @memberof module:pages/EditProfile~
   */
  function openPicker() {
    setExpandedGroup(null);
    setPickerOpen(true);
  }

  /**
   * Closes the avatar picker.
   * @function closePicker
   * @memberof module:pages/EditProfile~
   */
  function closePicker() {
    setPickerOpen(false);
    setExpandedGroup(null);
  }

  /**
   * @param {Object} option
   * @function chooseAvatar
   * @memberof module:pages/EditProfile~
   */
  function chooseAvatar(option) {
    setProfile(current => ({ ...current, avatar_url: option.value }));
    setSaved(false);
    closePicker();
  }
  const listColors = {
    clover: 'Green',
    leaf: 'Orange',
    leave: 'Green',
    dino: 'Red',
    planet: 'Blue',
    bird: 'Yellow',
  };

  /**
   * Which variant represents an avatar group.
   * @param {Object} group
   * @returns {Object}
   * @function displayVariant
   * @memberof module:pages/EditProfile~
   */
  function displayVariant(group) {
    if (group.stages) return group.variants.at(-1);
    const key = Object.keys(listColors).find(k => group.base.toLowerCase().includes(k));
    const color = key ? listColors[key] : 'Blue';
    return group.variants.find(v => v.color === color)
      ?? group.variants.find(v => v.color === 'Blue')
      ?? group.variants[0];
  }
  useEffect(() => {
    if (!pickerOpen) return;
    /**
     * Escape backs out one level of the picker.
     * @param {KeyboardEvent} event
     * @function onKeyDown
     * @memberof module:pages/EditProfile~
     */
    function onKeyDown(event) {
      if (event.key !== 'Escape') return;
      if (expandedGroup) setExpandedGroup(null);
      else closePicker();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickerOpen, expandedGroup]);

  useEffect(() => {
    if (authLoading) return;
    let active = true;

    /**
     * Loads the current profile into the form.
     * @function loadProfile
     * @memberof module:pages/EditProfile~
     */
    async function loadProfile() {
      if (!session) {
        setError('');
        setLoading(false);
        setLoadedForUser(null);
        return;
      }

      try {
        const [{ data, error: queryError }, savedContent] = await Promise.all([
          supabase.from('profiles').select('username,bio,avatar_url')
            .eq('id', session.user.id).maybeSingle(),
          contentRequest(`/api/v2/profiles/${contentId(session.user.id)}/content`, { session }),
        ]);

        if (!active) return;
        if (queryError) {
          setError(queryError.message);
          setProfile({ username: '', bio: '', avatar_url: defaultAvatar });
        } else if (!data) {
          setError('Profile unavailable.');
          setProfile({ username: '', bio: '', avatar_url: defaultAvatar });
        } else {
          setError('');
          setProfile({
            username: data.username ?? '',
            bio: savedContent.hasContent ? savedContent.bio : data.bio ?? '',
            avatar_url: data.avatar_url ?? defaultAvatar,
          });
        }
        setLoading(false);
        setLoadedForUser(session.user.id);
      } catch (loadError) {
        if (!active) return;
        setError(`Couldn’t load your profile: ${loadError instanceof Error ? loadError.message : String(loadError)}`);
        setProfile({ username: '', bio: '', avatar_url: defaultAvatar });
        setLoading(false);
        setLoadedForUser(session.user.id);
      }
    }

    void loadProfile();
    return () => { active = false; };
  }, [authLoading, session]);

  /**
   * Validates the username (3 to 24 letters, numbers or underscores) and saves.
   * @param {Event} event
   * @function saveProfile
   * @memberof module:pages/EditProfile~
   */
  async function saveProfile(event) {
    event.preventDefault();
    if (!session) return;

    const username = profile.username.trim();
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
      setError('Username must be 3–24 characters and use only letters, numbers, or underscores.');
      setSaved(false);
      return;
    }

    setSaving(true);

    setError('');
    setSaved(false);
    try {
      const usernamePattern = username.replace(/[\\%_]/g, '\\$&');
      const { data: matches, error: checkError } = await supabase.from('profiles')
        .select('id')
        .ilike('username', usernamePattern)
        .neq('id', session.user.id)
        .limit(1);

      if (checkError) {
        setError(`Couldn’t check username availability: ${checkError.message}`);
      } else if (matches?.length) {
        setError('That username is already taken.');
      } else {
        const { data, error: updateError } = await supabase.from('profiles')
          .update({
            username,
            avatar_url: profile.avatar_url,
          })
          .eq('id', session.user.id)
          .select('id')
          .single();

        if (updateError) {
          setError(updateError.code === '23505'
            ? 'That username is already taken.'
            : `Couldn’t save your profile: ${updateError.message}`);
        } else if (!data) {
          setError('Profile not updated.');
        } else {
          await contentRequest('/api/v2/me/profile-content', {
            method: 'PUT', session, body: { bio: profile.bio.trim() },
          });
          setProfile(current => ({ ...current, username }));
          setSaved(true);
          refreshProfile();
          navigate(`/profile/${session.user.id}`);
        }
      }
    } catch (saveError) {
      setError(`Couldn’t save your profile: ${saveError instanceof Error ? saveError.message : String(saveError)}`);
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading || loadedForUser !== (session?.user.id ?? null)) {
    return <EditProfileSkeleton />;
  }
  if (!session) {
    return (
      <main className="profile-page">
        <section className="profile-form-card profile-signin">
          <h1>Sign in</h1>
          <div className="profile-signin-actions">
            <button className="button-primary" onClick={() => signIn('github')}>GitHub</button>
            <button className="button-secondary" onClick={() => signIn('discord')}>Discord</button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <>
      <main className="profile-page">
        <Link className="back-link" to={`/profile/${session.user.id}`}>Profile</Link>
        <section className="profile-form-card">
          <div className="profile-form-heading">
            <h1>Edit profile</h1>
          </div>
          <form onSubmit={saveProfile}>
            <div className="profile-info-wrapper">
              <button
                type="button"
                className="avatar-edit-trigger"
                onClick={openPicker}
                aria-label="Change avatar"
              >
                <ProfileAvatar avatarUrl={profile.avatar_url} size="large" />
                <span className="avatar-edit-overlay">
                  <EditProfileIcon />
                </span>
              </button>
              <div>
                <label className="profile-field">
                  <span>Username</span>
                  <input
                    autoComplete="username"
                    maxLength={24}
                    minLength={3}
                    pattern="[A-Za-z0-9_]{3,24}"
                    required
                    value={profile.username}
                    onChange={event => {
                      setProfile(current => ({ ...current, username: event.target.value }));
                      setSaved(false);
                    }}
                  />
                </label>

                <label className="profile-field">
                  <span>Bio</span>
                  <textarea
                    maxLength={160}
                    rows={4}
                    value={profile.bio}
                    onChange={event => {
                      setProfile(current => ({ ...current, bio: event.target.value }));
                      setSaved(false);
                    }}
                  />
                  <small className="bio-count">{profile.bio.length}/160</small>
                </label>
              </div>
            </div>

            {error && <p className="profile-form-message profile-form-error" role="alert">{error}</p>}
            {saved && <p className="profile-form-message profile-form-success" role="status">Saved.</p>}
            <div className="profile-form-actions">
              <button className="button-primary" disabled={saving} type="submit">
                {saving ? 'Saving…' : 'Save'}
              </button>
              <Link className="button-secondary" to={`/profile/${session.user.id}`}>Cancel</Link>
            </div>
          </form>
        </section>
      </main>

      {pickerOpen && (
        <div className="avatar-modal-backdrop" onClick={closePicker}>
          <div
            className="avatar-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Choose an avatar"
            onClick={event => event.stopPropagation()}
          >
            <button type="button" className="avatar-modal-close" onClick={closePicker} aria-label="Close">×</button>

            {expandedGroup ? (
              <div className="avatar-expanded">
                <div className="avatar-expanded-header">
                  <button
                    type="button"
                    className="avatar-back"
                    onClick={() => setExpandedGroup(null)}
                    aria-label="Back to avatars"
                  >
                    ←
                  </button>
                  <h2>{expandedGroup.label}</h2>
                </div>
                <div className="avatar-variants" role="group" aria-label="Avatar colors">
                  {expandedGroup.variants.map(option => {
                    const locked = !isAvatarUnlocked(option.id, unlockStats);
                    const name = `${option.caption ?? option.color} ${expandedGroup.label}`;
                    return (
                      <button
                        type="button"
                        key={option.id}
                        disabled={locked}
                        aria-label={locked ? `${name}, locked: ${unlockHint(option.id)}` : `Choose ${name}`}
                        aria-pressed={profile.avatar_url === option.value}
                        className={`avatar-option avatar-variant${profile.avatar_url === option.value ? ' is-selected' : ''}`}
                        onClick={() => chooseAvatar(option)}
                      >
                        <ProfileAvatar avatarUrl={option.value} size="large" />
                        <span>{option.caption ?? option.color}</span>
                        {locked && <small>{unlockHint(option.id)}</small>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="avatar-options" role="group" aria-label="Avatar choices">
                {allGroups.map(group => {
                  const shown = displayVariant(group);
                  if (!shown) return null;
                  const isSelected = group.variants.some(v => v.value === profile.avatar_url);
                  return (
                    <button
                      type="button"
                      key={group.base}
                      aria-label={`Open ${group.label} colors`}
                      className={`avatar-option${isSelected ? ' is-selected' : ''}`}
                      onClick={() => setExpandedGroup(group)}
                    >
                      <ProfileAvatar avatarUrl={shown.value} size="small" />
                      <span>{group.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
