import { getCanvasDimension } from './canvasDimensions';
import { putProjectCode, storedCodeMetadata } from './project-storage';
import { apiPost } from './api';

export async function saveProjectSettings(project, session, settings) {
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

  const codeMetadata = isStored ? null : storedCodeMetadata(updatedCode);
  const { data, error } = await apiPost('/api/post-proj-settings-reqauth', {
    title: settings.title,
    isPublished: settings.is_published,
    tag: settings.tag,
    projectId: project.id,
    userId: session.user.id,
    codeMetadata,
  }, session);

  if (error) throw new Error(error.message);
  if (!data) throw new Error('The project settings could not be saved.');
  return {
    ...data,
    canvas_width: settings.canvas_width,
    canvas_height: settings.canvas_height,
    ...(isStored ? {} : { code_storage: 'spektor' }),
  };
}
