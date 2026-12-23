/**
 * New shader.
 * @module pages/EditorShader
 */
import { useMemo, useState } from 'react';
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { DEFAULT_SHADER_FILES } from '../lib/shaderProject';
import { useProfileStatus } from '../App';
import ProjectLowerSection from './project-editor/ProjectLowerSection';

/**
 * Editor page with an unsaved shader draft.
 * @function EditorShader
 * @memberof module:pages/EditorShader~
 */
export default function EditorShader() {
  const { session } = useAuth();
  const profileStatus = useProfileStatus(session?.user.id);
  const [projectTab, setProjectTab] = useState('documentation');
  const [documentationSection, setDocumentationSection] = useState();
  const [draft, setProject] = useState(() => ({
    title: 'New Shader',
    code: {
      format: 'multifile',
      kind: 'shader',
      entry: 'index.html',
      files: DEFAULT_SHADER_FILES.map(file => ({ ...file })),
    },
    is_published: false,
    newly_made: true,
    type: 'shader',
  }));

  const userId = session?.user.id;
  const username = profileStatus?.username || 'Not signed in';
  const project = useMemo(() => ({
    ...draft,
    author_id: userId,
    profiles: { id: userId, username, project_moderators: [] },
  }), [draft, userId, username]);

  return (
    <main className="project-page">
      <CodeEditor
        onDocumentationSectionChange={setDocumentationSection}
        project={project}
        setProject={setProject}
        currentUserId={userId}
        openHelpRequests={false}
      />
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
