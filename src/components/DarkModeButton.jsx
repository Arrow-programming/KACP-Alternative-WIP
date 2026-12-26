/**
 * Dark mode toggle.
 * @module components/DarkModeButton
 */
import { useEffect, useState } from 'react';
import ThemeIcon from './ThemeIcon';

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
        <ThemeIcon isDark={isDark} />
        <span className="theme-toggle-label">{isDark ? 'Light mode' : 'Dark mode'}</span>
    </button>
  );
}
