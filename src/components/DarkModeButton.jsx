/**
 * Dark mode toggle.
 * @module components/DarkModeButton
 */
import { useEffect, useState } from 'react';

// sorry about any comments I make lol I love making them so I can remember and understand what I'm doing - Classic Noah

/**
 * Toggles the `dark` class on `<html>` and remembers the choice.
 * @function DarkModeBtn
 * @memberof module:components/DarkModeButton~
 */
export default function DarkModeBtn() {

  // create states for dark mode
  const [isDark, setIsDark] = useState(
    () => localStorage.getItem('theme') === 'dark',
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
  }, [isDark]);


  return (
    <button className="nav-auth dark-mode" type="button"
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => setIsDark(current => !current)}>
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {isDark ? <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
          </> : <path d="M20.8 14.2A8.5 8.5 0 0 1 9.8 3.2a8.5 8.5 0 1 0 11 11Z" />}
        </svg>
        <span className="theme-toggle-label">{isDark ? 'Light mode' : 'Dark mode'}</span>
    </button>
  );
}
