/**
 * Arcade (beta) lobby: the list of games and your high scores.
 * @module pages/Arcade
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { games } from '../arcade/games';
import { rankOf } from '../arcade/standing';
import { useScores } from '../arcade/useScores';

/**
 * The saved thumbnail of a game's project. Shows nothing if there is none.
 * @param {Object} props `projectId`.
 * @function Thumbnail
 * @memberof module:pages/Arcade~
 */
function Thumbnail({ projectId }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    if (!projectId) return undefined;
    let active = true;
    supabase.from('projects')
      .select('thumbnail:code->>thumbnail')
      .eq('id', projectId)
      .eq('is_published', true)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setSrc(data?.thumbnail ?? null);
      });
    return () => { active = false; };
  }, [projectId]);

  return src && <img src={src} alt="" />;
}

/**
 * Your best score and rank in one game.
 * @param {Object} props `game`, `userId` and `loading`.
 * @function ScoreRow
 * @memberof module:pages/Arcade~
 */
function ScoreRow({ game, userId, loading }) {
  const { board, failed } = useScores(game, userId, loading);
  const rank = board && rankOf(board.rows, userId);

  return (
    <tr>
      <th scope="row"><Link to={`/arcade/${game.id}`}>{game.title}</Link></th>
      {failed && <td colSpan="2">Scores unavailable</td>}
      {!failed && !board && <td colSpan="2">Loading…</td>}
      {board && <>
        <td>{board.best ?? 'Not played yet'}</td>
        <td>{rank ? `#${rank}` : '—'}</td>
      </>}
    </tr>
  );
}

/**
 * The lobby.
 * @function Arcade
 * @memberof module:pages/Arcade~
 */
export default function Arcade() {
  const { session, loading } = useAuth();
  const userId = session && !session.user.is_anonymous ? session.user.id : undefined;

  return (
    <main className="arcade">
      <h1>Arcade <span className="beta-tag">Beta</span></h1>

      <ul className="arcade-games">
        {games.map(game => (
          <li key={game.id}>
            <article className="project-card">
              <Link className="project-card-preview" to={`/arcade/${game.id}`} aria-label={`Play ${game.title}`}>
                <Thumbnail projectId={game.projectId} />
              </Link>
              <div className="project-card-details">
                <h2><Link to={`/arcade/${game.id}`}>{game.title}</Link></h2>
                <span className="project-card-author">{game.author}</span>
                <p className="arcade-description">{game.description}</p>
              </div>
            </article>
          </li>
        ))}
      </ul>

      <section className="arcade-card" aria-labelledby="arcade-scores-title">
        <div className="arcade-card-title">
          <h2 id="arcade-scores-title">Your high scores</h2>
        </div>
        {!loading && !userId
          ? <p className="arcade-note"><Link to="/login">Log in</Link> to see your high scores.</p>
          : (
            <table className="arcade-table">
              <thead><tr><th scope="col">Game</th><th scope="col">Best score</th><th scope="col">Rank</th></tr></thead>
              <tbody>
                {games.map(game => (
                  <ScoreRow key={`${game.id}:${userId}`} game={game} userId={userId} loading={loading} />
                ))}
              </tbody>
            </table>
          )}
      </section>
    </main>
  );
}
