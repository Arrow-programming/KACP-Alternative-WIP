import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ProfileAvatar from '../components/ProfileAvatar'
import { avatarOptions } from '../lib/avatars'
import { useAuth, signIn } from '../lib/AuthContext'
import { supabase } from '../lib/supabase'
import Nav from '../components/Nav'
import { useProfileStatus } from '../App'

const defaultAvatar = avatarOptions[0].value;

const ColorOption = ({ name, color, onClick }) => {
  return (
    <div style={{
      backgroundColor: color,
      border: "var(--border)"
    }}
    onClick={onClick}
    title={name}></div>
  );
};

export default function EditProfile() {
  const { session, loading: authLoading } = useAuth();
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
  const [selectedColor, setSelectedColor] = useState("Yellow");
  const profileStatus = useProfileStatus(session?.user.id);

  const [curAvatars, setCurAvatars] = useState(avatarOptions.filter(
    avatar => avatar.id.endsWith(selectedColor))
  );

  const navigate = useNavigate();

  const updateAvatars = (colorName) => setCurAvatars(avatarOptions.filter(
    avatar => avatar.id.endsWith(colorName))
  );

  useEffect(() => {
    if (authLoading) return;
    let active = true;

    async function loadProfile() {
      if (!session) {
        setError('');
        setLoading(false);
        setLoadedForUser(null);
        return;
      }

      try {
        const { data, error: queryError } = await supabase.from('profiles')
          .select('username,bio,avatar_url')
          .eq('id', session.user.id)
          .maybeSingle();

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
            bio: data.bio ?? '',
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
    navigate(`/profile/${session?.user.id}`);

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
            bio: profile.bio.trim(),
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
          setProfile(current => ({ ...current, username }));
          setSaved(true);
        }
      }
    } catch (saveError) {
      setError(`Couldn’t save your profile: ${saveError instanceof Error ? saveError.message : String(saveError)}`);
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading || loadedForUser !== (session?.user.id ?? null)) {
    return <main className="profile-page"><p className="state-message">Loading profile settings…</p></main>;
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
      {/* <Nav /> */}
      <main className="profile-page">
        <Link className="back-link" to={`/profile/${session.user.id}`}>Profile</Link>
        <section className="profile-form-card">
          <div className="profile-form-heading">
            <h1>Edit profile</h1>
          </div>
          <form onSubmit={saveProfile}>
            <div className='profile-info-wrapper'>
              <ProfileAvatar
                avatarUrl={profileStatus?.avatarUrl}
                size="large"
              />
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

            <fieldset className="avatar-field">
              <legend>Avatar</legend>
              <div className="avatar-options" role="group" aria-label="Avatar choices">
                {curAvatars.map(option => (
                  <button
                    aria-label={`Choose ${option.label} avatar`}
                    aria-pressed={profile.avatar_url === option.value}
                    className={`avatar-option${profile.avatar_url === option.value ? ' is-selected' : ''}`}
                    key={option.id}
                    onClick={() => {
                      setProfile(current => ({ ...current, avatar_url: option.value }));
                      setSaved(false);
                    }}
                    type="button"
                  >
                    <ProfileAvatar avatarUrl={option.value} size="small" />
                    <span>{option.label}</span>
                  </button>
                ))}
              </div>
              <div class='avatar-color-options'>
                <ColorOption 
                  onClick={() => updateAvatars("Blue")}
                  name="Blue"
                  color="#79aada" />
                <ColorOption 
                  onClick={() => updateAvatars("Red")}
                  name="Red"
                  color="#da797b" />
                <ColorOption 
                  onClick={() => updateAvatars("Green")}
                  name="Green"
                  color="#98da79" />
                <ColorOption 
                  onClick={() => updateAvatars("Purple")}
                  name="Purple"
                  color="#da79d2" />
                <ColorOption 
                  onClick={() => updateAvatars("Yellow")}
                  name="Yellow"
                  color="#dad479" />
              </div>
            </fieldset>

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
    </>
  );
}
