/**
 * Uploading images to signed URLs.
 * @module lib/signedImageUpload
 */
const IMAGE_STORAGE_ORIGIN = 'https://storage.clovercode.org';
const LEGACY_IMAGE_STORAGE_ORIGIN = 'https://storage.64-130-34-143.sslip.io';

/**
 * In development, rewrites known storage hosts to the Vite proxy to avoid CORS errors.
 * @param {string} uploadUrl
 * @param {boolean} [isDev]
 * @returns {string}
 */
export function imageUploadTarget(uploadUrl, isDev = import.meta.env?.DEV) {
  const signedUrl = new URL(uploadUrl);
  if (isDev) {
    if (signedUrl.origin === IMAGE_STORAGE_ORIGIN) {
      return `/__s3-upload${signedUrl.pathname}${signedUrl.search}`;
    }
    if (signedUrl.origin === LEGACY_IMAGE_STORAGE_ORIGIN) {
      return `/__s3-upload-legacy${signedUrl.pathname}${signedUrl.search}`;
    }
  }
  return signedUrl.href;
}

/**
 * PUTs an image to its signed URL.
 * @param {Object} data `uploadUrl` and `publicUrl`.
 * @param {Blob} blob
 * @param {Object} [options] `isDev` and `request`, replaceable in tests.
 * @returns {Promise<string>} The public URL.
 * @throws {Error} If the URLs are missing or the upload fails.
 */
export async function putSignedImage(data, blob, { isDev = import.meta.env?.DEV, request = fetch } = {}) {
  if (typeof data?.uploadUrl !== 'string' || typeof data?.publicUrl !== 'string') {
    throw new Error('The image upload returned an invalid URL.');
  }

  const response = await request(imageUploadTarget(data.uploadUrl, isDev), {
    method: 'PUT',
    headers: { 'Content-Type': blob.type },
    body: blob,
  });
  if (!response.ok) throw new Error(`Image upload failed (${response.status}).`);
  return data.publicUrl;
}
