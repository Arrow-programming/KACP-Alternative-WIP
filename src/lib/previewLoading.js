export function previewLoadingScript(channel) {
  return `<script>
(() => {
  let done = false;
  const finish = error => {
    if (done) return;
    done = true;
    parent.postMessage({ type: 'clover:preview-ready', channel: ${JSON.stringify(channel)}, error: error || null }, '*');
  };
  window.__cloverPreviewReady = () => finish();
  window.__cloverPreviewFailed = () => finish('The program could not start. Check the console or restart the preview.');
  window.addEventListener('error', event => {
    if (event.message || event.target?.tagName === 'SCRIPT') window.__cloverPreviewFailed();
  }, true);
  window.addEventListener('unhandledrejection', window.__cloverPreviewFailed);
  window.addEventListener('load', () => {
    const runtime = document.querySelector('meta[name="clover-runtime"]');
    if (!runtime && !document.getElementById('shader-canvas') && !document.querySelector('canvas.sketch')) finish();
  }, { once: true });
})();
</script>`;
}