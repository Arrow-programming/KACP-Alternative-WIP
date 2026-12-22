import { imageUploadTarget, putSignedImage } from './signedImageUpload';
import { contentRequest } from './content-api';

export { imageUploadTarget, putSignedImage };

// Uploads an image Blob through the local Vite proxy in development, directly in production.
// kind: 'thumbnails' | 'avatars'
export async function uploadImage(kind, blob) {
  const data = await contentRequest('/api/v2/images/uploads', {
    method: 'POST', body: { kind, contentType: blob.type, size: blob.size },
  });
  return putSignedImage(data, blob);
}

export async function uploadDataUrl(kind, dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  return uploadImage(kind, blob);
}
