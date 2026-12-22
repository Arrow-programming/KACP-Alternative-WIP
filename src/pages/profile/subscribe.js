
import { contentId, contentRequest } from '../../lib/content-api';

export default async function handleSubscribe (session, profile, supabase, setSubscribers, setSubscribed) {
	if (!session) {
		alert('You must be logged in to subscribe.')
		return
	}

	if (session?.user.id === profile?.id) {
		alert('You cannot subscribe to your own profile.')
		return
	}

	try {
		const result = await contentRequest(`/api/v2/profiles/${contentId(profile.id)}/subscription`, {
			method: 'PUT', session,
		});
		setSubscribers(result.subscriberCount)
		setSubscribed(result.viewerSubscribed)
	} catch (e) {
		console.error('Subscription failed:', e);
		alert(`Failed to subscribe: ${e instanceof Error ? e.message : 'Please try again.'}`)
	}
}
