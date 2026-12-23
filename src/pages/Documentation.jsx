/**
 * The /docs routes.
 * @module pages/Documentation
 */
import { Navigate, useParams } from 'react-router-dom';
import DocumentationSections from '../components/DocumentationSections';
import { readDocumentationSection } from '../lib/documentationSections';

/**
 * Redirects to the last viewed section if none is given.
 * @function Documentation
 * @memberof module:pages/Documentation~
 */
export default function Documentation() {
  const { sectionId, entryId } = useParams();
  if (!sectionId) return <Navigate to={`/docs/${readDocumentationSection()}`} replace />;
  return <main className="project-page"><DocumentationSections sectionId={sectionId} entryId={entryId} /></main>;
}