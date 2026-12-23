/**
 * Image uploads.
 * @module lib/storage
 */
import { imageUploadTarget, putSignedImage } from './signedImageUpload';
import { contentRequest } from './content-api';

export { imageUploadTarget, putSignedImage };

/**
 * Uploads an image and returns its public URL. Asks the content API for a signed
 * upload URL (requires a signed-in user), then PUTs the file to it.
 *
 * @param {'thumbnails'|'avatars'} kind Which image collection to upload to.
 * @param {Blob} blob The image; its type and size are sent to the API.
 * @returns {Promise<string>} Public URL of the uploaded image.
 * @throws {Error} If the user is signed out or either request fails.
 */
export async function uploadImage(kind, blob) {
  const data = await contentRequest('/api/v2/images/uploads', {
    method: 'POST', body: { kind, contentType: blob.type, size: blob.size },
  });
  return putSignedImage(data, blob);
}

/**
 * Same as {@link uploadImage}, for a data URL (such as a canvas screenshot).
 *
 * @param {'thumbnails'|'avatars'} kind
 * @param {string} dataUrl
 * @returns {Promise<string>} Public URL of the uploaded image.
 */
export async function uploadDataUrl(kind, dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  return uploadImage(kind, blob);
}
