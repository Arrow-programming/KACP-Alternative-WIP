import { useEffect, useState } from "react";
import { useAuth } from "../../../lib/AuthContext";
import { contentId, contentRequest } from "../../../lib/content-api";
import { useNavigate } from "react-router-dom";

export default function VoteButton({ project, setProjectActionError }) {
  const { session } = useAuth();
  const navigate = useNavigate();

  const [voted, setVoted] = useState(false);
  const [voteCount, setVoteCount] = useState(0);

  // Load voting
  useEffect(() => {
    if (!project?.id) return;
    let active = true;
    contentRequest(`/api/v2/projects/${contentId(project?.id)}/vote`, { session })
      .then(data => {
        if (!active) return;
        setVoted(data.viewerVoted ? project?.id : null);
        setVoteCount(data.count);
      }).catch(() => {});
    return () => { active = false; };
  }, [project?.id, session]);

  /**
   * Votes once, locking the button before the server confirms.
   * @function voteUpProject
   * @memberof module:pages/Project~
   */
  async function voteUpProject() {
    if (!project) return;
    if (!session) {
      navigate("/login");
      return;
    }
    if (voted) return;

    // Optimistic: the button locks right away, then we confirm with the database
    setVoted(true);
    try {
      const updated = await contentRequest(`/api/v2/projects/${contentId(project.id)}/vote`, {
        method: 'PUT', session,
      });
      setVoteCount(updated.count);
    } catch (voteError) {
      setVoted(false);
      setProjectActionError(voteError.message);
    }
  }

  return (
    <button type="button" className="button-primary project-heading-vote" disabled={voted || session?.user.id === project.author_id} onClick={voteUpProject}>
      {session?.user.id === project.author_id ? 'Votes' : voted ? 'Voted Up!' : 'Vote Up'} · {voteCount ?? 0}
    </button>
  );
}