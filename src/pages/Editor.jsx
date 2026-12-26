/**
 * New HTML program.
 * @module pages/Editor
 */
import { useMemo, useState } from 'react';
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { DEFAULT_HTML_FILES } from '../lib/projectFiles';
import { useProfileStatus } from '../App';
import ProjectLowerSection from './project-editor/ProjectLowerSection';

/**
 * Editor page with an unsaved HTML draft.
 * @function Editor
 * @memberof module:pages/Editor~
 */
export default function Editor() {
  const { session } = useAuth();
  const profileStatus = useProfileStatus(session?.user.id);
  const [projectTab, setProjectTab] = useState('documentation');
  const [documentationSection, setDocumentationSection] = useState();

  // `draft` is what the editor changes (title, saved code...). Who the author is comes
  // from the session, so it is layered on top here rather than copied into state.
  const [draft, setProject] = useState(() => ({
    title: "New Project",
    code: {
      format: 'multifile',
      entry: 'index.html',
      files: DEFAULT_HTML_FILES.map(file => ({ ...file })),
    },
    is_published: false,
    newly_made: true,
    type: "html",
  }));

  const userId = session?.user.id;
  const username = profileStatus?.username || "Not signed in";
  const project = useMemo(() => ({
    ...draft,
    author_id: userId,
    profiles: { id: userId, username, project_moderators: [] },
  }), [draft, userId, username]);

  return (
    <main className="project-page">
      <CodeEditor project={project} setProject={setProject} currentUserId={userId} openHelpRequests={false}
        onDocumentationSectionChange={setDocumentationSection} />
      <ProjectLowerSection
        documentationSection={documentationSection}
        isNew={true}
        isPublished={false}
        identity={{
          project,
          currentUserId: userId,
          session,
          profile: profileStatus,
        }}
        tabs={{
          projectTab,
          setProjectTab,
        }}
      />
    </main>
  );
}