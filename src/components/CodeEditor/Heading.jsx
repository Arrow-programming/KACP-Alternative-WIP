/**
 * Title, author and contributors above the editor.
 * @module components/CodeEditor/Heading
 */

import RoleBadges from '../RoleBadges';
import { Link, useNavigate } from 'react-router-dom';
import ProfileAvatar from '../ProfileAvatar';
import ProjectHeaderActions from './ProjectHeaderActions';
import { useEffect, useState } from 'react';
import { contentId, contentRequest } from '../../lib/content-api';
import { useAuth } from '../../lib/AuthContext';
import handleSubscribe from '../../pages/profile/subscribe';
import { supabase } from '../../lib/supabase';

/**
 * @param {Object|Object[]} profiles A joined profile, possibly wrapped in an array.
 * @returns {Object}
 * @function getProfile
 * @memberof module:components/CodeEditor/Heading~
 */
function getProfile(profiles) {
	return Array.isArray(profiles) ? profiles[0] : profiles;
}

/**
 * @param {Object} props `project`.
 * @function UnpublishedBadge
 * @memberof module:components/CodeEditor/Heading~
 */
function UnpublishedBadge({ project }) {
	if (project.newly_made) return null;
	if (project.is_published) return null;

	return (
		<span className="unpublished-badge" title="This project is not visible to the public. Go to the settings to publish it!">
			Unpublished
		</span>
	)
}

/**
 * @param {Object} props `project`.
 * @function Title
 * @memberof module:components/CodeEditor/Heading~
 */
function Title({ project }) {
	return (<h1> {project?.title ?? "New Project"} </h1>);
}

/**
 * @param {string} value
 * @returns {string} Short local date, or '' if invalid.
 * @function formatProgramDate
 * @memberof module:components/CodeEditor/Heading~
 */
function formatProgramDate(value) {
	if (!value) return '';
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return '';
	return date.toLocaleDateString(undefined, {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
	});
}

/**
 * @param {string} value
 * @returns {string} Full local date and time, or ''.
 * @function formatExactProgramDate
 * @memberof module:components/CodeEditor/Heading~
 */
function formatExactProgramDate(value) {
	if (!value) return '';
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return '';
	return date.toLocaleString(undefined, {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit',
		second: '2-digit',
		timeZoneName: 'short',
	});
}

/**
 * Author link and timestamps.
 * @param {Object} props `project`.
 * @function AuthorBar
 * @memberof module:components/CodeEditor/Heading~
 */
function AuthorBar({ project }) {
	const { session } = useAuth();
	const navigate = useNavigate();

	const createdAt = formatProgramDate(project?.created_at);
	const updatedAt = formatProgramDate(project?.updated_at);
	const exactCreatedAt = formatExactProgramDate(project?.created_at);
	const exactUpdatedAt = formatExactProgramDate(project?.updated_at);

	const [subscribed, setSubscribed] = useState(false);
	const [subscriberCountData, setSubscriberCountData] = useState({ hasLoaded: false, count: 0 });
	const [subscriptionSaving, setSubscriptionSaving] = useState(false);

	// Load subscriptions
	useEffect(() => {
		if (!project?.author_id) return;
		let active = true;
		const timeout = window.setTimeout(() => {
			active = false;
			setAuthorSubscription({ hasLoaded: true, count: null });
		}, 10000);

		contentRequest(`/api/v2/profiles/${contentId(project?.author_id)}/subscription`, { session })
			.then(data => {
				if (active) {
					window.clearTimeout(timeout);
					setSubscribed(data.viewerSubscribed);
					setSubscriberCountData({ hasLoaded: true, count: data.subscriberCount ?? null });
				}
			}).catch(() => {
				window.clearTimeout(timeout);
				if (active) setSubscriberCountData({ hasLoaded: true, count: null });
			});

		return () => { active = false; window.clearTimeout(timeout); };
	}, [project?.author_id, session]);

	async function subscribeToAuthor() {
		if (!session) { navigate("/login"); return; }
		if (subscriptionSaving || subscribed || session?.user.id === project?.author_id) return;
		setSubscriptionSaving(true);
		try {
			await handleSubscribe(session, { id: project?.author_id }, supabase,
				count => setSubscriberCountData({ hasLoaded: true, count }),
				value => setSubscribed(value));
		} finally {
			setSubscriptionSaving(false);
		}
	}

	return (
		<div className="project-above-bar">
			<div className="project-author-pill">
				<Link className="project-byline" to={`/profile/${project?.author_id}`}>
					<ProfileAvatar avatarUrl={getProfile(project?.profiles)?.avatar_url} size="small" />
					<span className="project-author-name">
						{getProfile(project?.profiles)?.username}
					</span>
					<RoleBadges roles={getProfile(project?.profiles)?.project_moderators} />
				</Link>
				{!subscriberCountData.hasLoaded ? (
					<span role="status" aria-label="Loading subscribers" aria-busy="true">
						<span className="loading project-subscribers-placeholder" aria-hidden="true" />
					</span>) : (<span className="project-author-subscribers">
						{subscriberCountData.count === null ? 'Subscribers unavailable'
							: `${subscriberCountData.count.toLocaleString()} ${subscriberCountData.count === 1 ? 'subscriber' : 'subscribers'}`}
					</span>)}
				{session?.user.id !== project?.author_id && (!subscriberCountData.hasLoaded
					? <span className="loading project-subscribe-placeholder" aria-hidden="true" />
					: <button type="button" className="button-primary project-author-subscribe"
						onClick={subscribeToAuthor} disabled={subscriptionSaving || subscribed}>
						<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
							<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
						</svg>
						{subscriptionSaving ? 'Subscribing…' : subscribed ? 'Subscribed' : 'Subscribe'}
					</button>)}
			</div>
			{(createdAt || updatedAt) && (
				<span className="project-timestamps">
					{createdAt && (
						<time dateTime={project.created_at} title={`Created: ${exactCreatedAt}`}>
							Created {createdAt}
						</time>
					)}
					{createdAt && updatedAt && <span className="project-timestamp-separator" aria-hidden="true">·</span>}
					{updatedAt && (
						<time dateTime={project.updated_at} title={`Updated: ${exactUpdatedAt}`}>
							Updated {updatedAt}
						</time>
					)}
				</span>
			)}
		</div>
	);
}

/**
 * Contributor links, excluding the author.
 * @param {Object} props `project`.
 * @function ContributorsBar
 * @memberof module:components/CodeEditor/Heading~
 */
function ContributorsBar({ project, setProject }) {
	const [hasLoaded, setHasLoaded] = useState(false);

	// Load contributors
	useEffect(() => {
		if (!project || hasLoaded) return;

		let active = true;
		const timeout = window.setTimeout(() => {
			active = false;
			setHasLoaded(true);
		}, 10000);

		const ids = [...new Set([project.author_id, ...(project.project_contributors ?? []).map(item => item.user_id)])];
		supabase.from('profiles').select('id,username,avatar_url,project_moderators(role)').in('id', ids)
			.then(({ data }) => {
				if (!active) return;
				window.clearTimeout(timeout);
				const profiles = new Map((data ?? []).map(profile => [profile.id, profile]));
				setProject(current => ({
					...current, profiles: profiles.get(current.author_id) ?? null,
					project_contributors: (current.project_contributors ?? []).map(item => ({ ...item, profiles: profiles.get(item.user_id) ?? null })),
				}));
				setHasLoaded(true);
			}).catch(() => {
				window.clearTimeout(timeout);
				if (active) setHasLoaded(true);
			});
		return () => { active = false; window.clearTimeout(timeout); };
	}, [project]);

	if (project?.detailsLoading && project.project_contributors?.length) {
		return <div className="project-contributors-inline" aria-busy="true" aria-label="Loading contributors">
			<span className="loading project-author-placeholder" aria-hidden="true" />
		</div>;
	}
	const collaborators = (project?.project_contributors ?? [])
		.map(contributor => getProfile(contributor.profiles))
		.filter(profile => profile && profile.id !== project.author_id);
	const contributors = [
		...collaborators.map(profile => ({ ...profile, isOwner: false })),
	].filter(Boolean);

	if (contributors.length === 0) return null;

	return (
		<section className="project-contributors-inline" aria-label="Contributors">
			<span className="project-contributors-label">Contributors: </span>
			<div className="project-contributors-list-inline">
				{contributors.map(contributor => (
					<Link
						className="project-contributor-inline"
						to={`/profile/${contributor.id}`}
						key={contributor.id}
						title={contributor.isOwner ? `@${contributor.username || 'member'} - Owner` : `@${contributor.username || 'member'}`}
					>
						<ProfileAvatar avatarUrl={contributor.avatar_url} size="small" />
						<span>@{contributor.username || 'member'}</span>
					</Link>
				))}
			</div>
		</section>
	);
}

/**
 * Shows the documentation entry instead of author details when one is given.
 * @param {Object} props `project` and `documentation`.
 * @function Heading
 * @memberof module:components/CodeEditor/Heading~
 */
export default function Heading({ project, setProject, documentation, contestRules, setProjectActionError }) {
	return (
		<section className="project-heading">
			<div className="project-heading-content">
				<UnpublishedBadge project={project} />
				<div className="project-title-row">
					<Title project={project} />
					{(!documentation && project.is_published) && <ProjectHeaderActions project={project} setProjectActionError={setProjectActionError} />}
				</div>
				{documentation ? (
					<div className="docs-editor-information">
						<p className="docs-eyebrow">ProcessingJS · {documentation.categoryTitle}</p>
						<p><code>{documentation.signature}</code></p>
						<p>{documentation.description}</p>
						{documentation.note && <p className="docs-callout">{documentation.note}</p>}
						<p className="docs-note">Edit the code below to experiment. The preview runs automatically.
							{' '}Save creates your own program; it does not change this reference example.</p>
					</div>
				) : (
					<>
						<AuthorBar project={project} />
						<ContributorsBar project={project} setProject={setProject} />
						{contestRules && <p className="contest-program-rules-text">{contestRules}</p>}
					</>
				)}
			</div>
		</section>
	)
}
