import { HashRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth, signIn, signOut } from './lib/AuthContext';
import { useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import ProfileAvatar from './components/ProfileAvatar';
import Home from './pages/Home';
import Editor from './pages/Editor';
import EditorJS from './pages/EditorJS';
import Subscriptions from './pages/Subscriptions'
import Project from './pages/Project';
import Profile from './pages/Profile';
import EditProfile from './pages/EditProfile';
import Notifications from './pages/Notifications';
import DarkModeBtn from './components/DarkModeButton';

export function useProfileStatus(userId) {
  const [profileStatus, setProfileStatus] = useState(null);

  useEffect(() => {
    let active = true;
    if (!userId) return () => { active = false; };

    supabase.from('profiles')
      .select('id,username,bio,avatar_url,project_moderators(role)')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (active) {
          setProfileStatus({
            userId: data.id ?? '',
            username: data.username ?? '',
            bio: data.bio ?? '',
            avatar_url: data.avatar_url ?? '',
            project_moderators: data.project_moderators ?? {},
            error: error ?? ''
          });
        }
      })
      .catch(error => {
        if (active) {
          setProfileStatus({
            userId,
            username: '',
            error: error instanceof Error ? error.message : String(error),
          });
        }
      });

    return () => { active = false; };
  }, [userId]);
  return profileStatus?.userId === userId ? profileStatus : null;
}

function Nav() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const location = useLocation();
  const notificationBackground = location.pathname === '/notifications'
    ? location.state?.backgroundLocation ??
      { ...location, pathname: '/', search: '', hash: '', state: null }
    : location;
  const profileStatus = useProfileStatus(userId);
  const communityUsername = profileStatus?.username
    ? `${profileStatus.username[0].toUpperCase()}${profileStatus.username.slice(1)}`
    : 'Account';
  const [unreadStatus, setUnreadStatus] = useState({ userId: null, count: 0, error: '' });
  const unreadCount = unreadStatus.userId === userId ? unreadStatus.count : 0;
  const notificationError = unreadStatus.userId === userId ? unreadStatus.error : '';

  useEffect(() => {
    let active = true;
    if (!userId) return () => { active = false; };

    function loadUnreadCount() {
      supabase.from('project_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', userId)
        .is('read_at', null)
        .then(({ count, error }) => {
          if (!active) return;
          setUnreadStatus({ userId, count: count ?? 0, error: error?.message ?? '' });
        })
        .catch(error => {
          if (active) {
            setUnreadStatus({
              userId,
              count: 0,
              error: error instanceof Error ? error.message : String(error),
            });
          }
        });
    }

    loadUnreadCount();
    const intervalId = window.setInterval(loadUnreadCount, 30000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [userId, location.key]);

  return (
    <header className="site-header">
      <Link className="brand" to="/">KACL</Link>
      <nav className="site-nav" aria-label="Main navigation">
        <Link to="/">Browse</Link>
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
                  onClick={event => { event.currentTarget.closest('details').open = false; }}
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
                  onClick={event => { event.currentTarget.closest('details').open = false; }}
                >
                  Profile
                </Link>
                <Link
                  to="/profile/edit"
                  onClick={event => { event.currentTarget.closest('details').open = false; }}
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
  );
}

function Footer() {
  return (
    <div>
     <svg id = "footer-svg" viewBox="0 0 500 25" preserveAspectRatio="none">
      <polygon points = '0,25 500,25 500,0' fill = "black"/>
     </svg>

     <footer className="site-footer">
      <p>
        <strong>KACL</strong> — Open-source community coding platform (MIT License).
      </p>
      <p>
        
        <a href="https://github.com/Arrow-programming/KACP-Alternative-WIP"
          target="_blank"
          rel="noopener noreferrer">
          GitHub
        </a>
      </p>
      <p className="footer-disclaimer">
        Independent community project. Not affiliated with or endorsed by Khan Academy.
      </p>
     </footer>
    </div>
  );
}

function AppContent() {
  const location = useLocation();
  const isNotificationsOpen = location.pathname === '/notifications';
  const backgroundLocation = location.state?.backgroundLocation ??
    (isNotificationsOpen
      ? { ...location, pathname: '/', search: '', hash: '', state: null }
      : null);

  return (
    <>
      <Nav />
      <Routes location={backgroundLocation || location}>
        <Route path="/" element={<Home />} />
        <Route path="/new/html" element={<Editor />} />
        <Route path="/new/js" element={<EditorJS />} />
        <Route path="/project/:id" element={<Project />} />
        <Route path="/profile/edit" element={<EditProfile />} />
        <Route path="/profile/:id" element={<Profile />} />
        <Route path="/subscriptions/:id" element={<Subscriptions />} />
      </Routes>
      {isNotificationsOpen && (
        <Routes location={location}>
          <Route path="/notifications" element={<Notifications />} />
        </Routes>
      )}
      <Footer />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <AppContent />
      </HashRouter>
    </AuthProvider>
  );
}
