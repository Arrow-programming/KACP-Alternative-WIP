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

## Project storage

New saves upload thumbnails and code to the storage server. Supabase keeps the project ID, owner, title, publication setting, and thumbnail URL. Older projects without a storage marker still load their code from Supabase; saving one moves its code to storage. The default storage endpoint is `https://storage.64-130-34-143.sslip.io`; set `VITE_PROJECT_STORAGE_URL` to use another endpoint during development. A failed upload stops the save without writing code to Supabase.

## Hosting deployment

The existing `deploy.yml` workflow continues to publish the GitHub Pages beta under `/KACP-Alternative-WIP/`. `deploy-clovercode.yml` builds separately with `DEPLOY_BASE_PATH=/` and uploads the result to CloverCode's Namecheap hosting account after each push to `main`. It can also be started manually from GitHub Actions.

Add the repository Actions secret `CLOVERCODE_FTPS_PASSWORD` with the password for the `githubactions@clovercode.org` FTP account. That account's home directory must be `public_html`. The deployment uses explicit FTP over TLS to `server210-2.web-hosting.com`, whose certificate matches that hostname, and never deletes existing remote files. The workflow uploads assets before HTML pages, so pages reference files already present on the host. Do not commit the password or put it in a workflow variable.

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
