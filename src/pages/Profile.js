import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ProfileAvatar from '../components/ProfileAvatar'
import RoleBadges from '../components/RoleBadges'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabase'

function SubscribeButton ({session, subscribed, subscribers, handleSubscribe}) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    /* > */ !session && <button 
      className="button-primary profile-subscribe"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      disabled={subscribed}
      onClick={handleSubscribe}>
        {isHovered ? "Subscribe" : "Subscribers • " + subscribers}
      </button>
  );
}


export default function Profile() {
  const { id } = useParams()
  const { session } = useAuth()
  const [profile, setProfile] = useState(null)
  const [subscribers, setSubscribers] = useState(0)
  const [subscribed, setSubscribed] = useState(false)
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [loadedId, setLoadedId] = useState()

  async function handleSubscribe () {
    if (!session) {
      alert('You must be logged in to subscribe.')
      return
    }

    if (session?.user.id === profile?.id) {
      alert('You cannot subscribe to your own profile.')
      return
    }

    /*try {
      const { data, error: subscribeError } = await supabase.rpc('subscribe_to_profile', {
        subscriber_id: session.user.id,
        profile_id: profile.id
      })
      data && setSubscribers(data.subscriber_count)
      data && setSubscribed(data.is_subscribed)
      subscribeError && setError(subscribeError.message)
      // Also need to add the profile's ID to the session user's profile so they can keep
      // track of who they are subscribed to.
    } catch (error) {
      setError('Failed to subscribe.')
    }*/
  }

  useEffect(() => {
    let active = true

    async function loadProfile() {
      try {
        if (!id) {
          setError('This profile link is missing an ID.')
          setLoading(false)
          setLoadedId(id)
          return
        }

        const { data, error: profileError } = await supabase.from('profiles')
          .select('id,username,bio,avatar_url,project_moderators(role)')
          .eq('id', id)
          .maybeSingle()

        if (!active) return
        if (profileError) {
          setError(profileError.message)
          setLoading(false)
          setLoadedId(id)
          return
        }
        if (!data) {
          setError('This profile could not be found.')
          setLoading(false)
          setLoadedId(id)
          return
        }

        setProfile(data)

        //let subscriber_ids = profile?.subscribers ?? [];
        //setSubscribed(subscriber_ids.includes(session?.user.id))
        //setSubscribers(subscriber_ids.length ?? 0);

        let projectData, projectError;

        if (session?.user.id === id) {
          ({ data: projectData, error: projectError } = await supabase.from('projects')
            .select('id,title,is_published,thumbnail:code->>thumbnail')
            .eq('author_id', id)
            .order('created_at', { ascending: false })
          )
        } else {
          ({ data: projectData, error: projectError } = await supabase.from('projects')
            .select('id,title,is_published,thumbnail:code->>thumbnail')
            .eq('author_id', id)
            .eq('is_published', true)
            .order('created_at', { ascending: false })
          )
        }

        if (!active) return
        if (projectError) {
          setError(projectError.message)
        } else {
          setProjects(projectData ?? [])
        }
        setError(projectError?.message ?? '')
        setLoading(false)
        setLoadedId(id)
      } catch (loadError) {
        if (!active) return
        setError(`Couldn’t load profile: ${loadError instanceof Error ? loadError.message : String(loadError)}`)
        setLoading(false)
        setLoadedId(id)
      }
    }

    void loadProfile()
    return () => { active = false }
  }, [id, session]);

  if (loading || loadedId !== id) {
    return <main className="profile-page"><p className="state-message">Loading profile…</p></main>
  }
  if (error || !profile) {
    return (
      <main className="profile-page">
        <p className="state-message state-error" role="alert">{error || 'This profile could not be found.'}</p>
      </main>
    )
  }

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
          <SubscribeButton session={session} subscribed={subscribed} subscribers={subscribers} handleSubscribe={handleSubscribe} />
          </div>
          {session?.user.id === profile.id &&
            <Link className="button-secondary profile-edit-link" to="/profile/edit">Edit</Link>}
        </section>
        <section className="profile-projects">
          <div className="section-heading">
            <h2>Programs</h2>
          </div>
          {projects.length === 0
            ? <p className="state-message">No programs.</p>
            : <div className="project-grid">
              {projects.map(project => (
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
  )
}
