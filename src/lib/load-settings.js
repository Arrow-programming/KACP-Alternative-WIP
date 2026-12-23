
import useLocalStorage from './use-local-storage';

export default function loadSettings (userId) {
	
	const settings = localStorage.getItem("settings-" + userId);

	return Promise.resolve(settings);
}