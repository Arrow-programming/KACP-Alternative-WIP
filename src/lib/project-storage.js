const STORAGE_BASE = (
  import.meta.env?.VITE_PROJECT_STORAGE_URL
  || (import.meta.env?.DEV ? '/__project-storage' : 'https://storage.clovercode.org')
).replace(/\/$/, '');
const STORAGE_MARKER = 'spektor-v1';

export function isStoredProject(code) {
  return code?._code_storage === STORAGE_MARKER;
}

export function storedCodeMetadata(code) {
  return { _code_storage: STORAGE_MARKER, thumbnail: code.thumbnail ?? null };
}

function objectPath(projectId) {
  return `${STORAGE_BASE}/api/v1/storage/objects/projects/${encodeURIComponent(projectId)}/code.json`;
}

async function storageError(response) {
  const detail = await response.json().catch(() => null);
  const error = new Error(detail?.error || `Project storage request failed (${response.status}).`);
  error.status = response.status;
  return error;
}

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

export async function deleteProjectCode(projectId, session) {
  if (!session?.access_token) return;
  const response = await fetch(objectPath(projectId), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!response.ok && response.status !== 404) throw await storageError(response);
}
