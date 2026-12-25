/**
 * Full screen button.
 * @module components/CodeEditor/FullscreenButton
 */
/**
 * Renders the preview full-screen control.
 * @param {Object} props
 * @function FullscreenButton
 * @memberof module:components/CodeEditor/FullscreenButton~
 * @returns {JSX.Element}
 */
export default function FullscreenButton({ onClick, disabled = false }) {
  return (
    <button
      type="button"
      className="preview-fullscreen-action"
      onClick={onClick}
      disabled={disabled}
      title="Show preview full screen"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
      </svg>
      Full screen
    </button>
  );
}
