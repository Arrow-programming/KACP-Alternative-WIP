
export default async function saveProgram(data) {

  const session = data.session;
  const project = data.project;
  const supabase = data.supabase;

  const editorReady = data.editorReady;
  const previewRef = data.previewRef;
  const editorTitle = data.editorTitle;
  const liveCode = data.liveCode;
  const editedSource = data.editedSource;
  const editedFiles = data.editedFiles;
  const entryFile = data.entryFile || 'index.html';
  const shouldSaveAsSpinOff = data.shouldSaveAsSpinOff;

  // Functions
  const setSavingProject = data.setSavingProject;
  const setSaveProjectError = data.setSaveProjectError;
  const setSaveProjectStatus = data.setSaveProjectStatus;
  const setProject = data.setProject;
  const hostDataUrl = data.hostDataUrl;
  const navigate = data.navigate;
  const setEditorTitle = data.setEditorTitle;
  const projectType = project.type
    ?? (project.code?.format === 'multifile'
      ? 'html'
      : project.code?.format === 'pjs'
        || (project.code?.format === 'single'
          && typeof project.code.source === 'string'
          && (/processing\.js/.test(project.code.source) || /runPJS\(Program\)/.test(project.code.source)))
        ? 'js'
        : 'html');


  if (!session) {
    setSaveProjectError('Sign in before saving this program.');
    return;
  }
  if (!editorReady) {
    setSaveProjectError('The program editor is still loading.');
    return;
  }

  setSavingProject(true);
  setSaveProjectError('');
  setSaveProjectStatus('');

  try {
    const capturedThumbnail = await previewRef.current?.captureThumbnail();
    if (!capturedThumbnail) throw new Error('Could not capture the program preview.');
    const thumbnail = await hostDataUrl('thumbnails', capturedThumbnail);
    let title = editorTitle.trim() || project.title;

    const code = projectType === 'js'
      ? { format: 'pjs', source: editedSource, thumbnail }
      : Array.isArray(editedFiles) && editedFiles.length > 0
        ? {
            format: 'multifile',
            entry: entryFile,
            files: editedFiles.map(file => ({ name: file.name, content: file.content })),
            thumbnail,
          }
        : { ...liveCode, thumbnail };

    if (shouldSaveAsSpinOff) {
      setSaveProjectError('');
      setSaveProjectStatus('Your changes have been saved as a new unpublished spin-off.');

      if (/^Spin-off of "(.*)"$/.test(project.title)) title = project.title;
      else title = `Spin-off of "${project.title}"`;
      setEditorTitle(title);
      const { data, error: insertError } = await supabase.from('projects')
        .insert({
          author_id: session.user.id,
          parent_project_id: project.id,
          title,
          code,
          is_published: false,
        })
        .select('id')
        .single();

      if (insertError) throw new Error(insertError.message);
      navigate(`/project/${data.id}`);
      return;
    }

    if (project.newly_made) {
      const { data, error } = await supabase.from('projects')
        .insert({
          author_id: session.user.id,
          title,
          code,
          is_published: false,
        })
        .select().single();
      if (error) throw new Error(`Couldn’t save project: ${error.message}`);
      navigate(`/project/${data.id}`);
      return;
    } else {
      const { data, error: updateError } = await supabase.from('projects')
        .update({ title, code, is_published: project.is_published })
        .eq('id', project.id)
        .eq('author_id', session.user.id)
        .select('id')
        .maybeSingle();

      if (updateError) throw new Error(updateError.message);
      if (!data) throw new Error('The program was not saved. You may not have permission to edit it.');
    }

    setProject(current => ({ ...current, title, code, type: projectType }));
    setSaveProjectStatus('Saved!');
  } catch (saveError) {
    console.log(saveError);
    setSaveProjectError(saveError instanceof Error ? saveError.message : String(saveError));
  } finally {
    setSavingProject(false);
  }
}