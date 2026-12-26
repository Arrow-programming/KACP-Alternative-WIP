/**
 * Light or dark editor theme.
 * @module lib/useEditorTheme
 */
import { useSyncExternalStore } from 'react';

// The dark mode toggle puts a "dark" class on <html>. This follows it so
// CodeMirror (which has its own theme system) switches along with the page.
/**
 * Watches the class on `<html>`.
 * @param {Function} onChange
 * @returns {Function} Stops watching.
 */
function subscribe(onChange) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

/**
 * @returns {boolean} Whether dark mode is on.
 */
function getSnapshot() {
  return document.documentElement.classList.contains('dark');
}

/**
 * Hook that follows the page theme.
 * @returns {'dark'|'light'}
 */
export default function useEditorTheme() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false) ? 'dark' : 'light';
}
