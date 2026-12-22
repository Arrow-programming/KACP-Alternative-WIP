export default function HamburgerMenu({ isOpen, onClick }) {

  return (
    <button
      className="hamburger-menu"
      onClick={onClick}>
      {isOpen ? "x" : "☰"}
    </button>
  )
}