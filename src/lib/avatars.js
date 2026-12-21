
const colors = ['Blue', 'Red', 'Yellow', 'Green', 'Purple', 'Orange']

export const avatarColors = colors

const allModules = import.meta.glob(
  '../assets/Avatars/**/*.{png,PNG,jpg,JPG,jpeg,webp,svg}',
  { eager: true, import: 'default' }
)

const findImage = (id) => {
  const entry = Object.entries(allModules).find(([path]) =>
    path.split('/').pop().toLowerCase().startsWith(id.toLowerCase() + '.')
  )
  return entry ? entry[1] : null
}

const buildPresets = (prefix, labelSuffix) =>
  colors
    .map((color) => {
      const id = `${prefix}${color}`
      const src = findImage(id)
      return src ? { id, color, label: `${color} ${labelSuffix}`, src } : null
    })
    .filter(Boolean)

const buildStages = (stages) =>
  stages
    .map(({ id, label }) => {
      const src = findImage(id)
      return src ? { id, label, src } : null
    })
    .filter(Boolean)

const leafPresets = buildPresets('leaf', 'Leaf')
const cloverPresets = buildPresets('clover', 'Clover')
const dinoPresets = buildPresets('dino', 'Dino')
const planetPresets = buildPresets('planet', 'Planet')
const birdPresets = buildPresets('bird', 'Bird')

const hivemindPresets = buildStages([
  { id: 'buzzlet', label: 'Buzzlet' },
  { id: 'bumblet', label: 'Bumblet' },
  { id: 'hivemind', label: 'Hivemind' },
])
const tuskerPresets = buildStages([
  { id: 'grubling', label: 'Grubling' },
  { id: 'grub', label: 'Grub' },
  { id: 'tusker', label: 'Tusker' },
])
const beautiflyPresets = buildStages([
  { id: 'catterflee', label: 'Catterflee' },
  { id: 'podapillar', label: 'Podapillar' },
  { id: 'beautifly', label: 'Beautifly' },
])

export const avatarPresets = [
  ...leafPresets,
  ...cloverPresets,
  ...dinoPresets,
  ...planetPresets,
  ...birdPresets,
  ...hivemindPresets,
  ...tuskerPresets,
  ...beautiflyPresets,
]

export const avatarOptions = avatarPresets.map(({ id, label, color }) => ({
  id,
  label,
  color,
  value: `image:${id}`,
}))

export const DEFAULT_AVATAR_ID = 'leafBlue'
export const DEFAULT_AVATAR_VALUE = `image:${DEFAULT_AVATAR_ID}`

const legacyMap = {
  orbit: 'leafBlue',
  spark: 'leafYellow',
  leaf: 'leafGreen',
  diamond: 'leafPurple',
  flower: 'leafRed',
  wave: 'leafBlue',
}

export function getAvatarPreset(avatarUrl) {
  let id = ''
  if (typeof avatarUrl === 'string') {
    if (avatarUrl.startsWith('image:')) id = avatarUrl.slice('image:'.length)
    else if (avatarUrl.startsWith('shape:')) id = legacyMap[avatarUrl.slice('shape:'.length)]
  }
  return (
    avatarPresets.find((p) => p.id === id) ??
    avatarPresets.find((p) => p.id === DEFAULT_AVATAR_ID) ??
    avatarPresets[0]
  )
}

export const avatarUnlocks = {
  bumblet: { votes: 25, rank: 4 },
  hivemind: { votes: 50, rank: 1 },
  grub: { commentVotes: 10, repliers: 5 },
  tusker: { commentVotes: 20, repliers: 10 },
  podapillar: { months: 6 },
  beautifly: { months: 12 },
}

export function isAvatarUnlocked(id, unlockedIds) {
  return !avatarUnlocks[id] || Boolean(unlockedIds?.includes(id));
}

export function unlockHint(id) {
  const rule = avatarUnlocks[id]
  if (!rule) return ''
  if (rule.months) return rule.months === 12 ? '1-year-old account' : `${rule.months}-month-old account`
  if (rule.repliers) return `A comment with ${rule.commentVotes} votes + ${rule.repliers} repliers`
  const place = rule.rank === 1 ? '#1' : `top ${rule.rank}`
  return `${rule.votes} votes + ${place} on hotlist`
}
