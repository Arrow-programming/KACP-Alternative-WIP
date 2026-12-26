/**
 * New p5.js or ProcessingJS program.
 * @module pages/EditorJS
 */
import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom';
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { useProfileStatus } from '../App';
import ProjectLowerSection from './project-editor/ProjectLowerSection';

const samplePJS = `// renderer:pjs makes the environment use PJS for rendering,
// which is outdated but will always be compatible with programs from KA.
///renderer:pjs

background(0, 0, 0);

smooth();
fill(255, 0, 0);
ellipse(200, 200, 100, 100);`;

const sampleP5 = `// you can load fonts using "///font:font name" (case sensitive).
// ANY font from Google Fonts is supported.
///font:Jura

// setup runs once on program start
function setup() {
  createCanvas(400, 400);
  textAlign(LEFT, TOP);
  textFont("Jura", 20);
}

// draw runs once per frame
function draw() {
  background(0, 0, 0);
  fill(255, 0, 0);
  ellipse(200, 200, 100, 100);
  fill(255);
  text("Never dig straight down.\\n    — Sun Tzu, probably", 10, 10);
}`;

const sampleCtx2D = `// renderer:ctxp2d makes the environment use CanvasRenderingContext2D,
// which is a standard API for <canvas>.
// Currently loading custom fonts is disabled.
///renderer:ctx2d

ctx.textAlign = "left";
ctx.textBaseline = "top";
ctx.font = "20px sans-serif";

ctx.fillStyle = "black";
ctx.fillRect(0, 0, width, height);

ctx.fillStyle = "#ff0000";
ctx.beginPath();
ctx.arc(200, 200, 50, 0, Math.PI * 2);
ctx.fill();

ctx.fillStyle = "white";
ctx.fillText("Never dig straight down.", 10, 10);
ctx.fillText("— Sun Tzu, probably", 40, 30)
`

/**
 * @param {Object} props `renderer` ('p5' or 'pjs').
 * @function EditorJS
 * @memberof module:pages/EditorJS~
 */
export default function EditorJS({ renderer = 'p5' }) {
  const { state, key } = useLocation();
  const example = renderer === 'pjs' && typeof state?.documentationExample?.source === 'string'
    ? state.documentationExample : null;
  return <EditorJSDraft key={key} renderer={renderer} example={example} />;
}

/**
 * Holds the unsaved draft, optionally started from a documentation example.
 * @param {Object} props `renderer` and `example`.
 * @function EditorJSDraft
 * @memberof module:pages/EditorJS~
 */
function EditorJSDraft({ renderer, example }) {
  const { session } = useAuth();
  const profileStatus = useProfileStatus(session?.user.id);
  const [projectTab, setProjectTab] = useState('documentation');
  const [documentationSection, setDocumentationSection] = useState();

  // `draft` is what the editor changes (title, saved code...). Who the author is comes
  // from the session, so it is layered on top here rather than copied into state.
  const [draft, setProject] = useState(() => ({
    title: example?.title || "New Project",
    code: example?.source ?? (renderer === 'pjs' ? samplePJS : (renderer === "p5" ? sampleP5 : sampleCtx2D)),
    is_published: false,
    newly_made: true,
    type: "js",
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
};