/**
 * Credits for bundled audio.
 * @module components/AudioCredits
 */
import { useId, useState } from 'react';
import soundDurations from '../assets/Sounds/durations.json' with { type: 'json' };

const musicCredits = [
  ['piano/daisy', 'Daisy', 'Kistol', 'daisy'],
  ['piano/bluebonnet', 'Bluebonnet (looped)', 'Kistol', 'bluebonnet'],
  ['piano/forget-me-not', 'Forget Me Not (looped)', 'Kistol', 'forget-me-not'],
  ['arcade/stage-1', 'Stage 1', 'Juhani Junkala (SubspaceAudio)', '4-chiptunes-adventure'],
  ['arcade/stage-2', 'Stage 2', 'Juhani Junkala (SubspaceAudio)', '4-chiptunes-adventure'],
  ['arcade/boss-fight', 'Boss Fight', 'Juhani Junkala (SubspaceAudio)', '4-chiptunes-adventure'],
  ['menu/stage-select', 'Stage Select', 'Juhani Junkala (SubspaceAudio)', '4-chiptunes-adventure'],
  ['ambient/exploration', 'Exploration Theme', 'Cleyton Kauffman', 'exploration-theme'],
];

/**
 * @param {Object} props `kind` ('sound' or 'music').
 * @function AudioCredits
 * @memberof module:components/AudioCredits~
 */
export default function AudioCredits({ kind }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const isMusic = kind === 'music';

  return (
    <section className="docs-audio-credits" aria-label={isMusic ? 'Music credits' : 'Sound credits'}>
      <button
        className="button-secondary"
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(value => !value)}
      >
        {open ? 'Hide' : 'View'} {isMusic ? 'music' : 'sound'} credits
      </button>
      <div id={panelId} hidden={!open}>
        <h2>{isMusic ? 'Music' : 'Sound'} credits</h2>
        {isMusic ? (
          <>
            <p>Original, unmodified recordings released by their creators under CC0.</p>
            <ul>
              {musicCredits.map(([name, title, creator, source]) => (
                <li key={name}>
                  <strong>{title}</strong> — {creator}<br />
                  <code>{name}</code> ·{' '}
                  <a href={`https://opengameart.org/content/${source}`} target="_blank" rel="noopener noreferrer">Original source</a>
                  {' · '}<a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener noreferrer">CC0</a>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p>Original synthesized effects created for CloverCode using the project’s game-sound generator. No third-party recordings or samples are used.</p>
            <ul>
              {Object.keys(soundDurations).sort().map(name => (
                <li key={name}><code>{name}</code> — CloverCode original effect</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}