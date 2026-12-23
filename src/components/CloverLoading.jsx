import logo from '../assets/logo.png';
import '../styles/loading.css';

export default function CloverLoading({ label = 'Loading…', compact = false }) {
  return (
    <div className={`clover-loading${compact ? ' clover-loading-compact' : ''}`} role="status">
      <img src={logo} alt="" width="56" height="56" />
      <span>{label}</span>
    </div>
  );
}