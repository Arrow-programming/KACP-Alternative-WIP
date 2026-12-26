/**
 * Saving project settings.
 * @module lib/projectSettings
 */
import { getCanvasDimension } from './canvasDimensions';
import { putProjectCode, storedCodeMetadata } from './project-storage';
import { shareProjectCode } from './sharedCode';

/**
 * Saves title, visibility, tags and canvas size. Code is uploaded only if the size changed
 * or the project has not yet moved to Spektor. Only the author's row is updated.
 * @param {Object} client Supabase client.
 * @param {Object} project
 * @param {Object} session
 * @param {Object} settings `title`, `is_published`, `canvas_width`, `canvas_height` and optional `tags`.
 * @returns {Promise<Object>} The saved fields.
 * @throws {Error} If the upload or update fails.
 */
export async function saveProjectSettings(client, project, session, settings) {
  const isStored = project.code_storage === 'spektor';
  const dimensionsChanged = getCanvasDimension(project.canvas_width ?? project.code?.canvasWidth) !== settings.canvas_width
    || getCanvasDimension(project.canvas_height ?? project.code?.canvasHeight) !== settings.canvas_height;
  const shouldUploadCode = !isStored || dimensionsChanged;
  const updatedCode = shouldUploadCode
    ? {
        ...project.code,
        canvasWidth: settings.canvas_width,
        canvasHeight: settings.canvas_height,
      }
    : null;

  if (shouldUploadCode) await putProjectCode(project.id, updatedCode, session);

  const update = {
    title: settings.title,
    is_published: settings.is_published,
    ...(settings.is_hidden !== undefined ? { is_hidden: settings.is_hidden } : {}),
    updated_at: new Date().toISOString(),
    ...(settings.tags !== undefined ? { tags: settings.tags } : {}),
  };
  if (!isStored) update.code = storedCodeMetadata(updatedCode);

  const { data, error } = await client.from('projects')
    .update(update)
    .eq('id', project.id)
    .eq('author_id', session.user.id)
    .select('id,title,is_published,is_hidden,tags,updated_at')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error('The project settings could not be saved.');
  if (!settings.is_published) await shareProjectCode(client, project.id, updatedCode ?? project.code);
  return {
    ...data,
    canvas_width: settings.canvas_width,
    canvas_height: settings.canvas_height,
    ...(isStored ? {} : { code_storage: 'spektor' }),
  };
}
