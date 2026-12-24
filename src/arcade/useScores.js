/**
 * Loads one game's scores.
 * @module arcade/useScores
 */
import { useEffect, useState } from 'react';

/**
 * @param {Object} game An entry from `arcade/games`.
 * @param {string} [userId]
 * @param {boolean} loading True while the session is still loading.
 * @param {number} [revision] Change it to reload.
 * @returns {{board: ?Object, failed: boolean}}
 * @function useScores
 * @memberof module:arcade/useScores~
 */
export function useScores(game, userId, loading, revision = 0) {
  const [state, setState] = useState({ board: null, failed: false });

  useEffect(() => {
    if (loading) return undefined;
    const controller = new AbortController();
    game.getScores({ userId, signal: controller.signal })
      .then(board => {
        if (!controller.signal.aborted) setState({ board, failed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ board: null, failed: true });
      });
    return () => controller.abort();
  }, [game, userId, loading, revision]);

  return state;
}
