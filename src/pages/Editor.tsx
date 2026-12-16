import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import CodeMirror from '@uiw/react-codemirror'
import { html as htmlLang } from '@codemirror/lang-html'
import { javascript } from '@codemirror/lang-javascript'
import SandboxPreview from '../components/SandboxPreview'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/AuthContext'

export default function Editor() {
  const { session } = useAuth()
  const nav = useNavigate()
  const [title, setTitle] = useState('Untitled')
  const [code, setCode] = useState({ html: '<h1>Hello!</h1>', css: 'h1 { color: tomato; }', js: '' })
  const [tab, setTab] = useState<'html' | 'css' | 'js'>('html')

  async function save(publish: boolean) {
    if (!session) return alert('Sign in first')
    const { data, error } = await supabase.from('projects')
      .insert({ author_id: session.user.id, title, code, is_published: publish })
      .select().single()
    if (error) return alert(error.message)
    nav(`/project/${data.id}`)
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', height: '90vh' }}>
      <div>
        <input value={title} onChange={e => setTitle(e.target.value)} />
        {(['html', 'css', 'js'] as const).map(t => <button key={t} onClick={() => setTab(t)}>{t}</button>)}
        <button onClick={() => save(false)}>Save draft</button>
        <button onClick={() => save(true)}>Publish</button>
        <CodeMirror
          value={code[tab]} height="80vh"
          extensions={[tab === 'js' ? javascript() : htmlLang()]}
          onChange={v => setCode(c => ({ ...c, [tab]: v }))}
        />
      </div>
      <SandboxPreview {...code} />
    </div>
  )
}