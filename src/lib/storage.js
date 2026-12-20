import { supabase } from './supabase';
import { imageUploadTarget, putSignedImage } from './signedImageUpload';

export { imageUploadTarget, putSignedImage };

// Uploads an image Blob through the local Vite proxy in development, directly in production.
// kind: 'thumbnails' | 'avatars'
export async function uploadImage(kind, blob) {
  const { data, error } = await supabase.functions.invoke('s3-upload-url', {
    body: { kind, contentType: blob.type, size: blob.size },
  });
  if (error) throw new Error(error.message || 'Could not get an upload URL.');
  return putSignedImage(data, blob);
}

export async function uploadDataUrl(kind, dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  return uploadImage(kind, blob);
}
