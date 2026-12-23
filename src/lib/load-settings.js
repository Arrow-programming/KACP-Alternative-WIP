
import useLocalStorage for './use-local-storage';

export default function loadSettings (userId) {
	const [settings, setSettings] = useLocalStorage("settings-" + userId, {})

	return Promise.resolve(settings);
}