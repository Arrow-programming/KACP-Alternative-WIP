import { supabase } from './supabase';

const IMAGE_STORAGE_ORIGIN = 'https://storage.64-130-34-143.sslip.io';

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Could not read the image for upload.'));
        return;
      }
      const separator = reader.result.indexOf(',');
      if (separator === -1) {
        reject(new Error('Could not encode the image for upload.'));
        return;
      }
      resolve(reader.result.slice(separator + 1));
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read the image for upload.'));
    reader.readAsDataURL(blob);
  });
}

export function getUploadedImageUrl(data) {
  if (typeof data?.uploadUrl === 'string') {
    throw new Error('The image upload function is outdated. Its maintainer must deploy the server-side upload version.');
  }
  if (typeof data?.publicUrl !== 'string') throw new Error('The image upload returned no public URL.');
  return data.publicUrl;
}

// Uploads an image Blob to the S3 bucket via a presigned URL and returns its public URL.
// kind: 'thumbnails' | 'avatars'
export async function uploadImage(kind, blob) {
  const { data, error } = await supabase.functions.invoke('s3-upload-url', {
    body: {
      kind,
      contentType: blob.type,
      size: blob.size,
      fileBase64: await blobToBase64(blob),
    },
  });
  if (error) throw new Error(error.message || 'Could not upload the image.');
  if (typeof data?.uploadUrl === 'string') {
    if (import.meta.env?.DEV) {
      const signedUrl = new URL(data.uploadUrl);
      if (signedUrl.origin === IMAGE_STORAGE_ORIGIN) {
        const response = await fetch(`/__s3-upload${signedUrl.pathname}${signedUrl.search}`, {
          method: 'PUT',
          headers: { 'Content-Type': blob.type },
          body: blob,
        });
        if (!response.ok) throw new Error(`Image upload failed (${response.status}).`);
        if (typeof data.publicUrl !== 'string') throw new Error('The image upload returned no public URL.');
        return data.publicUrl;
      }
    }
  }
  return getUploadedImageUrl(data);
}

export async function uploadDataUrl(kind, dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  return uploadImage(kind, blob);
}
