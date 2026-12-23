/**
 * Request help button.
 * @module components/CodeEditor/HelpRequestButton
 */
// Display the help request button, with conditions
/**
 * Shown only to the author of a published project.
 * @param {Object} props `userId`, `project` and `openHelpRequests`.
 * @function HelpRequestButton
 * @memberof module:components/CodeEditor/HelpRequestButton~
 */
export default function HelpRequestButton({ userId, project, openHelpRequests }) {

  if (!project) return null;
  if (!project.is_published) return null;
  if (userId !== project.author_id) return null;

  return (
    <button className="project-help-action" onClick={openHelpRequests}>Request help</button>
  );
}
