# KACL

A community coding project built with React, JavaScript, and Vite.

## Development

Install dependencies and start the local development server:

```sh
npm install
npm run dev
```

Create a production build with `npm run build`, preview it with `npm run preview`, and run lint with `npm run lint`.

## Discussions

Run `supabase/migrations/20261217000000_create_project_discussions.sql` in the Supabase SQL Editor.

Add moderators by inserting their Auth user IDs into `public.project_moderators` from the SQL Editor:

```sql
insert into public.project_moderators (user_id)
values ('AUTH_USER_UUID')
on conflict do nothing;
```
