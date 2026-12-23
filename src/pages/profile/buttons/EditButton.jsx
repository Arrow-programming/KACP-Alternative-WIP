
import { Link } from 'react-router-dom'

import pencil from '../../../assets/pencil.png';

export default function EditButton ({ session, profile }) {
	if (session?.user.id !== profile.id) return null;

	return (
		<Link className="button-secondary profile-edit-link" to="/profile/edit">
			<img src={pencil} alt="Edit profile" style={{ width: '20px' }} />
		</Link>
	)
}
