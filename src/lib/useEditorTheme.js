import { useSyncExternalStore } from 'react';

// The dark mode toggle puts a "dark" class on <html>. This follows it so
// CodeMirror (which has its own theme system) switches along with the page.
function subscribe(onChange) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

function getSnapshot() {
  return document.documentElement.classList.contains('dark');
}

export default function useEditorTheme() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false) ? 'dark' : 'light';
}
