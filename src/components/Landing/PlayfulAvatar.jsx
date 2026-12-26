import '../../styles/playful-avatar.css';
import { useId, useMemo, useState } from 'react';
import clover from '../../assets/Avatars/Clover/cloverGreen.svg?raw';
import leaf from '../../assets/Avatars/Leaves/leafBlue.svg?raw';
import dino from '../../assets/Avatars/Dinos/dinoPurple.svg?raw';
import planet from '../../assets/Avatars/Planets/planetOrange.svg?raw';
import bird from '../../assets/Avatars/Birds/birdYellow.svg?raw';
import buzzlet from '../../assets/Avatars/Hivemind/Buzzlet.svg?raw';
import grub from '../../assets/Avatars/Tusker/grub.svg?raw';

const characters = {
  clover: { svg: clover, name: 'Clover', hello: 'You belong here!' },
  leaf: { svg: leaf, name: 'Leaf', hello: 'Let’s grow something.' },
  dino: { svg: dino, name: 'Dino', hello: 'Rawr means hello.' },
  planet: { svg: planet, name: 'Planet', hello: 'Big ideas welcome.' },
  bird: { svg: bird, name: 'Bird', hello: 'Nice to tweet you!' },
  buzzlet: { svg: buzzlet, name: 'Buzzlet', hello: 'Buzz Buzz Buzz!' },
  grub: { svg: grub, name: 'Grub', hello: 'Hello, I’m Grub!' },
};

export default function PlayfulAvatar({ character = 'clover', className = '', decorative = false }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [greeting, setGreeting] = useState(false);
  const { svg, name, hello } = characters[character];
  // Only bundled, first-party SVGs enter this markup. Scope mask IDs per instance.
  const markup = useMemo(() => svg
    .replace(/id="([^"]+)"/g, `id="${id}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${id}-$1)`)
    .replace(/<circle\b([^>]*\bfill="black"[^>]*)\/>/g, '<circle class="avatar-eye" $1/>'), [svg, id]);

  const art = <span className="avatar-art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: markup }} />;
  return (
    <div className={`playful-avatar avatar-${character} ${className}${greeting ? ' is-greeting' : ''}`}
      onMouseEnter={() => setGreeting(true)} onMouseLeave={() => setGreeting(false)}>
      {decorative ? art : <>
        <button type="button" className="avatar-hello" aria-label={`Say hello to ${name}`} onFocus={() => setGreeting(true)} onBlur={() => setGreeting(false)} onClick={() => setGreeting(true)}>
          {art}
        </button>
        <span className="avatar-speech" role="status">{greeting ? hello : ''}</span>
      </>}
    </div>
  );
}