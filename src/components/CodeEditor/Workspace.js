
import CodeMirror from '@uiw/react-codemirror';
import SandboxPreview from '../SandboxPreview';
import { html as htmlLang } from '@codemirror/lang-html';

export default function Workspace ({ data }) {

	const editorTitle = data.editorTitle;
	
	const editorReady = data.editorReady;
	const editedSource = data.editedSource;

	const setEditedSource = data.setEditedSource;
	const setSaveProjectError = data.setSaveProjectError;
	const setSaveProjectStatus = data.setSaveProjectStatus;

	const previewVersion = data.previewVersion;
	const previewRef = data.previewRef;

	const liveCode = data.liveCode;

	function openHtmlInNewTab() {
		const blob = new Blob([editedSource], { type: 'text/html;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const openedWindow = window.open(url, '_blank');

		if (openedWindow) openedWindow.opener = null;
		window.setTimeout(() => URL.revokeObjectURL(url), 60000);
	}

	return (
		<section className="project-workspace" aria-label="Program">
			<section className="workspace-panel project-editor-panel" aria-label="HTML editor">
				<div className="panel-heading">
					<label className="panel-title" htmlFor="project-editor-title">HTML</label>
					<input
					id="project-editor-title"
					className="project-editor-title"
					aria-label="Saved program title"
					value={editorTitle}
					disabled={!editorReady}
					onChange={event => setEditorTitle(event.target.value)}
					/>
				</div>
					<CodeMirror
					value={editedSource}
					height="55vh"
					extensions={[htmlLang()]}
					editable={editorReady}
					onChange={value => {
					setEditedSource(value);
					setSaveProjectError('');
					setSaveProjectStatus('');
					}}
					/>
			</section>

			<section className="workspace-panel preview-panel" aria-label="Preview">
				<div className="panel-heading">
					<div className="panel-title">Preview</div>
					<button
						className="editor-open-fullscreen-action"
						type="button"
						disabled={!editorReady}
						onClick={openHtmlInNewTab}
					>
						Open in full screen
					</button>
				</div>
				<div className="preview-frame">
					<SandboxPreview
					key={previewVersion}
					ref={previewRef}
					{...liveCode}
					captureEnabled
					/>
				</div>
			</section>
		</section>
	)
}