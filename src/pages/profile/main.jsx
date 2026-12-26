/**
 * The profile page used by the router.
 * @module pages/profile/main
 */
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom';
import { useAuth } from '../../lib/AuthContext'
import { supabase } from '../../lib/supabase'
import handleSubscribe from './subscribe';

import ProfileHero from './ProfileHero';
import ProfileSkeleton from '../../components/ProfileSkeleton';
import ProfileProjectsSkeleton from '../../components/ProfileProjectsSkeleton';
import ProfileProjects from './ProfileProjects';
import ProfileTabs from './ProfileTabs';
import ProfileUpdates from './ProfileUpdates';

import loadProfile from '../../lib/load-profile.ts';


/**
 * Loads a profile in sections and shows each as it arrives.
 * @function Profile
 * @memberof module:pages/profile/main~
 */
export default function Profile() {
  const { id } = useParams()
  const { session, loading: authLoading, profileRevision } = useAuth()
  const sessionRef = useRef(session);
  const [profile, setProfile] = useState(null)
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [subscribers, setSubscribers] = useState(null)
  const [subscribed, setSubscribed] = useState(false)
  const [error, setError] = useState('')
  const [loadedId, setLoadedId] = useState()
  // The selected tab belongs to one profile; visiting another profile falls back to 'all'.
  const [tabState, setTabState] = useState({ id, tab: 'all' })
  const projectTab = tabState.id === id ? tabState.tab : 'all'
  const setProjectTab = tab => setTabState({ id, tab })
  const [starredProjects, setStarredProjects] = useState([])
  const [contributingProjects, setContributingProjects] = useState([])
  const loadKey = `${id}:${session?.user.id ?? 'guest'}`;
  const section = ['published', 'unpublished', 'all'].includes(projectTab) ? 'projects' : projectTab;
  const projectsReady = profile?.loadedSections?.[section];

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    const controller = new AbortController();

    /**
     * Copies loaded data into state.
     * @param {Object} profileData
     * @function update
     * @memberof module:pages/profile/main~
     */
    const update = profileData => {

      if (!active) return;
      
      setLoading(false);
      setLoadedId(loadKey);
      setError('');
      setProfile(profileData);
      setProjects(profileData.projectData ?? []);
      setSubscribers(profileData.subscribers ?? null);
      setSubscribed(profileData.subscribed ?? false);
      setStarredProjects(profileData.favoriteProjects ?? []);
      setContributingProjects(profileData.contributingProjects ?? []);

    };

    loadProfile(id, sessionRef.current, supabase, { onUpdate: update, signal: controller.signal }).then(update).catch(e => {

      if (!active) return;

      setError(Array.isArray(e?.errors) ? e.errors.join(' ') : e instanceof Error ? e.message : 'Could not load profile.');
      setLoading(false);
      setLoadedId(loadKey);
    })

    return () => { active = false; controller.abort(); };
  }, [id, authLoading, loadKey, profileRevision]);


  /**
   * Subscribes the viewer to this profile.
   * @function subscribeToProfile
   * @memberof module:pages/profile/main~
   */
  const subscribeToProfile = () => handleSubscribe(session, profile, supabase, setSubscribers, setSubscribed);

  if (authLoading || loading || loadedId !== loadKey) {
    return <ProfileSkeleton />;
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

        {profile.loadedSections?.posts && <ProfileUpdates
          key={profile.id}
          profile={profile}
          initialPosts={profile.profilePosts}
          initialHasMore={profile.profilePostsHasMore}
          isOwnProfile={isOwnProfile}
        />}

        <section className="profile-projects">
          <div className="section-heading">
            <h2>Programs</h2>
          </div>

          { isOwnProfile && (

            <ProfileTabs 
              buttons={[
                { id: "all", name: "All"},
                { id: "published", name: "Published"},
                { id: "unpublished", name: "Unpublished"},
                { id: "starred", name: "Starred"},
                { id: "contributing", name: "Contributing"},
              ]}
              projectTab={projectTab}
              setProjectTab={setProjectTab}
            />

          )}

          {!projectsReady ? <ProfileProjectsSkeleton /> : profile.loadErrors?.[section] && visibleProjects.length === 0 ? (
            <p className="state-message state-error" role="alert">{profile.loadErrors[section]}</p>
          ) : <ProfileProjects
            data={{
              visibleProjects,
              emptyProjectMessage,
              session,
              profile,
              subscribeToProfile,
            }}
          />}

        </section>

        
      </section>
    </main>
  );
}
