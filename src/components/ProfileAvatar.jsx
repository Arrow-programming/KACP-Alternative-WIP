/**
 * Avatar image.
 * @module components/ProfileAvatar
 */
import { getAvatarPreset } from '../lib/avatars';
import { Link } from 'react-router-dom';

/**
 * @param {Object} props `avatarUrl`, `size`, `isLink`, `profileId` and `link`.
 * @function ProfileAvatar
 * @memberof module:components/ProfileAvatar~
 */
export default function ProfileAvatar({
  avatarUrl,
  size = 'small',
  isLink = false,
  profileId,
  link,
}) {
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