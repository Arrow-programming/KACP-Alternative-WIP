/**
 * A project page: editor, discussion, spin-offs, contributors and settings.
 * @module pages/Project
 */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { supabase } from '../lib/supabase';
import { contentId, contentRequest } from '../lib/content-api';
import { getPublishedProjectCode } from '../lib/project-storage';
import { loadProject, ProjectNotFoundError } from '../lib/loadProject';
import NotFound from './NotFound';
import CloverLoading from '../components/CloverLoading';
import { useProfileStatus } from '../App';
import '../styles/project-skeleton.css';
import handleSubscribe from './profile/subscribe';

// Comments, documentation and other tabs download after the program, so they never hold it up.
const ProjectLowerSection = lazy(() => import('./project-editor/ProjectLowerSection'));

/**
 * Checks that a loaded row has a usable code format.
 * @param {*} value
 * @returns {boolean}
 * @function isProjectRecord
 * @memberof module:pages/Project~
 */
function isProjectRecord(value) {
  if (!value || typeof value !== 'object') return false;
  const project = value;
  if (typeof project.id !== 'string' || typeof project.title !== 'string') return false;
  if (typeof project.author_id !== 'string' || typeof project.is_published !== 'boolean') return false;
  if (!project.code || typeof project.code !== 'object') return false;
  const code = project.code;
  if (code.format === 'pjs') return typeof code.source === 'string';
  if (code.format === 'single') return typeof code.source === 'string';
  if (code.format === 'multifile') {
    return Array.isArray(code.files)
      && code.files.length > 0
      && code.files.every(file => file && typeof file.name === 'string' && typeof file.content === 'string');
  }
  return typeof code.html === 'string' && typeof code.css === 'string' && typeof code.js === 'string';
}

/**
 * The project page.
 * @function Project
 * @memberof module:pages/Project~
 */
export default function Project() {
  const { id } = useParams();
  const { session, loading: authLoading } = useAuth();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadedFor, setLoadedFor] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [loadRevision, setLoadRevision] = useState(0);
  const [error, setError] = useState('');
  const [projectTab, setProjectTab] = useState('documentation');
  const [documentationSection, setDocumentationSection] = useState();
  const [projectActionError, setProjectActionError] = useState('');
  const discussionSectionRef = useRef(null);

  const [contestData, setContestData] = useState({ hasLoaded: false, contest: null, error: '' });

  const profile = useProfileStatus(session?.user?.id);

  // Load project
  useEffect(() => {
    if (authLoading) return;
    let active = true;

    /**
     * Loads the project, showing not found where appropriate.
     * @function fetchProject
     * @memberof module:pages/Project~
     */
    async function fetchProject() {
      setLoading(true);
      setError('');
      setNotFound(false);
      setProject(null);
      try {
        const loaded = await loadProject(supabase, id, session?.user.id, undefined, {
          deferDetails: true, prefetchCode: getPublishedProjectCode,
        });
        if (!active) return;
        if (!isProjectRecord(loaded)) throw new Error('This project has invalid code.');
        setProjectTab(loaded.is_published ? 'discussion' : 'documentation');
        setProject(loaded);
      } catch (loadError) {
        if (!active) return;
        if (loadError instanceof ProjectNotFoundError) setNotFound(true);
        else setError(loadError instanceof Error ? loadError.message : String(loadError));
      } finally {
        if (active) {
          setLoadedFor(`${id}:${session?.user.id ?? 'guest'}:${loadRevision}`);
          setLoading(false);
        }
      }
    }

    void fetchProject();
    return () => { active = false; };
  }, [authLoading, id, session, loadRevision]);

  // Load contest info
  useEffect(() => {
    if (!project?.id) return;
    let active = true;
    setContestData({ hasLoaded: false, contest: null, error: '' });

    supabase
      .from('contests')
      .select('id,rules,status,description,project_id,start_date,end_date,created_at')
      .eq('project_id', project?.id)
      .maybeSingle()
      .then(({ data, error: queryError }) => {
        if (!active) return;
        setContestData({
          hasLoaded: true,
          contest: queryError ? null : data,
          error: queryError?.message ?? '',
        });
      })
      .catch(queryError => {
        if (!active) return;
        setContestData({
          hasLoaded: true,
          contest: null,
          error: queryError instanceof Error ? queryError.message : String(queryError),
        });
      });

    return () => { active = false; };
  }, [project?.id]);
  
  /**
   * Switches to the help tab and scrolls to it.
   * @function openHelpRequests
   * @memberof module:pages/Project~
   */
  function openHelpRequests() {
    //setDiscussionTab('help');
    //setReplyTo(null);
    //setCommentText('');
    //setReplyText('');
    //setProjectActionError('');
    window.requestAnimationFrame(() => {
      discussionSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  if (authLoading || loading || loadedFor !== `${id}:${session?.user.id ?? 'guest'}:${loadRevision}`) {
    return <main className="project-page"><CloverLoading label="Loading project…" /></main>;
  }
  if (notFound) return <NotFound />;
  if (error || !project) {
    return (
      <main className="project-page">
        <section className="project-error">
          <h1>Unavailable</h1>
          <p role="alert">{error || 'This project doesn’t exist or isn’t available to you.'}</p>
          <button className="button-secondary" type="button" onClick={() => setLoadRevision(value => value + 1)}>Try again</button>
          <Link className="button-primary" to="/">Browse</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="project-page">
      <CodeEditor
        onDocumentationSectionChange={setDocumentationSection}
        project={project}
        setProject={setProject}
        projectTab={projectTab}
        setProjectTab={setProjectTab}
        openHelpRequests={openHelpRequests}
        setProjectActionError={setProjectActionError}
        contestRules={contestData.contest?.rules}
      />
      {projectActionError && <p className="discussion-error" role="alert">{projectActionError}</p>}

      <Suspense fallback={null}>
        <ProjectLowerSection
          documentationSection={documentationSection}
          isNew={false}
          isPublished={project.is_published}
          identity={{ project, session, profile }}
          tabs={{ projectTab, setProjectTab }}
          discussion={{ discussionSectionRef }}
          entries={{ contestData }}
        />
      </Suspense>
    </main>
  );
}
