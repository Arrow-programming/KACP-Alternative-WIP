import { imageUploadTarget, putSignedImage } from './signedImageUpload';
import { apiPost } from './api';

export { imageUploadTarget, putSignedImage };

// Uploads an image Blob through the local Vite proxy in development, directly in production.
// kind: 'thumbnails' | 'avatars'
export async function uploadImage(kind, blob, session) {
  const { data, error } = await apiPost("/api/post-generate-upload-url-reqauth", { kind, type: blob.type, size: blob.size }, session);
  if (error) throw new Error(error.message || 'Could not get an upload URL.');
  return putSignedImage(data, blob);
}

export async function uploadDataUrl(kind, dataUrl, session) {
  const blob = await (await fetch(dataUrl)).blob();
  return uploadImage(kind, blob, session);
}
