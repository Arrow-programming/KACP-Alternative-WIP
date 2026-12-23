
import settingsConfig from "./settings-config.json";

// checks

(() => {
	for (const i in settingsConfig.Settings) {

		if (!i.id || typeof i.id !== "string") throw ("invalid id " + i.id);
		if (!i.name || typeof i.name !== "string") throw ("invalid name" + i.name);
		if (!i.tab || !(i.tab in settingsConfig.tabs)) throw ("invalid tab: " + i.tab);
		if (typeof i.description !== "string") throw ("invalid description" + i.description);
		if (!i.type || !(i.type in settingsConfig.checks.allowedTypes)) throw ("invalid type " + i.type);
		if (!i.allowedValues) throw ("invalid allowed values " + i.allowedValues);
	}
})();

export default settingsConfig;

