import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ProfileAvatar from './ProfileAvatar';
import { supabase } from '../lib/supabase';

function MentionLink({ username }) {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.from('profiles')
      .select('id,username,avatar_url,bio')
      .ilike('username', username.replace(/[\\%_]/g, '\\$&'))
      .maybeSingle()
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setProfile(data);
        setError(queryError?.message ?? '');
      })
      .catch(queryError => {
        if (active) setError(queryError instanceof Error ? queryError.message : String(queryError));
      });
    return () => { active = false; };
  }, [username]);

  if (!profile) {
    return <span className="mention-text" title={error || `@${username}`}>@{username}</span>;
  }

  return (
    <span
      className="mention-link-wrap"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHovered(false);
      }}
    >
      <Link className="mention-text" to={`/profile/${profile.id}`}>@{profile.username}</Link>
      {hovered && (
        <span className="mention-profile-card">
          <ProfileAvatar avatarUrl={profile.avatar_url} size="small" />
          <span>
            <strong>@{profile.username}</strong>
            {profile.bio && <span className="mention-profile-bio">{profile.bio}</span>}
          </span>
        </span>
      )}
    </span>
  );
}

export default function MentionText({ body }) {
  const parts = [];
  const tokenPattern = /https?:\/\/[^\s]+|@[a-zA-Z0-9_]{3,24}/g;
  let lastIndex = 0;
  let match;

  while ((match = tokenPattern.exec(body))) {
    const token = match[0];
    if (token.startsWith('@') && match.index > 0 && /[a-zA-Z0-9_]/.test(body[match.index - 1])) continue;
    if (match.index > lastIndex) parts.push(body.slice(lastIndex, match.index));
    parts.push(token.startsWith('@')
      ? <MentionLink key={`${match.index}-${token}`} username={token.slice(1)} />
      : <a href={token} key={`${match.index}-${token}`} rel="noreferrer" target="_blank">{token}</a>);
    lastIndex = tokenPattern.lastIndex;
  }
  if (lastIndex < body.length) parts.push(body.slice(lastIndex));
  return parts;
}
