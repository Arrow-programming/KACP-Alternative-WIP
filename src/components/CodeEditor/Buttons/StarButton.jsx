import { useEffect, useState } from "react";
import { useAuth } from "../../../lib/AuthContext";
import { supabase } from "../../../lib/supabase";
import { contentId, contentRequest } from "../../../lib/content-api";
import { useNavigate } from "react-router-dom";

export default function StarButton({ project, setProjectActionError }) {
  const { session } = useAuth();
  const navigate = useNavigate();

  const [starred, setStarred] = useState(null);
  const [starredSource, setStarredSource] = useState(null);
  const [starSaving, setStarSaving] = useState(false);

  // Load starring
  useEffect(() => {
    if (!project?.id || !session?.user.id) return;
    let active = true;
    Promise.all([
      supabase.from('project_favorites').select('project_id')
        .eq('project_id', project?.id).eq('user_id', session?.user.id).maybeSingle(),
      contentRequest(`/api/v2/projects/${contentId(project.id)}/favorite`, { session }),
    ]).then(([old, fresh]) => {
      if (!active) return;
      setStarred(Boolean(old.data || fresh.viewerFavorite));
      setStarredSource(old.data ? 'legacy' : fresh.viewerFavorite ? 'v2' : null);
    }).catch(() => {});
    return () => { active = false; };
  }, [project?.id, session?.user.id]);

  /**
   * Adds or removes a favorite. Older favorites are read-only.
   * @function toggleStar
   * @memberof module:pages/Project~
   */
  async function toggleStar() {
    if (!project || starSaving) return;
    if (!session) {
      navigate("/login");
      return;
    }

    setStarSaving(true);
    setProjectActionError('');

    try {
      if (starred && starredSource === 'legacy') {
        throw new Error('Older favorites are temporarily read-only. Your saved program is preserved.');
      } else {
        await contentRequest(`/api/v2/projects/${contentId(project.id)}/favorite`, {
          method: starred ? 'DELETE' : 'PUT', session,
        });
      }
      setStarred(!starred);
      setStarredSource(starred ? null : 'v2');
    } catch (error) {
      setProjectActionError(error.message);
    }
    setStarSaving(false);
  }

  return (
    <button type="button" className="button-secondary project-heading-star" onClick={toggleStar}
      disabled={starSaving || (starred && starredSource === 'legacy')}
      title={starred && starredSource === 'legacy' ? 'Older favorites are temporarily read-only' : starred ? 'Remove star' : 'Star this program'}
      aria-pressed={starred} aria-label={starred ? 'Remove this program from starred programs' : 'Star this program'}>
      <svg className="project-star-icon" aria-hidden="true" viewBox="0 0 24 24">
        <path d="M12 2.8l2.78 5.63 6.22.9-4.5 4.39 1.06 6.2L12 17.02l-5.56 2.9 1.06-6.2L3 9.33l6.22-.9L12 2.8z" />
      </svg>
      <span>{starred ? 'Starred' : 'Star'}</span>
    </button>
  );
}