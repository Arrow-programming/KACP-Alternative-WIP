// Display the help request button, with conditions
export default function HelpRequestButton({ userId, project, openHelpRequests }) {

  if (!project) return null;
  if (!project.is_published) return null;
  if (userId !== project.author_id) return null;

  return (
    <button className="project-help-action" onClick={openHelpRequests}>Request help</button>
  );
}
