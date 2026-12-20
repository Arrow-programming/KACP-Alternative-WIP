
// Display the spinoff button, with conditions
export default function SpinoffButton({ project, editorReady, saveProgram }) {

  if (!project) return null;
  if (!project.is_published) return null;

  return (
    <button className="project-reload-action" disabled={!editorReady} onClick={() => saveProgram(true)}>
      Spin-off
    </button>
  );
}