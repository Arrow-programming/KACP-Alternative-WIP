
import { HashRouter, Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth, signIn, signOut } from './lib/AuthContext';
import { useEffect, useRef, useState } from 'react';
import { supabase } from './lib/supabase';
import ProfileAvatar from './components/ProfileAvatar';
import Home from './pages/Home';
import Editor from './pages/Editor';
import EditorJS from './pages/EditorJS';
import AuthPage from './pages/AuthPage';
import EditorShader from './pages/EditorShader';
import Subscriptions from './pages/Subscriptions';
import Project from './pages/Project';
import Profile from './pages/profile/main';
import EditProfile from './pages/EditProfile';
import Notifications from './pages/Notifications';
import ModCenter from './pages/ModCenter'
import DarkModeBtn from './components/DarkModeButton';
import HamburgerMenu from './components/HamburgerMenu';

export function useProfileStatus(userId) {
    const [profileStatus, setProfileStatus] = useState(null);
    const { profileRevision } = useAuth();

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
                        userId: data?.id ?? userId,
                        username: data?.username ?? '',
                        bio: data?.bio ?? '',
                        avatarUrl: data?.avatar_url ?? '',
                        avatar_url: data?.avatar_url ?? '',
                        project_moderators: data?.project_moderators ?? [],
                        error: error?.message ?? ''
                    });
                }
            })
            .catch(error => {
                if (active) {
                    setProfileStatus({
                        userId,
                        username: '',
                        bio: '',
                        avatarUrl: '',
                        avatar_url: '',
                        project_moderators: [],
                        error: error instanceof Error ? error.message : String(error)
                    });
                }
            });

        return () => { active = false; };
    }, [userId, profileRevision]);

    return profileStatus?.userId === userId ? profileStatus : null;
}


function Nav() {
  const { session } = useAuth();
  const nav = useNavigate();
  const userId = session?.user.id;
  const location = useLocation();
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [isModerator, setIsModerator] = useState(false);
  const accountMenuRef = useRef(null);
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    if (!userId) return () => { active = false; };

    supabase.rpc('is_project_moderator')
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setIsModerator(data === true);
      })
      .catch(checkError => {
        if (active) {
          setIsModerator(false);
        }
      });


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

  useEffect(() => {
    if (!newMenuOpen) return undefined;

    function closeOnEscape(event) {
      if (event.key === 'Escape') setNewMenuOpen(false);
    }

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [newMenuOpen]);

  useEffect(() => {
    function closeAccountMenu(event) {
      const menu = accountMenuRef.current;
      if (menu?.open && !menu.contains(event.target)) {
        menu.open = false;
      }
    }

    document.addEventListener('pointerdown', closeAccountMenu);
    return () => document.removeEventListener('pointerdown', closeAccountMenu);
  }, []);

  return (
    <>
      <header className="site-header">
        <Link className="brand" to="/">CloverCode</Link>
        <nav id="primary-nav"
          className={`site-nav${mobileMenuOpen ? ' is-open' : ''}`}
          aria-label="Main navigation">
          
          {isModerator && <Link to='/mod-center'>Mod Center</Link>}
          <Link to="/">Browse</Link>
          {session && (
            <button
              className="nav-create"
              type="button"
              aria-haspopup="dialog"
              aria-expanded={newMenuOpen}
              onClick={() => setNewMenuOpen(true)}
            >
              New
            </button>
          )}

          {session && <details className="nav-account" ref={accountMenuRef}>
                <summary
                  aria-label="Open account menu"
                  title={profileStatus?.error || undefined}
                >
                  <ProfileAvatar
                    avatarUrl={profileStatus?.avatarUrl}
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
                  {profileStatus?.project_moderators && [].concat(profileStatus.project_moderators).length > 0 && (
                    <Link to="/mod-center" onClick={event => { event.currentTarget.closest('details').open = false; }}>
                      Mod Center
                    </Link>
                  )}
                  <button className="nav-auth" onClick={signOut}>Sign out</button>
                </div>
              </details>
          }
          { !session && <Link to="/login">Login</Link>}
          <DarkModeBtn />
        </nav>
        <HamburgerMenu
          isOpen={mobileMenuOpen}
          onClick={() => setMobileMenuOpen(open => !open)}
        />
      </header>

      {newMenuOpen && (
        <div
          className="new-project-backdrop"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setNewMenuOpen(false);
          }}
        >
          <section
            className="new-project-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-project-title"
          >
            <div className="new-project-heading">
              <h2 id="new-project-title">Create a new project</h2>
              <button
                className="discrete-btn new-project-close"
                type="button"
                aria-label="Close"
                onClick={() => setNewMenuOpen(false)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <p>Choose a language to start with.</p>
            <div className="new-project-options">
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  nav('/new/html');
                }}
              >
                <strong>HTML</strong>
                <span>HTML, CSS, and JavaScript</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  nav('/new/js');
                }}
              >
                <strong>JavaScript</strong>
                <span>p5.js canvas</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  nav('/new/pjs');
                }}
              >
                <strong>Khan Processing</strong>
                <span>KA-compatible Processing.js</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  nav('/new/shader');
                }}
              >
                <strong>Shadercode</strong>
                <span>GLSL ES 3 multipass shader workspace</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function Footer() {
  return (
    <div>
      <svg id="footer-svg" viewBox="0 0 500 25" preserveAspectRatio="none">
        <polygon points="0,25 500,25 500,0" fill="black" />
      </svg>

      <footer className="site-footer">
        <div id="footer-flexbox">
          <p>
            <strong>CloverCode</strong> — Open-source community coding platform (
            <a
              href="https://opensource.org/license/mit"
              target="_blank"
              rel="noopener noreferrer"
              className="footer-link"
            >
              MIT License
            </a>).
          </p>

          <p>
            <a
              href="https://github.com/Arrow-programming/KACP-Alternative-WIP"
              target="_blank"
              rel="noopener noreferrer"
              className="footer-link"
            >
              GitHub
            </a>
          </p>

          <p className="footer-disclaimer">
            Independent community project. Not affiliated with or endorsed by Khan Academy.
          </p>
        </div>

        <hr id="footer-hr" />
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
      <div className="page-content">
        <Routes location={backgroundLocation || location}>
          <Route path="/" element={<Home />} />
          <Route path="/new/html" element={<Editor />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/register" element={<AuthPage />} />
          <Route path="/new/js" element={<EditorJS key="p5" />} />
          <Route path="/new/pjs" element={<EditorJS key="pjs" renderer="pjs" />} />
          <Route path="/new/shader" element={<EditorShader/>} />
          <Route path="/project/:id" element={<Project />} />
          <Route path="/profile/edit" element={<EditProfile />} />
          <Route path="/profile/:id" element={<Profile />} />
          <Route path="/subscriptions/:id" element={<Subscriptions />} />
          <Route path="/mod-center" element={<ModCenter />} />
        </Routes>
      </div>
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