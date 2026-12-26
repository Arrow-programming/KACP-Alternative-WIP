/**
 * Editable reference example.
 * @module components/DocumentationEditor
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import CodeEditor from './CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { processingCategories, processingExampleSource } from '../lib/processingDocs';

/**
 * @param {Object} props `item`, a ProcessingJS reference entry.
 * @function DocumentationEditor
 * @memberof module:components/DocumentationEditor~
 */
export default function DocumentationEditor({ item }) {
  const { session } = useAuth();
  const [draft, setProject] = useState(() => ({
    title: `${item.id} example`,
    code: processingExampleSource(item),
    type: 'js',
    newly_made: true,
    is_published: false,
  }));
  const project = { ...draft, author_id: session?.user.id };
  const category = processingCategories.find((group) => group.id === item.categoryId);

  const relatedEntries = category.entries.filter((other) => other.id !== item.id);

  return (
    <>
      <Link className="back-link" to="/docs/processingjs">
        All documentation
      </Link>
      <CodeEditor
        project={project}
        setProject={setProject}
        currentUserId={session?.user.id}
        documentation={item}
      />
      <nav className="docs-related" aria-label="Related reference entries">
        <h2>More in {category.title}</h2>
        {relatedEntries.map((other) => (
          <Link key={other.id} to={`/docs/processingjs/${other.id}`}>
            {other.signature}
          </Link>
        ))}
      </nav>
    </>
  );
}
