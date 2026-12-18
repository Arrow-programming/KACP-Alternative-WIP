import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ProfileAvatar from '../components/ProfileAvatar'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabase'

export default function Subscriptions() {
  const { id } = useParams()
  const { session } = useAuth()
  const [subscriptions, setSubscriptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [loadedId, setLoadedId] = useState()

  async function handleUnsubscribe(userId) {
    //if (!session) return;
    //@ARROW, we would need an unsubscribe backend function here
    /*const { data, error: subscribeError } = await supabase.rpc('unsubscribe_from_profile', {
      subscriber_id: session.user.id,
      profile_id: profile.id
    })*/
    setSubscriptions((prev) => prev.filter((sub) => {
      return sub.id !== userId
    }));
  }

  function SubscriptionPlacard({id, username, avatar_url}) {
      
      return (
        <div className="subscription-placard">
          <div>
            <ProfileAvatar className='sub-avatar' avatarUrl={avatar_url} />
            <Link className='sub-username' to={`/profile/${id}`}>{username}</Link>
          </div>
          <div>
            <button className='unsub' onClick={() => {handleUnsubscribe(id)}}>Unsubscribe</button>
          </div>
        </div>
      )
    }

  useEffect(() => {
    let active = true

    async function loadSubscriptions() {
      try {
        if (!id) {
          setError('This profile link is missing an ID.')
          setLoading(false)
          setLoadedId(id)
          return
        }

        const { data, error: profileError } = {error : null, data : {
          id : session?.user.id,
          subscriptions : ['8a9b55b9-a840-4cf9-a805-9ae9f178a227'] // Example subscription IDs
        }};/*await supabase
          .from('profiles')
          .select('id, subscriptions')
          .eq('id', id)*/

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

        Promise.all([...(data?.subscriptions.map(async (userId) => {
          const { data: userData, error: userError } = await supabase
            .from('profiles')
            .select('id,username,avatar_url')
            .eq('id', userId)
            .maybeSingle()

          if (userError) {
            setError(userError.message)
          } else {
            return userData
          }
        }))]).then((subs) => {
          setSubscriptions(subs ?? [])
        })
      } catch (error) {
        setError('Failed to load subscriptions.')
      }
    }

    void loadSubscriptions()
    return () => { active = false }
  }, [id, session])

  if (error) {
    return (
      <main className="profile-page">
        <p className="state-message state-error" role="alert">{error || 'This profile could not be found.'}</p>
      </main>
    )
  }

  return (
    <main className="subscriptions-page">
      <section className='subscriptions-body'>
        <h1>Your Subscriptions </h1>
        {
          subscriptions.map((userData) => (
            <SubscriptionPlacard key={userData.id} id={userData.id} username={userData.username} avatar_url={userData.avatar_url} />
          ))
        }
      </section>
    </main>
  );
}