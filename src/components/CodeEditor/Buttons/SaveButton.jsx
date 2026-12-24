/**
 * Save button.
 * @module components/CodeEditor/SaveButton
 */

// Display the save button, with conditions
/**
 * Shown only to the signed-in author.
 * @param {Object} props `userId`, `project`, `savingProject`, `editorReady` and `saveProgram`.
 * @function SaveButton
 * @memberof module:components/CodeEditor/SaveButton~
 */
export default function SaveButton({ userId, project, savingProject, editorReady, saveProgram }) {

  if (!project) return null;
  if (!userId || userId !== project.author_id) return null;

  const disabled = savingProject || !editorReady;

  return (
    <button className="button-primary project-save-action" title="Save program (Ctrl+S / ⌘S)" aria-keyshortcuts="Control+s Meta+s" disabled={disabled} onClick={() => saveProgram()}>
      {savingProject ? 'Saving…' : 'Save'}
    </button>
  );
}
