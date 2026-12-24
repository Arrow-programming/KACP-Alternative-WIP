/**
 * Settings button.
 * @module components/CodeEditor/SettingsButton
 */

import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../lib/AuthContext";
import { saveProjectSettings } from "../../../lib/projectSettings";
import { supabase } from "../../../lib/supabase";
import {
  getCanvasDimension,
  isValidCanvasDimension,
  MIN_CANVAS_DIMENSION,
  MAX_CANVAS_DIMENSION,
} from '../../../lib/canvasDimensions';
import { useState, useEffect, useCallback } from "react";
import { deleteProjectCode } from '../../../lib/project-storage';

// Display the settings button, with conditions
/**
 * Shown to the author, including unsaved drafts.
 * @param {Object} props `userId`, `project` and `openSettings`.
 * @function SettingsButton
 * @memberof module:components/CodeEditor/SettingsButton~
 */
export default function SettingsButton({ userId, project, setProject, projectTab, setProjectTab }) {
  const { session } = useAuth();
  const navigate = useNavigate();

  const [settingOpen, setSettingOpen] = useState(false);
  const [settingTitle, setSettingTitle] = useState('');
  const [settingPublished, setSettingPublished] = useState(false);
  const [settingTag, setSettingTag] = useState('other');
  const [settingCanvasWidth, setSettingCanvasWidth] = useState('400');
  const [settingCanvasHeight, setSettingCanvasHeight] = useState('400');
  const [settingSaving, setSettingSaving] = useState(false);
  const [settingDeleting, setSettingDeleting] = useState(false);
  const [settingError, setSettingError] = useState('');

  if (!session) return null;

  useEffect(() => {
    if (!settingOpen) return;

    /**
     * Closes settings on Escape unless saving.
     * @param {KeyboardEvent} event
     * @function handleEscape
     * @memberof module:pages/Project~
     */
    function handleEscape(event) {
      if (event.key === 'Escape' && !settingSaving) setSettingOpen(false);
    }

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [settingOpen, settingSaving]);

  /**
   * Fills and opens the settings dialog.
   * @function openSettings
   * @memberof module:components/CodeEditor/SettingsButton~
   */
  const openSettings = useCallback(() => {
    setSettingTitle(project.title);
    setSettingPublished(project.is_published);
    setSettingTag(project.tags ?? 'other');
    setSettingCanvasWidth(String(getCanvasDimension(project.canvas_width ?? project.code?.canvasWidth)));
    setSettingCanvasHeight(String(getCanvasDimension(project.canvas_height ?? project.code?.canvasHeight)));
    setSettingError('');
    setSettingOpen(true);
  }, [project]);

  /**
   * Closes settings unless saving or deleting.
   * @function closeSettings
   * @memberof module:components/CodeEditor/SettingsButton~
   */
  const closeSettings = useCallback(() => {
    if (!settingSaving && !settingDeleting) setSettingOpen(false);
  }, [settingSaving, settingDeleting]);

  /**
   * Validates and saves project settings. Owner only.
   * @param {Event} event
   * @function saveSettings
   * @memberof module:components/CodeEditor/SettingsButton~
   */
  const saveSettings = useCallback(async (event) => {
    event.preventDefault();

    if (session.user.id !== project.author_id) {
      setSettingError('Only the project owner can change these settings.');
      return;
    }

    if (!isValidCanvasDimension(settingCanvasWidth) || !isValidCanvasDimension(settingCanvasHeight)) {
      setSettingError(`Canvas width and height must be whole numbers from ${MIN_CANVAS_DIMENSION} to ${MAX_CANVAS_DIMENSION}px.`);
      return;
    }

    if (!settingPublished && projectTab === "discussion") setProjectTab("documentation");

    const title = settingTitle.trim() || project.title;
    const canvasWidth = Number(settingCanvasWidth);
    const canvasHeight = Number(settingCanvasHeight);
    setSettingSaving(true);
    setSettingError('');

    try {
      const savedSettings = await saveProjectSettings(supabase, project, session, {
        title,
        is_published: settingPublished,
        canvas_width: canvasWidth,
        canvas_height: canvasHeight,
        tags: settingTag,
      });

      setProject(current => ({
        ...current,
        ...savedSettings,
      }));
      setSettingOpen(false);
    } catch (saveError) {
      setSettingError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setSettingSaving(false);
    }
  }, [session, project, settingTitle, settingPublished, settingTag, settingCanvasWidth, settingCanvasHeight, projectTab, setProjectTab, setProject])

  if (!session) return null;
  if (!project) return null;
  if (userId !== project.author_id) return null;

  /**
   * Deletes the project after confirmation. Owner only.
   * @function deleteProject
   * @memberof module:components/CodeEditor/SettingsButton~
   */
  async function deleteProject() {
    if (session?.user.id !== project.author_id) {
      setSettingError('Only the project owner can delete this project.');
      return;
    }
    if (!window.confirm(`Delete "${project.title}"? This cannot be undone.`)) return;

    setSettingDeleting(true);
    setSettingError('');

    try {
      const { data, error: deleteError } = await supabase.from('projects')
        .delete()
        .eq('id', project.id)
        .eq('author_id', session.user.id)
        .select('id')
        .maybeSingle();

      if (deleteError) throw new Error(deleteError.message);
      if (!data) throw new Error('The project could not be deleted.');

      if (project.code_storage === 'spektor') {
        try {
          await deleteProjectCode(project.id, session);
        } catch (storageError) {
          console.warn('Project code cleanup failed:', storageError);
        }
      }

      setSettingOpen(false);
      navigate('/');
    } catch (deleteError) {
      setSettingError(deleteError instanceof Error ? deleteError.message : String(deleteError));
    } finally {
      setSettingDeleting(false);
    }
  }

  return (
    <>
      <button className="project-reload-action" onClick={openSettings} type="button" aria-label="Project settings" title="Project settings">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10 2 H14 L14.5 4.1 Q15.3 4.3 16 4.7 L18 3.5 L20.5 6 L19.3 8 Q19.7 8.7 19.9 9.5 L22 10 V14 L19.9 14.5 Q19.7 15.3 19.3 16 L20.5 18 L18 20.5 L16 19.3 Q15.3 19.7 14.5 19.9 L14 22 H10 L9.5 19.9 Q8.7 19.7 8 19.3 L6 20.5 L3.5 18 L4.7 16 Q4.3 15.3 4.1 14.5 L2 14 V10 L4.1 9.5 Q4.3 8.7 4.7 8 L3.5 6 L6 3.5 L8 4.7 Q8.7 4.3 9.5 4.1 Z" />
          <circle cx="12" cy="12" r="3.5" />
        </svg>
      </button>

      {settingOpen && (
        <div
          className="project-settings-backdrop"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeSettings();
          }}
        >
          <section
            className="project-settings-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-settings-title"
          >
            <div className="project-settings-heading">
              <h2 id="project-settings-title">Project settings</h2>
              <button
                className="discrete-btn project-settings-close"
                type="button"
                aria-label="Close settings"
                onClick={closeSettings}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            {session.user.id === project.author_id ? (
              <form className="project-settings-form" onSubmit={saveSettings} noValidate>
                <label htmlFor="project-settings-name">Project title</label>
                <input
                  id="project-settings-name"
                  type="text"
                  value={settingTitle}
                  onChange={event => setSettingTitle(event.target.value)}
                  disabled={settingSaving}
                />

                <div className="project-settings-dimensions">
                  <label htmlFor="project-settings-canvas-width">
                    Canvas width
                    <input
                      id="project-settings-canvas-width"
                      type="number"
                      min={MIN_CANVAS_DIMENSION}
                      max={MAX_CANVAS_DIMENSION}
                      step="1"
                      required
                      value={settingCanvasWidth}
                      onChange={event => setSettingCanvasWidth(event.target.value)}
                      disabled={settingSaving}
                    />
                  </label>
                  <label htmlFor="project-settings-canvas-height">
                    Canvas height
                    <input
                      id="project-settings-canvas-height"
                      type="number"
                      min={MIN_CANVAS_DIMENSION}
                      max={MAX_CANVAS_DIMENSION}
                      step="1"
                      required
                      value={settingCanvasHeight}
                      onChange={event => setSettingCanvasHeight(event.target.value)}
                      disabled={settingSaving}
                    />
                  </label>
                </div>
                <p className="project-settings-dimensions-note">
                  Use values from {MIN_CANVAS_DIMENSION} to {MAX_CANVAS_DIMENSION}px. Sets the JS canvas size or the HTML preview viewport.
                </p>

                <label className="project-settings-visibility">
                  <span>
                    <strong>Published</strong>
                    <small>Allow other users to view this project.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={settingPublished}
                    onChange={event => setSettingPublished(event.target.checked)}
                  />
                </label>

                <label className="project-settings-visibility">
                  <span>
                    <strong>Project Tags</strong>
                    <small>Tags help other users find your project.</small>
                  </span>
                  <select
                    name="tag"
                    id="tag-select"
                    className="project-tag-select"
                    value={settingTag}
                    onChange={event => setSettingTag(event.target.value)}
                  >
                    <option value="other">Other</option>
                    <option value="game">Game</option>
                    <option value="animation">Animation</option>
                    <option value="graphic">Graphic</option>
                    <option value="simulation">Simulation</option>
                    <option value="mathematics">Mathematics</option>
                    <option value="demo">Demo</option>
                  </select>
                </label>

                {settingError && <p className="project-settings-error" role="alert">{settingError}</p>}

                <div className="project-settings-actions">
                  <button
                    className="project-delete-button"
                    type="button"
                    onClick={deleteProject}
                    disabled={settingSaving || settingDeleting}
                  >
                    {settingDeleting ? 'Deleting…' : 'Delete project'}
                  </button>
                  <button
                    className="button-secondary"
                    type="button"
                    onClick={closeSettings}
                    disabled={settingSaving || settingDeleting}
                  >
                    Cancel
                  </button>
                  <button className="button-primary" type="submit" disabled={settingSaving || settingDeleting}>
                    {settingSaving ? 'Saving…' : 'Save'}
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
      )}
    </>
  );
}
