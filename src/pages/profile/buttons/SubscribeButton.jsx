/**
 * Subscribe button.
 * @module pages/profile/buttons/SubscribeButton
 */

/**
 * @param {Object} props
 * @function SubscribeButton
 * @memberof module:pages/profile/buttons/SubscribeButton~
 */
export default function SubscribeButton({ isOwnProfile, subscribed, subscribers, handleSubscribe }) {
	const disabled = subscribed || subscribers === null;
	const label = subscribers === null ? 'Subscribe unavailable' : subscribed ? 'Subscribed!' : 'Subscribe';

	if (isOwnProfile) return null;

	return (
		<button
			className="button-primary profile-subscribe"
			disabled={disabled}
			onClick={handleSubscribe}
			>
			{label}
		</button>
	);
}
