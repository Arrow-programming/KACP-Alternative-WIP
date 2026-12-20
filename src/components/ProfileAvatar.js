import { getAvatarPreset } from '../lib/avatars';
import { Link } from 'react-router-dom';

export default function ProfileAvatar({
  avatarUrl,
  size = 'small',
  isLink = false,
  profileId,
  link,
}) {
  //console.log('ProfileAvatar render', avatarUrl);
  const preset = getAvatarPreset(avatarUrl);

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
      <img src={preset.src} alt="" />
    </AvatarElement>
  );
}