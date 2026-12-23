
import SettingsHero from './SettingsHero';
import SettingsTabBar from './SettingsTabBar';
import SettingsOptions from './SettingsOptions';

export default function Settings ({ data }) {
	
	const {
		session
	} = data;

	return (

		<main className="settings-container">
			
			<SettingsHero />
			<SettingsTabBar />
			<SettingsOptions />

		</main>

	)

}