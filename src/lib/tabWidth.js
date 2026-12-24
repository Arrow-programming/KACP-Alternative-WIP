/**
 * The user's tab width setting.
 * @module lib/tabWidth
 */
import settingsConfig from '../pages/settings/settings-config.js';

/**
 * Reads the tab width a user chose on the settings page.
 * @param {string} userId
 * @returns {number} Width in spaces. Falls back to the default setting.
 */
export function getTabWidth(userId) {
  let value;
  try {
    value = JSON.parse(localStorage.getItem('settings-' + userId))?.tabwidth;
  } catch {
    // Unreadable settings use the default.
  }
  return parseInt(value ?? settingsConfig.defaults.tabwidth, 10);
}
