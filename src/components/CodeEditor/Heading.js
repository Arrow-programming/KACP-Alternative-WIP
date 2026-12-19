
import RoleBadges from '../RoleBadges';
import { Link } from 'react-router-dom';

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

export default function ({ project }) {

	return (
		<section className="project-heading">
			<div>
				
				<UnpublishedBadge project={project} />
				
				<Title project={project} />

				<AuthorBar project={project} />
			  
			</div>
		</section>
	)
}