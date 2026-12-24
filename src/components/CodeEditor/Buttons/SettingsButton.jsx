/**
 * Settings button.
 * @module components/CodeEditor/SettingsButton
 */

// Display the settings button, with conditions
/**
 * Shown to the author, including unsaved drafts.
 * @param {Object} props `userId`, `project` and `openSettings`.
 * @function SettingsButton
 * @memberof module:components/CodeEditor/SettingsButton~
 */
export default function SettingsButton({ userId, project, openSettings }) {
  if (!project) return null;
  if (!openSettings) return null;
  if (userId !== project.author_id) return null;

  return (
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
        <path d="
          M10 2
          H14
          L14.5 4.1
          Q15.3 4.3 16 4.7
          L18 3.5
          L20.5 6
          L19.3 8
          Q19.7 8.7 19.9 9.5
          L22 10
          V14
          L19.9 14.5
          Q19.7 15.3 19.3 16
          L20.5 18
          L18 20.5
          L16 19.3
          Q15.3 19.7 14.5 19.9
          L14 22
          H10
          L9.5 19.9
          Q8.7 19.7 8 19.3
          L6 20.5
          L3.5 18
          L4.7 16
          Q4.3 15.3 4.1 14.5
          L2 14
          V10
          L4.1 9.5
          Q4.3 8.7 4.7 8
          L3.5 6
          L6 3.5
          L8 4.7
          Q8.7 4.3 9.5 4.1
          Z
        "/>
        <circle cx="12" cy="12" r="3.5" />
      </svg>
    </button>
  );
}
