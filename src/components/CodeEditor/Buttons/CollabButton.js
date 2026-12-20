/*
TO ADD LATER:
drop policy if exists "Project owners can remove contributors"
on "public"."project_contributors";

drop policy if exists "Contributors can remove themselves"
on "public"."project_contributors";

create policy "Contributors can remove themselves"
on "public"."project_contributors"
to authenticated
for delete
using (
  user_id = (select auth.uid())
);
*/


export default function CollabButton({ userId, project, openCollab }) {
  if (!project) return null;
  if (project.newly_made) return null;
  const isOwner = userId === project.author_id;
  const isContributor = Boolean(project.project_contributors?.some(
    contributor => contributor.user_id === userId
  ));
  if (!isOwner && !isContributor) return null;

  return (
    <button
      className="project-reload-action"
      type="button"
      aria-label="Manage contributors"
      title="Manage contributors"
      onClick={openCollab}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 19v-1.5A4.5 4.5 0 0 1 8 13h2a4.5 4.5 0 0 1 4.5 4.5V19" />
        <path d="M18 8v6M15 11h6" />
      </svg>
    </button>
  );
}
