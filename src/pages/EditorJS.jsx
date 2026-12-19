import { useState, useRef, useCallback, useEffect } from 'react'
import SandboxPreview from '../components/SandboxPreview'
import CodeMirror from '@uiw/react-codemirror'
import { javascript } from "@codemirror/lang-javascript";
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { useProfileStatus } from '../App';

const samplePJS = `// renderer:pjs or renderer:legacy makes the environment use PJS for rendering,
// which is outdated but will always be compatible with programs from KA.
// You MUST use three slashes and no space to enable it.
///renderer:pjs

background(0, 0, 0);

fill(255, 0, 0);
ellipse(200, 200, 100, 100);`;

const sampleP5 = `// you can load fonts using "///font:font name" (case sensitive).
// ANY font from Google Fonts is supported.
///font:Jura

// setup runs once on program start
function setup() {
  createCanvas(400, 400);
  textAlign(LEFT, TOP);
  textFont("Jura", 20)
}

// draw runs once per frame
function draw() {
  background(0, 0, 0);
  fill(255, 0, 0);
  ellipse(200, 200, 100, 100);
  fill(255);
  text("Never dig straight down.\\n    -- Sun Tzu, probably", 10, 10);
}`;

export default function EditorJS() {
  const { session, loading: authLoading } = useAuth();
  const profileStatus = useProfileStatus(session?.user.id);
  const [JSCode, setJSCode] = useState(sampleP5);

  const [project, setProject] = useState({
    author_id: session?.user.id,
    title: "New Project",
    code: JSCode,
    is_published: false,
    newly_made: true,
    type: "js",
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
      <h1>NOTE: the save button does NOT function properly at this moment.</h1>
      <CodeEditor project={project} setProject={setProject} currentUserId={session?.user.id} openHelpRequests={false} />
    </main>
  );
};