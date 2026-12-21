
export default function SubscribeButton({ isOwnProfile, subscribed, subscribers, handleSubscribe }) {
	const disabled = subscribed;
	const label = subscribed ? "Subscribed!" : "Subscribe"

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