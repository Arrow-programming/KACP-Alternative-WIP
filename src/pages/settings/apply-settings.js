
const appliers = {
	darkmode(value) {
		const current = localStorage.getItem("theme") === "dark";

		if ((value === "On") === current) return;

		if (value === "On") {
			document.documentElement.classList.toggle('dark', true);
			localStorage.setItem('theme', 'dark');
		} else if (value === "Off") {
			document.documentElement.classList.toggle('dark', false);
			localStorage.setItem('theme', 'light');
		}
	},

	defaultlanguage(value) {},
	receivenotifications(value) {},
}

export default function apply (settings) {
	for (const i in settings) {
		appliers[i](settings[i])
	}
}