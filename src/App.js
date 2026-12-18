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
import EditProfile from './pages/EditProfile'
import Notifications from './pages/Notifications'
import DarkModeBtn from './components/DarkMode'

export function useProfileStatus(userId) {
  const [profileStatus, setProfileStatus] = useState({ userId: null, username: '', error: '' })

  useEffect(() => {
    let active = true
    if (!userId) return () => { active = false }

    supabase.from('profiles')
      .select('username')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (active) {
          setProfileStatus({
            userId,
            username: data?.username ?? '',
            error: error?.message ?? '',
          })
        }
      })
      .catch(error => {
        if (active) {
          setProfileStatus({
            userId,
            username: '',
            error: error instanceof Error ? error.message : String(error),
          })
        }
      })

    return () => { active = false }
  }, [userId])

  return profileStatus.userId === userId ? profileStatus : null
}

import Signin from './pages/Signin'

function AppContent() {
  const location = useLocation()
  const isNotificationsOpen = location.pathname === '/notifications'
  const backgroundLocation = location.state?.backgroundLocation ??
    (isNotificationsOpen
      ? { ...location, pathname: '/', search: '', hash: '', state: null }
      : null)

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
      </Routes>
      {isNotificationsOpen && (
        <Routes location={location}>
          <Route path="/notifications" element={<Notifications />} />
        </Routes>
      )}
    </>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <AppContent />
      </HashRouter>
    </AuthProvider>
  )
}