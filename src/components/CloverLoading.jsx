/**
 * Loading indicator.
 * @module components/CloverLoading
 */
import logo from '../assets/logo.png';
import '../styles/loading.css';

/**
 * @param {Object} props `label` and `compact`.
 * @function CloverLoading
 * @memberof module:components/CloverLoading~
 */
export default function CloverLoading({ label = 'Loading…', compact = false }) {
  return (
    <div className={`clover-loading${compact ? ' clover-loading-compact' : ''}`} role="status">
      <img src={logo} alt="" width="56" height="56" />
      <span>{label}</span>
    </div>
  );
}