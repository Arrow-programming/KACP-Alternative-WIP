import { HashRouter, Routes, Route, Link, useLocation } from 'react-router-dom'
import { AuthProvider } from './lib/AuthContext'
import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import ProfileAvatar from './components/ProfileAvatar'
import Home from './pages/Home'
import Editor from './pages/Editor'
import EditorPJS from './pages/EditorPJS'
import Project from './pages/Project'
import Profile from './pages/Profile'
import Signin from './pages/Signin'
import Subscriptions from './pages/Subscriptions'
import EditProfile from './pages/EditProfile'
import Notifications from './pages/Notifications'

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
      <Routes location={backgroundLocation || location}>
        <Route path="/" element={<Home />} />
        <Route path="/new/html" element={<Editor />} />
        <Route path="/new/pjs" element={<EditorPJS />} />
        <Route path="/project/:id" element={<Project />} />
        <Route path="/profile/edit" element={<EditProfile />} />
        <Route path="/profile/:id" element={<Profile />} />
        <Route path='/signin' element={<Signin />} />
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
