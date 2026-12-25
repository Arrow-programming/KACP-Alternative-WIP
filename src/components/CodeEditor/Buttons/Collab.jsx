/**
 * Manage contributors.
 * @module components/CodeEditor/Collab
 */

import { useState, useEffect } from 'react';
import { useAuth } from '../../../lib/AuthContext';
import CollabModal from "../Modals/CollabModal";
import { supabase } from '../../../lib/supabase';
import { contentId, contentRequest } from '../../../lib/content-api';



/**
 * Renders contributor management for owners and contributors.
 * @param {Object} props
 * @function Collab
 * @memberof module:components/CodeEditor/Collab~
 * @returns {JSX.Element|null}
 */
export default function Collab({ project, setProject }) {
  const { session } = useAuth();
  const [collabOpen, setCollabOpen] = useState(false);
  const [contributorUsername, setContributorUsername] = useState('');
  const [contributorSuggestions, setContributorSuggestions] = useState([]);
  const [contributorSuggestionIndex, setContributorSuggestionIndex] = useState(0);
  const [contributorLookupError, setContributorLookupError] = useState('');
  const [contributors, setContributors] = useState([]);
  const [collabSaving, setCollabSaving] = useState(false);
  const [collabError, setCollabError] = useState('');
  const [collabStatus, setCollabStatus] = useState('');

  useEffect(() => {
    const query = contributorUsername.trim().replace(/^@/, '');
    if (!collabOpen || query.length === 0) {
      return;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const pattern = query.replace(/[\\%_]/g, '\\$&');
        const { data, error } = await supabase
          .from('profiles')
          .select('id,username,avatar_url')
          .ilike('username', `${pattern}%`)
          .order('username')
          .limit(8);

        if (active) {
          const unavailableIds = new Set([
            project.author_id,
            ...contributors.map(contributor => contributor.id),
          ]);
          setContributorSuggestions(error
            ? []
            : (data ?? []).filter(profile => !unavailableIds.has(profile.id)));
          setContributorLookupError(error?.message ?? '');
          setContributorSuggestionIndex(0);
        }
      } catch {
        if (active) {
          setContributorSuggestions([]);
          setContributorLookupError('Could not load username suggestions.');
        }
      }
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [collabOpen, contributorUsername, contributors, project?.author_id]);

  /**
   * Opens the contributors dialog.
   * @function openCollab
   * @memberof module:components/CodeEditor/Collab~
   * @returns {Promise<void>}
   */
  async function openCollab() {
    const isOwner = Boolean(project && session?.user.id === project.author_id);
    const isContributor = Boolean(project?.project_contributors?.some(contributor =>
      contributor.user_id === session?.user.id));
    if (!project || (!isOwner && !isContributor)) return;
    setContributorUsername('');
    setContributorSuggestions([]);
    setCollabError('');
    setCollabStatus('');
    setCollabOpen(true);

    const { data, error } = await supabase
      .from('project_contributors')
      .select('user_id,profiles(id,username,avatar_url)')
      .eq('project_id', project.id)
      .order('created_at', { ascending: true });

    if (error) {
      setCollabError(error.message);
      setContributors([]);
    } else {
      const profiles = (data ?? []).map(contributor => getProfile(contributor.profiles)).filter(Boolean);
      setContributors(isOwner
        ? profiles
        : profiles.filter(contributor => contributor.id === session?.user.id));
    }
  }

  /**
   * Closes the contributors dialog unless saving.
   * @function closeCollab
   * @memberof module:components/CodeEditor/Collab~
   * @returns {void}
   */
  function closeCollab() {
    if (!collabSaving) {
      setCollabOpen(false);
      setContributorSuggestions([]);
      setContributorLookupError('');
    }
  }

  /**
   * Selects a username suggestion.
   * @param {Object} profile
   * @function chooseContributor
   * @memberof module:components/CodeEditor/Collab~
   * @returns {void}
   */
  function chooseContributor(profile) {
    setContributorUsername(`@${profile.username}`);
    setContributorSuggestions([]);
  }

  /**
   * Handles keyboard navigation for username suggestions.
   * @param {KeyboardEvent} event
   * @function handleContributorKeyDown
   * @memberof module:components/CodeEditor/Collab~
   * @returns {void}
   */
  function handleContributorKeyDown(event) {
    if (!contributorSuggestions.length) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setContributorSuggestionIndex(index => (index + 1) % contributorSuggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setContributorSuggestionIndex(index =>
        (index + contributorSuggestions.length - 1) % contributorSuggestions.length);
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      chooseContributor(contributorSuggestions[contributorSuggestionIndex]);
    } else if (event.key === 'Escape') {
      setContributorSuggestions([]);
    }
  }

  /**
   * Sends a contributor invitation as the project owner.
   * @param {Event} event
   * @function addContributor
   * @memberof module:components/CodeEditor/Collab~
   * @returns {Promise<void>}
   */
  async function addContributor(event) {
    event.preventDefault();
    const username = contributorUsername.trim().replace(/^@/, '');
    if (!username) return;
    if (!session || session?.user.id !== project.author_id) {
      setCollabError('Only the project owner can add contributors.');
      return;
    }

    setCollabSaving(true);
    setCollabError('');
    setCollabStatus('');

    try {
      const pattern = username.replace(/[\\%_]/g, '\\$&');
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('id,username,avatar_url')
        .ilike('username', pattern)
        .maybeSingle();

      if (profileError) throw new Error(profileError.message);
      if (!profile) throw new Error(`No user named @${username} was found.`);
      if (profile.id === project.author_id) throw new Error('The project owner is already a contributor.');
      if (contributors.some(contributor => contributor.id === profile.id)) {
        throw new Error(`@${profile.username} is already a contributor.`);
      }

      await contentRequest(`/api/v2/projects/${contentId(project.id)}/invitations`, {
        method: 'POST', session, body: { recipientId: profile.id },
      });
      setCollabStatus(`Invitation sent to @${profile.username}.`);
      setContributorUsername('');
      setContributorSuggestions([]);
    } catch (addError) {
      setCollabError(addError instanceof Error ? addError.message : String(addError));
    } finally {
      setCollabSaving(false);
    }
  }

  /**
   * Removes a contributor, or lets a contributor leave the project.
   * @param {string} profileId
   * @function removeContributor
   * @memberof module:components/CodeEditor/Collab~
   * @returns {Promise<void>}
   */
  async function removeContributor(profileId) {
    if (!session) return;
    const isOwner = session?.user.id === project.author_id;
    if (!isOwner && profileId !== session?.user.id) return;
    setCollabSaving(true);
    setCollabError('');

    const { error } = await supabase
      .from('project_contributors')
      .delete()
      .eq('project_id', project.id)
      .eq('user_id', profileId);

    if (error) {
      setCollabError(error.message);
    } else {
      setContributors(current => current.filter(contributor => contributor.id !== profileId));
      setProject(current => current ? {
        ...current,
        project_contributors: (current.project_contributors ?? []).filter(contributor =>
          getProfile(contributor.profiles)?.id !== profileId),
      } : current);
      if (profileId === session?.user.id) {
        setCollabStatus('You are no longer a contributor to this project.');
      } else {
        setCollabStatus('Contributor removed.');
      }
    }
    setCollabSaving(false);
  }

  if (!project || !session) return null;
  const isOwner = session?.user.id === project.author_id;
  const isContributor = Boolean(project.project_contributors?.some(
    contributor => contributor.user_id === session?.user.id
  ));
  if (!isOwner && !isContributor) return null;

  return (
    <>
      <button
        className="project-reload-action"
        type="button"
        aria-label="Manage contributors"
        title="Manage contributors"
        onClick={openCollab}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="9" cy="8" r="3" />
          <path d="M3.5 19v-1.5A4.5 4.5 0 0 1 8 13h2a4.5 4.5 0 0 1 4.5 4.5V19" />
          <path d="M18 8v6M15 11h6" />
        </svg>
      </button>
      {collabOpen && <CollabModal
        session={session}
        project={project}
        closeCollab={closeCollab}
        contributors={contributors}
        chooseContributor={chooseContributor} addContributor={addContributor} removeContributor={removeContributor} handleContributorKeyDown={handleContributorKeyDown}
        contributorUsername={contributorUsername} setContributorUsername={setContributorUsername}
        contributorSuggestions={contributorSuggestions} setContributorSuggestions={setContributorSuggestions}
        contributorSuggestionIndex={contributorSuggestionIndex} setContributorSuggestionIndex={setContributorSuggestionIndex}
        contributorLookupError={contributorLookupError} setContributorLookupError={setContributorLookupError}
        collabSaving={collabSaving}
        collabError={collabError} collabStatus={collabStatus}
      />}
    </>
  );
}
