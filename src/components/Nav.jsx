/**
 * Navigation bar component. `App.jsx` also defines its own Nav.
 * @module components/Nav
 */
import { useState, useEffect } from 'react'
import { useAuth, signIn, signOut } from '../lib/AuthContext'
import { Link, useLocation } from 'react-router-dom'
import { allUnreadCount } from '../lib/content-api'
import ProfileAvatar from './ProfileAvatar'
import { useProfileStatus } from '../App'
import DarkModeBtn from './DarkModeButton'

/**
 * Navigation links, account menu and unread count.
 * @function Nav
 * @memberof module:components/Nav~
 */
export default function Nav() {
  const { session } = useAuth()
  const userId = session?.user.id
  const location = useLocation()
  const notificationBackground = location.pathname === '/notifications'
    ? location.state?.backgroundLocation ??
      { ...location, pathname: '/', search: '', hash: '', state: null }
    : location
  const profileStatus = useProfileStatus(userId)
  const communityUsername = profileStatus?.username
    ? `${profileStatus.username[0].toUpperCase()}${profileStatus.username.slice(1)}`
    : 'Account'
  const [unreadStatus, setUnreadStatus] = useState({ userId: null, count: 0, error: '' })
  const unreadCount = unreadStatus.userId === userId ? unreadStatus.count : 0
  const notificationError = unreadStatus.userId === userId ? unreadStatus.error : ''

  useEffect(() => {
    let active = true
    if (!userId) return () => { active = false }

    /**
     * Refreshes the unread notification count.
     * @function loadUnreadCount
     * @memberof module:components/Nav~
     */
    function loadUnreadCount() {
      allUnreadCount(userId, session)
        .then(count => {
          if (!active) return
          setUnreadStatus({ userId, count, error: '' })
        })
        .catch(error => {
          if (active) {
            setUnreadStatus({
              userId,
              count: 0,
              error: error instanceof Error ? error.message : String(error),
            })
          }
        })
    }

    loadUnreadCount()
    const intervalId = window.setInterval(loadUnreadCount, 30000)

    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [userId, session, location.key])

  return (
    <header className="site-header">
      <Link className="brand" to="/">KACL</Link>
      <nav className="site-nav" aria-label="Main navigation">
        <Link to="/">Browse</Link>
        <Link to="/contests">Contests</Link>
        <Link className="nav-create" to="/new">New</Link>
        {session
          ? <details className="nav-account">
              <summary
                aria-label="Open account menu"
                title={profileStatus?.error || undefined}
              >
                <ProfileAvatar
                  avatarUrl={session.user.user_metadata?.avatar_url || session.user.user_metadata?.picture}
                  size="small"
                />
                <span>{communityUsername}</span>
                {userId && unreadCount > 0 && <span className="nav-unread-dot" aria-hidden="true" />}
                <svg aria-hidden="true" viewBox="0 0 16 16"><path d="m3 6 5 5 5-5" /></svg>
              </summary>
              <div className="nav-account-menu">
                <Link
                  aria-label={notificationError
                    ? `Notifications (unread count unavailable: ${notificationError})`
                    : `Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
                  className="nav-account-notifications"
                  to="/notifications"
                  state={{ backgroundLocation: notificationBackground }}
                  onClick={event => { event.currentTarget.closest('details').open = false }}
                >
                  <span>
                    Notifications
                    {notificationError && <span className="notification-count" title={notificationError}>!</span>}
                  </span>
                  {userId && unreadCount > 0 && <span className="notification-count">{unreadCount}</span>}
                  <svg aria-hidden="true" viewBox="0 0 16 16"><path d="m5 3 5 5-5 5" /></svg>
                </Link>
                <Link
                  to={`/profile/${session.user.id}`}
                  onClick={event => { event.currentTarget.closest('details').open = false }}
                >
                  Profile
                </Link>
                <Link
                  to="/profile/edit"
                  onClick={event => { event.currentTarget.closest('details').open = false }}
                >
                  Settings
                </Link>
                <button className="nav-auth" onClick={signOut}>Sign out</button>
              </div>
            </details>
          : <>
            <button className="nav-auth" onClick={() => signIn('github')}>Sign up</button>
            <button className="nav-auth" onClick={() => signIn('discord')}>Discord</button>
          </>}
        <DarkModeBtn></DarkModeBtn>  
      </nav>
    </header>
  )
}
