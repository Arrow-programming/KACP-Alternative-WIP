/**
 * Mobile menu button.
 * @module components/HamburgerMenu
 */
/**
 * @param {Object} props `isOpen`, `hasUnread`, and `onClick`.
 * @function HamburgerMenu
 * @memberof module:components/HamburgerMenu~
 */
export default function HamburgerMenu({ isOpen, hasUnread, onClick }) {

  return (
    <button
      className="hamburger-menu"
      type="button"
      aria-label={`${isOpen ? 'Close' : 'Open'} navigation${hasUnread ? ', unread notifications' : ''}`}
      aria-expanded={isOpen}
      aria-controls="primary-nav"
      onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={isOpen ? 'M6 6l12 12M18 6 6 18' : 'M4 6h16M4 12h16M4 18h16'} />
      </svg>
      {hasUnread && !isOpen && <span className="hamburger-menu-unread" aria-hidden="true" />}
    </button>
  )
}