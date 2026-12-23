/**
 * Edit profile button.
 * @module pages/profile/buttons/EditButton
 */

import { Link } from 'react-router-dom'

import EditProfileIcon from '../../../components/EditProfileIcon';

/**
 * Shown on your own profile.
 * @param {Object} props `session` and `profile`.
 * @function EditButton
 * @memberof module:pages/profile/buttons/EditButton~
 */
export default function EditButton ({ session, profile }) {
	if (session?.user.id !== profile.id) return null;

	return (
		<Link className="button-secondary profile-edit-link" to="/profile/edit" aria-label="Edit profile" title="Edit profile">
			<EditProfileIcon />
		</Link>
	)
}
