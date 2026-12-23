
import { parse } from "jsonc-parser";
import text from "./settings-config.jsonc?raw";

const settingsConfig = parse(text);

// checks
(() => {
	for (const i of settingsConfig.settings) {

		if (!i.id || typeof i.id !== "string") throw ("invalid id " + i.id);
		if (!i.name || typeof i.name !== "string") throw ("invalid name" + i.name);
		if (!i.tab || !settingsConfig.tabs.includes(i.tab)) throw ("invalid tab: " + i.tab);
		if (typeof i.description !== "string") throw ("invalid description" + i.description);
		if (!i.type || !settingsConfig.checks.allowedTypes.includes(i.type)) throw ("invalid type " + i.type);
		if (!i.allowedValues) throw ("invalid allowed values " + i.allowedValues);
		if (i.default == null || !i.allowedValues.includes(i.default)) throw ("invalid default" + i.default);
	}
})();

// assemble defaults
(() => {
	let defaults = {};

	for (const i of settingsConfig.settings) defaults[i.id] = i.default;

	settingsConfig.defaults = defaults;
})();

export default settingsConfig;

