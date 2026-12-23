/**
 * Subscriptions and subscribers.
 * @module pages/Subscriptions
 */
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ProfileAvatar from '../components/ProfileAvatar'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabase'
import { contentId, contentPages, contentRequest } from '../lib/content-api'

const subscriptionPageTabs = [
  { id: 'subscriptions', label: 'Subscriptions' },
  { id: 'subscribers', label: 'Subscribers' },
];

// Utility
/**
 * Capitalizes the first letter.
 * @param {string} word
 * @returns {string}
 * @function CapProper
 * @memberof module:pages/Subscriptions~
 */
function CapProper(word) {
  return word[0].toUpperCase() + word.slice(1)
}

/**
 * A followed profile with an unsubscribe action.
 * @param {Object} props
 * @function SubscriptionPlacard
 * @memberof module:pages/Subscriptions~
 */
function SubscriptionPlacard({ id, username, avatar_url, onUnsubscribe }) {
  return (
    <div className="subscription-placard">
      <div>
        <ProfileAvatar className='sub-avatar' avatarUrl={avatar_url} />
        <Link className='sub-username' to={`/profile/${id}`}>{username || 'New creator'}</Link>
      </div>
      <div>
        {onUnsubscribe
          ? <button className='unsub' onClick={() => onUnsubscribe(id)}>Unsubscribe</button>
          : <span title="Older subscriptions are temporarily read-only">Saved</span>}
      </div>
    </div>
  )
}
/**
 * A subscriber.
 * @param {Object} props
 * @function SubscriberPlacard
 * @memberof module:pages/Subscriptions~
 */
function SubscriberPlacard({id, username, avatar_url}) {
  return (
    <div className="subscription-placard">
      <div>
        <ProfileAvatar className='sub-avatar' avatarUrl={avatar_url} />
        <Link className='sub-username' to={`/profile/${id}`}>{username || 'New creator'}</Link>
      </div>
    </div>
  )
}

/**
 * The subscriptions page.
 * @function Subscriptions
 * @memberof module:pages/Subscriptions~
 */
export default function Subscriptions() {
  const { id } = useParams()
  const { session, loading: authLoading } = useAuth()
  const userId = session?.user.id
  const [subscriptions, setSubscriptions] = useState([])
  const [subscribers, setSubscribers] = useState([])
  const [subPageTab, setSubPageTab] = useState('subscriptions')
  const [loadedFor, setLoadedFor] = useState(null) // which user the loaded list belongs to
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')

  /**
   * Unsubscribes. Older subscriptions are read-only.
   * @param {string} profileId
   * @function handleUnsubscribe
   * @memberof module:pages/Subscriptions~
   */
  async function handleUnsubscribe(profileId) {
    setActionError('')
    try {
      const item = subscriptions.find(row => row.id === profileId)
      if (item?.source === 'legacy') {
        throw new Error('Older subscriptions are temporarily read-only. Your subscription is preserved.')
      } else {
        await contentRequest(`/api/v2/profiles/${contentId(profileId)}/subscription`, {
          method: 'DELETE', session,
        })
      }
    } catch (error) {
      setActionError(error.message)
      return
    }
    setSubscriptions(previous => previous.filter(sub => sub.id !== profileId))
  }

    useEffect(() => {
      if (!userId || userId !== id) return
      let active = true

      Promise.all([
        supabase.from('profile_subscriptions')
          .select('created_at,profile:profiles!profile_subscriptions_subscriber_id_fkey(id,username,avatar_url)')
          .eq('profile_id', userId).order('created_at', { ascending: false }),
        contentPages(`/api/v2/profiles/${contentId(userId)}/subscribers`, session),
      ]).then(async ([legacy, fresh]) => {
          if (!active) return
          if (legacy.error) throw new Error(legacy.error.message)
          const ids = fresh.map(row => row.userId)
          const extra = ids.length ? await supabase.from('profiles')
            .select('id,username,avatar_url').in('id', ids) : { data: [], error: null }
          if (extra.error) throw new Error(extra.error.message)
          const byId = new Map((legacy.data ?? []).map(row => {
            const profile = Array.isArray(row.profile) ? row.profile[0] : row.profile
            return [profile?.id, profile]
          }).filter(([id]) => id))
          for (const profile of extra.data ?? []) byId.set(profile.id, profile)
          if (active) setSubscribers([...byId.values()])
        }).catch(error => { if (active) setError(error.message) })

      return () => { active = false }
    }, [id, userId, session])

  useEffect(() => {
    if (!userId || userId !== id) return
    let active = true

    Promise.all([
      supabase.from('profile_subscriptions')
        .select('created_at,profile:profiles!profile_subscriptions_profile_id_fkey(id,username,avatar_url)')
        .eq('subscriber_id', userId).order('created_at', { ascending: false }),
      contentPages('/api/v2/me/subscriptions', session),
    ]).then(async ([legacy, fresh]) => {
        if (!active) return
        if (legacy.error) throw new Error(legacy.error.message)
        const ids = fresh.map(row => row.profileId)
        const extra = ids.length ? await supabase.from('profiles')
          .select('id,username,avatar_url').in('id', ids) : { data: [], error: null }
        if (extra.error) throw new Error(extra.error.message)
        const byId = new Map((legacy.data ?? []).map(row => {
          const profile = Array.isArray(row.profile) ? row.profile[0] : row.profile
          return [profile?.id, profile && { ...profile, source: 'legacy' }]
        }).filter(([id]) => id))
        for (const profile of extra.data ?? []) if (!byId.has(profile.id)) {
          byId.set(profile.id, { ...profile, source: 'v2' })
        }
        setError('')
        setSubscriptions([...byId.values()])
        setLoadedFor(userId)
      })
      .catch(loadError => {
        if (!active) return
        setSubscriptions([])
        setError(loadError instanceof Error ? loadError.message : 'Could not load subscriptions.')
        setLoadedFor(userId)
      })

    // Arrow or someone else with access to the backend will have to implement this
    // THIS SHOULD GET THE SUBSCRIBERS THAT THE USER THAT IS VIEWING THIS HAS
    /*setSubscribers([{
      id: "0a4f7ff3-58cd-4234-a49a-07ce263e9f51",
      username: "Timothy",
      avatar_url: "data:image/svg+xml,%3csvg%20width='60'%20height='71'%20viewBox='0%200%2060%2071'%20fill='none'%20xmlns='http://www.w3.org/2000/svg'%3e%3cpath%20d='M14.6781%2062.5L10.1781%2071L4.17773%2068.5L7.67811%2060C-15.1219%2021.6%2028.1781%204.33333%2052.6781%200.5C74.2781%2059.7%2035.5114%2066.3333%2014.6781%2062.5Z'%20fill='%23DAD479'/%3e%3ccircle%20cx='21.25'%20cy='31.5'%20r='3'%20fill='black'/%3e%3ccircle%20cx='39.25'%20cy='37'%20r='3'%20fill='black'/%3e%3cpath%20d='M39.9489%2015.5C44.2617%209.51851%2048.8284%204.92161%2052.25%201.5M39.9489%2015.5C43.5493%2013.5%2051.65%2010.1%2055.25%2012.5M39.9489%2015.5C36.9489%2019.6607%2033.8298%2024.2494%2030.7258%2029M39.9489%2015.5C38.8826%2012.3333%2038.25%206%2034.25%206M30.7258%2029C36.4005%2026%2049.75%2022.9%2057.75%2034.5M30.7258%2029C27.75%2021%2019.75%2015.5%2011.75%2019M30.7258%2029C28.6868%2032.1206%2025.9724%2036.4827%2023.25%2040.9293M7.25%2069C10.1367%2063.6318%2010.0498%2062.8739%2014.75%2055M14.75%2055C20.3495%2053.5%2031.25%2049.8%2041.25%2059M14.75%2055C14.0484%2045.5%203.2177%2040.6667%200.75%2041.5M14.75%2055C16.8874%2051.4194%2020.074%2046.1169%2023.25%2040.9293M23.25%2040.9293C30.25%2039.7862%2045.95%2040%2052.75%2050M23.25%2040.9293C19.5833%2036.9529%2010.15%2029.4%201.75%2031'%20stroke-width='1.5'%20stroke-linecap='round'%20stroke='%23999D6D'%20stroke-opacity='0.3'/%3e%3cpath%20d='M14.25%2062C32.4167%2063.3333%2065.45%2052.8%2052.25%200C74.75%2056.5%2034.75%2067.5%2014.25%2062Z'%20fill='black'%20fill-opacity='0.1'/%3e%3c/svg%3e"
    }])*/
    /*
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
      */

    return () => {active = false}
  }, [id, userId, session])

  let body
  if (authLoading || (userId && userId === id && loadedFor !== userId)) {
    body = <p className="state-message">Loading {subPageTab}…</p>
  } else if (!session) {
    body = <p className="state-message">Log in to see your {subPageTab}.</p>
  } else if (userId !== id) {
    body = <p className="state-message">You can only view your own {subPageTab}. <Link to={`/subscriptions/${userId}`}>Go to yours</Link></p>
  } else if (error) {
    body = <p className="state-message state-error" role="alert">{error}</p>
  } else if (subscriptions.length === 0 && subPageTab === 'subscriptions') {
    body = <p className="state-message">You haven’t subscribed to anyone yet. Open a profile and press Subscribe.</p>
  } else if (subscribers.length === 0 && subPageTab === 'subscribers') {
    body = <p className="state-message">You don't currently have any subscribers. Create and published projects to attract Subscribers.</p>
  } else if (subPageTab === 'subscriptions') {
    body = subscriptions.map(userData => (
      <SubscriptionPlacard
        key={userData.id}
        id={userData.id}
        username={userData.username}
        avatar_url={userData.avatar_url}
        onUnsubscribe={userData.source === 'legacy' ? null : handleUnsubscribe}
      />
    ))
  } else if (subPageTab === 'subscribers') {
    body = subscribers.map(userData => (
      <SubscriberPlacard
        key={userData.id}
        id={userData.id}
        username={userData.username}
        avatar_url={userData.avatar_url}
      />
    ))
  }

  return (
    <main className="subscriptions-page">
      <section className='subscriptions-body'>
        <div className="subscription-main-tabs" role="tablist" aria-label="Sub viewer">
          {subscriptionPageTabs.map(tab => (
            <button
              className={`sub-page-main-tab${subPageTab === tab.id ? ' is-active' : ''}`}
              id={`sub-page-tab-${tab.id}`}
              key={tab.id}
              onClick={() => setSubPageTab(tab.id)}
              role="tab"
              aria-selected={subPageTab === tab.id}
              aria-controls="sub-page-tab-content"
            >
              {tab.label}
            </button>
          ))}
        </div>
      
        <h1>Your {CapProper(subPageTab)}</h1>
        {actionError && <p className="state-message state-error" role="alert">{actionError}</p>}
        {body}
      </section>
    </main>
  )
}
