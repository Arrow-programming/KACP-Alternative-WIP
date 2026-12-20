/*
TO ADD LATER:
alter policy "Project owners can remove contributors"
on "public"."project_contributors"
to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1
    from public.projects
    where projects.id = project_contributors.project_id
      and projects.author_id = (select auth.uid())
  )
);



*/


export default function CollabButton({ userId, project, openCollab }) {
  if (!project) return null;
  if (project.newly_made) return null;
  if (userId !== project.author_id) return null;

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
