# CloverCode

A community coding project built with React, JavaScript, and Vite.

The project editor supports separate HTML, CSS, and JavaScript panes or a single HTML file containing all three.

## Development

Install dependencies and start the local development server:

```sh
npm install
npm run dev
```

Create a production build with `npm run build`, preview it with `npm run preview`, and run lint with `npm run lint`.

## Discussions

Run any unapplied SQL files in `supabase/migrations` in timestamp order in the Supabase SQL Editor. Role assignments are read-only to the app.

For adding badges (side not for Arrow). Find your account's user ID under Supabase Authentication > Users, then replace the placeholder below to give yourself both badges (not typical):

```sql
insert into public.project_moderators (user_id, role)
values
  ('YOUR_AUTH_USER_UUID', 'admin'),
  ('YOUR_AUTH_USER_UUID', 'moderator')
on conflict (user_id, role) do nothing;
```
