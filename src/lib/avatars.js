import leafBlue from '../assets/Avatars/Leaves/leafBlue.png'
import leafRed from '../assets/Avatars/Leaves/leafRed.png'
import leafYellow from '../assets/Avatars/Leaves/leafYellow.png'
import leafGreen from '../assets/Avatars/Leaves/leafGreen.png'
import leafPurple from '../assets/Avatars/Leaves/leafPurple.png'

export const avatarPresets = [
  { id: 'leafBlue',   label: 'Blue Leaf',   src: leafBlue },
  { id: 'leafRed',    label: 'Red Leaf',    src: leafRed },
  { id: 'leafYellow', label: 'Yellow Leaf', src: leafYellow },
  { id: 'leafGreen',  label: 'Green Leaf',  src: leafGreen },
  { id: 'leafPurple', label: 'Purple Leaf', src: leafPurple },
]

export const avatarOptions = avatarPresets.map(({ id, label }) => ({
  id,
  label,
  value: `image:${id}`,
}))

const legacyMap = {
  orbit: 'leafBlue',
  spark: 'leafYellow',
  leaf: 'leafGreen',
  diamond: 'leafPurple',
  flower: 'leafRed',
  wave: 'leafBlue',
}

function Avatar({ value, size = 40 }) {
  const [kind, rawId] = (value ?? '').split(':')
  const id = kind === 'shape' ? legacyMap[rawId] : rawId
  const preset = avatarPresets.find((p) => p.id === id)

  if (!preset) return null

  return (
    <img src={preset.src}alt={preset.label} width={size}height={size}style={{ borderRadius: '50%', objectFit: 'cover' }}/>
  )
}
