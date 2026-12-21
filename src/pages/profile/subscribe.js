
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
		const { data, error: subscribeError } = await supabase.rpc('subscribe_to_profile', {
			subscriber_id: session.user.id,
			profile_id: profile.id
		})
		if (subscribeError) {
			// Not setError(): that would replace the whole profile page with the error
			alert(subscribeError.message)
			return
		}

		setSubscribers(data.subscriber_count)
		setSubscribed(data.is_subscribed)
	} catch (e) {
		console.log(e);
		alert('Failed to subscribe.')
	}
}