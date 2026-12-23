
// Display the save button, with conditions
export default function SaveButton({ userId, project, savingProject, editorReady, saveProgram }) {

  if (!project) return null;
  if (!userId || userId !== project.author_id) return null;

  const disabled = savingProject || !editorReady;

  return (
    <button className="button-primary project-save-action" disabled={disabled} onClick={() => saveProgram()}>
      {savingProject ? 'Saving…' : 'Save'}
    </button>
  );
}
