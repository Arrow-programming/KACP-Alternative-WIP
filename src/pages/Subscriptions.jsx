import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ProfileAvatar from '../components/ProfileAvatar'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabase'

function SubscriptionPlacard({ id, username, avatar_url, onUnsubscribe }) {
  return (
    <div className="subscription-placard">
      <div>
        <ProfileAvatar className='sub-avatar' avatarUrl={avatar_url} />
        <Link className='sub-username' to={`/profile/${id}`}>{username || 'New creator'}</Link>
      </div>
      <div>
        <button className='unsub' onClick={() => onUnsubscribe(id)}>Unsubscribe</button>
      </div>
    </div>
  )
}

export default function Subscriptions() {
  const { id } = useParams()
  const { session, loading: authLoading } = useAuth()
  const userId = session?.user.id
  const [subscriptions, setSubscriptions] = useState([])
  const [loadedFor, setLoadedFor] = useState(null) // which user the loaded list belongs to
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')

  async function handleUnsubscribe(profileId) {
    setActionError('')
    const { error: unsubscribeError } = await supabase.rpc('unsubscribe_from_profile', {
      subscriber_id: userId,
      profile_id: profileId
    })
    if (unsubscribeError) {
      setActionError(unsubscribeError.message)
      return
    }
    setSubscriptions(previous => previous.filter(sub => sub.id !== profileId))
  }

  useEffect(() => {
    // Subscriptions are private: only the owner can open this page
    if (!userId || userId !== id) return
    let active = true

    supabase.from('profile_subscriptions')
      .select('created_at,profile:profiles!profile_subscriptions_profile_id_fkey(id,username,avatar_url)')
      .eq('subscriber_id', userId)
      .order('created_at', { ascending: false })
      .then(({ data, error: queryError }) => {
        if (!active) return
        if (queryError) {
          setError(queryError.message)
        } else {
          setError('')
          setSubscriptions((data ?? [])
            .map(row => Array.isArray(row.profile) ? row.profile[0] : row.profile)
            .filter(Boolean))
        }
        setLoadedFor(userId)
      })

    return () => { active = false }
  }, [id, userId])

  let body
  if (authLoading || (userId && userId === id && loadedFor !== userId)) {
    body = <p className="state-message">Loading subscriptions…</p>
  } else if (!session) {
    body = <p className="state-message">Log in to see your subscriptions.</p>
  } else if (userId !== id) {
    body = <p className="state-message">You can only view your own subscriptions. <Link to={`/subscriptions/${userId}`}>Go to yours</Link></p>
  } else if (error) {
    body = <p className="state-message state-error" role="alert">{error}</p>
  } else if (subscriptions.length === 0) {
    body = <p className="state-message">You haven’t subscribed to anyone yet. Open a profile and press Subscribe.</p>
  } else {
    body = subscriptions.map(userData => (
      <SubscriptionPlacard
        key={userData.id}
        id={userData.id}
        username={userData.username}
        avatar_url={userData.avatar_url}
        onUnsubscribe={handleUnsubscribe}
      />
    ))
  }

  return (
    <main className="subscriptions-page">
      <section className='subscriptions-body'>
        <h1>Your Subscriptions</h1>
        {actionError && <p className="state-message state-error" role="alert">{actionError}</p>}
        {body}
      </section>
    </main>
  )
}
