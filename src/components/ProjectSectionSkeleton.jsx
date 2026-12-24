import '../styles/project-skeleton.css';

export default function ProjectSectionSkeleton({ cards = false, label = 'Loading comments' }) {
  return (
    <div className={cards ? 'project-grid project-section-skeleton' : 'project-section-skeleton'} aria-busy="true" aria-label={label} role="status">
      {Array.from({ length: 3 }, (_, index) => (
        <div className={cards ? 'project-card project-skeleton-card' : 'project-skeleton-comment'} key={index} aria-hidden="true">
          <div className={`loading ${cards ? 'project-card-preview' : 'project-skeleton-avatar'}`} />
          <div className="project-skeleton-lines">
            <div className="loading project-skeleton-line" />
            <div className="loading project-skeleton-line" />
            {!cards && <div className="loading project-skeleton-line" />}
          </div>
        </div>
      ))}
    </div>
  );
}