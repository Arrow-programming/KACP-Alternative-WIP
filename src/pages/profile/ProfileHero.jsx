
import { Link } from 'react-router-dom'

import ProfileAvatar from '../../components/ProfileAvatar'
import EditButton from "./buttons/EditButton";
import RoleBadges from '../../components/RoleBadges'
import SubscribeButton from './buttons/SubscribeButton'

function SubscriberIcon({ subscribers }) {
	return (
		<div className='profile-subscribers'>
			<span className='material-symbols-outlined'>group</span>
			<span className='subscribers-count'>{subscribers}</span>
		</div>
	)
}

export default function ProfileHero ({ data }) {

	const {
		session,
		profile,
		isOwnProfile,
		subscribers,
		subscribed,
		subscribeToProfile,
	} = data;

	console.log(session);
	console.log(profile);

	return (
		<section className="profile-hero">
			<ProfileAvatar avatarUrl={profile.avatar_url} size="large" />
			
			<div className="profile-details">
				<h1>
					{profile.username || 'New creator'}
					<RoleBadges roles={profile.project_moderators} />
				</h1>
				
				{profile.bio && <p className="profile-bio">{profile.bio}</p>}

				<div className="profile-subscribing">
					<SubscriberIcon isOwnProfile={isOwnProfile} subscribers={subscribers} />
					<SubscribeButton isOwnProfile={isOwnProfile} subscribed={subscribed} subscribers={subscribers} handleSubscribe={subscribeToProfile} />
					{isOwnProfile && <Link className="button-secondary" to={`/subscriptions/${profile.id}`}>Your subscriptions</Link>}
				</div>
			</div>
			
			<EditButton session={session} profile={profile} />
		</section>
	)
}