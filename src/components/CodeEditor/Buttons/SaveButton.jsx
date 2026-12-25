/**
 * Save button.
 * @module components/CodeEditor/SaveButton
 */

import { useAuth } from "../../../lib/AuthContext";

// Display the save button, with conditions
/**
 * Shown only to the signed-in author.
 * @param {Object} props `project`, `savingProject`, `editorReady` and `saveProgram`.
 * @function SaveButton
 * @memberof module:components/CodeEditor/SaveButton~
 */
export default function SaveButton({ project, savingProject, editorReady, saveProgram }) {
  const { session } = useAuth();

  if (!project || !session) return null;
  if (session.user.id !== project.author_id) return null;

  const disabled = savingProject || !editorReady;

  return (
    <button className="button-primary project-save-action" title="Save program (Ctrl+S / ⌘S)" aria-keyshortcuts="Control+s Meta+s" disabled={disabled} onClick={() => saveProgram()}>
      {savingProject ? 'Saving…' : 'Save'}
    </button>
  );
}
