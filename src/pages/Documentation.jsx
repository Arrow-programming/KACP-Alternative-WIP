import { Navigate, useParams } from 'react-router-dom';
import DocumentationSections from '../components/DocumentationSections';
import { readDocumentationSection } from '../lib/documentationSections';

export default function Documentation() {
  const { sectionId, entryId } = useParams();
  if (!sectionId) return <Navigate to={`/docs/${readDocumentationSection()}`} replace />;
  return <main className="project-page"><DocumentationSections sectionId={sectionId} entryId={entryId} /></main>;
}