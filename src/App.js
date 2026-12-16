import { HashRouter, Routes, Route, Link } from 'react-router-dom'
import { AuthProvider, useAuth, signIn, signOut } from './lib/AuthContext'
import Home from './pages/Home'
import Editor from './pages/Editor'
import Project from './pages/Project'
import Profile from './pages/Profile'
import EditProfile from './pages/EditProfile'

function Nav() {
  const { session } = useAuth()
  return (
    <header className="site-header">
      <Link className="brand" to="/">KACL</Link>
      <nav className="site-nav" aria-label="Main navigation">
        <Link to="/">Browse</Link>
        <Link className="nav-create" to="/new">New</Link>
        {session
          ? <>
            <Link to={`/profile/${session.user.id}`}>Profile</Link>
            <button className="nav-auth" onClick={signOut}>Sign out</button>
          </>
          : <>
            <button className="nav-auth" onClick={() => signIn('github')}>GitHub</button>
            <button className="nav-auth" onClick={() => signIn('discord')}>Discord</button>
          </>}
      </nav>
    </header>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Nav />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/new" element={<Editor />} />
          <Route path="/project/:id" element={<Project />} />
          <Route path="/profile/edit" element={<EditProfile />} />
          <Route path="/profile/:id" element={<Profile />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}