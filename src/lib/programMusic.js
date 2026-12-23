/**
 * Music that programs can play.
 * @module lib/programMusic
 */
import durations from '../assets/Music/durations.json' with { type: 'json' };

let modules = {};
try {
  modules = import.meta.glob(
    '../assets/Music/**/*.{ogg,mp3}',
    { eager: true, query: '?url', import: 'default' },
  );
} catch {
  // import.meta.glob isn't available outside vite
}

const descriptions = {
  'arcade/stage-1': 'Stage 1 — Juhani Junkala · upbeat arcade chiptune adventure platformer loop',
  'arcade/stage-2': 'Stage 2 — Juhani Junkala · retro arcade action platformer loop',
  'arcade/boss-fight': 'Boss Fight — Juhani Junkala · intense arcade battle action combat loop',
  'menu/stage-select': 'Stage Select — Juhani Junkala · retro menu selection lobby chiptune loop',
  'ambient/exploration': 'Exploration Theme — Cleyton Kauffman · calm space underwater puzzle ambient loop',
  'piano/daisy': 'Daisy — Kistol · calm bittersweet piano',
  'piano/bluebonnet': 'Bluebonnet — Kistol · gentle relaxing piano loop',
  'piano/forget-me-not': 'Forget Me Not — Kistol · nostalgic soft piano loop',
};

/**
 * Music tracks sorted by name. Each has `name`, `label`, `group`, `src` and `duration`.
 * @type {Object[]}
 */
export const programMusic = Object.entries(modules).map(([path, src]) => {
  const name = path.split('/Music/')[1].replace(/\.(ogg|mp3)$/, '');
  return { name, label: descriptions[name] ?? name, group: name.split('/')[0], src, duration: durations[name] ?? 0 };
}).sort((a, b) => a.name.localeCompare(b.name));

export const programMusicSources = Object.fromEntries(programMusic.map(track => [track.name, track.src]));

// keep saved sketches using the old generated names playable
for (const [alias, name] of Object.entries({
  'arcade/adventure': 'piano/bluebonnet',
  'arcade/chase': 'piano/forget-me-not',
  'ambient/starlight': 'piano/daisy',
  'menu/daydream': 'piano/bluebonnet',
})) {
  if (programMusicSources[name]) programMusicSources[alias] = programMusicSources[name];
}