/**
 * Sound effects that programs can play.
 * @module lib/programSounds
 */
import durations from '../assets/Sounds/durations.json' with { type: 'json' };

let modules = {};
try {
  modules = import.meta.glob(
    '../assets/Sounds/**/*.wav',
    { eager: true, query: '?inline', import: 'default' },
  );
} catch {
  // import.meta.glob isn't available outside vite
}

const descriptions = {
  'retro/coin': 'Coin pickup collect reward jingle',
  'retro/jump1': 'Arcade jump bounce platformer',
  'retro/jump2': 'Soft jump spring bounce platformer',
  'retro/laser1': 'Short laser shoot zap projectile',
  'retro/laser2': 'Long laser shoot zap projectile',
  'retro/hit1': 'Hit damage impact collision',
  'retro/boom1': 'Explosion boom crash rumble',
  'retro/power-up': 'Power up upgrade success level win',
  'retro/game-over': 'Game over lose defeat failure',
  'rpg/coin-jingle': 'Coin jingle treasure collect reward',
  'ui/click': 'Menu click button select interface',
  'ui/confirm': 'Menu confirm accept success interface',
  'retro/jump3': 'High jump spring bounce platformer',
  'retro/coin-double': 'Double coin pickup collect reward jingle',
  'retro/laser3': 'Quick laser shoot zap projectile',
  'retro/hit2': 'Heavy hit damage impact collision',
  'retro/boom2': 'Long explosion boom crash rumble',
  'retro/checkpoint': 'Checkpoint save progress success',
  'retro/level-up': 'Level up upgrade achievement success',
  'retro/victory': 'Victory win fanfare finish success',
  'retro/extra-life': 'Extra life heart health reward',
  'retro/fall': 'Fall drop lose falling platformer',
  'retro/teleport': 'Teleport portal warp space',
  'retro/alarm': 'Alarm warning danger alert',
  'rpg/magic-spell': 'Magic spell sparkle wizard cast',
  'rpg/door-open': 'Door open creak unlock',
  'rpg/treasure': 'Treasure chest discover reward fanfare',
  'ui/hover': 'Menu hover focus interface',
  'ui/back': 'Menu back cancel return interface',
  'ui/error': 'Menu error reject failure interface',
};

/**
 * Sound effects sorted by name. Each has `name`, `label`, `group`, `src` and `duration`.
 * @type {Object[]}
 */
export const programSounds = Object.entries(modules).map(([path, src]) => {
  const name = path.split('/Sounds/')[1].replace(/\.wav$/, '');
  return { name, label: descriptions[name] ?? name, group: name.split('/')[0], src, duration: durations[name] ?? 0 };
}).sort((a, b) => a.name.localeCompare(b.name));

export const programSoundSources = Object.fromEntries(programSounds.map(sound => [sound.name, sound.src]));