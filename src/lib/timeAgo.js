/**
 * @param {string} value
 * @returns {string}
 * @function timeAgo
 * @memberof module:pages/Notifications~
 */
export default function timeAgo(value) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 60) return 'just now';
  const [unit, duration] = seconds < 3600
    ? ['minute', 60]
    : seconds < 86400
      ? ['hour', 3600]
      : ['day', 86400];
  const count = Math.floor(seconds / duration);
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}