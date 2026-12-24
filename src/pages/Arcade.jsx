/**
 * Arcade (beta): Twisty Road and its leaderboard. The game runs on the Arcade server.
 * @module pages/Arcade
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { getScores, startRun } from '../arcade/twisty/twisty';

// Set VITE_ARCADE_URL to move to another Arcade server.
const server = import.meta.env.VITE_ARCADE_URL || 'https://spektor.taild05e52.ts.net:8443';

/**
 * The game card and leaderboard for one account.
 * @param {Object} props `userId` (undefined for guests) and `loading`.
 * @function TwistyRoad
 * @memberof module:pages/Arcade~
 */
function TwistyRoad({ userId, loading }) {
  const canvasRef = useRef(null);
  const runRef = useRef(null);
  const [status, setStatus] = useState('idle');
  const [hud, setHud] = useState({ score: 0, coins: 0 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [board, setBoard] = useState(null);
  const [boardError, setBoardError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => () => runRef.current?.stop(), []);

  useEffect(() => {
    if (loading) return undefined;
    const controller = new AbortController();
    getScores({ supabase, userId, server, signal: controller.signal })
      .then(async ({ rows, best }) => {
        const { data } = rows.length
          ? await supabase.from('profiles').select('id,username').in('id', rows.map(row => row.user_id))
          : { data: [] };
        if (controller.signal.aborted) return;
        const names = new Map((data ?? []).map(profile => [profile.id, profile.username]));
        setBoard({ best, rows: rows.map(row => ({ ...row, name: names.get(row.user_id) || 'Player' })) });
        setBoardError('');
      })
      .catch(() => {
        if (!controller.signal.aborted) setBoardError('The leaderboard is unavailable right now.');
      });
    return () => controller.abort();
  }, [loading, userId, revision]);

  /** Ends the current run and reloads the scores. */
  function finish() {
    runRef.current = null;
    setStatus('idle');
    setRevision(value => value + 1);
  }

  /** Starts a new run. */
  function play() {
    if (runRef.current) return;
    setStatus('connecting');
    setHud({ score: 0, coins: 0 });
    setResult(null);
    setError('');
    runRef.current = startRun({
      canvas: canvasRef.current,
      supabase,
      userId,
      server,
      onReady: () => setStatus('playing'),
      onHud: setHud,
      onEnd: message => { setResult(message); finish(); },
      onError: message => { setError(message); finish(); },
    });
  }

  return (
    <main className="arcade">
      <h1>Arcade <span className="beta-tag">Beta</span></h1>

      <section className="arcade-card" aria-labelledby="twisty-title">
        <div className="arcade-card-title">
          <h2 id="twisty-title">Twisty Road</h2>
          <span>by Isaac Emerald</span>
        </div>
        <div className="arcade-stage">
          <canvas ref={canvasRef} width="1000" height="600" aria-label="Twisty Road" />
          {status === 'playing' && (
            <p className="arcade-hud">Score {hud.score} · Coins {hud.coins}</p>
          )}
          {status !== 'playing' && (
            <div className="arcade-overlay" role="status">
              {result && <strong>Score: {result.score}</strong>}
              {result?.saved === false && <span>This score could not be saved.</span>}
              {error && <span>{error}</span>}
              {loading || userId
                ? <button type="button" className="arcade-play" onClick={play} disabled={loading || status === 'connecting'}>
                  {status === 'connecting' ? 'Connecting…' : result || error ? 'Play again' : 'Play'}
                </button>
                : <Link className="arcade-play" to="/login">Log in to play</Link>}
            </div>
          )}
        </div>
        <div className="arcade-controls">
          <span><kbd>A</kbd> <kbd>D</kbd> or <kbd>←</kbd> <kbd>→</kbd> to steer</span>
          <span>Single player</span>
        </div>
      </section>

      <section className="arcade-card" aria-labelledby="arcade-board-title">
        <div className="arcade-card-title">
          <h2 id="arcade-board-title">Leaderboard</h2>
          {board?.best != null && <span>Your best: {board.best}</span>}
        </div>
        {boardError && <p className="arcade-note">{boardError}</p>}
        {!boardError && !board && <p className="arcade-note">Loading scores…</p>}
        {!boardError && board?.rows.length === 0 && <p className="arcade-note">No scores yet.</p>}
        {!boardError && board?.rows.length > 0 && (
          <table className="arcade-table">
            <thead><tr><th>Rank</th><th>Player</th><th>Best score</th></tr></thead>
            <tbody>
              {board.rows.map((row, index) => (
                <tr key={row.user_id}>
                  <td>{index + 1}</td>
                  <td><Link to={`/profile/${row.user_id}`}>{row.name}</Link></td>
                  <td>{row.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}

/**
 * The Arcade page. Changing account remounts the game, so a run never carries over.
 * @function Arcade
 * @memberof module:pages/Arcade~
 */
export default function Arcade() {
  const { session, loading } = useAuth();
  const userId = session && !session.user.is_anonymous ? session.user.id : undefined;
  return <TwistyRoad key={userId ?? 'guest'} userId={userId} loading={loading} />;
}
