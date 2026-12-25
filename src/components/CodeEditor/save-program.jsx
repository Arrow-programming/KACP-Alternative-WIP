/**
 * Saving a program.
 * @module components/CodeEditor/save-program
 */
import { deleteProjectCode, putProjectCode, storedCodeMetadata } from '../../lib/project-storage';
import { shareProjectCode } from '../../lib/sharedCode';
import { getCanvasDimension } from '../../lib/canvasDimensions';
import { contentId, contentRequest } from '../../lib/content-api';
/**
 * Captures a thumbnail, uploads the code and updates Supabase. Creates a new project for a
 * spin-off or a first save. Errors are reported through the setters, not thrown.
 * @param {Object} data Session, project, editor contents and state setters. `shouldSaveAsSpinOff` makes a copy.
 * @returns {Promise<void>}
 * @function saveProgram
 * @memberof module:components/CodeEditor/save-program~
 */
export default async function saveProgram(data) {

  let session = data.session;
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

  const setSavingProject = data.setSavingProject;
  const setSaveProjectError = data.setSaveProjectError;
  const setSaveProjectStatus = data.setSaveProjectStatus;
  const setProject = data.setProject;
  const uploadThumbnail = data.uploadThumbnail;
  const navigate = data.navigate;
  const setEditorTitle = data.setEditorTitle;
  const projectType = project.type
    ?? (project.code?.kind === 'shader'
      ? 'shader'
      : project.code?.format === 'multifile'
        ? 'html'
        : project.code?.format === 'pjs'
          || (project.code?.format === 'single'
            && typeof project.code.source === 'string'
            && (/processing\.js/.test(project.code.source) || /runPJS\(Program\)/.test(project.code.source)))
          ? 'js'
          : 'html');

  const canvasWidth = getCanvasDimension(project.canvas_width ?? project.code?.canvasWidth);
  const canvasHeight = getCanvasDimension(project.canvas_height ?? project.code?.canvasHeight);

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
    // Get the latest session right before saving (this refreshes an expired token).
    const { data: auth, error: authError } = await supabase.auth.getSession();
    if (authError || !auth.session) {
      throw new Error('Your login session could not be refreshed. Keep this tab open, log in again in another tab, then save.');
    }
    session = auth.session;

    const capturedThumbnail = await previewRef.current?.captureThumbnail();
    if (!capturedThumbnail) throw new Error('Could not capture the program preview.');
    const thumbnail = await uploadThumbnail('thumbnails', capturedThumbnail);
    let title = editorTitle.trim() || project.title;

    const code = projectType === 'js'
      ? { format: 'pjs', source: editedSource, thumbnail, canvasWidth, canvasHeight }
      : Array.isArray(editedFiles) && editedFiles.length > 0
        ? {
            format: 'multifile',
            ...(projectType === 'shader' ? { kind: 'shader' } : {}),
            ...(projectType === 'shader'
              ? { shaderBufferOptions: data.shaderBufferOptions ?? {} }
              : {}),
            entry: entryFile,
            files: editedFiles.map(file => ({ name: file.name, content: file.content })),
            thumbnail,
            canvasWidth,
            canvasHeight,
          }
        : { ...liveCode, thumbnail, canvasWidth, canvasHeight };
    const codeMetadata = storedCodeMetadata(code);

    /**
     * Uploads code and creates the project with draft settings. Removes the upload if the insert fails.
     * @param {Object} fields Extra columns, such as `title`.
     * @returns {Promise<void>}
     * @function createProject
     * @memberof module:components/CodeEditor/save-program~
     */
    async function createProject(fields) {
      const id = crypto.randomUUID();
      await putProjectCode(id, code, session);
      const { data: created, error: insertError } = await supabase.from('projects')
        .insert({ ...fields, id, author_id: session.user.id,
          code: codeMetadata,
          ...(project.newly_made && !shouldSaveAsSpinOff && project.tags !== undefined ? { tags: project.tags } : {}),
          is_published: project.newly_made && !shouldSaveAsSpinOff ? Boolean(project.is_published) : false,
          is_hidden: project.newly_made && !shouldSaveAsSpinOff ? Boolean(project.is_hidden) : false })
        .select('id')
        .single();
      if (insertError || !created) {
        try { await deleteProjectCode(id, session); }
        catch (cleanupError) { console.warn('Project code cleanup failed:', cleanupError); }
        throw new Error(insertError?.message || 'Could not create the project.');
      }
      if (!(project.newly_made && !shouldSaveAsSpinOff && project.is_published)) {
        await shareProjectCode(supabase, created.id, code);
      }
      if (project.newly_made && !shouldSaveAsSpinOff) {
        const failed = [];
        const recipients = new Map((project.pendingContributors ?? []).map(profile => [profile.id, profile]));
        for (const profile of recipients.values()) {
          if (profile.id === session.user.id) continue;
          try {
            await contentRequest(`/api/v2/projects/${contentId(created.id)}/invitations`, {
              method: 'POST', session, body: { recipientId: profile.id },
            });
          } catch (inviteError) {
            console.warn('Contributor invitation failed:', inviteError);
            failed.push(`@${profile.username}`);
          }
        }
        if (failed.length) {
          window.alert(`Your program was saved, but invitations could not be sent to ${failed.join(', ')}. Please invite them again from Manage contributors.`);
        }
      }
      navigate(`/project/${created.id}`);
    }
    
    if (shouldSaveAsSpinOff) {
      setSaveProjectError('');
      if (/^Spin-off of "(.*)"$/.test(project.title)) title = project.title;
      else title = `Spin-off of "${project.title}"`;
      setEditorTitle(title);
      await createProject({ parent_project_id: project.id, title });
      return;
    }

    const updatedAt = new Date().toISOString();
    let savedUpdatedAt = updatedAt;

    if (project.newly_made) {
      await createProject({ title });
      return;
    } else {
      await putProjectCode(project.id, code, session);
      if (!project.is_published) await shareProjectCode(supabase, project.id, code);
      const { data: updated, error: updateError } = await supabase.from('projects')
        .update({
          title,
          code: codeMetadata,
          updated_at: updatedAt,
        })
        .eq('id', project.id)
        .eq('author_id', session.user.id)
        .select('id,updated_at')
        .maybeSingle();
      if (updateError) throw new Error(updateError.message);
      if (!updated) throw new Error('The program was saved, but its details could not be updated.');
      savedUpdatedAt = updated.updated_at ?? updatedAt;
    }

    setProject(current => ({
      ...current,
      title,
      code,
      type: projectType,
      code_storage: 'spektor',
      canvas_width: canvasWidth,
      canvas_height: canvasHeight,
      updated_at: savedUpdatedAt,
    }));
    setSaveProjectStatus('Saved!');
  } catch (saveError) {
    setSaveProjectError(saveError instanceof Error ? saveError.message : String(saveError));
  } finally {
    setSavingProject(false);
  }
}
