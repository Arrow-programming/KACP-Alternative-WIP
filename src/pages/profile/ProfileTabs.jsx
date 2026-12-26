/**
 * Profile tab buttons.
 * @module pages/profile/ProfileTabs
 */

/**
 * @param {Object} props `buttons`, `projectTab` and `setProjectTab`.
 * @function ProfileTabs
 * @memberof module:pages/profile/ProfileTabs~
 */
export default function ProfileTabs ({ buttons, projectTab, setProjectTab}) {

	const buttonElements = [];

	for (const i of buttons) {
		buttonElements.push(
			<button
				key={i.id}
				type="button"
				className={`profile-project-tab${projectTab === i.id ? ' is-active' : ''}`}
				role="tab"
				aria-selected={projectTab === i.id}
				onClick={() => setProjectTab(i.id)}
			>
				{i.name}
			</button>
		)
	}
	
	return (
		<div className="profile-project-tabs" role="tablist" aria-label="Program visibility">
			{buttonElements}
		</div>
	)
}