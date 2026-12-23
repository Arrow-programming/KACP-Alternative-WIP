import { contentId, contentPages, contentRequest, withCurrentVoteCounts } from './content-api';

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
	return contentRequest(`/api/v2/profiles/${contentId(id)}/subscription`, { session })
		.then(subscription => {
			profileData.subscribers = subscription.subscriberCount;
			profileData.subscribed = Boolean(subscription.viewerSubscribed);

			return profileData;
		})
		.catch(() => {
			profileData.subscribers = null;
			profileData.subscribed = null;
			return profileData;
		});
}

function getProfileContent (profileData, id, session) {
	return contentRequest(`/api/v2/profiles/${contentId(id)}/content`, { session })
		.then(content => {
			if (content.hasContent) profileData.bio = content.bio;
			return profileData;
		})
		.catch(() => profileData);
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
		.then(async ( { data: projectData, error: projectError } ) => {
			if (projectError) return Promise.reject(getErrors([projectError.message]));
			if (!projectData) return Promise.reject(getErrors(["Could not find projects."]))

			profileData.projectData = await withCurrentVoteCounts(projectData)
			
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

async function getStarredProjects (profileData, id, session, supabase) {
	if (session?.user.id !== id) {
		profileData.favoriteProjects = [];
		return profileData;
	}
	const [legacy, fresh] = await Promise.all([
		supabase.from('project_favorites').select('project_id').eq('user_id', id)
			.order('created_at', { ascending: false }),
		contentPages('/api/v2/me/favorites', session),
	]);
	if (legacy.error) throw getErrors([legacy.error.message]);
	const ids = [...new Set([...(legacy.data ?? []).map(row => row.project_id),
		...fresh.map(row => row.projectId)])];
	if (ids.length === 0) {
		profileData.favoriteProjects = [];
		return profileData;
	}
	const { data, error } = await supabase.from('projects')
		.select('id,title,is_published,vote_count,tags,created_at,thumbnail:code->>thumbnail')
		.in('id', ids).eq('is_published', true);
	if (error) throw getErrors([error.message]);
	profileData.favoriteProjects = await withCurrentVoteCounts(data ?? []);
	return profileData;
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

			return contributedQuery.then(async ({ data: contributedProjects, error: contributedProjectsError }) => {
				if (contributedProjectsError) return Promise.reject(getErrors([contributedProjectsError.message]));

				profileData.contributingProjects = await withCurrentVoteCounts(contributedProjects ?? []);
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
		.then(profileData => getProfileContent(profileData, id, session))
		.then(profileData => getProfilePosts(profileData, id, supabase))
		.then(profileData => getProjects(profileData, id, session, supabase))
		.then(profileData => getStarredProjects(profileData, id, session, supabase))
		.then(profileData => getContributingProjects(profileData, id, session, supabase))
}
