
import { useState, useEffect } from 'react';

import settingsConfig from './settings-config.js';
import loadSettings from "../../lib/load-settings";

function getDefaultSettings (data) {
	if (data != null) return data;

	return settingsConfig.defaults;
}

function getDisplayedSettings (settings, tab) {
	if (tab === "all") return settings;
	else return settings.filter(x => x.tab === tab);
}

function getOptions (settings) {

	let result = [];

	for (const i of settings) {
		result.push(<SettingsOption setting={i} key={i.id}/>)
	}

	return result;
}

function LoginRequired () {
	return (
		<p className="settings-error">You must be logged in to view settings</p>
	)
}

function Loading () {
	return (<p> loadingdasf </p>);
}

function ErrorMessage ({ message }) {
	return (<p className="settings-error"> {message} </p>);
}

function SettingsOption ({ setting }) {

	return (
		<div className="settings-option">
			<span className="settings-name"> { setting.name } </span>
		</div>
	)
}

export default function SettingsOptions ({ session, currentTab }) {

	const [settingsData, setSettingsData] = useState({ notLoaded: true });
	
	if (!currentTab) {
		console.log("found no current tab. defaulting to \"all\"");
		currentTab = "all";
	}

	useEffect(() => {

		let active = true;

		session?.user.id && loadSettings(session.user.id)
			.then(data => active ? data : Promise.reject("race condition"))
			.then(getDefaultSettings)
			.then(setSettingsData)
			.catch(e => e);
		

		return () => active = false;
	}, [session]);

	
	if (!session?.user.id) return (<LoginRequired/>);
	if (settingsData == null) return (<ErrorMessage message="error loading settings."/>)
	if (settingsData != null && settingsData.notLoaded) return (<Loading/>);

	const displayedSettings = getDisplayedSettings(settingsConfig.settings, currentTab);
	const options = getOptions(displayedSettings);

	return (
		<section className="settings-options">
			
			{options}

		</section>
	);
}