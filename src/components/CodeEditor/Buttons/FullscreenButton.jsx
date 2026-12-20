export default function FullscreenButton({ html, disabled = false }) {
  function openFullscreenPreview() {
    const previewWindow = window.open('about:blank', '_blank');
    if (!previewWindow) return;

    previewWindow.opener = null;
    previewWindow.document.open();
    previewWindow.document.write(html);
    previewWindow.document.close();
  }

  return (
    <button
      type="button"
      className="preview-fullscreen-action"
      onClick={openFullscreenPreview}
      disabled={disabled}
      title="Open preview in a full screen new tab"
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
