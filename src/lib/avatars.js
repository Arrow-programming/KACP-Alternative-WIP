import { avatarPresets } from './avatars'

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
