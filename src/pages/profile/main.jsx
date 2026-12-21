import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../lib/AuthContext'
import { supabase } from '../../lib/supabase'
import handleSubscribe from './subscribe';

import ProfileHero from './ProfileHero';

import loadProfile from '../../lib/load-profile.ts';


export default function Profile() {
  const { id } = useParams()
  const { session } = useAuth()
  const [profile, setProfile] = useState(null)
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [subscribers, setSubscribers] = useState(0)
  const [subscribed, setSubscribed] = useState(false)
  const [error, setError] = useState('')
  const [loadedId, setLoadedId] = useState()
  // The selected tab belongs to one profile; visiting another profile falls back to 'all'.
  const [tabState, setTabState] = useState({ id, tab: 'all' })
  const projectTab = tabState.id === id ? tabState.tab : 'all'
  const setProjectTab = tab => setTabState({ id, tab })
  const [starredProjects, setStarredProjects] = useState([])
  const [contributingProjects, setContributingProjects] = useState([])

  useEffect(() => {
    let active = true;

    loadProfile(id, session, supabase).then(profileData => {

      if (!active) return;
      
      setLoading(false);
      setLoadedId(id);
      setProfile(profileData);
      setProjects(profileData.projectData ?? []);
      setStarredProjects(profileData.favoriteProjects ?? []);
      setContributingProjects(profileData.contributingProjects ?? []);

    }).catch(e => {

      if (!active) return;

      setError(e.errors.join(" "));
      setLoading(false);
      setLoadedId(id);
    })

    return () => { active = false; };
  }, [id, session]);


  const subscribeToProfile = () => handleSubscribe(session, profile);

  if (loading || loadedId !== id) {
    return <main className="profile-page"><p className="state-message">Loading profile…</p></main>;
  }
  if (error || !profile) {
    return (
      <main className="profile-page">
        <p className="state-message state-error" role="alert">{error || 'This profile could not be found.'}</p>
      </main>
    );
  }

  const isOwnProfile = session?.user.id === profile.id;

  const [visibleProjects, emptyProjectMessage] = (() => {
    if (projectTab === "published") 
      return [projects.filter(project => project.is_published), "No published programs."];

    else if (projectTab === 'unpublished') 
      return [projects.filter(project => !project.is_published), "No unpublished programs."];

    else if (projectTab === 'starred') 
      return [starredProjects, "No starred programs."];

    else if (projectTab === 'contributing') 
      return [contributingProjects, "Not contributing to any programs."];

    else return [projects, "No programs."];
  })();

  return (
    <main className="profile-page">
      <section className="profile-wrapper">
        
        <ProfileHero 
          data={{
            session,
            profile,
            isOwnProfile,
            subscribers,
            subscribed,
            subscribeToProfile,
          }}
        />

        <section className="profile-projects">
          <div className="section-heading">
            <h2>Programs</h2>
          </div>
          {isOwnProfile && (
          <div className="profile-project-tabs" role="tablist" aria-label="Program visibility">
            <button
              type="button"
              className={`profile-project-tab${projectTab === 'all' ? ' is-active' : ''}`}
              role="tab"
              aria-selected={projectTab === 'all'}
              onClick={() => setProjectTab('all')}
            >
              All
            </button>
            <button
              type="button"
              className={`profile-project-tab${projectTab === 'published' ? ' is-active' : ''}`}
              role="tab"
              aria-selected={projectTab === 'published'}
              onClick={() => setProjectTab('published')}
            >
              Published
            </button>
            
              <button
                type="button"
                className={`profile-project-tab${projectTab === 'unpublished' ? ' is-active' : ''}`}
                role="tab"
                aria-selected={projectTab === 'unpublished'}
                onClick={() => setProjectTab('unpublished')}
              >
                Unpublished
              </button>
            <button
              type="button"
              className={`profile-project-tab${projectTab === 'starred' ? ' is-active' : ''}`}
              role="tab"
              aria-selected={projectTab === 'starred'}
              onClick={() => setProjectTab('starred')}
            >
              Starred

            </button>
            <button
              type="button"
              className={`profile-project-tab${projectTab === 'contributing' ? ' is-active' : ''}`}
              role="tab"
              aria-selected={projectTab === 'contributing'}
              onClick={() => setProjectTab('contributing')}
            >
              Contributing
            
            </button>
          </div>
          )}
          {visibleProjects.length === 0
            ? <p className="state-message" role="tabpanel">{emptyProjectMessage}</p>
            : <div className="project-grid">
              {visibleProjects.map(project => (
                <article className="project-card" key={project.id}>
                  {project.tags && project.tags.toLowerCase() !== 'other' && (
                    <span className="project-card-tag" title={project.tags}>
                      {project.tags.toUpperCase()}
                    </span>
                  )}
                  <Link className="project-card-preview" to={`/project/${project.id}`} aria-label={project.title}>
                    {project.thumbnail && <img src={project.thumbnail} alt="" loading="lazy" />}
                  </Link>
                  <div className="project-card-details">
                    {session?.user.id === profile.id && !project.is_published && (
                      <span className="unpublished-badge" title="This project is not visible to the public. Go into the project and into to the settings to publish it!">Unpublished</span>
                    )}
                    {session?.user.id === profile.id && project.is_published && (
                      <span className="published-badge" title="This project is visible to the public.">Published</span>
                    )}
                    <div className="project-card-title-row">
                      <h2><Link to={`/project/${project.id}`}>{project.title}</Link></h2>
                      <span className="project-card-votes" title={`${project.vote_count ?? 0} ${(project.vote_count ?? 0) === 1 ? 'vote' : 'votes'}`}>
                        {project.vote_count ?? 0} {(project.vote_count ?? 0) === 1 ? 'Vote' : 'Votes'}
                      </span>
                    </div>
                    <div className="project-card-meta" aria-label="Program stats">
                      {project.created_at && (
                        <time dateTime={project.created_at}>
                          {new Date(project.created_at).toLocaleDateString(undefined, {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </time>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>}
        </section>
      </section>
    </main>
  );
}