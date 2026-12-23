/**
 * Loading placeholder.
 * @module components/EditProfileSkeleton
 */
import '../styles/profile-skeleton.css';

/**
 * Placeholder while the edit profile page loads.
 * @function EditProfileSkeleton
 * @memberof module:components/EditProfileSkeleton~
 */
export default function EditProfileSkeleton() {
  return (
    <main className="profile-page profile-skeleton" aria-busy="true" aria-label="Loading profile settings">
      <section className="profile-form-card" aria-hidden="true">
        <div className="profile-form-heading">
          <div className="profile-skeleton-name loading" />
        </div>
        <div className="profile-info-wrapper">
          <div className="profile-avatar-large profile-skeleton-avatar loading" />
          <div className="profile-skeleton-fields">
            <div className="profile-field">
              <div className="profile-skeleton-meta loading" />
              <div className="profile-skeleton-input loading" />
            </div>
            <div className="profile-field">
              <div className="profile-skeleton-meta loading" />
              <div className="profile-skeleton-textarea loading" />
            </div>
          </div>
        </div>
        <div className="profile-form-actions">
          <div className="profile-skeleton-button loading" />
          <div className="profile-skeleton-button loading" />
        </div>
      </section>
    </main>
  );
}