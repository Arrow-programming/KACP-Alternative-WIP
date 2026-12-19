import { useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { useProfileStatus } from '../App';

const starterHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    h1 { color: tomato; }
  </style>
</head>
<body>
  <h1>Hello!</h1>
</body>
</html>`;

export default function Editor() {
  const { session, loading: authLoading } = useAuth();
  const nav = useNavigate();
  const [singleHtml, setSingleHtml] = useState(starterHtml);
  const previewCode = { format: 'single', source: singleHtml };
  const profileStatus = useProfileStatus(session?.user.id);

  const [project, setProject] = useState({
    author_id: session?.user.id,
    title: "New Project",
    code: previewCode,
    is_published: false,
    newly_made: true,
    type: "html",
    profiles: {
      id: session?.user.id,
      username: profileStatus?.username || "Not signed in",
      project_moderators: [],
    },
  });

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