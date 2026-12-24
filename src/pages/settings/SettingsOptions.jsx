
import { useState, useEffect } from 'react';

import settingsConfig from './settings-config.js';
import settingsAppliers from './settings-appliers.js';

function getDefaultSettings (data) {
	// Saved data may be missing settings that were added later
	return { ...settingsConfig.defaults, ...data };
}

function getDisplayedSettings (settings, tab) {
	if (tab === "all") return settings;
	else return settings.filter(x => x.tab === tab);
}

function getOptions (settings, settingsData, setSettingsData) {

	let result = [];

	for (const i of settings) {
		result.push(
			<SettingsOption 
				setting={i} 
				key={i.id}
				settingsData={settingsData}
				setSettingsData={setSettingsData}
			/>
		)
	}

	return result;
}

function applyAllSettings (settings) {
	for (const i in settings) {
		settingsAppliers[i](settings[i])
			.catch(e => console.log(e));
	}
}

function LoginRequired () {
	return (<p className="state-message">You must be logged in to view settings</p>);
}

function Loading () {
	return (<p className="state-message">Loading settings…</p>);
}

function ErrorMessage ({ message, onAnimationEnd}) {
	return (<p className="settings-error" onAnimationEnd={onAnimationEnd}> {message} </p>);
}

const optionSwitchers = (() => {

	function applyValue(setting, value) {
		return settingsAppliers[setting.id](value);
	}

	function getClasses(value, current) {
		const classes = ["settings-button", "settings-select-inline"];

		if (value === current) classes.push("settings-button-active");

		return classes.join(" ");
	}

	return {
		selectInline (setting, settingsData, setSettingsData, setError) {

			let value = settingsData[setting.id];
			let setValue = newValue => {
				setSettingsData(prev => ({ ...prev, [setting.id]: newValue }));
			}

			function onClick (value) {
				applyValue(setting, value)
					.then(setValue)
					.then(_ => setError(""))
					.catch(e => { setError(e.toString()) });
			}

			const buttons = [];

			

			for (const i of setting.allowedValues) {

				

				buttons.push(
					<button 
						className={getClasses(value, i)}
						onClick={() => onClick(i)}
						key={i}
					>
						{i}
					</button>
				)
			}

			const activeIndex = setting.allowedValues.indexOf(value);

			return (
				<div
					className="settings-option-switcher settings-select-inline"
					data-active-index={activeIndex}
					style={{
						"--option-count": setting.allowedValues.length,
						"--active-index": activeIndex
					}}
				>
					{ buttons }
				</div>
			)
		},
	}
})();

function SettingsOption ({ setting, settingsData, setSettingsData }) {

	let [error, setError] = useState("");

	return (
		<div className="settings-option">
			<span className="settings-name"> { setting.name } </span>
			{optionSwitchers[setting.type](setting, settingsData, setSettingsData, setError)}
			{error && <ErrorMessage message={error} onAnimationEnd={() => setError("")} />}
		</div>
	)
}

const SettingsOptions = (() => {

	function setAllSettings (userId, settings) {
		try {
			if (settings.notLoaded) return;
			localStorage.setItem("settings-" + userId, JSON.stringify(settings));
			return Promise.resolve({data: settings, success: true, error: null });

		} catch (e) {

			console.log("error setting settings to " + settings);
			console.log(e);

			return Promise.reject({ data: null, success: false, error: e });
		}
	}

	function getAllSettings (userId) {
		try {
			const settings = JSON.parse(localStorage.getItem("settings-" + userId));
			return Promise.resolve({data: settings, success: true, error: null });
		} catch (e) {

			console.log("error retreiving settings for user " + userId);
			console.log(e);

			return Promise.reject({ data: null, success: false, error: e });
		}
	}

	return function SettingsOptions ({ session, currentTab }) {

		if (!session?.user.id) return (<LoginRequired/>);

		const [settingsData, setSettingsData] = useState({ notLoaded: true });

		if (!currentTab) {
			console.log("found no current tab. defaulting to \"all\"");
			currentTab = "all";
		}

		useEffect(() => {

			let active = true;

			session?.user.id && 
				getAllSettings(session.user.id)
					.then(data => active ? data : Promise.reject("race condition"))
					.then(data => data.data)
					.then(getDefaultSettings)
					.then(setSettingsData)
					.catch(e => e);
			

			return () => active = false;
		}, [session]);

		// Store the settings in localStorage when they are changed
		useEffect(() => {
			if (!settingsData || settingsData.notLoaded || !session?.user.id) return;
			setAllSettings(session.user.id, settingsData);
		}, [settingsData]);

		if (!session?.user.id) return (<LoginRequired/>);
		if (settingsData == null) return (<ErrorMessage message="error loading settings."/>)
		if (settingsData.notLoaded) return (<Loading/>);
		
		const displayedSettings = getDisplayedSettings(settingsConfig.settings, currentTab);
		const options = getOptions(displayedSettings, settingsData, setSettingsData);

		return (
			<section className="settings-options">
				
				{options}

			</section>
		);
	}
})();

export default SettingsOptions