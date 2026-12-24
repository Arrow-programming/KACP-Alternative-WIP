
export default {
	username (data) {

		try {
			return data.supabase
				.from('profiles')
				.select('username,bio,avatar_url')
				.eq('id', data.session.user.id)
				.maybeSingle()
				.then(({ data, error: queryError }) => {
					if (queryError) return Promise.reject("queryError " + queryError);
					return data.username ?? 'default';
				})
				.catch(e => null);
		} catch (e) {
			console.log(e);
			return null;
		}
		
	}
}