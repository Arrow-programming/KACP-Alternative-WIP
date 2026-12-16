import { HashRouter, Routes, Route, Link } from 'react-router-dom'
import { AuthProvider, useAuth, signIn, signOut } from './lib/AuthContext'
import Home from './pages/Home'
import Editor from './pages/Editor'

function Nav() {
  const { session } = useAuth()
  return (
    <nav style={{ display: 'flex', gap: 12, padding: 12 }}>
      <Link to="/">Browse</Link> <Link to="/new">New project</Link>
      {session
        ? <button onClick={signOut}>Sign out</button>
        : <><button onClick={() => signIn('github')}>GitHub</button>
            <button onClick={() => signIn('discord')}>Discord</button></>}
    </nav>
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
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}