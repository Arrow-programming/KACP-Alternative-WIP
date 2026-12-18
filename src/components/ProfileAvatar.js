import { avatarPresets } from '../lib/avatars';
import { Link } from 'react-router-dom';
const legacyMap = {
  orbit: 'leafBlue',
  spark: 'leafYellow',
  leaf: 'leafGreen',
  diamond: 'leafPurple',
  flower: 'leafRed',
  wave: 'leafBlue',
};
export default function ProfileAvatar({
  avatarUrl,
  size = 'small',
  isLink = false,
  profileId,
  link,
}) {
  const presetId = avatarUrl?.startsWith('image:')
  ? avatarUrl.slice('image:'.length)
  : avatarUrl?.startsWith('shape:')
    ? legacyMap[avatarUrl.slice('shape:'.length)]
    : '';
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
    >
      <img src={imageUrl ?? preset.src} alt="" />
    </AvatarElement>
  );
}
