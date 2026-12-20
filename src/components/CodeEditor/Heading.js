
import RoleBadges from '../RoleBadges';
import { Link } from 'react-router-dom';
import ProfileAvatar from '../ProfileAvatar';

function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

function UnpublishedBadge ({ project }) {
	if (project.newly_made) return null;
	if (project.is_published) return null;

	return (
		<span className="unpublished-badge" title="This project is not visible to the public. Go to the settings to publish it!">
			Unpublished
		</span>
	)
}

function Title ({ project }) {
	return (<h1> {project?.title ?? "New Project"} </h1>);
}

function AuthorBar ({ project }) {

	return (
		<div className="project-above-bar">
			<Link className="project-byline" to={`/profile/${project?.author_id}`}>
				{getProfile(project?.profiles)?.username || 'Member'}
			<RoleBadges roles={getProfile(project?.profiles)?.project_moderators} />
			</Link>
		</div>
	)
}

function ContributorsBar({ project }) {
	const owner = getProfile(project?.profiles);
	const collaborators = (project?.project_contributors ?? [])
		.map(contributor => getProfile(contributor.profiles))
		.filter(profile => profile && profile.id !== project.author_id);
	const contributors = [
		...collaborators.map(profile => ({ ...profile, isOwner: false })),
	].filter(Boolean);

	if (!project?.is_published || contributors.length <= 1) return null;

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

export default function ({ project }) {

	return (
		<section className="project-heading">
			<div>
				
				<UnpublishedBadge project={project} />
				
				<Title project={project} />

				<AuthorBar project={project} />
				<ContributorsBar project={project} />
			  
			</div>
		</section>
	)
}