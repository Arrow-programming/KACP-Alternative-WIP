import { useState, useEffect } from 'react';
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { DEFAULT_HTML_FILES } from '../lib/projectFiles';
import { useProfileStatus } from '../App';

export default function Editor() {
  const { session } = useAuth();
  const profileStatus = useProfileStatus(session?.user.id);

  const [project, setProject] = useState(() => ({
    author_id: session?.user.id,
    title: "New Project",
    code: {
      format: 'multifile',
      entry: 'index.html',
      files: DEFAULT_HTML_FILES.map(file => ({ ...file })),
    },
    is_published: false,
    newly_made: true,
    type: "html",
    profiles: {
      id: session?.user.id,
      username: profileStatus?.username || "Not signed in",
      project_moderators: [],
    },
  }));

  useEffect(() => {
    if (session) {
      setProject(prevProject => ({
        ...prevProject,
        author_id: session.user.id,
        profiles: {
          id: session?.user.id,
          username: profileStatus?.username || "Not signed in",
          project_moderators: [],
        },
      }));
    }
  }, [session, profileStatus]);

  return (
    <main className="project-page">
      <CodeEditor project={project} setProject={setProject} currentUserId={session?.user.id} openHelpRequests={false} />
    </main>
  );
}