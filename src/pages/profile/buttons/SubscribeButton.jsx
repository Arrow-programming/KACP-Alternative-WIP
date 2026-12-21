
import { useState } from 'react';

export default function SubscribeButton({ isOwnProfile, subscribed, subscribers, handleSubscribe }) {
	const [isHovered, setIsHovered] = useState(false);
	const disabled = subscribed;
	const label = subscribed ? "Subscribed!" : "Subscribe"

	if (isOwnProfile) return null;

	return (
		<button
			className="button-primary profile-subscribe"
			onMouseEnter={() => setIsHovered(true)}
			onMouseLeave={() => setIsHovered(false)}
			disabled={disabled}
			onClick={handleSubscribe}
			>
			{label}
		</button>
	);
}