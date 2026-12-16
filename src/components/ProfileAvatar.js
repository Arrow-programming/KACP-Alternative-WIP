import { avatarPresets } from '../lib/avatars'

export default function ProfileAvatar({ avatarUrl, size = 'small' }) {
  const presetId = avatarUrl?.startsWith('shape:') ? avatarUrl.slice('shape:'.length) : ''
  const preset = avatarPresets.find(option => option.id === presetId) ?? avatarPresets[0]
  const imageUrl = avatarUrl && /^https?:\/\//i.test(avatarUrl) ? avatarUrl : null

  return (
    <span
      className={`profile-avatar profile-avatar-${size}`}
      style={{ backgroundColor: preset.color }}
      aria-hidden="true"
    >
      {imageUrl
        ? <img src={imageUrl} alt="" />
        : <svg viewBox="0 0 64 64" focusable="false"><path d={preset.shape} /></svg>}
    </span>
  )
}
