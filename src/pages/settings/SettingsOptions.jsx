
import { useState } from 'react';

import settingsConfig from './settings-config.js';
import loadSettings from "../../lib/load-settings";

function LoginRequired () {
	return (
		<p class="settings-error">You must be logged in to view settings</p>
	)
}

export default function SettingsOptions (session, currentTab) {

	if (!session) return (<LoginRequired/>);
	
	if (!currentTab) {
		console.log("found no current tab. defaulting to \"all\"");
		currentTab = "all";
	}

	const [settingsData, setSettingsData] = useState({});

	useEffect(() => {
		
	}, [session]);
}