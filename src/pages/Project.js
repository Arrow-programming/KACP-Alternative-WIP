import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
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

const codeLanguages = ['html', 'css', 'js']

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

export default function Project() {
  const { id } = useParams()
  const { session, loading: authLoading } = useAuth()
  const [project, setProject] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [discussionTab, setDiscussionTab] = useState('questions')
  const [discussionData, setDiscussionData] = useState({ key: '', comments: [], error: '' })
  const [commentSort, setCommentSort] = useState('recent')
  const [commentText, setCommentText] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [discussionActionError, setDiscussionActionError] = useState('')
  const [discussionRefresh, setDiscussionRefresh] = useState(0)
  const [moderatorCheck, setModeratorCheck] = useState({ userId: null, isModerator: false, error: '' })
  const [submittingComment, setSubmittingComment] = useState(false)
  const [pendingVote, setPendingVote] = useState('')
  const [deletingCommentId, setDeletingCommentId] = useState('')
  const currentUserId = session?.user.id ?? null
  const projectId = project?.id
  const canDiscuss = Boolean(project?.is_published)
  const canStartHelpRequest = Boolean(currentUserId && project?.author_id === currentUserId)
  const discussionKey = `${projectId ?? ''}:${discussionTab}:${discussionRefresh}`
  const hasDiscussionData = discussionData.key === discussionKey
  const comments = hasDiscussionData ? discussionData.comments : []
  const commentsLoading = Boolean(projectId && canDiscuss && !hasDiscussionData)
  const discussionLoadError = hasDiscussionData ? discussionData.error : ''
  const discussionError = discussionActionError || discussionLoadError
  const isModerator = Boolean(currentUserId && moderatorCheck.userId === currentUserId && moderatorCheck.isModerator)
  const moderatorError = currentUserId && moderatorCheck.userId === currentUserId ? moderatorCheck.error : ''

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
      }
      setLoading(false)
    }

    void loadProject()
    return () => { active = false }
  }, [authLoading, id, session?.user.id])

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
        <div className="workspace-panel preview-panel">
          <div className="panel-heading">
            <div className="panel-title">Preview</div>
          </div>
          <div className="preview-frame">
            <SandboxPreview {...project.code} />
          </div>
        </div>

        <div
          className={`source-grid${project.code.format === 'single' ? ' source-grid-single' : ''}`}
          aria-label={project.code.format === 'single' ? 'HTML source' : 'HTML, CSS, and JavaScript'}
        >
          {project.code.format === 'single'
            ? <section className="source-column">
                <h2 className="source-label">HTML</h2>
                <pre className="code-content"><code>{project.code.source}</code></pre>
              </section>
            : codeLanguages.map(language => (
                <section className="source-column" key={language}>
                  <h2 className="source-label">{language.toUpperCase()}</h2>
                  <pre className="code-content">
                    <code>{project.code[language]}</code>
                  </pre>
                </section>
              ))}
        </div>
      </section>

      {project.is_published && (
        <section className="discussion-section">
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
        </section>
      )}
    </main>
  )
}
