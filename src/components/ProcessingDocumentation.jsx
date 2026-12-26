/**
 * The ProcessingJS reference.
 * @module components/ProcessingDocumentation
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import DocumentationEditor from './DocumentationEditor';
import DocumentationIllustration from './DocumentationIllustration';
import { filterProcessingCategories, findProcessingEntry } from '../lib/processingDocs';
import '../styles/documentation.css';

/**
 * Searchable list, or one entry with its editable example.
 * @param {Object} props `entryId`.
 * @function ProcessingDocumentation
 * @memberof module:components/ProcessingDocumentation~
 */
export default function ProcessingDocumentation({ entryId }) {
  const [search, setSearch] = useState('');
  const categories = filterProcessingCategories(search);
  const item = findProcessingEntry(entryId);

  if (entryId && !item) {
    return (
      <section className="processing-docs">
        <h1>Documentation not found</h1>
        <p>That reference entry does not exist.</p>
        <Link to="/docs/processingjs">Browse ProcessingJS documentation</Link>
      </section>
    );
  }

  if (item) return <DocumentationEditor key={item.id} item={item} />;

  return (
    <section className="processing-docs" aria-label="ProcessingJS documentation">
      <header className="docs-header">
        <h2>ProcessingJS</h2>
        <Link to="/new/pjs" className="button-secondary">
          New ProcessingJS program
        </Link>
      </header>
      <p>
        New to JavaScript or ProcessingJS? Start with{' '}
        <a
          href="https://www.khanacademy.org/computing/computer-programming/programming"
          target="_blank"
          rel="noopener noreferrer"
        >
          Intro to JS: Drawing &amp; Animation
        </a>
        .
      </p>
      <label className="docs-search">
        Search the reference
        <input
          type="search"
          value={search}
          placeholder="Try ellipse, mouse, or color"
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <p role="status" className="docs-note">
        {categories.reduce((total, group) => total + group.entries.length, 0)} entries
      </p>
      <div className="docs-category-grid">
        {categories.map((group) => (
          <section key={group.id} className="docs-category">
            <h3>{group.title}</h3>
            <ul>
              {group.entries.map((reference) => (
                <li key={reference.id}>
                  <Link className="docs-reference-entry" to={`/docs/processingjs/${reference.id}`}>
                    <DocumentationIllustration entry={{ ...reference, categoryId: group.id }} />
                    <span>
                      <code>{reference.signature}</code>
                      <span className="docs-entry-description">{reference.description}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {group.related.length > 0 && (
              <p className="docs-note">
                See also: {group.related.join(', ')}.{' '}
                <a
                  href="https://processing.org/reference/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Processing reference
                </a>{' '}
                (API conventions may differ).
              </p>
            )}
          </section>
        ))}
      </div>
      {categories.length === 0 && (
        <p>No matching entries. Try another function name or category.</p>
      )}
      <footer className="docs-footer">
        <h3>Keep learning</h3>
        <p>
          This reference is not a complete JavaScript guide. Explore the{' '}
          <a
            href="https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide"
            target="_blank"
            rel="noopener noreferrer"
          >
            MDN JavaScript Guide
          </a>{' '}
          or the{' '}
          <a href="https://www.w3schools.com/js/" target="_blank" rel="noopener noreferrer">
            W3Schools JavaScript tutorial
          </a>
          .
        </p>
        <p>
          Clover documentation ·{' '}
          <a
            href={`${import.meta.env.BASE_URL}documentation-credits.txt`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Credits and license
          </a>
        </p>
      </footer>
    </section>
  );
}
