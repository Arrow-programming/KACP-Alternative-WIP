
// Each applier function must be
/*

 * Named after the id of the setting it represents,
 * Take the new value (or unchanged) of the setting to be applied
 * Returns a Promise
 * Resolve with the value that was applied if was successful
 * Rejects with a string error message (to be displayed to the user) if not successful

*/

const appliers = {
	darkmode(value) {

		function apply (dark) {
			document.documentElement.classList.toggle('dark', dark);
			localStorage.setItem('theme', dark ? 'dark' : 'light');
		}

		try {
			const current = localStorage.getItem("theme") === "dark";

			if ((value === "On") === current) return Promise.resolve(value);

			if (value === "On") apply(true);
			else if (value === "Off") apply(false);

			return Promise.resolve(value);
		} catch (e) {
			return Promise.reject(e.toString());
		}
	},

	defaultlanguage(value) {
		return Promise.reject("not implemented");
	},
	// The code editor reads these saved values when it opens (see src/lib/editorSettings.js)
	tabwidth(value) {
		return Promise.resolve(value);
	},
	linewrap(value) {
		return Promise.resolve(value);
	},
	receivenotifications(value) {
		return Promise.reject("not implemented");
	},
}

export default appliers