/**
 * Loading placeholder.
 * @module components/ProfileSkeleton
 */
import '../styles/profile-skeleton.css';
import ProfileProjectsSkeleton from './ProfileProjectsSkeleton';

/**
 * Placeholder for a profile page.
 * @function ProfileSkeleton
 * @memberof module:components/ProfileSkeleton~
 */
export default function ProfileSkeleton() {
  return (
    <main className="profile-page profile-skeleton" aria-busy="true" aria-label="Loading profile">
      <section className="profile-wrapper" aria-hidden="true">
        <section className="profile-hero">
          <div className="profile-avatar-large profile-skeleton-avatar loading" />
          <div className="profile-details profile-skeleton-details">
            <div className="profile-skeleton-name loading" />
            <div className="profile-skeleton-bio loading" />
            <div className="profile-skeleton-bio profile-skeleton-short loading" />
            <div className="profile-subscribing">
              <div className="profile-skeleton-stat loading" />
              <div className="profile-skeleton-button loading" />
            </div>
          </div>
        </section>
        <section className="profile-projects">
          <div className="section-heading">
            <div className="profile-skeleton-heading loading" />
          </div>
          <ProfileProjectsSkeleton />
        </section>
      </section>
    </main>
  );
}