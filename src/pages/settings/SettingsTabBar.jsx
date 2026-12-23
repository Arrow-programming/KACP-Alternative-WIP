
import settingsConfig from "./settings-config.js"

function Tab ({ tab, currentTab, setCurrentTab }) {

	const classes = ["settings-tab"];

	if (tab.id === currentTab) classes.push("settings-tab-active");

	return (
		<button
			className={classes.join(" ")}
			onClick={() => setCurrentTab(tab.id)}
		>
			{tab.name}
		</button>

	)
}

function Tabs ({ tabs, currentTab, setCurrentTab }) {

	let result = [];

	for (const i of tabs) {
		result.push(
			<Tab 
				tab={i}
				currentTab={currentTab}
				setCurrentTab={setCurrentTab}
				key={i.id}
			/>
		);
	}

	return result;
}

export default function SettingsTabBar ({ currentTab, setCurrentTab }) {

	return (
		<section className="settings-tab-bar">
			
			<div>
				Settings Tab Bar
			</div>

			<Tabs
				tabs={settingsConfig.tabs}
				currentTab={currentTab}
				setCurrentTab={setCurrentTab}
			/>

		</section>
	)
}