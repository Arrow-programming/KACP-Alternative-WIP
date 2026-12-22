
interface res {
	success: boolean,
	errors: Array<string>,
	data: any,
}

function getErrors (errors: Array<string>): res {
	return {
		success: false,
		errors,
		data: null,
	}
}

function getSubscribers (profileData, id, session, supabase) {
	return supabase
		.rpc('get_profile_subscription', { profile_id: id })
		.then(( { data: subscription, error } ) => {
			if (error) return Promise.reject(getErrors([error.message]));
			if (subscription == null) return Promise.reject(getErrors(["Could not find subscriptions."]))

			profileData.subscribers = subscription.subscriber_count;
			profileData.subscribed = Boolean(subscription.is_subscribed);

			return profileData;
		})
}

function getProjects (profileData, id, session, supabase) {
	let query = supabase
		.from('projects')
		.select('id,title,is_published,vote_count,tags,created_at,thumbnail:code->>thumbnail')
		.eq('author_id', id)

	// only show published projects to non-authors
	if (session?.user.id !== id) query = query.eq('is_published', true);

	query = query.order('created_at', { ascending: false });

	return query
		.then(( { data: projectData, error: projectError } ) => {
			if (projectError) return Promise.reject(getErrors([projectError.message]));
			if (!projectData) return Promise.reject(getErrors(["Could not find projects."]))

			profileData.projectData = projectData
			
			return profileData;
		})
}

function getProfilePosts (profileData, id, supabase) {
	return supabase
		.from('profile_posts')
		.select('id,author_id,body,created_at')
		.eq('author_id', id)
		.order('created_at', { ascending: false })
		.order('id', { ascending: false })
		.range(0, 9)
		.then(({ data: profilePosts, error: profilePostsError }) => {
			if (profilePostsError) return Promise.reject(getErrors([profilePostsError.message]));
			profileData.profilePosts = profilePosts ?? [];
			profileData.profilePostsHasMore = profilePosts?.length === 10;
			return profileData;
		})
}

function getStarredProjects (profileData, id, session, supabase) {
	function returnEmptyStarred () {
		profileData.favoriteProjects = [];
		return profileData;
	}

	if (session?.user.id !== id) {
		return returnEmptyStarred();
	}

	return supabase
		.from("project_favorites")
		.select("project_id")
		.eq("user_id", id)
		.order("created_at", { ascending: false })
		.then(( { data: favoriteRows, error: favoriteError } ) => {
			if (favoriteError) return Promise.reject(getErrors([favoriteError.message]));
			if (favoriteRows == null) return Promise.reject(getErrors(["Could not load favorite projects."]));

			const favoriteIds = (favoriteRows ?? []).map(row => row.project_id);
			if (favoriteIds.length === 0) return returnEmptyStarred();

			return supabase
				.from('projects')
				.select('id,title,is_published,vote_count,tags,created_at,thumbnail:code->>thumbnail')
				.in('id', favoriteIds)
				.eq('is_published', true)
				.then(( { data: favoriteProjects, error: favoriteProjectsError } ) => {
					if (favoriteProjectsError) return Promise.reject(getErrors([favoriteProjectsError.message]));

					profileData.favoriteProjects = favoriteProjects ?? [];

					return profileData;
				})
			
		})
}

function getContributingProjects (profileData, id, session, supabase) {

	return supabase
		.from('project_contributors')
	 	.select('project_id')
	 	.eq('user_id', id)
	 	.order('created_at', { ascending: false })
	 	.then(( { data: contributorRows, error: contributorRowsError } ) => {
		  	if (contributorRowsError) return Promise.reject(getErrors([contributorRowsError.message]));

		  	const contributedIds = [...new Set((contributorRows ?? []).map(row => row.project_id))];

		  	if (contributedIds.length === 0) {
		  		profileData.contributingProjects = [];
		  		return profileData;
			}

			let contributedQuery = supabase
				.from('projects')
				.select('id,title,is_published,vote_count,created_at,thumbnail:code->>thumbnail')
				.in('id', contributedIds)
				.order('created_at', { ascending: false });

			if (session?.user.id !== id) {
				contributedQuery = contributedQuery.eq('is_published', true);
			}

			return contributedQuery.then(({ data: contributedProjects, error: contributedProjectsError }) => {
				if (contributedProjectsError) return Promise.reject(getErrors([contributedProjectsError.message]));

				profileData.contributingProjects = contributedProjects;
				return profileData;
			})
		})
}

export default function loadProfile (id, session, supabase): Promise<any> {

	if (!id || typeof id !== "string") {
		return Promise.reject(getErrors(["This profile link is missing an ID."]));
	}

	return supabase.from('profiles')
		.select('id,username,bio,avatar_url,project_moderators(role)')
		.eq('id', id)
		.maybeSingle()

		// get profile
		.then(( { data, error: profileError } ) => {
			if (profileError) return Promise.reject(getErrors([profileError.message]));

			if (!data) return Promise.reject(getErrors(["This profile could not be found."]))

			return data;
		})
		.then(profileData => getSubscribers(profileData, id, session, supabase))
		.then(profileData => getProfilePosts(profileData, id, supabase))
		.then(profileData => getProjects(profileData, id, session, supabase))
		.then(profileData => getStarredProjects(profileData, id, session, supabase))
		.then(profileData => getContributingProjects(profileData, id, session, supabase))
}
