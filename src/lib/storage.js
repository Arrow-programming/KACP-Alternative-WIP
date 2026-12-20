import { supabase } from './supabase';

// Uploads an image Blob to the S3 bucket via a presigned URL and returns its public URL.
// kind: 'thumbnails' | 'avatars'
export async function uploadImage(kind, blob) {
  const { data, error } = await supabase.functions.invoke('s3-upload-url', {
    body: { kind, contentType: blob.type, size: blob.size },
  });
  if (error) throw new Error(error.message || 'Could not get an upload URL.');

  const res = await fetch(data.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': blob.type },
    body: blob,
  });
  if (!res.ok) throw new Error(`Upload failed (${res.status}).`);
  return data.publicUrl;
}

export async function uploadDataUrl(kind, dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  return uploadImage(kind, blob);
}
