// reroute traffic
// if (location.hostname.endsWith('.github.io')) {
//   location.replace('https://clovercode.org/' + location.search + location.hash)
// }

(function () {
  var root = document.documentElement;
  var theme = localStorage.getItem('theme');
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    localStorage.setItem('theme', theme);
  }
  root.classList.add('theme-loading');
  if (theme === 'dark') root.classList.add('dark');
  window.addEventListener('load', function () { root.classList.remove('theme-loading') });
})(); // Initialize dark mode to prevent some problems