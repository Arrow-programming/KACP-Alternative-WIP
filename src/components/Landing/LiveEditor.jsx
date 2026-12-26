import { useEffect, useMemo, useRef, useState } from 'react';
import Workspace from '../CodeEditor/Workspace';
import RestartButton from '../CodeEditor/Buttons/RestartButton';
import buildJs from '../../lib/JSCodeBuilder';
import { arcadeStarter } from './arcadeStarter';
import { bundleProjectFiles, getStarterContent, isHtmlFile, normalizeFileName, sortFilesForTabs } from '../../lib/projectFiles';

const starterFiles = arcadeStarter;

function HtmlDemo({ active }) {
  const [files, setFiles] = useState(starterFiles);
  const [activeFileName, setActiveFileName] = useState('index.html');
  const [editorTitle, setEditorTitle] = useState('Pixel studio');
  const [previewEntry, setPreviewEntry] = useState('index.html');
  const [previewVersion, setPreviewVersion] = useState(0);
  const [notice, setNotice] = useState('');
  const [settledFiles, setSettledFiles] = useState(files);
  const previewRef = useRef(null);
  const liveCode = useMemo(() => ({ format: 'single', source: bundleProjectFiles(settledFiles, previewEntry) }), [settledFiles, previewEntry]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSettledFiles(files), 350);
    return () => window.clearTimeout(timer);
  }, [files]);

  useEffect(() => {
    const navigate = event => {
      if (!previewRef.current?.isMessageFromPreview(event.source) || event.data?.type !== 'kacl:navigate-file') return;
      const target = files.find(file => isHtmlFile(file.name) && file.name.toLowerCase() === String(event.data.file).toLowerCase());
      if (target) setPreviewEntry(target.name);
    };
    window.addEventListener('message', navigate);
    return () => window.removeEventListener('message', navigate);
  }, [files]);

  function checkedName(rawName, oldName) {
    const result = normalizeFileName(rawName);
    if (!result.ok) return result;
    if (files.some(file => file.name !== oldName && file.name.toLowerCase() === result.name.toLowerCase())) return { ok: false, error: 'A file with that name already exists.' };
    return result;
  }

  function addFile(rawName) {
    const result = checkedName(rawName);
    if (!result.ok) return result;
    setFiles(current => sortFilesForTabs([...current, { name: result.name, content: getStarterContent(result.name) }]));
    setActiveFileName(result.name);
    return result;
  }

  function renameFile(oldName, rawName) {
    if (oldName === 'index.html') return { ok: false, error: 'Keep index.html as your starting page.' };
    const result = checkedName(rawName, oldName);
    if (!result.ok) return result;
    setFiles(current => sortFilesForTabs(current.map(file => file.name === oldName ? { ...file, name: result.name } : file)));
    if (activeFileName === oldName) setActiveFileName(result.name);
    if (previewEntry === oldName) setPreviewEntry(isHtmlFile(result.name) ? result.name : 'index.html');
    return result;
  }

  function deleteFile(name) {
    if (name === 'index.html') return { ok: false, error: 'Keep index.html as your starting page.' };
    setFiles(current => current.filter(file => file.name !== name));
    if (activeFileName === name) setActiveFileName('index.html');
    if (previewEntry === name) setPreviewEntry('index.html');
    return { ok: true };
  }

  function reset() {
    setFiles(starterFiles);
    setSettledFiles(starterFiles);
    setActiveFileName('index.html');
    setPreviewEntry('index.html');
    setEditorTitle('Pixel studio');
    setPreviewVersion(value => value + 1);
    setNotice('Fresh canvas. Try something new!');
  }

  return <div className="landing-live-workspace">
    <div className="landing-demo-toolbar"><span>No account needed. Changes here are just for fun.</span><button type="button" className="landing-text-button" onClick={reset}>Reset demo</button></div>
    <Workspace type="html" data={{
      workspaceActive: active,
      editorTitle, setEditorTitle, editorReady: true, files, activeFileName, setActiveFileName,
      entryFile: 'index.html', previewVersion, previewRef, liveCode, canvasWidth: 420, canvasHeight: 420,
      addFile, renameFile, deleteFile,
      updateFileContent: (name, content) => setFiles(current => current.map(file => file.name === name ? { ...file, content } : file)),
      setSaveProjectError: setNotice, setSaveProjectStatus: setNotice,
      saveFromShortcut: () => setNotice('This is a temporary playground. Open the full editor to save a program.'),
    }} />
    <div className="project-action-bar">
      <div className="project-action-right">
        <RestartButton restartProgram={() => {
          setSettledFiles(files);
          setPreviewVersion(version => version + 1);
        }} />
      </div>
    </div>
    <p className="landing-demo-notice" role="status">{notice || 'Tip: select style.css and click a color to try the color picker.'}</p>
  </div>;
}

const sketches = {
  pjs: `///renderer:pjs
// Paddle garden: move your mouse to bounce the ball.
var x = 210, y = 100, vx = 3, vy = 3, score = 0;
draw = function () {
  background(24, 39, 48);
  noStroke();
  fill(152, 211, 157);
  rect(mouseX - 45, 365, 90, 12, 6);
  x += vx; y += vy;
  if (x < 12 || x > 408) { vx = -vx; }
  if (y < 12) { vy = -vy; }
  if (vy > 0 && y > 353 && y < 373 && abs(x - mouseX) < 55) {
    vy = -abs(vy); score++;
  }
  if (y > 430) { y = 60; score = 0; }
  fill(248, 197, 112);
  ellipse(x, y, 24, 24);
  fill(225, 238, 229);
  textSize(18);
  text("Bounces: " + score, 20, 30);
  textSize(12);
  text("Move your mouse to catch the ball", 20, 405);
};`,
  p5: `///renderer:p5
// Click to plant flowers. Try changing petal size or colors.
const flowers = [{x: 210, y: 190, color: 180}];
function setup() { createCanvas(420, 420); }
function mousePressed() {
  if (mouseX >= 0 && mouseX < width && mouseY >= 0 && mouseY < height) {
    flowers.push({x: mouseX, y: mouseY, color: random(100, 245)});
  }
}
function draw() {
  background(235, 242, 222);
  for (const flower of flowers) {
    stroke(85, 140, 95); strokeWeight(3);
    line(flower.x, flower.y, flower.x, height);
    noStroke(); push(); translate(flower.x, flower.y);
    rotate(sin(frameCount * 0.02) * 0.15);
    fill(flower.color, 140, 185);
    for (let i = 0; i < 6; i++) {
      ellipse(20, 0, 32, 22); rotate(TWO_PI / 6);
    }
    fill(248, 204, 100); circle(0, 0, 18); pop();
  }
  fill(45, 85, 55); noStroke(); textSize(14);
  text('Click anywhere to plant a flower', 20, 30);
}`,
  ctx2d: `///renderer:ctx2d
// Neon mountain drive. Change speed or colors to remix it.
let time = 0;
const speed = 3;
function draw() {
  ctx.fillStyle = '#17172e'; ctx.fillRect(0, 0, width, height);
  const sun = ctx.createLinearGradient(0, 70, 0, 210);
  sun.addColorStop(0, '#f8cd86'); sun.addColorStop(1, '#db70b0');
  ctx.fillStyle = sun;
  ctx.beginPath(); ctx.arc(210, 140, 65, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#363252'; ctx.beginPath(); ctx.moveTo(0, 235);
  for (let x = 0; x <= width; x += 20) {
    ctx.lineTo(x, 210 - Math.abs(Math.sin(x * 0.018)) * 55);
  }
  ctx.lineTo(width, 250); ctx.lineTo(0, 250); ctx.fill();
  ctx.strokeStyle = '#bb79c2'; ctx.lineWidth = 1;
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath(); ctx.moveTo(210, 240);
    ctx.lineTo(210 + i * 110, 420); ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const depth = ((i * 16 + time) % 180) / 180;
    const y = 240 + depth * depth * 180;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(420, y); ctx.stroke();
  }
  ctx.fillStyle = '#efe4ff'; ctx.font = '14px system-ui';
  time += speed * 0.2; requestAnimationFrame(draw);
}
draw();`,
};

function SketchDemo({ initialRenderer, active }) {
  const [previewVersion, setPreviewVersion] = useState(0);
  const [renderer, setRenderer] = useState(initialRenderer);
  const [source, setSource] = useState(sketches[initialRenderer]);
  const [settled, setSettled] = useState(source);
  const [title, setTitle] = useState({ pjs: 'Paddle garden', p5: 'Plant a little garden', ctx2d: 'Neon mountain drive' }[initialRenderer]);
  const [notice, setNotice] = useState('Play in the preview, or change the code to make it yours.');
  const previewRef = useRef(null);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(source), 350);
    return () => clearTimeout(timer);
  }, [source]);
  const code = useMemo(() => ({ format: 'single', source: buildJs(420, 420, title, settled) }), [settled, title]);
  return <div className="landing-live-workspace">
    <div className="landing-demo-toolbar"><span>A live sketch you can change.</span><button type="button" className="landing-text-button" onClick={() => { setSource(sketches[renderer]); setSettled(sketches[renderer]); }}>Reset demo</button></div>
    <Workspace type="js" data={{ workspaceActive: active, editorTitle: title, setEditorTitle: setTitle, editorReady: true, editedSource: source, setEditedSource: setSource,
      previewRef, previewVersion, liveCode: code, canvasWidth: 420, canvasHeight: 420, jsRenderer: renderer,
      changeJsRenderer: next => { setRenderer(next); setSource(sketches[next]); setSettled(sketches[next]); },
      setSaveProjectError: setNotice, setSaveProjectStatus: () => {}, saveFromShortcut: () => setNotice('Open the full editor to save your sketch.'),
    }} />
    <div className="project-action-bar">
      <div className="project-action-right">
        <RestartButton restartProgram={() => {
          setSettled(source);
          setPreviewVersion(version => version + 1);
        }} />
      </div>
    </div>
    <p className="landing-demo-notice" role="status">{notice}</p>
  </div>;
}

export default function LiveEditor() {
  const [type, setType] = useState('html');
  const [preloaded, setPreloaded] = useState(['html']);

  useEffect(() => {
    // Let HTML paint first, then warm every runtime without waiting for a click.
    const timers = ['pjs', 'p5', 'ctx2d'].map((id, index) => window.setTimeout(() => {
      setPreloaded(current => current.includes(id) ? current : [...current, id]);
    }, 200 * (index + 1)));
    return () => timers.forEach(timer => window.clearTimeout(timer));
  }, []);

  function selectType(id) {
    setPreloaded(current => current.includes(id) ? current : [...current, id]);
    setType(id);
  }

  return <>
    <div className="playground-types" aria-label="Example code type">
      {[['html', 'HTML / CSS / JS'], ['pjs', 'Processing.js'], ['p5', 'p5.js'], ['ctx2d', 'Canvas 2D']].map(([id, label]) => <button type="button" key={id} aria-pressed={type === id} onClick={() => selectType(id)}>{label}</button>)}
    </div>
    <div className="playground-demo-panels">
      {preloaded.map(id => <div key={id} className={`playground-demo-panel${type === id ? ' is-active' : ''}`} aria-hidden={type !== id} inert={type !== id}>
        {id === 'html' ? <HtmlDemo active={type === id} /> : <SketchDemo initialRenderer={id} active={type === id} />}
      </div>)}
    </div>
  </>;
}