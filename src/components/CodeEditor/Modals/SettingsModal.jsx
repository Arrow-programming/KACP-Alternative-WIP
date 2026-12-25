/**
 * Settings modal.
 * @module components/CodeEditor/Settings
 */
import {
  MIN_CANVAS_DIMENSION,
  MAX_CANVAS_DIMENSION,
} from '../../../lib/canvasDimensions';

/**
 * Renders project title, canvas, visibility, tag, and deletion settings.
 * @param {Object} props
 * @function SettingsModal
 * @memberof module:components/CodeEditor/Settings~
 * @returns {JSX.Element}
 */
export default function SettingsModal({
  session,
  project,
  saveSettings, closeSettings, deleteProject,
  settingTitle, setSettingTitle,
  settingCanvasWidth, setSettingCanvasWidth,
  settingCanvasHeight, setSettingCanvasHeight,
  settingPublished, setSettingPublished,
  settingTag, setSettingTag,
  settingSaving, settingDeleting, settingError
}) {
  return (
    <div
      className="project-settings-backdrop"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) closeSettings();
      }}
    >
      <section className="project-settings-modal" role="dialog" aria-modal="true" aria-labelledby="project-settings-title">
        <div className="project-settings-heading">
          <h2 id="project-settings-title">Project settings</h2>
          <button className="discrete-btn project-settings-close" type="button" aria-label="Close settings" onClick={closeSettings}>
            <svg aria-hidden="true" viewBox="0 0 24 24"> <path d="M6 6l12 12M18 6L6 18" /> </svg>
          </button>
        </div>

        {session.user.id === project.author_id ? (
          <form className="project-settings-form" onSubmit={saveSettings} noValidate>
            <label htmlFor="project-settings-name">Project title</label>
            <input id="project-settings-name" type="text"
              value={settingTitle} onChange={event => setSettingTitle(event.target.value)}
              disabled={settingSaving}
            />

            <div className="project-settings-dimensions">
              <label htmlFor="project-settings-canvas-width">Canvas width
                <input id="project-settings-canvas-width" type="number"
                  min={MIN_CANVAS_DIMENSION} max={MAX_CANVAS_DIMENSION} step="1"
                  required
                  value={settingCanvasWidth} onChange={event => setSettingCanvasWidth(event.target.value)}
                  disabled={settingSaving}
                />
              </label>
              <label htmlFor="project-settings-canvas-height">Canvas height
                <input
                  id="project-settings-canvas-height"
                  type="number"
                  min={MIN_CANVAS_DIMENSION} max={MAX_CANVAS_DIMENSION} step="1"
                  required
                  value={settingCanvasHeight} onChange={event => setSettingCanvasHeight(event.target.value)}
                  disabled={settingSaving}
                />
              </label>
            </div>
            <p className="project-settings-dimensions-note">
              Use values from {MIN_CANVAS_DIMENSION} to {MAX_CANVAS_DIMENSION}px. Sets the JS canvas size or the HTML preview viewport. {project.newly_made && "Changes apply to this draft immediately."}
            </p>

            <label className="project-settings-visibility">
              {project.newly_made ? (
                <span><strong>Publish on first save</strong><small>Allow others to view the program once you save it.</small></span>
              ) : (
                <span><strong>Published</strong><small>Allow other users to view this project.</small></span>
              )}
              <input type="checkbox" checked={settingPublished} onChange={event => setSettingPublished(event.target.checked)} />
            </label>

            <label className="project-settings-visibility">
              <span><strong>Project Tags</strong><small>Tags help other users find your project.</small>
              </span>
              <select name="tag" id="tag-select" className="project-tag-select"
                value={settingTag} onChange={event => setSettingTag(event.target.value)}>
                {['other', 'game', 'animation', 'graphic', 'simulation', 'mathematics', 'demo'].map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
              </select>
            </label>

            {settingError && <p className="project-settings-error" role="alert">{settingError}</p>}
            {project.newly_made && <p>These settings stay in your draft until you save the program.</p>}

            <div className="project-settings-actions">
              {!project.newly_made && 
                <button className="project-delete-button" type="button" onClick={deleteProject} disabled={settingSaving || settingDeleting}>
                  {settingDeleting ? 'Deleting…' : 'Delete project'}
                </button>
              }
              <button className="button-secondary" type="button" onClick={closeSettings} disabled={settingSaving || settingDeleting}>
                Cancel
              </button>
              <button className="button-primary" type="submit" disabled={settingSaving || settingDeleting}>
                {project.newly_made ? "Apply to draft" : (settingSaving ? 'Saving…' : 'Save')}
              </button>
            </div>
          </form>
        ) : (
          <div className="project-settings-form">
            <p>Only the project owner can change project settings.</p>
            <div className="project-settings-actions">
              <button className="button-secondary" type="button" onClick={closeSettings}>
                Close
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}