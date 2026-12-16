import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function Home() {
  const [projects, setProjects] = useState<any[]>([])
  useEffect(() => {
    supabase.from('projects')
      .select('id,title,created_at,profiles(username)')
      .eq('is_published', true)
      .order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => setProjects(data ?? []))
  }, [])

  return (
    <div>
      <h2>Newest projects</h2>
      {projects.map(p => (
        <div key={p.id}><Link to={`/project/${p.id}`}>{p.title}</Link> by {p.profiles?.username}</div>
      ))}
    </div>
  )
}