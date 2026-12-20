const colors = ['Blue', 'Red', 'Yellow', 'Green', 'Purple', 'Orange']

export const avatarColors = colors

const allModules = import.meta.glob(
  '../assets/Avatars/**/*.{png,PNG,jpg,JPG,jpeg,webp,svg}',
  { eager: true, import: 'default' }
)

const buildPresets = (prefix, labelSuffix) =>
  colors.map((color) => {
      const id = `${prefix}${color}`
      const entry = Object.entries(allModules).find(([path]) =>
        path.split('/').pop().toLowerCase().startsWith(id.toLowerCase() + '.')
      )
      return entry ? { id, color, label: `${color} ${labelSuffix}`, src: entry[1] } : null
    })
    .filter(Boolean)

const leafPresets = buildPresets('leaf', 'Leaf')
const cloverPresets = buildPresets('clover', 'Clover')
const dinoPresets = buildPresets('dino', 'Dino')
const planetPresets = buildPresets('planet', 'Planet')
const birdPresets = buildPresets('bird', 'Bird')


export const avatarPresets = [
  ...leafPresets,
  ...cloverPresets,
  ...dinoPresets,
  ...planetPresets,
  ...birdPresets,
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


console.log('files found:', Object.keys(allModules))
console.log('presets:', avatarPresets.map((p) => p.id))