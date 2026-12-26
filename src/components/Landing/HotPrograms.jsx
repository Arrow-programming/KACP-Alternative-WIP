import { useEffect, useState } from 'react';
import { contentRequest } from '../../lib/content-api';
import { getAvatarPreset } from '../../lib/avatars';

export default function HotPrograms() {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [authorAvatars, setAuthorAvatars] = useState({});

  useEffect(() => {
    const ids = [...new Set((result?.programs ?? []).map(program => {
      const profile = Array.isArray(program.profiles) ? program.profiles[0] : program.profiles;
      return profile?.id;
    }).filter(Boolean))];
    if (!ids.length) return;
    let active = true;
    import('../../lib/supabase').then(async ({ supabase }) => {
      const { data, error } = await supabase.from('profiles').select('id,avatar_url').in('id', ids);
      if (error) throw error;
      if (active) setAuthorAvatars(Object.fromEntries((data ?? []).map(profile => [profile.id, profile.avatar_url])));
    }).catch(() => {});
    return () => { active = false; };
  }, [result]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    contentRequest('/api/v2/discovery/projects?page=1&sort=hot', { signal: controller.signal })
      .then(data => {
        if (active) setResult({ programs: data.items.slice(0, 5) });
      })
      .catch(() => {
        if (active) setResult({ error: 'The hot list is taking a little break. Try again in a moment.' });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [attempt]);

  return (
    <section className="landing-section hot-programs" id="programs" aria-labelledby="hot-programs-title">
      <div className="landing-section-heading">
        <div>
          <h2 id="hot-programs-title">See what the community <span>is building.</span></h2>
          <p>Explore games, art, and experiments from the community.</p>
        </div>
        <a className="landing-button landing-button-secondary" href="./app/#/">Browse all programs</a>
      </div>
      <div className="hot-list-label"><span className="landing-live-dot" /> Top 5 on the hot list <span>Made by people like you</span></div>
      {!result && <div className="landing-program-grid" role="status" aria-label="Loading the top five hot programs" aria-busy="true">
        {Array.from({ length: 5 }, (_, index) => <div className="landing-program-skeleton" key={index} aria-hidden="true">
          <div className="landing-shimmer skeleton-preview" /><div className="landing-shimmer skeleton-title" /><div className="landing-shimmer skeleton-author" />
        </div>)}
      </div>}
      {result?.error && <div className="landing-section-message" role="status">
        <p>{result.error}</p>
        <button className="landing-text-button" type="button" onClick={() => { setResult(null); setAttempt(value => value + 1); }}>Try again</button>
      </div>}
      {result?.programs?.length === 0 && <p className="landing-section-message">The next great program could be yours. <a href="./app/#/new/html">Make something!</a></p>}
      {result?.programs?.length > 0 && <ol className="landing-program-grid">
        {result.programs.map((program, index) => {
          const profile = Array.isArray(program.profiles) ? program.profiles[0] : program.profiles;
          const avatarValue = authorAvatars[profile?.id] ?? profile?.avatar_url;
          const avatar = avatarValue || Object.hasOwn(authorAvatars, profile?.id) ? getAvatarPreset(avatarValue) : null;
          return <li className="landing-program-card" key={program.id}>
            <a className="landing-program-preview" href={`./app/#/project/${encodeURIComponent(program.id)}`} aria-label={`Open ${program.title}`}>
              {program.thumbnail ? <img src={program.thumbnail} alt="" loading="lazy" /> : <span className="program-no-thumbnail" aria-hidden="true">{'</>'}</span>}
              <span className="program-rank">#{index + 1} <span>{index === 0 ? 'Looking hot' : 'Hot list'}</span></span>
            </a>
            <div className="landing-program-details">
              <h3><a href={`./app/#/project/${encodeURIComponent(program.id)}`}>{program.title || 'Untitled program'}</a></h3>
              <div className="landing-program-byline">
                <a href={`./app/#/profile/${encodeURIComponent(profile?.id ?? program.author_id)}`}>
                  {avatar ? <img src={avatar.src} alt="" loading="lazy" /> : <span className="program-avatar-placeholder" aria-hidden="true" />}
                  <span>{profile?.username || 'Member'}</span>
                </a>
                <span className="program-votes">{(program.vote_count ?? 0).toLocaleString()} votes</span>
              </div>
            </div>
          </li>;
        })}
      </ol>}
    </section>
  );
}