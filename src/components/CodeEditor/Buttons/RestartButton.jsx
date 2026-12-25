/**
 * Restart button.
 * @module components/CodeEditor/RestartButton
 */

import { useState } from 'react';

/**
 * Renders the restart control.
 * @param {Object} props
 * @function RestartButton
 * @memberof module:components/CodeEditor/RestartButton~
 * @returns {JSX.Element}
 */
export default function RestartButton({ restartProgram }) {

  const [spinning, setSpinning] = useState(false);

  /**
   * Restarts the program and spins the icon for half a second.
   * @function handleRestart
   * @memberof module:components/CodeEditor/RestartButton~
   */
  function handleRestart() {

    restartProgram();

    setSpinning(true);
    setTimeout(() => setSpinning(false), 500);
  }

  return (
    <button className="project-reload-action" type="button" onClick={handleRestart}>
      <svg
        id="restart-icon"
        className={spinning ? "spinning" : ""}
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
        <path d="M3 3v5h5M3.05 13A9 9 0 0 0 18 19.36L21 16m0 5v-5h-5m4.95-5A9 9 0 0 0 6 4.64L3 8" />
      </svg>
      Restart
    </button>
  );
}