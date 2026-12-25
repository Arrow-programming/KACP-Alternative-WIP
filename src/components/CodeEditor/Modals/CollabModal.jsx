/**
 * Collab modal.
 * @module components/CodeEditor/Collab
 */

import ProfileAvatar from "../../ProfileAvatar";

/**
 * Renders contributor management controls.
 * @param {Object} props
 * @function CollabModal
 * @memberof module:components/CodeEditor/Collab~
 * @returns {JSX.Element}
 */
export default function CollabModal({
  session,
  project,
  closeCollab,
  contributors,
  chooseContributor, addContributor, removeContributor, handleContributorKeyDown,
  contributorUsername, setContributorUsername,
  contributorSuggestions, setContributorSuggestions,
  contributorSuggestionIndex, setContributorSuggestionIndex,
  contributorLookupError, setContributorLookupError,
  collabSaving,
  collabError, collabStatus,
}) {
  return (
    <div
      className="project-settings-backdrop"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) closeCollab();
      }}
    >
      <section
        className="project-settings-modal project-collab-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-collab-title"
      >
        <div className="project-settings-heading">
          <h2 id="project-collab-title">Manage contributors</h2>
          <button
            className="discrete-btn project-settings-close"
            type="button"
            aria-label="Close contributors"
            onClick={closeCollab}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="project-settings-form">
          {session?.user.id === project.author_id && (
            <form onSubmit={addContributor}>
              <label htmlFor="project-collab-username">Add contributor</label>
              <div className="project-collab-input">
                <div className="project-collab-input-row">
                  <input
                    id="project-collab-username"
                    type="text"
                    value={contributorUsername}
                    onChange={event => {
                      setContributorUsername(event.target.value);
                      setContributorSuggestions([]);
                      setContributorLookupError('');
                    }}
                    onKeyDown={handleContributorKeyDown}
                    placeholder="@username"
                    autoComplete="off"
                    disabled={collabSaving}
                  />
                  <button className="button-primary" type="submit" disabled={collabSaving}>
                    {collabSaving ? 'Adding…' : 'Add'}
                  </button>
                </div>
                {contributorLookupError && (
                  <p className="project-settings-error" role="alert">
                    Couldn’t load username suggestions: {contributorLookupError}
                  </p>
                )}
                {contributorSuggestions.length > 0 && (
                  <div className="project-collab-suggestions" role="listbox" aria-label="Username suggestions">
                    {contributorSuggestions.map((profile, index) => (
                      <button
                        aria-selected={index === contributorSuggestionIndex}
                        className={`project-collab-suggestion${index === contributorSuggestionIndex ? ' is-active' : ''}`}
                        type="button"
                        role="option"
                        key={profile.id}
                        onMouseDown={event => event.preventDefault()}
                        onMouseEnter={() => setContributorSuggestionIndex(index)}
                        onClick={() => chooseContributor(profile)}
                      >
                        <ProfileAvatar avatarUrl={profile.avatar_url} size="small" />
                        <span>@{profile.username}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </form>
          )}

          {collabError && <p className="project-settings-error" role="alert">{collabError}</p>}
          {collabStatus && <p className="project-collab-status" role="status">{collabStatus}</p>}

          <div className="project-collab-list" aria-label="Current contributors">
            {contributors.length === 0 ? (
              <p className="project-collab-empty">No contributors yet.</p>
            ) : contributors.map(contributor => (
              <div className="project-collab-person" key={contributor.id}>
                <span>@{contributor.username || 'member'}</span>
                {(session?.user.id === project.author_id || contributor.id === session?.user.id) && (
                  <button
                    className="discrete-btn project-collab-remove"
                    type="button"
                    onClick={() => removeContributor(contributor.id)}
                    disabled={collabSaving}
                    aria-label={session?.user.id === project.author_id ? `Remove @${contributor.username || 'member'} as a contributor` : 'Leave this project'}
                  >
                    {session?.user.id === project.author_id ? 'Remove' : 'Leave'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}