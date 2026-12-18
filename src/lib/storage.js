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

// Turns a data: URL (like the thumbnail capture returns) into a hosted URL.
// If the upload fails for any reason, falls back to the data URL so saving still works.
export async function hostDataUrl(kind, dataUrl) {
  try {
    const blob = await (await fetch(dataUrl)).blob();
    return await uploadImage(kind, blob);
  } catch (error) {
    console.warn('Image upload failed, storing it inline instead:', error);
    return dataUrl;
  }
}
