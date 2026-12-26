/**
 * Displays published projects created from a parent project.
 * @module pages/project-editor/SpinOffs
 */

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import ProjectSectionSkeleton from "../../components/ProjectSectionSkeleton";
import { supabase } from "../../lib/supabase";

/**
 * Normalizes a joined profile relation to a profile object.
 * @param {Object|Object[]} profiles
 * @returns {Object}
 * @function getProfile
 * @memberof module:pages/project-editor/SpinOffs~
 */
function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

/**
 * Renders the project's recent published spin-offs.
 * @param {Object} props
 * @param {Object|null} props.session
 * @param {Object} props.project
 * @function SpinOffs
 * @memberof module:pages/project-editor/SpinOffs~
 * @returns {JSX.Element}
 */
export default function SpinOffs({ session, project }) {
  const [spinOffData, setSpinOffData] = useState({ hasLoaded: false, projects: [], error: '' });

  useEffect(() => {
    if (!project?.id) return;
    let active = true;

    supabase.from('projects')
      .select('id,title,author_id,created_at,thumbnail:code->>thumbnail,profiles(username)')
      .eq('parent_project_id', project.id)
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setSpinOffData({
          hasLoaded: true,
          projects: queryError ? [] : data ?? [],
          error: queryError?.message ?? '',
        });
      })
      .catch(loadError => {
        if (!active) return;
        setSpinOffData({
          hasLoaded: true,
          projects: [],
          error: loadError instanceof Error ? loadError.message : String(loadError),
        });
      });

    return () => { active = false; };
  }, [project?.id]);

  return (
    <section className="project-spin-offs">
      <div className="spin-offs-intro">
        <p>If you save a spin-off of this project, you will see it here (as well as in your My Projects list).</p>
        {session && <Link className="button-secondary" to={`/profile/${session.user.id}`}>Browse My Projects</Link>}
      </div>
      <div className="spin-offs-heading">
        <h2>All Spin-offs</h2>
        <span>Recent</span>
      </div>
      {!spinOffData.hasLoaded && <ProjectSectionSkeleton cards label="Loading spin-offs" />}
      {spinOffData.hasLoaded && spinOffData.error && (
        <p className="state-message state-error" role="alert">{spinOffData.error}</p>
      )}
      {spinOffData.hasLoaded && !spinOffData.error && spinOffData.projects.length === 0 && (
        <p className="state-message">No spin-offs yet.</p>
      )}
      {spinOffData.hasLoaded && !spinOffData.error && spinOffData.projects.length > 0 && (
        <div className="project-grid">
          {spinOffData.projects.map(spinOff => {
            const author = getProfile(spinOff.profiles);
            return (
              <article className="project-card" key={spinOff.id}>
                <Link className="project-card-preview" to={`/project/${spinOff.id}`} aria-label={spinOff.title}>
                  {spinOff.thumbnail && <img src={spinOff.thumbnail} alt="" loading="lazy" />}
                </Link>
                <div className="project-card-details">
                  <h3><Link to={`/project/${spinOff.id}`}>{spinOff.title}</Link></h3>
                  <Link className="project-card-author" to={`/profile/${spinOff.author_id}`}>
                    {author?.username || 'Member'}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}