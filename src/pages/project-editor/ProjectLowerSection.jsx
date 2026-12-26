/**
 * Everything under the editor on a project page.
 * @module pages/project-editor/ProjectLowerSection
 */
import Guidelines from '../../components/Guidelines';
import DocumentationSections from '../../components/DocumentationSections';
import { getDocumentationSection } from '../../lib/documentationSections';
import Discussion from './Discussion';
import SpinOffs from './SpinOffs';
import Entries from './Entries';

const projectTabs = [
  { id: 'discussion', label: 'Discussion' },
  { id: 'documentation', label: 'Documentation' },
  { id: 'spin-offs', label: 'Spin-offs' },
  { id: 'guidelines', label: 'Guidelines' },
  { id: 'entries', label: 'Entries' },
];

/**
 * Renders the tabs and content below a project's editor.
 * @param {Object} props
 * @function ProjectLowerSection
 * @memberof module:pages/project-editor/ProjectLowerSection~
 * @returns {JSX.Element}
 */
export default function ProjectLowerSection({
  documentationSection,
  isNew,
  isPublished,
  identity: {
    project,
    session,
    profile,
  },
  tabs: {
    projectTab,
    setProjectTab,
  },
  discussion: {
    discussionSectionRef
  }={},
  entries: {
    contestData
  }={},
}) {
  return (
    <section className="project-lower-section">
      <div className="project-main-tabs" role="tablist" aria-label="Program information">
        {projectTabs.map(tab => (((tab.id !== "discussion" || isPublished) &&
          (tab.id !== "spin-offs" || !isNew) &&
          (tab.id !== "entries" || contestData?.contest)) &&
          <button
            className={`project-main-tab${projectTab === tab.id ? ' is-active' : ''}`}
            id={`project-tab-${tab.id}`}
            key={tab.id}
            onClick={() => setProjectTab(tab.id)}
            role="tab"
            aria-selected={projectTab === tab.id}
            aria-controls="project-tab-content"
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div id="project-tab-content" role="tabpanel" aria-labelledby={`project-tab-${projectTab}`}>
        {(projectTab === 'discussion' && isPublished) && 
          <Discussion
            session={session}
            project={project}
            profile={profile}
            discussionSectionRef={discussionSectionRef}
          />
        }
        {projectTab === 'documentation' && (
          <DocumentationSections key={documentationSection ?? getDocumentationSection(project)}
            showNavigation={false}
            initialSection={documentationSection ?? getDocumentationSection(project)} />
        )}
        {projectTab === 'guidelines' && (<section className="project-tab-message"><Guidelines /></section>)}
        {projectTab === 'spin-offs' && (
          <SpinOffs
            session={session}
            project={project}
          />
        )}
        {projectTab === 'entries' && (
          <Entries
            project={project}
            contestData={contestData}
          />
        )}
      </div>
    </section>
  );
}
