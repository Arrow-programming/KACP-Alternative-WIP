/**
 * Documentation language tabs.
 * @module components/DocumentationSections
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ProcessingDocumentation from './ProcessingDocumentation';
import { documentationSections, readDocumentationSection, rememberDocumentationSection } from '../lib/documentationSections';
import '../styles/documentation.css';

// each library owns its reference and example rendering
const sectionComponents = {
  processingjs: ProcessingDocumentation,
};

/**
 * Tabs are links on the docs pages and buttons when embedded in an editor.
 * @param {Object} props `initialSection`, `sectionId`, `entryId` and optional `showNavigation`.
 * @function DocumentationSections
 * @memberof module:components/DocumentationSections~
 */
export default function DocumentationSections({ initialSection, sectionId, entryId, showNavigation = true }) {
  const [selected, setSelected] = useState(() => initialSection ?? readDocumentationSection());
  const current = sectionId ?? selected;
  const section = documentationSections.find(item => item.id === current);
  const SectionDocumentation = sectionComponents[current];
  useEffect(() => {
    if (sectionId) rememberDocumentationSection(sectionId);
  }, [sectionId]);
  if (!section) return <section className="processing-docs">
    <h1>Documentation section not found</h1><Link to="/docs">Browse documentation</Link>
  </section>;

  if (entryId && SectionDocumentation) return <SectionDocumentation entryId={entryId} />;

  return <div className="documentation-sections">
    <h2>Documentation</h2>
    {showNavigation && <nav className="docs-section-nav" aria-label="Documentation languages">
      {documentationSections.map(item => sectionId ? (
        <Link key={item.id} to={`/docs/${item.id}`} aria-current={current === item.id ? 'page' : undefined}>
          {item.label}
        </Link>
      ) : (
        <button key={item.id} type="button" aria-pressed={current === item.id}
          onClick={() => {
            setSelected(item.id);
            rememberDocumentationSection(item.id);
          }}>{item.label}</button>
      ))}
    </nav>}
    {SectionDocumentation ? <SectionDocumentation entryId={entryId} /> : (
      <section className="processing-docs" aria-label={`${section.label} documentation`}>
        <h2>{section.label}</h2>
        <p className="docs-callout">In development</p>
        <p>{section.label} documentation and interactive examples are in development right now.</p>
      </section>
    )}
  </div>;
}