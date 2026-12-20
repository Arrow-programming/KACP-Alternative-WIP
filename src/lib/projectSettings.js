import { putProjectCode, storedCodeMetadata } from './project-storage';

export async function saveProjectSettings(client, project, session, settings) {
  const updatedCode = {
    ...project.code,
    canvasWidth: settings.canvas_width,
    canvasHeight: settings.canvas_height,
  };
  await putProjectCode(project.id, updatedCode, session);

  const { data, error } = await client.from('projects')
    .update({
      title: settings.title,
      is_published: settings.is_published,
      code: storedCodeMetadata(updatedCode),
    })
    .eq('id', project.id)
    .eq('author_id', session.user.id)
    .select('id,title,is_published')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error('The project settings could not be saved.');
  return {
    ...data,
    canvas_width: settings.canvas_width,
    canvas_height: settings.canvas_height,
    code_storage: 'spektor',
  };
}
