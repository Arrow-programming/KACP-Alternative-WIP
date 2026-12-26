import { useEffect, useRef, useState } from 'react';

export default function HeroSky() {
  const [stars, setStars] = useState([]);
  const [rocket, setRocket] = useState(null);
  const flightPath = useRef(null);
  const rocketBody = useRef(null);

  useEffect(() => {
    if (!rocket || !flightPath.current || !rocketBody.current) return;
    const path = flightPath.current;
    const body = rocketBody.current;
    const length = path.getTotalLength();
    let frame;
    let started;
    const fly = timestamp => {
      started ??= timestamp;
      const progress = Math.min((timestamp - started) / (rocket.duration * 1000), 1);
      const distance = progress * length;
      const point = path.getPointAtLength(distance);
      const ahead = path.getPointAtLength(Math.min(distance + 1, length));
      const behind = path.getPointAtLength(Math.max(0, distance - 1));
      const angle = Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180 / Math.PI;
      body.setAttribute('transform', `translate(${point.x} ${point.y}) rotate(${angle})`);
      body.style.opacity = String(Math.min(progress * 30, (1 - progress) * 20, 1));
      if (progress < 1) frame = requestAnimationFrame(fly);
      else setRocket(null);
    };
    frame = requestAnimationFrame(fly);
    return () => cancelAnimationFrame(frame);
  }, [rocket]);

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let starTimer;
    let sequence = 0;
    const shoot = () => {
      if (!motion.matches && !document.hidden) {
        const star = { id: ++sequence, left: 5 + Math.random() * 85, top: 8 + Math.random() * 70, angle: 15 + Math.random() * 25, duration: 1 + Math.random() };
        setStars(current => [...current.slice(-7), star]);
      }
      starTimer = setTimeout(shoot, 450 + Math.random() * 1600);
    };
    shoot();
    return () => { clearTimeout(starTimer); };
  }, []);

  useEffect(() => {
    if (rocket) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let timer;
    const launch = () => {
      if (motion.matches || document.hidden) {
        timer = setTimeout(launch, 2000);
        return;
      }
      const start = 30 + Math.random() * 80;
      const bend = 170 + Math.random() * 170;
      const end = 220 + Math.random() * 140;
      setRocket({
        id: performance.now(), left: 5 + Math.random() * 70,
        drift: Math.random() < 0.5 ? -1 : 1, duration: 3 + Math.random(),
        path: `M${start} 820C${bend} 650 10 450 180 280S${end + 20} 130 ${end} 20`,
      });
    };
    timer = setTimeout(launch, 2000);
    return () => clearTimeout(timer);
  }, [rocket]);

  return <div className="hero-sky" aria-hidden="true">
    <div className="hero-invaders"><span className="invader-row"><i /><i /><i /></span><span className="invader-row"><i /><i /><i /></span><span className="invader-shot" /><span className="invader-ship" /></div>
    <div className="hero-breakout"><span className="breakout-bricks">{Array.from({ length: 8 }, (_, index) => <i key={index} />)}</span><span className="breakout-ball" /><span className="breakout-paddle" /></div>
    <div className="hero-ufo-scene"><span className="ufo-moon" /><span className="tiny-ufo"><i /><span className="ufo-beam" /></span><span className="ufo-satellite"><i /></span></div>
    <div className="hero-platform-game"><span className="pixel-player" /><i /><i /><i /><span className="game-gem" /></div>
    <div className="hero-coin-game"><span className="coin-runner"><i /><i /></span><span className="game-coin coin-one" /><span className="game-coin coin-two" /><span className="game-coin coin-three" /><span className="coin-game-floor" /></div>
    {stars.map(star => <span className="sky-meteor" key={star.id} style={{ left: `${star.left}%`, top: `${star.top}%`, '--meteor-angle': `${star.angle}deg`, animationDuration: `${star.duration}s` }} onAnimationEnd={() => setStars(current => current.filter(item => item.id !== star.id))} />)}
    {rocket && <span key={rocket.id} className="sky-journey" style={{ left: `${rocket.left}%`, '--journey-duration': `${rocket.duration}s`, '--journey-direction': rocket.drift > 0 ? 1 : -1 }}>
      <svg viewBox="0 0 400 850" fill="none">
        <path ref={flightPath} className="sky-flight-trail" d={rocket.path} />
        <g ref={rocketBody} style={{ opacity: 0 }}>
        <g transform="rotate(90)"><svg x="-16" y="-28" width="32" height="56" viewBox="0 0 64 112" fill="none">
        <path d="M23 70C8 73 9 85 9 91l16-8m16-13c15 3 14 15 14 21l-16-8" fill="#8174b8" />
        <path d="M32 5C15 22 16 57 23 82h18C48 57 49 22 32 5Z" fill="#edf0ee" />
        <path d="M32 5c8 12 12 43 5 77h4C48 57 49 22 32 5Z" fill="#c6d6db" />
        <path d="M32 5c-6 6-10 14-12 23h24C42 19 38 11 32 5Z" fill="#9bc782" />
        <circle cx="32" cy="44" r="10" fill="#50687e" /><circle cx="32" cy="44" r="7" fill="#9ed7df" /><path d="m28 41 5-3" stroke="white" strokeWidth="2" strokeLinecap="round" />
        <path d="M24 79h16v7H24z" fill="#667d86" /><path d="M32 60v23" stroke="#a1b2b8" strokeWidth="3" strokeLinecap="round" />
        <path className="sky-exhaust" d="M25 88q-2 12 7 23 9-11 7-23" fill="#f0b574" /><path className="sky-exhaust" d="M29 88q-1 8 3 16 4-8 3-16" fill="#fff0bc" />
        </svg></g></g>
      </svg>
    </span>}
  </div>;
}