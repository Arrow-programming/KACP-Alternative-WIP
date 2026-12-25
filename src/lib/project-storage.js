/**
 * Reading and writing program code in Spektor.
 * @module lib/project-storage
 */
const STORAGE_BASE = (
  import.meta.env?.VITE_PROJECT_STORAGE_URL
  || (import.meta.env?.DEV ? '/__project-storage' : 'https://storage.clovercode.org')
).replace(/\/$/, '');
const STORAGE_MARKER = 'spektor-v1';

/**
 * Whether a project's `code` column is only a marker, with the real code in Spektor.
 *
 * @param {object} [code]
 * @returns {boolean}
 */
export function isStoredProject(code) {
  return code?._code_storage === STORAGE_MARKER;
}

/**
 * Builds the small object saved in Supabase in place of the program code.
 *
 * @param {Object} code Only `code.thumbnail` is kept.
 * @returns {{_code_storage: string, thumbnail: string|null}}
 */
export function storedCodeMetadata(code) {
  return { _code_storage: STORAGE_MARKER, thumbnail: code.thumbnail ?? null };
}

/**
 * Authenticated storage URL of a project's code.json.
 *
 * @param {string} projectId
 * @returns {string}
 */
function objectPath(projectId) {
  return `${STORAGE_BASE}/api/v1/storage/objects/projects/${encodeURIComponent(projectId)}/code.json`;
}

/**
 * Turns a failed storage response into an Error with a `status` property.
 *
 * @param {Response} response
 * @returns {Promise<Error>}
 */
async function storageError(response) {
  const detail = await response.json().catch(() => null);
  const error = new Error(detail?.error || `Project storage request failed (${response.status}).`);
  error.status = response.status;
  return error;
}

/**
 * Saves a project's code to storage, replacing what was there.
 *
 * @param {string} projectId
 * @param {object} code
 * @param {{access_token: string}} session Supabase session.
 * @returns {Promise<void>}
 * @throws {Error} If signed out or the request fails.
 */
export async function putProjectCode(projectId, code, session) {
  if (!session?.access_token) throw new Error('Sign in before saving this program.');
  const response = await fetch(objectPath(projectId), {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(code),
  });
  if (!response.ok) throw await storageError(response);
}

/**
 * Returns a project's code. Projects not stored in Spektor return their inline
 * `code`. Published projects use the public endpoint; others need a session.
 *
 * @param {{id: string, code: object, is_published: boolean}} project
 * @param {{access_token: string}|null} [session]
 * @returns {Promise<object>}
 * @throws {Error} If a session is required but missing, or the request fails.
 */
export async function getProjectCode(project, session) {
  if (!isStoredProject(project.code)) return project.code;

  const isPublic = project.is_published;
  if (!isPublic && !session?.access_token) throw new Error('Sign in to open this project.');
  const path = isPublic
    ? `${STORAGE_BASE}/api/v1/storage/public/projects/${encodeURIComponent(project.id)}/code`
    : objectPath(project.id);
  const response = await fetch(path, {
    headers: isPublic ? {} : { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok) throw await storageError(response);
  return response.json();
}

/**
 * Public code of a published project, by ID alone, so it can be requested early.
 *
 * @param {string} projectId
 * @returns {Promise<object>}
 * @throws {Error} If the request fails, including for unpublished projects.
 */
export function getPublishedProjectCode(projectId) {
  return getProjectCode({ id: projectId, code: { _code_storage: STORAGE_MARKER }, is_published: true });
}

/**
 * Deletes a project's stored code. A 404 counts as success. Without a session it
 * does nothing and does not throw.
 *
 * @param {string} projectId
 * @param {{access_token: string}|null} [session]
 * @returns {Promise<void>}
 */
export async function deleteProjectCode(projectId, session) {
  if (!session?.access_token) return;
  const response = await fetch(objectPath(projectId), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok && response.status !== 404) throw await storageError(response);
}
