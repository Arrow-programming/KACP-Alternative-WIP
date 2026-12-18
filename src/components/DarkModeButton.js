import { useEffect, useState } from 'react';

// sorry about any comments I make lol I love making them so I can remember and understand what I'm doing - Classic Noah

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
    <button className="nav-auth dark-mode" onClick={() => setIsDark(current => !current)}>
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
          <path d="M20.8 14.2A8.5 8.5 0 0 1 9.8 3.2a8.5 8.5 0 1 0 11 11Z" />
        </svg>
    </button>
  );
}