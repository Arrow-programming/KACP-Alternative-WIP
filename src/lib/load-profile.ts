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

function getSubscribers (profileData, id, session, signal) {
	return contentRequest(`/api/v2/profiles/${contentId(id)}/subscription`, { session, signal })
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

function getProfileContent (profileData, id, session, signal) {
	return contentRequest(`/api/v2/profiles/${contentId(id)}/content`, { session, signal })
		.then(content => {
			if (content.hasContent) profileData.bio = content.bio;
			return profileData;
		})
		.catch(() => profileData);
}

function getProjects (profileData, id, session, supabase, signal, onProjects) {
	let query = supabase
		.from('projects')
		.select('id,title,is_published,is_hidden,vote_count,tags,created_at,thumbnail:code->>thumbnail')
		.eq('author_id', id)

	// non-authors see published projects, and unpublished ones that are not hidden
	if (session?.user.id !== id) query = query.or('is_published.eq.true,is_hidden.eq.false');

	query = query.order('created_at', { ascending: false });

	return query
		.then(async ( { data: projectData, error: projectError } ) => {
			if (projectError) return Promise.reject(getErrors([projectError.message]));
			if (!projectData) return Promise.reject(getErrors(["Could not find projects."]))

			profileData.projectData = projectData;
			onProjects?.();
			profileData.projectData = await withCurrentVoteCounts(projectData, { signal }).catch(() => projectData);
			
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

async function getStarredProjects (profileData, id, session, supabase, signal, onProjects) {
	if (session?.user.id !== id) {
		profileData.favoriteProjects = [];
		return profileData;
	}
	const [legacy, fresh] = await Promise.all([
		supabase.from('project_favorites').select('project_id').eq('user_id', id)
			.order('created_at', { ascending: false }),
		contentPages('/api/v2/me/favorites', session, { signal }),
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
	profileData.favoriteProjects = data ?? [];
	onProjects?.();
	profileData.favoriteProjects = await withCurrentVoteCounts(data ?? [], { signal }).catch(() => data ?? []);
	return profileData;
}

function getContributingProjects (profileData, id, session, supabase, signal, onProjects) {
	if (session?.user.id !== id) {
		profileData.contributingProjects = [];
		return Promise.resolve(profileData);
	}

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

				profileData.contributingProjects = contributedProjects ?? [];
				onProjects?.();
				profileData.contributingProjects = await withCurrentVoteCounts(contributedProjects ?? [], { signal }).catch(() => contributedProjects ?? []);
				return profileData;
			})
		})
}

export default async function loadProfile (id, session, supabase, options: {
	onUpdate?: (profile: any) => void,
	signal?: AbortSignal,
	timeoutMs?: number,
} = {}): Promise<any> {

	if (!id || typeof id !== "string") {
		return Promise.reject(getErrors(["This profile link is missing an ID."]));
	}

	const { data, error: profileError } = await supabase.from('profiles')
		.select('id,username,bio,avatar_url,project_moderators(role)')
		.eq('id', id)
		.maybeSingle();
	if (profileError) throw getErrors([profileError.message]);
	if (!data) throw getErrors(["This profile could not be found."]);
	if (options.signal?.aborted) throw options.signal.reason;

	const profileData = {
		...data,
		subscribers: null,
		subscribed: null,
		projectData: [],
		profilePosts: [],
		favoriteProjects: [],
		contributingProjects: [],
		loadedSections: {},
		loadErrors: {},
	};
	const publish = () => {
		if (!options.signal?.aborted) options.onUpdate?.({
			...profileData,
			loadedSections: { ...profileData.loadedSections },
			loadErrors: { ...profileData.loadErrors },
		});
	};
	const ready = section => {
		profileData.loadedSections[section] = true;
		publish();
	};
	publish();
	async function section(name, load) {
		const controller = new AbortController();
		const signal = options.signal
			? AbortSignal.any([options.signal, controller.signal])
			: controller.signal;
		let timer;
		const timeout = new Promise((_, reject) => {
			timer = setTimeout(() => {
				const error = new Error('This section took too long to load. Please try again.');
				controller.abort(error);
				reject(error);
			}, options.timeoutMs ?? 5000);
		});
		try {
			await Promise.race([load(signal), timeout]);
		} catch (error) {
			profileData.loadErrors[name] = error?.errors?.join(' ') || error?.message || 'Could not load this section.';
		} finally {
			clearTimeout(timer);
			ready(name);
		}
	}
	await Promise.all([
		section('subscription', signal => getSubscribers(profileData, id, session, signal)),
		section('content', signal => getProfileContent(profileData, id, session, signal)),
		section('posts', () => getProfilePosts(profileData, id, supabase)),
		section('projects', signal => getProjects(profileData, id, session, supabase, signal, () => {
			if (!signal.aborted) ready('projects');
		})),
		section('starred', signal => getStarredProjects(profileData, id, session, supabase, signal, () => {
			if (!signal.aborted) ready('starred');
		})),
		section('contributing', signal => getContributingProjects(profileData, id, session, supabase, signal, () => {
			if (!signal.aborted) ready('contributing');
		})),
	]);
	return profileData;
}
