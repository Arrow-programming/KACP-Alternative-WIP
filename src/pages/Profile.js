import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ProfileAvatar from '../components/ProfileAvatar';
import RoleBadges from '../components/RoleBadges';
import { useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';

export default function Profile() {
  const { id } = useParams();
  const { session } = useAuth();
  const [profile, setProfile] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loadedId, setLoadedId] = useState();
  const [projectTab, setProjectTab] = useState('all');

  useEffect(() => {
    let active = true;
    setProjectTab('all');

    async function loadProfile() {
      try {
        if (!id) {
          setError('This profile link is missing an ID.');
          setLoading(false);
          setLoadedId(id);
          return;
        }

        const { data, error: profileError } = await supabase.from('profiles')
          .select('id,username,bio,avatar_url,project_moderators(role)')
          .eq('id', id)
          .maybeSingle();

        if (!active) return;
        if (profileError) {
          setError(profileError.message);
          setLoading(false);
          setLoadedId(id);
          return;
        }
        if (!data) {
          setError('This profile could not be found.');
          setLoading(false);
          setLoadedId(id);
          return;
        }

        setProfile(data);

        let projectData, projectError;

        if (session?.user.id === id) {
          ({ data: projectData, error: projectError } = await supabase.from('projects')
            .select('id,title,is_published,thumbnail:code->>thumbnail')
            .eq('author_id', id)
            .order('created_at', { ascending: false })
          );
        } else {
          ({ data: projectData, error: projectError } = await supabase.from('projects')
            .select('id,title,is_published,thumbnail:code->>thumbnail')
            .eq('author_id', id)
            .eq('is_published', true)
            .order('created_at', { ascending: false })
          );
        }

        if (!active) return;
        if (projectError) {
          setError(projectError.message);
        } else {
          setProjects(projectData ?? []);
        }
        setError(projectError?.message ?? '');
        setLoading(false);
        setLoadedId(id);
      } catch (loadError) {
        if (!active) return;
        setError(`Couldn’t load profile: ${loadError instanceof Error ? loadError.message : String(loadError)}`);
        setLoading(false);
        setLoadedId(id);
      }
    }

    void loadProfile();
    return () => { active = false; };
  }, [id, session]);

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
  const visibleProjects = projectTab === 'published'
    ? projects.filter(project => project.is_published)
    : projectTab === 'unpublished'
      ? projects.filter(project => !project.is_published)
      : projects;
  const emptyProjectMessage = projectTab === 'published'
    ? 'No published programs.'
    : projectTab === 'unpublished'
      ? 'No unpublished programs.'
      : 'No programs.';

  return (
    <main className="profile-page">
      <section className="profile-wrapper">
        <section className="profile-hero">
          <ProfileAvatar avatarUrl={profile.avatar_url} size="large" />
          <div className="profile-details">
            <h1>
            {profile.username || 'New creator'}
            <RoleBadges roles={profile.project_moderators} />
          </h1>
            {profile.bio && <p className="profile-bio">{profile.bio}</p>}
          </div>
          {session?.user.id === profile.id &&
            <Link className="button-secondary profile-edit-link" to="/profile/edit">Edit</Link>}
        </section>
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
            
          </div>
          )}
          {visibleProjects.length === 0
            ? <p className="state-message" role="tabpanel">{emptyProjectMessage}</p>
            : <div className="project-grid">
              {visibleProjects.map(project => (
                <article className="project-card" key={project.id}>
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
                    <h2><Link to={`/project/${project.id}`}>{project.title}</Link></h2>
                  </div>
                </article>
              ))}
            </div>}
        </section>
      </section>
    </main>
  );
}
