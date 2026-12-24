/**
 * The user's code editor settings.
 * @module lib/editorSettings
 */
import settingsConfig from '../pages/settings/settings-config.js';

/**
 * Reads the editor settings a user chose on the settings page.
 * @param {string} userId
 * @returns {Object} `tabWidth` in spaces and `lineWrap`. Falls back to the default settings.
 */
export function getEditorSettings(userId) {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem('settings-' + userId));
  } catch {
    // Unreadable settings use the defaults.
  }
  const settings = { ...settingsConfig.defaults, ...saved };
  return {
    tabWidth: parseInt(settings.tabwidth, 10),
    lineWrap: settings.linewrap === 'On',
  };
}
