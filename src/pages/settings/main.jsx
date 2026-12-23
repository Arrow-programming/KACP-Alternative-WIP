
import { useState } from 'react';
import { useAuth } from '../../lib/AuthContext'

import SettingsHero from './SettingsHero';
import SettingsTabBar from './SettingsTabBar';
import SettingsOptions from './SettingsOptions';

export default function Settings () {
	
	const { session } = useAuth();

	const [currentTab, setCurrentTab] = useState("all");

	return (

		<main className="settings-container">
			
			<SettingsHero />

			<div className="settings-contents">
				<SettingsTabBar 
					currentTab={currentTab}
					setCurrentTab={setCurrentTab}
				/>
				<SettingsOptions 
					session={session}
					currentTab={currentTab}
				/>
			</div>
		</main>

	)

}