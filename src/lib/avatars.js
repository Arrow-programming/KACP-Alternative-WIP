const colors = ['Blue', 'Red', 'Yellow', 'Green', 'Purple']

const buildPresets = (modules, prefix, labelSuffix) =>
  colors
    .map((color) => {
      const id = `${prefix}${color}`
      const entry = Object.entries(modules).find(([path]) =>
        path.split('/').pop().toLowerCase().startsWith(id.toLowerCase() + '.')
      )
      return entry ? { id, label: `${color} ${labelSuffix}`, src: entry[1] } : null
    })
    .filter(Boolean)
const leafModules = import.meta.glob(
  '../assets/Avatars/Leaves/*.{png,PNG,jpg,jpeg,webp,svg}',
  { eager: true, import: 'default' }
)

const dinoModules = import.meta.glob(
  '../assets/Avatars/Dinos/*.{png,PNG,jpg,jpeg,webp,svg}',
  { eager: true, import: 'default' }
)

const planetModules = import.meta.glob(
  '../assets/Avatars/Planets/*.{png,PNG,jpg,jpeg,webp,svg}',
  { eager: true, import: 'default' }
)

const birdModules = import.meta.glob(
  '../assets/Avatars/Birds/*.{png,PNG,jpg,jpeg,webp,svg}',
  { eager: true, import: 'default' }
)

const leafPresets = buildPresets(leafModules, 'leaf', 'Leaf')
const dinoPresets = buildPresets(dinoModules, 'dino', 'Dino')
const planetPresets = buildPresets(planetModules, 'planet', 'Planet')
const birdPresets = buildPresets(birdModules, 'bird', 'Bird')

export const avatarPresets = [
  ...leafPresets,
  ...dinoPresets,
  ...planetPresets,
  ...birdPresets,
]

export const avatarOptions = avatarPresets.map(({ id, label }) => ({
  id,
  label,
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
  //console.log('avatar value:', avatarUrl, 'preset ids:', avatarPresets.map(p => p.id))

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