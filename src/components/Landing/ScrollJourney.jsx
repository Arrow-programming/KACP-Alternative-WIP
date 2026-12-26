import { useEffect, useRef } from 'react';
import clover from '../../assets/Avatars/Clover/cloverGreen.svg';

// The companion's position is a function of scroll distance, not elapsed time.
export default function ScrollJourney() {
  const container = useRef(null);
  const track = useRef(null);
  const progress = useRef(null);
  const companion = useRef(null);

  useEffect(() => {
    const path = track.current;
    const length = path.getTotalLength();
    progress.current.style.strokeDasharray = String(length);
    let frame = null;
    const update = () => {
      frame = null;
      const distance = document.documentElement.scrollHeight - window.innerHeight;
      const fraction = distance > 0 ? Math.max(0, Math.min(1, window.scrollY / distance)) : 0;
      const point = path.getPointAtLength(length * fraction);
      progress.current.style.strokeDashoffset = String(length * (1 - fraction));
      companion.current.setAttribute('transform', `translate(${point.x} ${point.y}) rotate(${Math.sin(fraction * Math.PI * 6) * 18})`);
      container.current.style.setProperty('--journey-progress', String(fraction));
    };
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(update);
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(document.body);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  return <div className="scroll-journey" ref={container} aria-hidden="true">
    <svg viewBox="0 0 72 300" fill="none">
      <path ref={track} className="scroll-journey-track" d="M36 25C-14 70 86 85 36 135S-14 215 36 275" />
      <path ref={progress} className="scroll-journey-progress" d="M36 25C-14 70 86 85 36 135S-14 215 36 275" />
      <circle cx="36" cy="275" r="5" className="scroll-journey-goal" />
      <g ref={companion} className="scroll-journey-companion"><image href={clover} x="-22" y="-21" width="44" height="42" /></g>
    </svg>
    <span className="scroll-journey-caption">keep growing</span>
  </div>;
}