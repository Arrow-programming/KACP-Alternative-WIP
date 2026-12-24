/**
 * Buttons under the editor.
 * @module components/CodeEditor/ActionBar
 */

import SettingsButton from './Buttons/SettingsButton';
import HelpRequestButton from './Buttons/HelpRequestButton';
import RestartButton from './Buttons/RestartButton';
import SpinoffButton from './Buttons/SpinoffButton';
import SaveButton from './Buttons/SaveButton';
import CollabButton from './Buttons/CollabButton';
import AudioCredits from '../AudioCredits';

/**
 * @param {Object} props `data` holds the user, project and button callbacks.
 * @function ActionBar
 * @memberof module:components/CodeEditor/ActionBar~
 */
export default function ActionBar ({ data }) {

	const userId = data.currentUserId;
	const project = data.project;

	const openHelpRequests = data.openHelpRequests;
	const restartProgram = data.restartProgram;
	const editorReady = data.editorReady;
	const save = data.save;
	const savingProject = data.savingProject;

	return (
		<div className={`project-action-bar${['playSound', 'playMusic'].includes(data.documentation?.id) ? ' project-action-bar-credits' : ''}`}>
			{['playSound', 'playMusic'].includes(data.documentation?.id) && (
				<AudioCredits key={data.documentation.id} kind={data.documentation.id === 'playMusic' ? 'music' : 'sound'} />
			)}

			<HelpRequestButton userId={userId} project={project} openHelpRequests={openHelpRequests}/>
			<SettingsButton
				userId={userId}
				project={project}
				setProject={data.setProject}
				projectTab={data.projectTab}
				setProjectTab={data.setProjectTab}
			/>
			<CollabButton userId={userId} project={project} openCollab={data.openCollab}/>

			<div className="project-action-right">
				<div className="project-action-buttons">
				<RestartButton restartProgram={restartProgram}/>
				<SpinoffButton project={project} editorReady={editorReady} saveProgram={save}/>
				<SaveButton userId={userId} project={project} savingProject={savingProject} editorReady={editorReady} saveProgram={save}/>
				</div>
				{(data.saveProjectError || data.saveProjectStatus) && (
					<span className={`project-save-feedback${data.saveProjectError ? ' is-error' : ''}`}
						role={data.saveProjectError ? 'alert' : 'status'}>
						{data.saveProjectError || data.saveProjectStatus}
					</span>
				)}

			</div>
		</div>
	)
}