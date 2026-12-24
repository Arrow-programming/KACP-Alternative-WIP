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
	const {
		currentUserId: userId, project, setProject, projectTab, setProjectTab, onApply,
		openCollab,
		openHelpRequests, restartProgram, editorReady, save, savingProject,
		documentation, saveProjectError, saveProjectStatus
	} = data;

	return (
		<div className={`project-action-bar${['playSound', 'playMusic'].includes(documentation?.id) ? ' project-action-bar-credits' : ''}`}>
			{['playSound', 'playMusic'].includes(documentation?.id) && (
				<AudioCredits key={documentation.id} kind={documentation.id === 'playMusic' ? 'music' : 'sound'} />
			)}

			<HelpRequestButton userId={userId} project={project} openHelpRequests={openHelpRequests}/>
			<SettingsButton
				userId={userId}
				project={project}
				setProject={setProject}
				projectTab={projectTab}
				setProjectTab={setProjectTab}
				onApply={onApply}
			/>
			<CollabButton userId={userId} project={project} openCollab={openCollab}/>

			<div className="project-action-right">
				<div className="project-action-buttons">
				<RestartButton restartProgram={restartProgram}/>
				<SpinoffButton project={project} editorReady={editorReady} saveProgram={save}/>
				<SaveButton userId={userId} project={project} savingProject={savingProject} editorReady={editorReady} saveProgram={save}/>
				</div>
				{(saveProjectError || saveProjectStatus) && (
					<span className={`project-save-feedback${saveProjectError ? ' is-error' : ''}`}
						role={saveProjectError ? 'alert' : 'status'}>
						{saveProjectError || saveProjectStatus}
					</span>
				)}

			</div>
		</div>
	)
}