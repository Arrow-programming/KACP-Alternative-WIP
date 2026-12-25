/**
 * Request help button.
 * @module components/CodeEditor/HelpRequestButton
 */
/**
 * Renders the help-request control for a published project's author.
 * @param {Object} props
 * @function HelpRequestButton
 * @memberof module:components/CodeEditor/HelpRequestButton~
 * @returns {JSX.Element|null}
 */
export default function HelpRequestButton({ userId, project, openHelpRequests }) {

  if (!project) return null;
  if (!project.is_published) return null;
  if (userId !== project.author_id) return null;

  return (
    <button className="project-help-action" onClick={openHelpRequests}>Request help</button>
  );
}
