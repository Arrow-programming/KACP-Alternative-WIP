export async function saveProjectSettings(client, project, session, settings) {
  const { data, error } = await client.from('projects')
    .update({
      title: settings.title,
      is_published: settings.is_published,
      canvas_width: settings.canvas_width,
      canvas_height: settings.canvas_height,
    })
    .eq('id', project.id)
    .eq('author_id', session.user.id)
    .select('id,title,is_published,canvas_width,canvas_height')
    .maybeSingle();

  if (error) {
    if (/canvas_(width|height)/i.test(error.message) && /schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        'Canvas settings are unavailable because the database migration has not been applied or its schema cache has not refreshed.',
      );
    }
    throw new Error(error.message);
  }
  if (!data) throw new Error('The project settings could not be saved.');
  return data;
}
