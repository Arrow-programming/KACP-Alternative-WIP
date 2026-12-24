/**
 * Everything under the editor on a project page.
 * @module pages/project-editor/ProjectLowerSection
 */
import { Link } from 'react-router-dom';
import { useState } from 'react';
import Comment from '../../components/Comment';
import CommentThread from '../../components/CommentThread';
import Guidelines from '../../components/Guidelines';
import DocumentationSections from '../../components/DocumentationSections';
import { getDocumentationSection } from '../../lib/documentationSections';
import { supabase } from '../../lib/supabase';
import ContestEntryModal from '../../components/ContestEntryModal';
import ProjectSectionSkeleton from '../../components/ProjectSectionSkeleton';

/**
 * @returns {?string} The `comment` URL parameter.
 * @function getFocusedCommentId
 * @memberof module:pages/project-editor/ProjectLowerSection~
 */
function getFocusedCommentId(){
  const params = new URLSearchParams(location.href.split("?")[1] || "");
  const cmt = params.get("comment");
  
  return cmt;
}

/**
 * @param {Object|Object[]} profiles
 * @returns {Object}
 * @function getProfile
 * @memberof module:pages/project-editor/ProjectLowerSection~
 */
function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

const projectTabs = [
  { id: 'discussion', label: 'Discussion' },
  { id: 'documentation', label: 'Documentation' },
  { id: 'spin-offs', label: 'Spin-offs' },
  { id: 'guidelines', label: 'Guidelines' },
];

let focused = false;
/**
 * Scrolls to and highlights a linked comment, once.
 * @param {HTMLElement} commentDOM
 * @param {string} commentId
 * @param {Function} setHighlighted
 * @function onFocusedLoaded
 * @memberof module:pages/project-editor/ProjectLowerSection~
 */
const onFocusedLoaded = (commentDOM, commentId, setHighlighted) => {
  if(focused == commentId) return;
  commentDOM.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });
  setHighlighted(true);
  focused = commentId;
}

// @copilot
// theres no way i would be doin this manually -_-
/**
 * Discussion, documentation and spin-off tabs.
 * @param {Object} props Grouped `identity`, `tabs` and `discussion` data, among others.
 * @function ProjectLowerSection
 * @memberof module:pages/project-editor/ProjectLowerSection~
 */
export default function ProjectLowerSection({
  documentationSection,
  isNew,
  isPublished,
  identity: {
    project,
    currentUserId,
    session,
    profile,
  },
  tabs: {
    projectTab,
    setProjectTab,
  },
  // can be ignored if !isPublished
  discussion: {
    // TODO: clean up this crap
    discussionTabs,
    discussionSectionRef,
    discussionTab,
    setDiscussionTab,
    discussionError,
    moderatorError,
    discussionLoadError,
    commentsLoading,
    canStartHelpRequest,
    startDiscussionSignIn,
    commentSort,
    setCommentSort,
    threads,
    sortedThreads,
    commentText,
    setCommentText,
    submittingComment,
    submitComment,
    replyTo,
    setReplyTo,
    replyText,
    setReplyText,
    replyToComment,
    setDiscussionActionError,
    isModerator,
    pendingVote,
    voteOnComment,
    deletingCommentId,
    deleteComment,
    editingCommentId,
    editingCommentText,
    setEditingCommentText,
    submittingEdit,
    submitCommentEdit,
    editComment,
    cancelCommentEdit,
    pendingPinId,
    canPinComments,
    toggleCommentPin,
    userInfoCache,
  }={},
  // can be ignored if isNew
  spinOffs: {
    hasSpinOffData,
    spinOffData,
  }={},
  contest: {
    contest,
    entries,
    hasEntriesData,
    entriesError,
    refreshEntries,
  }={},
}) {
  const focusId = getFocusedCommentId();
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [removingEntryId, setRemovingEntryId] = useState('');
  const [entryActionError, setEntryActionError] = useState('');
  const contestNow = Date.now();
  const contestIsActive = Boolean(contest)
    && (!contest.start_date || contestNow >= new Date(contest.start_date).getTime())
    && (!contest.end_date || contestNow <= new Date(contest.end_date).getTime());

  if(contest && !projectTabs.some(tab => tab.id === 'entries')) {
    projectTabs.splice(3, 0, { id: 'entries', label: 'Entries' });
  }

  async function removeContestEntry(entryId) {
    if (removingEntryId) return;
    setRemovingEntryId(entryId);
    setEntryActionError('');
    const { error } = await supabase
      .from('contest_entries')
      .delete()
      .eq('id', entryId);
    setRemovingEntryId('');
    if (error) {
      setEntryActionError(error.message);
      return;
    }
    refreshEntries?.();
  }

  return (
  <section className="project-lower-section">
    <div className="project-main-tabs" role="tablist" aria-label="Program information">
      {projectTabs.map(tab => (((tab.id !== "discussion" || isPublished) &&
        (tab.id !== "spin-offs" || !isNew) &&
        (tab.id !== "entries" || contest)) &&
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
      {(projectTab === 'discussion' && isPublished) && <section className="discussion-section" ref={discussionSectionRef}>
        <div className="discussion-tabs" role="tablist" aria-label="Project discussions">
          {discussionTabs.map(tab => (
            <button
              className={`discussion-tab${discussionTab === tab.id ? ' is-active' : ''}`}
              id={`discussion-tab-${tab.id}`}
              key={tab.id}
              onClick={() => {
                setDiscussionTab(tab.id);
                setCommentSort('recent');
                setReplyTo(null);
                setCommentText('');
                setReplyText('');
                setDiscussionActionError('');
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
            ? (discussionTab !== 'help' || canStartHelpRequest)
              ? <Comment
                profile={profile}
                comment={{ author_id: session.user.id }}
                userInfoCache={userInfoCache}
                isForm
                form={{
                  formPrompt: discussionTab === 'questions' ? 'Ask a question' : (
                    discussionTab === 'help' ? 'Request help' : 'Add a comment'),
                  formAriaLabel: discussionTab === 'questions' ? 'Ask a question' : (
                    discussionTab === 'help' ? 'Request help' : 'Write a comment'),
                  formId: "project-comment-input",
                  formPlaceholder: discussionTab === 'questions' ? 'Ask a question…' : (
                    discussionTab === 'help' ? 'Describe what you need help with…' : 'Write a comment…'),
                  onSubmit: submitComment,
                  onCancel: null,
                  onTextChange: setCommentText,
                  text: commentText,
                  submitting: submittingComment
                }}
              /> : <p className="help-request-note">Only the program owner can create a help request. You can still reply to an existing request.</p>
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
            ? <ProjectSectionSkeleton />
            : threads.length === 0
              ? <p className="comments-status">No comments.</p>
              : <div className="comment-list">
                {sortedThreads.map(comment => (
                  <CommentThread
                    currentProfile={profile}
                    key={comment.id}
                    comment={comment}
                    isModerator={isModerator}
                    currentUserId={currentUserId}
                    pendingVoteId={pendingVote}
                    deletingCommentId={deletingCommentId}
                    editingCommentId={editingCommentId}
                    editingCommentText={editingCommentText}
                    submittingEdit={submittingEdit}
                    pendingPinId={pendingPinId}
                    canPin={canPinComments}
                    replyToId={replyTo?.id}
                    replyText={replyText}
                    replyAvatarUrl={session?.user.user_metadata?.avatar_url || session?.user.user_metadata?.picture}
                    submittingReply={submittingComment}
                    onReply={replyToComment}
                    onReplyTextChange={setReplyText}
                    onReplySubmit={event => submitComment(event, true)}
                    onReplyCancel={() => {
                      setReplyTo(null);
                      setReplyText('');
                    }}
                    onVote={voteOnComment}
                    onDelete={deleteComment}
                    onEdit={editComment}
                    onEditTextChange={setEditingCommentText}
                    onEditSubmit={submitCommentEdit}
                    onEditCancel={cancelCommentEdit}
                    onTogglePin={toggleCommentPin}
                    userInfoCache={userInfoCache}
                    focusId={focusId}
                    onFocusedLoaded={onFocusedLoaded}
                  />
                ))}
              </div>)}
        </div>
      </section>}
      {projectTab === 'documentation' && (
        <DocumentationSections key={documentationSection ?? getDocumentationSection(project)}
          showNavigation={false}
          initialSection={documentationSection ?? getDocumentationSection(project)} />
      )}
      {projectTab === 'guidelines' && (<section className="project-tab-message"><Guidelines /></section>)}
      {projectTab === 'spin-offs'  && (
        <section className="project-spin-offs">
          <div className="spin-offs-intro">
            <p>If you save a spin-off of this project, you will see it here (as well as in your My Projects list).</p>
            {session && <Link className="button-secondary" to={`/profile/${session.user.id}`}>Browse My Projects</Link>}
          </div>
          <div className="spin-offs-heading">
            <h2>All Spin-offs</h2>
            <span>Recent</span>
          </div>
          {!hasSpinOffData && <ProjectSectionSkeleton cards label="Loading spin-offs" />}
          {hasSpinOffData && spinOffData.error && (
            <p className="state-message state-error" role="alert">{spinOffData.error}</p>
          )}
          {hasSpinOffData && !spinOffData.error && spinOffData.projects.length === 0 && (
            <p className="state-message">No spin-offs yet.</p>
          )}
          {hasSpinOffData && !spinOffData.error && spinOffData.projects.length > 0 && (
            <div className="project-grid">
              {spinOffData.projects.map(spinOff => {
                const author = getProfile(spinOff.profiles);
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
                );
              })}
            </div>
          )}
        </section>
      )}
      {projectTab === 'entries' && contest && (
        <section className="project-spin-offs contest-entries-section">
          <div className="spin-offs-intro">
            <p>Programs submitted to this contest.</p>
            {session && contestIsActive
              ? <button className="button-primary" type="button" onClick={() => setEntryModalOpen(true)}>Submit entry</button>
              : <p className="state-message">
                {!session
                  ? 'Sign in to submit an entry.'
                  : contest.start_date && contestNow < new Date(contest.start_date).getTime()
                    ? 'This contest is not open for entries yet.'
                    : 'This contest is no longer accepting entries.'}
              </p>}
          </div>
          {entryActionError && <p className="state-message state-error" role="alert">{entryActionError}</p>}
          {session && (
            <>
              <div className="spin-offs-heading">
                <h2>Your entries</h2>
                <span>{entries?.filter(entry => entry.projects?.author_id === currentUserId).length ?? 0}</span>
              </div>
              {entries?.filter(entry => entry.projects?.author_id === currentUserId).length === 0 && (
                <p className="state-message">You have not submitted a program to this contest.</p>
              )}
              {entries?.filter(entry => entry.projects?.author_id === currentUserId).length > 0 && (
                <div className="project-grid" aria-label="Your contest entries">
                  {entries.filter(entry => entry.projects?.author_id === currentUserId).map(entry => (
                    <article className="project-card" key={`your-${entry.id}`}>
                      <Link className="project-card-preview" to={`/project/${entry.projects.id}`}>
                        {entry.projects.thumbnail && <img src={entry.projects.thumbnail} alt="" loading="lazy" />}
                      </Link>
                      <div className="project-card-details">
                        <h3><Link to={`/project/${entry.projects.id}`}>{entry.projects.title}</Link></h3>
                        <button
                          className="button-secondary contest-remove-entry"
                          type="button"
                          disabled={removingEntryId === entry.id}
                          onClick={() => removeContestEntry(entry.id)}
                        >
                          {removingEntryId === entry.id ? 'Removing...' : 'Remove from contest'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
          <div className="spin-offs-heading">
            <h2>All entries</h2>
            <span>{entries?.length ?? 0}</span>
          </div>
          {!hasEntriesData && <ProjectSectionSkeleton cards label="Loading entries" />}
          {hasEntriesData && entriesError && <p className="state-message state-error" role="alert">{entriesError}</p>}
          {hasEntriesData && !entriesError && entries.length === 0 && <p className="state-message">No entries yet.</p>}
          {hasEntriesData && !entriesError && entries.length > 0 && (
            <div className="project-grid">
              {entries.map(entry => {
                const entryProject = entry.projects;
                if (!entryProject) return null;
                const author = getProfile(entryProject.profiles);
                return (
                  <article className="project-card" key={entry.id}>
                    <Link className="project-card-preview" to={`/project/${entryProject.id}`} aria-label={entryProject.title}>
                      {entryProject.thumbnail && <img src={entryProject.thumbnail} alt="" loading="lazy" />}
                    </Link>
                    <div className="project-card-details">
                      <h3><Link to={`/project/${entryProject.id}`}>{entryProject.title}</Link></h3>
                      <Link className="project-card-author" to={`/profile/${entryProject.author_id}`}>
                        {author?.username || 'Member'}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
      {entryModalOpen && contest && (
        <ContestEntryModal
          contest={contest}
          entries={entries}
          session={session}
          open={entryModalOpen}
          onClose={() => setEntryModalOpen(false)}
          refreshEntries={refreshEntries}
        />
      )}
    </div>
  </section>
  );
}
