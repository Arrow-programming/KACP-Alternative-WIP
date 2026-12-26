/**
 * Title, author and contributors above the editor.
 * @module components/CodeEditor/Heading
 */

import RoleBadges from '../RoleBadges';
import { Link } from 'react-router-dom';
import ProfileAvatar from '../ProfileAvatar';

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
function UnpublishedBadge ({ project }) {
	if (project.newly_made) return null;
	if (project.is_published) return null;

	return (
		<span className="unpublished-badge" title={project.is_hidden
			? 'Only you and your contributors can see this project.'
			: 'Visible on your profile, but not on the hot list. Publish it in the settings.'}>
			Unpublished
		</span>
	)
}

/**
 * @param {Object} props `project`.
 * @function Title
 * @memberof module:components/CodeEditor/Heading~
 */
function Title ({ project }) {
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
function AuthorBar ({ project, subscription }) {
	const createdAt = formatProgramDate(project?.created_at);
	const updatedAt = formatProgramDate(project?.updated_at);
	const exactCreatedAt = formatExactProgramDate(project?.created_at);
	const exactUpdatedAt = formatExactProgramDate(project?.updated_at);

	return (
		<div className="project-above-bar">
			<div className="project-author-pill">
			<Link className="project-byline" to={`/profile/${project?.author_id}`}>
				<ProfileAvatar avatarUrl={getProfile(project?.profiles)?.avatar_url} size="small" />
				<span className="project-author-name">
				{project?.detailsLoading
					? <span className="loading project-author-placeholder" aria-label="Loading author" />
					: getProfile(project?.profiles)?.username || 'Member'}
				</span>
			<RoleBadges roles={getProfile(project?.profiles)?.project_moderators} />
			</Link>
			{subscription}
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
	)
}

/**
 * Contributor links, excluding the author.
 * @param {Object} props `project`.
 * @function ContributorsBar
 * @memberof module:components/CodeEditor/Heading~
 */
function ContributorsBar({ project }) {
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
export default function Heading({ project, documentation, actions, subscription, contestRules }) {

	return (
		<section className="project-heading">
			<div className="project-heading-content">

				<UnpublishedBadge project={project} />

				<div className="project-title-row">
					<Title project={project} />
					{!documentation && actions}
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
						<AuthorBar project={project} subscription={subscription} />
						<ContributorsBar project={project} />
						{contestRules && <p className="contest-program-rules-text">{contestRules}</p>}
					</>
				)}

			</div>
		</section>
	)
}
