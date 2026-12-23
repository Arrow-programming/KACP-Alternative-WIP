import { getJsRenderer } from './JSCodeBuilder.js';

export const documentationSections = [
  { id: 'processingjs', label: 'ProcessingJS', available: true },
  { id: 'p5js', label: 'p5.js' },
  { id: 'html', label: 'HTML' },
  { id: 'css', label: 'CSS' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'glsl', label: 'GLSL / Shaders' },
];

const SECTION_STORAGE_KEY = 'clovercode:documentation-section';

export function readDocumentationSection() {
  try {
    const saved = globalThis.sessionStorage?.getItem(SECTION_STORAGE_KEY);
    if (documentationSections.some(section => section.id === saved)) return saved;
  } catch { /* Storage may be disabled. */ }
  return 'processingjs';
}

export function rememberDocumentationSection(id) {
  if (!documentationSections.some(section => section.id === id)) return;
  try { globalThis.sessionStorage?.setItem(SECTION_STORAGE_KEY, id); }
  catch { /* Navigation must work even when storage is disabled. */ }
}

export function getDocumentationSection(project, { renderer, activeFileName } = {}) {
  const code = project?.code;
  const type = String(project?.type ?? project?.language ?? '').toLowerCase();
  if (type === 'shader' || type === 'glsl' || code?.kind === 'shader') return 'glsl';
  const source = typeof code === 'string' ? code : code?.source ?? '';
  const isWrapped = code?.format === 'single' && /processing\.js|runPJS\(Program\)/.test(source);
  const isJs = ['js', 'pjs', 'processingjs', 'p5', 'p5js'].includes(type)
    || code?.format === 'pjs' || isWrapped;
  if (isJs) {
    if (renderer) return renderer === 'pjs' ? 'processingjs' : 'p5js';
    if (isWrapped || type === 'pjs' || type === 'processingjs') return 'processingjs';
    return getJsRenderer(source) === 'pjs' ? 'processingjs' : 'p5js';
  }
  const file = activeFileName ?? code?.entry ?? '';
  if (/\.css$/i.test(file) || type === 'css') return 'css';
  if (/\.(?:js|mjs|cjs)$/i.test(file) || type === 'javascript') return 'javascript';
  return 'html';
}