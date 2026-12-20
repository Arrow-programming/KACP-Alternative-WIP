export function getUploadedImageUrl(data) {
  if (typeof data?.uploadUrl === 'string') {
    throw new Error('The image upload function is outdated. Its maintainer must deploy the server-side upload version.');
  }
  if (typeof data?.publicUrl !== 'string') throw new Error('The image upload returned no public URL.');
  return data.publicUrl;
}
