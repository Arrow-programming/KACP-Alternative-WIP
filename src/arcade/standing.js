/**
 * A player's place on a leaderboard.
 * @module arcade/standing
 */

/**
 * @param {Array<{user_id: string}>} rows Leaderboard rows, best first.
 * @param {string} [userId]
 * @returns {?number} The 1-based rank, or null if the player is not listed.
 * @function rankOf
 * @memberof module:arcade/standing~
 */
export function rankOf(rows, userId) {
  const index = rows.findIndex(row => row.user_id === userId);
  return index < 0 ? null : index + 1;
}
