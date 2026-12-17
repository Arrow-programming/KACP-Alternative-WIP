import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import CodeMirror from '@uiw/react-codemirror'
import { html as htmlLang } from '@codemirror/lang-html'
import CommentThread from '../components/CommentThread'
import MentionTextarea from '../components/MentionTextarea'
import ProfileAvatar from '../components/ProfileAvatar'
import RoleBadges from '../components/RoleBadges'
import SandboxPreview from '../components/SandboxPreview'
import { signIn, useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabase'

const discussionTabs = [
  { id: 'help', label: 'Help Requests' },
  { id: 'questions', label: 'Questions' },
  { id: 'tips_thanks', label: 'Comments' },
]

const projectTabs = [
  { id: 'about', label: 'About' },
  { id: 'documentation', label: 'Documentation' },
  { id: 'spin-offs', label: 'Spin-offs' },
  { id: 'guidelines', label: 'Guidelines' },
]

function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles
}

function buildThreads(comments) {
  const threads = comments.map(comment => ({ ...comment, replies: [] }))
  const byId = new Map(threads.map(comment => [comment.id, comment]))
  const roots = []

  for (const comment of threads) {
    let root = comment
    const visited = new Set()
    while (root.parent_id && byId.has(root.parent_id) && !visited.has(root.id)) {
      visited.add(root.id)
      root = byId.get(root.parent_id)
    }

    if (root.id === comment.id) roots.push(comment)
    else root.replies.push(comment)
  }

  return roots
}

function isProjectRecord(value) {
  if (!value || typeof value !== 'object') return false
  const project = value
  if (typeof project.id !== 'string' || typeof project.title !== 'string') return false
  if (typeof project.author_id !== 'string' || typeof project.is_published !== 'boolean') return false
  if (!project.code || typeof project.code !== 'object') return false
  const code = project.code
  if (code.format === 'single') return typeof code.source === 'string'
  return typeof code.html === 'string' && typeof code.css === 'string' && typeof code.js === 'string'
}

function toSingleHtml(code) {
  if (code.format === 'single') return code.source
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <style>
${code.css}
  </style>
</head>
<body>
${code.html}
<script>
${code.js}
</script>
</body>
</html>`
}

export default function Project() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { session, loading: authLoading } = useAuth()
  const [project, setProject] = useState(null)
  const [editorProjectId, setEditorProjectId] = useState('')
  const [editedSource, setEditedSource] = useState('')
  const [editorTitle, setEditorTitle] = useState('')
  const [isSpinningOff, setIsSpinningOff] = useState(false)
  const [savingProject, setSavingProject] = useState(false)
  const [saveProjectError, setSaveProjectError] = useState('')
  const [saveProjectStatus, setSaveProjectStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [discussionTab, setDiscussionTab] = useState('questions')
  const [projectTab, setProjectTab] = useState('about')
  const [discussionData, setDiscussionData] = useState({ key: '', comments: [], error: '' })
  const [spinOffData, setSpinOffData] = useState({ key: '', projects: [], error: '' })
  const [commentSort, setCommentSort] = useState('recent')
  const [commentText, setCommentText] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [discussionActionError, setDiscussionActionError] = useState('')
  const [discussionRefresh, setDiscussionRefresh] = useState(0)
  const [moderatorCheck, setModeratorCheck] = useState({ userId: null, isModerator: false, error: '' })
  const [submittingComment, setSubmittingComment] = useState(false)
  const [pendingVote, setPendingVote] = useState('')
  const [deletingCommentId, setDeletingCommentId] = useState('')
  const [previewVersion, setPreviewVersion] = useState(0)
  const [spinning, setSpinning] = useState(false)//For the restart icon spinning
  const discussionSectionRef = useRef(null)
  const previewRef = useRef(null)
  const currentUserId = session?.user.id ?? null
  const projectId = project?.id
  const canDiscuss = Boolean(project?.is_published)
  const canStartHelpRequest = Boolean(currentUserId && project?.author_id === currentUserId)
  const discussionKey = `${projectId ?? ''}:${discussionTab}:${discussionRefresh}`
  const hasDiscussionData = discussionData.key === discussionKey
  const hasSpinOffData = spinOffData.key === projectId
  const comments = hasDiscussionData ? discussionData.comments : []
  const commentsLoading = Boolean(projectId && canDiscuss && !hasDiscussionData)
  const discussionLoadError = hasDiscussionData ? discussionData.error : ''
  const discussionError = discussionActionError || discussionLoadError
  const isModerator = Boolean(currentUserId && moderatorCheck.userId === currentUserId && moderatorCheck.isModerator)
  const moderatorError = currentUserId && moderatorCheck.userId === currentUserId ? moderatorCheck.error : ''
  const editorReady = Boolean(project && editorProjectId === project.id)
  const shouldSaveAsSpinOff = Boolean(project && (isSpinningOff || currentUserId !== project.author_id))
  const liveCode = { format: 'single', source: editedSource }

  useEffect(() => {
    if (authLoading) return
    let active = true

    async function loadProject() {
      if (!id) {
        setError('This project link is missing an ID.')
        setLoading(false)
        return
      }

      const { data, error: queryError } = await supabase.from('projects')
        .select('id,title,author_id,is_published,code,profiles(id,username,project_moderators(role))')
        .eq('id', id)
        .maybeSingle()

      if (!active) return
      if (queryError) {
        setError(queryError.message)
      } else if (!data || !isProjectRecord(data) ||
        (!data.is_published && data.author_id !== session?.user.id)) {
        setError('This project doesn’t exist or isn’t available to you.')
      } else {
        setProject(data)
        setEditorProjectId(data.id)
        setEditedSource(toSingleHtml(data.code))
        setEditorTitle(data.author_id === session?.user.id ? data.title : `Spin-off of "${data.title}"`)
        setIsSpinningOff(data.author_id !== session?.user.id)
      }
      setLoading(false)
    }

    void loadProject()
    return () => { active = false }
  }, [authLoading, id, session?.user.id])

  useEffect(() => {
    if (!projectId || projectTab !== 'spin-offs') return
    let active = true

    supabase.from('projects')
      .select('id,title,author_id,created_at,thumbnail:code->>thumbnail,profiles(username)')
      .eq('parent_project_id', projectId)
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .then(({ data, error: queryError }) => {
        if (!active) return
        setSpinOffData({
          key: projectId,
          projects: queryError ? [] : data ?? [],
          error: queryError?.message ?? '',
        })
      })
      .catch(loadError => {
        if (!active) return
        setSpinOffData({
          key: projectId,
          projects: [],
          error: loadError instanceof Error ? loadError.message : String(loadError),
        })
      })

    return () => { active = false }
  }, [projectId, projectTab])

  useEffect(() => {
    if (!projectId || !canDiscuss) return
    let active = true

    let query = supabase.from('project_comments')
      .select('id,project_id,author_id,parent_id,category,body,upvotes,downvotes,created_at,profiles(username,avatar_url,project_moderators(role)),project_comment_votes(value)')
      .eq('project_id', projectId)
    query = discussionTab === 'tips_thanks'
      ? query.in('category', ['tips', 'thanks'])
      : query.eq('category', discussionTab)

    query.order('created_at', { ascending: true })
      .then(({ data, error: queryError }) => {
        if (!active) return
        setDiscussionData({
          key: discussionKey,
          comments: queryError ? [] : data ?? [],
          error: queryError?.message ?? '',
        })
      })
      .catch(loadError => {
        if (!active) return
        setDiscussionData({
          key: discussionKey,
          comments: [],
          error: loadError instanceof Error ? loadError.message : String(loadError),
        })
      })

    return () => { active = false }
  }, [projectId, canDiscuss, discussionTab, discussionRefresh, discussionKey])

  useEffect(() => {
    if (!currentUserId) return
    let active = true

    supabase.rpc('is_project_moderator')
      .then(({ data, error: queryError }) => {
        if (!active) return
        setModeratorCheck({
          userId: currentUserId,
          isModerator: data === true,
          error: queryError?.message ?? '',
        })
      })
      .catch(checkError => {
        if (active) {
          setModeratorCheck({
            userId: currentUserId,
            isModerator: false,
            error: checkError instanceof Error ? checkError.message : String(checkError),
          })
        }
      })

    return () => { active = false }
  }, [currentUserId])

  async function startDiscussionSignIn() {
    try {
      const { error: signInError } = await signIn('github')
      if (signInError) setDiscussionActionError(signInError.message)
    } catch (signInError) {
      setDiscussionActionError(signInError instanceof Error ? signInError.message : String(signInError))
    }
  }

  async function submitComment(event) {
    event.preventDefault()
    if (!session) {
      await startDiscussionSignIn()
      return
    }

    const body = commentText.trim()
    if (!body) return
    setSubmittingComment(true)
    setDiscussionActionError('')

    try {
      const { error: insertError } = await supabase.from('project_comments').insert({
        project_id: project.id,
        author_id: session.user.id,
        parent_id: replyTo?.id ?? null,
        category: replyTo?.category ?? (discussionTab === 'tips_thanks' ? 'tips' : discussionTab),
        body,
      })

      if (insertError) {
        setDiscussionActionError(insertError.message)
      } else {
        setCommentText('')
        setReplyTo(null)
        setDiscussionRefresh(version => version + 1)
      }
    } catch (insertError) {
      setDiscussionActionError(insertError instanceof Error ? insertError.message : String(insertError))
    } finally {
      setSubmittingComment(false)
    }
  }

  async function voteOnComment(comment, value) {
    if (!session) {
      await startDiscussionSignIn()
      return
    }

    setPendingVote(comment.id)
    setDiscussionActionError('')
    const currentVote = comment.project_comment_votes?.[0]?.value

    try {
      const result = currentVote === value
        ? await supabase.from('project_comment_votes')
            .delete()
            .eq('comment_id', comment.id)
            .eq('user_id', session.user.id)
        : await supabase.from('project_comment_votes')
            .upsert(
              { comment_id: comment.id, user_id: session.user.id, value },
              { onConflict: 'comment_id,user_id' },
            )

      if (result.error) {
        setDiscussionActionError(result.error.message)
      } else {
        setDiscussionRefresh(version => version + 1)
      }
    } catch (voteError) {
      setDiscussionActionError(voteError instanceof Error ? voteError.message : String(voteError))
    } finally {
      setPendingVote('')
    }
  }

  async function deleteComment(comment) {
    if (!isModerator) return
    if (!window.confirm('Delete this comment and its replies?')) return

    setDeletingCommentId(comment.id)
    setDiscussionActionError('')
    try {
      const { error: deleteError } = await supabase.from('project_comments')
        .delete()
        .eq('id', comment.id)

      if (deleteError) {
        setDiscussionActionError(deleteError.message)
      } else {
        setDiscussionRefresh(version => version + 1)
      }
    } catch (deleteError) {
      setDiscussionActionError(deleteError instanceof Error ? deleteError.message : String(deleteError))
    } finally {
      setDeletingCommentId('')
    }
  }

  function replyToComment(comment) {
    if (!session) {
      void startDiscussionSignIn()
      return
    }
    setReplyTo(comment)
    setCommentText('')
  }

  function openHelpRequests() {
    setDiscussionTab('help')
    setReplyTo(null)
    setCommentText('')
    setDiscussionActionError('')
    window.requestAnimationFrame(() => {
      discussionSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function restartProgram() {
    //When the restart button is clicked, run this
    setPreviewVersion(version => version + 1)
    //start spinning, then stop
    setSpinning(true)
    setTimeout(() => {setSpinning(false)}, 500)
  }

  function startSpinOff() {
    setIsSpinningOff(true)
    if (editorTitle === project.title) setEditorTitle(`Spin-off of "${project.title}"`)
    setSaveProjectError('')
    setSaveProjectStatus('Your changes will be saved as a new public spin-off.')
  }

  async function saveProgram() {
    if (!session) {
      setSaveProjectError('Sign in before saving this program.')
      return
    }
    if (!editorReady) {
      setSaveProjectError('The program editor is still loading.')
      return
    }

    setSavingProject(true)
    setSaveProjectError('')
    setSaveProjectStatus('')

    try {
      const thumbnail = await previewRef.current?.captureThumbnail()
      if (!thumbnail) throw new Error('Could not capture the program preview.')
      const title = editorTitle.trim() || project.title
      const code = { ...liveCode, thumbnail }

      if (shouldSaveAsSpinOff) {
        const { data, error: insertError } = await supabase.from('projects')
          .insert({
            author_id: session.user.id,
            parent_project_id: project.id,
            title,
            code,
            is_published: true,
          })
          .select('id')
          .single()

        if (insertError) throw new Error(insertError.message)
        navigate(`/project/${data.id}`)
        return
      }

      const { data, error: updateError } = await supabase.from('projects')
        .update({ title, code, is_published: true })
        .eq('id', project.id)
        .eq('author_id', session.user.id)
        .select('id')
        .maybeSingle()

      if (updateError) throw new Error(updateError.message)
      if (!data) throw new Error('The program was not saved. You may not have permission to edit it.')

      setProject(current => ({ ...current, title, code }))
      setSaveProjectStatus('Saved and public.')
    } catch (saveError) {
      setSaveProjectError(saveError instanceof Error ? saveError.message : String(saveError))
    } finally {
      setSavingProject(false)
    }
  }

  const threads = buildThreads(comments)
  const sortedThreads = [...threads].sort((left, right) => {
    const leftTime = new Date(left.created_at).getTime()
    const rightTime = new Date(right.created_at).getTime()
    if (commentSort === 'top') {
      const voteDifference = (right.upvotes - right.downvotes) - (left.upvotes - left.downvotes)
      return voteDifference || rightTime - leftTime
    }
    if (commentSort === 'trending') {
      const trendScore = comment => {
        const ageHours = Math.max(0, (Date.now() - new Date(comment.created_at).getTime()) / 3600000)
        return (comment.upvotes - comment.downvotes + 1) / Math.pow(ageHours + 2, 0.6)
      }
      return trendScore(right) - trendScore(left) || rightTime - leftTime
    }
    return rightTime - leftTime
  })

  if (loading) {
    return <main className="project-page"><p className="state-message">Loading project…</p></main>
  }
  if (error || !project) {
    return (
      <main className="project-page">
        <Link className="back-link" to="/">Browse</Link>
        <section className="project-error">
          <h1>Unavailable</h1>
          <p role="alert">{error || 'This project doesn’t exist or isn’t available to you.'}</p>
          <Link className="button-primary" to="/">Browse</Link>
        </section>
      </main>
    )
  }

  return (
    <main className="project-page">
      <Link className="back-link" to="/">Browse</Link>
      <section className="project-heading">
        <div>
          {!project.is_published && <span className="draft-badge">Draft</span>}
          <h1>{project.title}</h1>
          <Link className="project-byline" to={`/profile/${project.author_id}`}>
            {getProfile(project.profiles)?.username || 'Member'}
            <RoleBadges roles={getProfile(project.profiles)?.project_moderators} />
          </Link>
        </div>
      </section>

      <section className="project-workspace" aria-label="Program">
        <section className="workspace-panel project-editor-panel" aria-label="HTML editor">
          <div className="panel-heading">
            <label className="panel-title" htmlFor="project-editor-title">HTML</label>
            <input
              id="project-editor-title"
              className="project-editor-title"
              aria-label="Saved program title"
              value={editorTitle}
              disabled={!editorReady}
              onChange={event => setEditorTitle(event.target.value)}
            />
          </div>
          <CodeMirror
            value={editedSource}
            height="55vh"
            extensions={[htmlLang()]}
            editable={editorReady}
            onChange={value => {
              setEditedSource(value)
              setSaveProjectError('')
              setSaveProjectStatus('')
            }}
          />
        </section>

        <section className="workspace-panel preview-panel" aria-label="Preview">
          <div className="panel-heading">
            <div className="panel-title">Preview</div>
          </div>
          <div className="preview-frame">
            <SandboxPreview
              key={previewVersion}
              ref={previewRef}
              {...liveCode}
              captureEnabled
            />
          </div>
        </section>
      </section>

      <div className="project-action-bar">
        {project.is_published && currentUserId === project.author_id && (
          <button className="project-help-action" onClick={openHelpRequests}>Request help</button>
        )}
        <div className="project-action-right">
          <button className="project-reload-action" onClick={restartProgram}>
            <svg
              id="restart-icon"
              class={spinning?"spinning":""}//If it's spinning make it part of the class so the animation applies
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 3v5h5M3.05 13A9 9 0 0 0 18 19.36L21 16m0 5v-5h-5m4.95-5A9 9 0 0 0 6 4.64L3 8" />
            </svg>
            Restart
          </button>
          {project.is_published && (
            <button className="project-reload-action" disabled={!editorReady} onClick={startSpinOff}>
              Spin-off
            </button>
          )}
          <button className="button-primary project-save-action" disabled={savingProject || !editorReady} onClick={saveProgram}>
            {savingProject ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
      {project.is_published && shouldSaveAsSpinOff && (
        <p className="project-save-note">Your changes will be saved as a new public spin-off. The original program stays unchanged.</p>
      )}
      {saveProjectError && <p className="editor-save-error" role="alert">{saveProjectError}</p>}
      {saveProjectStatus && <p className="project-save-status" role="status">{saveProjectStatus}</p>}

      {project.is_published && (
        <section className="project-lower-section">
          <div className="project-main-tabs" role="tablist" aria-label="Program information">
            {projectTabs.map(tab => (
              <button
                className={`project-main-tab${projectTab === tab.id ? ' is-active' : ''}`}
                id={`project-tab-${tab.id}`}
                key={tab.id}
                onClick={() => setProjectTab(tab.id)}
                role="tab"
                aria-selected={projectTab === tab.id}
                aria-controls="project-tab-content"
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div id="project-tab-content" role="tabpanel" aria-labelledby={`project-tab-${projectTab}`}>
          {projectTab === 'about' && <section className="discussion-section" ref={discussionSectionRef}>
          <div className="discussion-tabs" role="tablist" aria-label="Project discussions">
            {discussionTabs.map(tab => (
              <button
                className={`discussion-tab${discussionTab === tab.id ? ' is-active' : ''}`}
                id={`discussion-tab-${tab.id}`}
                key={tab.id}
                onClick={() => {
                  setDiscussionTab(tab.id)
                  setCommentSort('recent')
                  setReplyTo(null)
                  setCommentText('')
                  setDiscussionActionError('')
                }}
                role="tab"
                aria-selected={discussionTab === tab.id}
                aria-controls="discussion-content"
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="discussion-content" id="discussion-content" role="tabpanel" aria-labelledby={`discussion-tab-${discussionTab}`}>
            {discussionError && <p className="discussion-error" role="alert">{discussionError}</p>}
            {moderatorError && <p className="discussion-error" role="alert">Moderator check failed: {moderatorError}</p>}
            {session
              ? replyTo
                ? null
                : (discussionTab !== 'help' || canStartHelpRequest)
                ? <form className="comment-composer" onSubmit={submitComment}>
                    <ProfileAvatar
                      avatarUrl={session.user.user_metadata?.avatar_url || session.user.user_metadata?.picture}
                      size="comment"
                    />
                    <div className="comment-composer-main">
                      <label className="comment-composer-label" htmlFor="project-comment-input">
                        {discussionTab === 'questions'
                          ? 'Ask a question'
                          : discussionTab === 'help'
                            ? 'Request help'
                            : 'Add a comment'}
                      </label>
                      <MentionTextarea
                        aria-label={discussionTab === 'questions' ? 'Ask a question' : 'Write a comment'}
                        id="project-comment-input"
                        maxLength={5000}
                        onChange={setCommentText}
                        placeholder={discussionTab === 'questions'
                          ? 'Ask a question…'
                          : discussionTab === 'help'
                            ? 'Describe what you need help with…'
                            : 'Write a comment…'}
                        required
                        rows={3}
                        value={commentText}
                      />
                      <button className="button-primary" disabled={submittingComment} type="submit">
                        {submittingComment ? 'Posting…' : 'Post'}
                      </button>
                    </div>
                  </form>
                : <p className="help-request-note">Only the program owner can create a help request. You can still reply to an existing request.</p>
              : <button className="comment-signin" onClick={() => void startDiscussionSignIn()}>Sign in</button>}
            {!discussionLoadError && !commentsLoading && threads.length > 0 && (
              <div className="comments-toolbar">
                <label htmlFor="comment-sort">Sort by:</label>
                <select
                  id="comment-sort"
                  onChange={event => setCommentSort(event.target.value)}
                  value={commentSort}
                >
                  <option value="trending">Trending</option>
                  <option value="top">Top Voted</option>
                  <option value="recent">Recent</option>
                </select>
              </div>
            )}
            {!discussionLoadError && (commentsLoading
              ? <p className="comments-status">Loading…</p>
              : threads.length === 0
                ? <p className="comments-status">No comments.</p>
                : <div className="comment-list">
                    {sortedThreads.map(comment => (
                      <CommentThread
                        key={comment.id}
                        comment={comment}
                        isModerator={isModerator}
                        pendingVoteId={pendingVote}
                        deletingCommentId={deletingCommentId}
                        replyToId={replyTo?.id}
                        replyText={commentText}
                        replyAvatarUrl={session?.user.user_metadata?.avatar_url || session?.user.user_metadata?.picture}
                        submittingReply={submittingComment}
                        onReply={replyToComment}
                        onReplyTextChange={setCommentText}
                        onReplySubmit={submitComment}
                        onReplyCancel={() => {
                          setReplyTo(null)
                          setCommentText('')
                        }}
                        onVote={voteOnComment}
                        onDelete={deleteComment}
                      />
                    ))}
                  </div>)}
          </div>
          </section>}
          {projectTab === 'documentation' && (
            <section className="project-tab-message">
              <h2>Documentation</h2>
              <p>No documentation has been added for this program yet.</p>
            </section>
          )}
          {projectTab === 'guidelines' && (
            <section className="project-tab-message">
              <h1>Guidelines</h1>
              <h2 id="1gc">1. General Conduct</h2>

              <h3 id="1gc-respectful">Treat other users respectfully.</h3>
              __NAME__ is a place where everyone is welcome, regardless of their background. Treat everyone respectfully.
              <ul>
                <li>Do <strong>not</strong> use discriminatory or offensive language.</li>
                <li>Do <strong>not</strong> attack a person because of their race, ethnicity, biological sex, gender identity, sexual orientation, religion, disability, or any other personal characteristic.</li>
              </ul>

              <h3 id="1gc-constructive">Phrase your criticism constructively.</h3>
              Everyone on __NAME__ is learning. On a project, feel free to say something you like about it and offer suggestions, but do <strong>not</strong> be rude or condescending.
              <ul>
                <li>For example, instead of: "There are so many things wrong with your project: ..."</li>
                <li>Try this: "Great work! [something you appreciate] I have a few suggestions though: ..."</li>
              </ul>

              <h3 id="1gc-appropriate">Keep all language appropriate for all ages.</h3>
              Do <strong>not</strong> use profanity, vulgar language, or racial slurs. Censor swearing is also not allowed. This applies to all content on __NAME__, including but not limited to:
              <ul>
                <li>Usernames</li>
                <li>Project titles</li>
                <li>Program content</li>
                <li>Comments</li>
                <li>Forum posts</li>
              </ul>

              <h3 id="1gc-private">Keep personal information private.</h3>
              Avoid sharing or requesting:
              <ul>
                <li>Real names</li>
                <li>Phone numbers</li>
                <li>Addresses</li>
                <li>Hometowns</li>
                <li>Any other details that may reveal details about you outside of __NAME__.</li>
              </ul>

              <h3 id="1gc-divisive">Stay away from divisive and inflammatory topics.</h3>
              Debating politics, religion, or other inflammatory topics only serves to divide the community, disrespecting its purpose which is to provide a welcoming environment for all programmers to flourish. As such:
              <ul>
                <li>Do <strong>not</strong> post projects, discussions, or any other content that may create heated debates about inflammatory topics.</li>
                <li>If you encounter an inflammatory post, do <strong>not</strong> engage with it; simply flag it and move on.</li>
              </ul>
              Religious expression is allowed on __NAME__; just remember to be respectful about it.

              <h2 id="2dg">2. Discussion Guidelines</h2>

              <h3 id="2dg-respectful">Keep all discussions respectful.</h3>
              All discussions must comply with the general conduct guidelines (see <a href="#1gc">1. General Conduct</a>).

              <h3 id="2dg-low-quality">Do not post low-quality discussions.</h3>
              This includes:
              <ul>
                <li>Repeated posts (spamming)</li>
                <li>Vote soliciting</li>
                <li>Rude, offensive, or inappropriate language (see <a href="#1gc-appropriate">1. General Conduct § Keep all language appropriate for all ages</a>)</li>
                <li>Irrelevant comments</li>
                <li>Follow-for-follow or follow-on-request</li>
                <li>Content that violates the AI Content guidelines (see <a href="#5ai">5. AI Content</a>)</li>
              </ul>

              <h3 id="2dg-advertising">Advertising</h3>
              Advertising is only permitted where it is explicitly allowed.
              <ul>
                <li>Do <strong>not</strong> post unsolicited advertisements on projects, profiles, or in forums.</li>
                <li>You may advertise on a project or profile if its creator explicitly permits it.</li>
                <li>The Show and Tell forum is specifically intended for sharing and promoting your own projects and creations.</li>
              </ul>
              When making a suggestion, you may link to an example project or tutorial if it is relevant to the discussion; this does not count as unsolicited advertising. Do not use these exceptions as an excuse to spam or repeatedly promote your content.

              <h2 id="3pg">3. Project Guidelines</h2>

              <h3 id="3pg-respectful">Keep all projects respectful.</h3>
              All projects must comply with the general conduct guidelines (see <a href="#1gc">1. General Conduct</a>).

              <h3 id="3pg-plagiarism">Do not post plagiarized content.</h3>
              Plagiarism is the act of misrepresenting someone else's work as your own. This includes:
              <ul>
                <li>Copying code from another project without proper attribution</li>
                <li>Copying code from a community-made tutorial in this site without proper attribution</li>
                <li>Copying code from a third-party source without proper attribution or without accordance with its license</li>
                <li>Using AI-generated content without proper attribution (see <a href="#5ai">5. AI Content</a>)</li>
              </ul>
              This site has a dedicated feature ("Spin-offs") for creating new projects based on existing ones. If you want to build on someone else's project, use the spin-off feature instead of copying their code.

              <h3 id="3pg-copyright">Do not post content that violates copyright.</h3>
              Copyright infringement is the act of using someone else's copyrighted material without permission. Copyright violation can <strong>have legal consequences</strong>. This includes:
              <ul>
                <li>Using images, music, or other media from another source without proper attribution or without accordance with its license</li>
                <li>Creating derivative works based on copyrighted material without proper attribution or without accordance with its license</li>
              </ul>

              <h2 id="4tg">4. Tutorial Guidelines</h2>
              Left blank for now. It is undecided whether this site will have tutorials as a native feature.

              <h2 id="5ai">5. AI Content</h2>
            </section>
          )}
          {projectTab === 'spin-offs' && (
            <section className="project-spin-offs">
              <div className="spin-offs-intro">
                <p>If you save a spin-off of this project, you will see it here (as well as in your My Projects list).</p>
                {session && <Link className="button-secondary" to={`/profile/${session.user.id}`}>Browse My Projects</Link>}
              </div>
              <div className="spin-offs-heading">
                <h2>All Spin-offs</h2>
                <span>Recent</span>
              </div>
              {!hasSpinOffData && <p className="state-message">Loading spin-offs…</p>}
              {hasSpinOffData && spinOffData.error && (
                <p className="state-message state-error" role="alert">{spinOffData.error}</p>
              )}
              {hasSpinOffData && !spinOffData.error && spinOffData.projects.length === 0 && (
                <p className="state-message">No spin-offs yet.</p>
              )}
              {hasSpinOffData && !spinOffData.error && spinOffData.projects.length > 0 && (
                <div className="project-grid">
                  {spinOffData.projects.map(spinOff => {
                    const author = getProfile(spinOff.profiles)
                    return (
                      <article className="project-card" key={spinOff.id}>
                        <Link className="project-card-preview" to={`/project/${spinOff.id}`} aria-label={spinOff.title}>
                          {spinOff.thumbnail && <img src={spinOff.thumbnail} alt="" loading="lazy" />}
                        </Link>
                        <div className="project-card-details">
                          <h3><Link to={`/project/${spinOff.id}`}>{spinOff.title}</Link></h3>
                          <Link className="project-card-author" to={`/profile/${spinOff.author_id}`}>
                            {author?.username || 'Member'}
                          </Link>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          )}
          </div>
        </section>
      )}
    </main>
  )
}
