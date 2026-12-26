/**
 * Warns before losing unsaved code.
 * @module lib/useUnsavedWarning
 */
import { useEffect } from 'react';
import { useBlocker } from 'react-router-dom';

/**
 * @param {Object} location Router location.
 * @returns {string} Path of the page behind any overlay.
 */
const page = location => (location.state?.backgroundLocation ?? location).pathname;

/**
 * Asks for confirmation before leaving the page, closing or reloading with unsaved code.
 * @param {boolean} unsaved
 */
export default function useUnsavedWarning(unsaved) {
  const blocker = useBlocker(({ currentLocation, nextLocation, historyAction }) =>
    unsaved
    && page(currentLocation) !== page(nextLocation)
    && !(historyAction !== 'POP' && nextLocation.state?.saved));

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (window.confirm('You have unsaved code. Leave this page?')) blocker.proceed();
    else blocker.reset();
  }, [blocker]);

  useEffect(() => {
    if (!unsaved) return undefined;
    const warn = event => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);
}