import { useEffect, useState } from 'react';
import { contentRequest } from '../../lib/content-api';
import PlayfulAvatar from './PlayfulAvatar';

export default function CommunityStats() {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    contentRequest('/api/v2/discovery/projects?page=1&sort=hot', { signal: controller.signal })
      .then(data => { if (active) setCounts(current => ({ ...current, programs: data.total })); }).catch(() => {});
    import('../../lib/supabase').then(({ supabase }) => {
      for (const [key, table] of [['users', 'profiles'], ['entries', 'contest_entries']]) {
        supabase.from(table).select('id', { count: 'exact', head: true }).then(({ count, error }) => {
          if (active && !error) setCounts(current => ({ ...current, [key]: count }));
        }).catch(() => {});
      }
    }).catch(() => {});
    return () => { active = false; controller.abort(); };
  }, []);
  return <section className="landing-section landing-community" id="community" aria-labelledby="community-title">
    <div className="community-intro"><h2 id="community-title">Look how much <span>we’ve made together.</span></h2><p>A growing community of people making things with code.</p></div>
    <div className="community-feature-grid community-stats">
      {[['programs', 'Published programs', 'clover'], ['users', 'Community members', 'grub'], ['entries', 'Contest entries', 'dino']].map(([key, label, character]) => <a className={`community-feature stat-${key}`} key={key} href={key === 'entries' ? './app/#/contests' : './app/#/'}>
        <div className="stat-illustration"><span className="stat-orbit" aria-hidden="true" /><span className="stat-confetti" aria-hidden="true">✦</span><PlayfulAvatar character={character} decorative />{key === 'users' && <PlayfulAvatar character="bird" className="stat-friend" decorative />}<span className="stat-decoration" aria-hidden="true">{key === 'programs' ? '</>' : key === 'users' ? 'together' : 'submitted'}</span></div>
        <strong>{Number.isFinite(counts[key]) ? counts[key].toLocaleString() : '—'}</strong><h3>{label}</h3>
      </a>)}
    </div>
  </section>;
}