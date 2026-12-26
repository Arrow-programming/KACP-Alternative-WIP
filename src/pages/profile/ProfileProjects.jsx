/**
 * Project grid on a profile.
 * @module pages/profile/ProfileProjects
 */

import { Link } from 'react-router-dom'


/**
 * @param {Object} props `data`: projects, session and profile.
 * @function ProfileProjects
 * @memberof module:pages/profile/ProfileProjects~
 */
export default function ProfileProjects({ data }) {

	const {
		visibleProjects,
		emptyProjectMessage,
		session,
		profile,
		subscribeToProfile,
	} = data;

	return (
		
			<>
			{visibleProjects.length === 0
			? <p className="state-message" role="tabpanel">{emptyProjectMessage}</p>
			: <div className="project-grid">
			{visibleProjects.map(project => (
			<article className="project-card" key={project.id}>
			{project.tags && project.tags.toLowerCase() !== 'other' && (
			<span className="project-card-tag" title={project.tags}>
			{project.tags.toUpperCase()}
			</span>
			)}
			<Link className="project-card-preview" to={`/project/${project.id}`} aria-label={project.title}>
			{project.thumbnail && <img src={project.thumbnail} alt="" loading="lazy" />}
			</Link>
			<div className="project-card-details">
			{session?.user.id === profile.id && !project.is_published && (
			<span className="unpublished-badge" title={project.is_hidden
			? 'Only you and your contributors can see this project.'
			: 'Visible on your profile, but not on the hot list. Change this in the project settings.'}>{project.is_hidden ? 'Hidden' : 'Unpublished'}</span>
			)}
			{session?.user.id === profile.id && project.is_published && (
			<span className="published-badge" title="This project is visible to the public.">Published</span>
			)}
			<div className="project-card-title-row">
			<h2><Link to={`/project/${project.id}`}>{project.title}</Link></h2>
			<span className="project-card-votes" title={`${project.vote_count ?? 0} ${(project.vote_count ?? 0) === 1 ? 'vote' : 'votes'}`}>
			{project.vote_count ?? 0} {(project.vote_count ?? 0) === 1 ? 'Vote' : 'Votes'}
			</span>
			</div>
			<div className="project-card-meta" aria-label="Program stats">
			{project.created_at && (
			<time dateTime={project.created_at}>
			{new Date(project.created_at).toLocaleDateString(undefined, {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			})}
			</time>
			)}
			</div>
			</div>
			</article>
			))}
			</div>}
			</>
	)
}