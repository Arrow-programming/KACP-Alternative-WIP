import { avatarPresets } from '../lib/avatars';
import { Link } from 'react-router-dom';

export default function ProfileAvatar({
  avatarUrl,
  size = 'small',
  isLink = false,
  profileId,
  link,
}) {
  const presetId = avatarUrl?.startsWith('shape:') ? avatarUrl.slice('shape:'.length) : '';
  const preset = avatarPresets.find(option => option.id === presetId) ?? avatarPresets[0];
  const imageUrl = avatarUrl && /^https?:\/\//i.test(avatarUrl) ? avatarUrl : null;
  const linkTo = typeof link === 'string'
    ? link
    : profileId
      ? `/profile/${profileId}`
      : null;
  const AvatarElement = isLink && linkTo ? Link : 'span';

  return (
    <AvatarElement
      {...(isLink && linkTo
        ? { to: linkTo, 'aria-label': 'View profile' }
        : { 'aria-hidden': 'true' })}
      className={`profile-avatar profile-avatar-${size}`}
      style={{ backgroundColor: preset.color }}
    >
      {imageUrl
        ? <img src={imageUrl} alt="" />
        : <svg viewBox="0 0 64 64" focusable="false"><path d={preset.shape} /></svg>}
    </AvatarElement>
  );
}
