/**
 * Settings button.
 * @module components/CodeEditor/Settings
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
import SettingsModal from "../Modals/SettingsModal";

// Display the settings button, with conditions
/**
 * Shown to the author, including unsaved drafts.
 * onApply is only used if the project is a draft.
 * 
 * @param {Object} props `project`, `setProject`, `projectTab`, `setProjectTab`, and `onApply`.
 * @function Settings
 * @memberof module:components/CodeEditor/Settings~
 */
export default function Settings({ project, setProject, projectTab, setProjectTab, onApply }) {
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

    const title = settingTitle.trim() || project.title;
    const canvasWidth = Number(settingCanvasWidth);
    const canvasHeight = Number(settingCanvasHeight);

    if (project.newly_made) {
      onApply({
        title: title, canvas_width: canvasWidth, canvas_height: canvasHeight,
        tags: settingTag, is_published: settingPublished,
      });
      return;
    }

    if (session.user.id !== project.author_id) {
      setSettingError('Only the project owner can change these settings.');
      return;
    }

    if (!isValidCanvasDimension(settingCanvasWidth) || !isValidCanvasDimension(settingCanvasHeight)) {
      setSettingError(`Canvas width and height must be whole numbers from ${MIN_CANVAS_DIMENSION} to ${MAX_CANVAS_DIMENSION}px.`);
      return;
    }

    if (!settingPublished && projectTab === "discussion") setProjectTab("documentation");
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

  /**
   * Deletes the project after confirmation. Owner only.
   * @function deleteProject
   * @memberof module:components/CodeEditor/SettingsButton~
   */
  const deleteProject = useCallback(async () => {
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
  }, [session, project, navigate]);

  if (!session) return null;
  if (!project) return null;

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

      {settingOpen && <SettingsModal
        session={session}
        project={project}
        saveSettings={saveSettings} closeSettings={closeSettings} deleteProject={deleteProject}
        settingTitle={settingTitle} setSettingTitle={setSettingTitle}
        settingCanvasWidth={settingCanvasWidth} setSettingCanvasWidth={setSettingCanvasWidth}
        settingCanvasHeight={settingCanvasHeight} setSettingCanvasHeight={setSettingCanvasHeight}
        settingPublished={settingPublished} setSettingPublished={setSettingPublished}
        settingTag={settingTag} setSettingTag={setSettingTag}
        settingSaving={settingSaving} settingDeleting={settingDeleting} settingError={settingError}
      />}
    </>
  );
}
