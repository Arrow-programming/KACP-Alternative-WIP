/**
 * Loading placeholder.
 * @module components/ProfileProjectsSkeleton
 */
import '../styles/profile-skeleton.css';

/**
 * Placeholder for a profile's projects.
 * @function ProfileProjectsSkeleton
 * @memberof module:components/ProfileProjectsSkeleton~
 */
export default function ProfileProjectsSkeleton() {
  return (
    <div className="project-grid profile-skeleton" aria-busy="true" aria-label="Loading programs">
      {Array.from({ length: 8 }, (_, index) => (
        <article className="project-card" key={index} aria-hidden="true">
          <div className="project-card-preview loading" />
          <div className="project-card-details">
            <div className="profile-skeleton-title loading" />
            <div className="profile-skeleton-meta loading" />
          </div>
        </article>
      ))}
    </div>
  );
}