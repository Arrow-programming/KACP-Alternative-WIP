/**
 * Subscribing to a profile.
 * @module pages/profile/subscribe
 */

import { contentId, contentRequest } from '../../lib/content-api';

/**
 * Subscribes and updates the count. Failures are shown with `alert`.
 * @param {Object} session
 * @param {Object} profile
 * @param {Object} supabase
 * @param {Function} setSubscribers
 * @param {Function} setSubscribed
 * @function handleSubscribe
 * @memberof module:pages/profile/subscribe~
 */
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
