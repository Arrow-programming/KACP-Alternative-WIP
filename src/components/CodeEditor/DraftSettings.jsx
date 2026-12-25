import { useEffect, useId, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import ProfileAvatar from '../ProfileAvatar';
import { getCanvasDimension, isValidCanvasDimension, MIN_CANVAS_DIMENSION, MAX_CANVAS_DIMENSION } from '../../lib/canvasDimensions';

export default function DraftSettings({ project, title, contributorsOnly, onApply, onClose }) {
  const headingId = useId();
  const dialogRef = useRef(null);
  const [name, setName] = useState(title);
  const [width, setWidth] = useState(() => String(getCanvasDimension(project.canvas_width ?? project.code?.canvasWidth)));
  const [height, setHeight] = useState(() => String(getCanvasDimension(project.canvas_height ?? project.code?.canvasHeight)));
  const [tag, setTag] = useState(project.tags ?? 'other');
  const [published, setPublished] = useState(project.is_published ?? false);
  const [hidden, setHidden] = useState(project.is_hidden ?? false);
  const [contributors, setContributors] = useState(project.pendingContributors ?? []);
  const [username, setUsername] = useState('');
  const [suggestions, setSuggestions] = useState(null);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const query = username.trim().replace(/^@/, '');
  const matches = suggestions?.query === query ? suggestions.items : [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lookupRef = useRef({ revision: 0 });

  useEffect(() => {
    const previous = document.activeElement;
    const lookup = lookupRef.current;
    const dialog = dialogRef.current;
    dialog.querySelector('input, button')?.focus();
    const onKey = event => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      if (event.key !== 'Tab') return;
      const controls = [...dialog.querySelectorAll('button, input, select')].filter(element => !element.disabled);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    dialog.addEventListener('keydown', onKey);
    return () => {
      lookup.revision++;
      dialog.removeEventListener('keydown', onKey);
      previous?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    if (!contributorsOnly || !query) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const pattern = query.replace(/[\\%_]/g, '\\$&');
        const { data, error: lookupError } = await supabase.from('profiles')
          .select('id,username,avatar_url').ilike('username', `${pattern}%`).order('username').limit(8);
        if (!active) return;
        const unavailable = new Set([project.author_id, ...contributors.map(profile => profile.id)]);
        setSuggestions({ query, items: lookupError ? [] : (data ?? []).filter(profile => !unavailable.has(profile.id)),
          error: lookupError ? 'Could not load username suggestions.' : '' });
      } catch {
        if (active) setSuggestions({ query, items: [], error: 'Could not load username suggestions.' });
      }
    }, 120);
    return () => { active = false; window.clearTimeout(timer); };
  }, [contributorsOnly, query, contributors, project.author_id]);

  function chooseSuggestion(profile) {
    setUsername(profile.username);
    setSuggestions(null);
    setSuggestionIndex(0);
  }

  async function addContributor() {
    const search = username.trim().replace(/^@/, '');
    if (!search || busy) return;
    const request = ++lookupRef.current.revision;
    setBusy(true);
    setError('');
    try {
      const { data, error: lookupError } = await supabase.from('profiles')
        .select('id,username').ilike('username', search.replace(/[\\%_]/g, '\\$&')).maybeSingle();
      if (request !== lookupRef.current.revision) return;
      if (lookupError) throw new Error(lookupError.message);
      if (!data) throw new Error(`No user named @${search} was found.`);
      if (data.id === project.author_id) throw new Error('You are already the project owner.');
      if (contributors.some(profile => profile.id === data.id)) throw new Error('That user is already selected.');
      setContributors(current => [...current, data]);
      setUsername('');
      setSuggestions(null);
    } catch (lookupError) {
      if (request === lookupRef.current.revision) setError(lookupError.message);
    } finally {
      if (request === lookupRef.current.revision) setBusy(false);
    }
  }

  function apply(event) {
    event.preventDefault();
    if (busy) return;
    if (!contributorsOnly && (!name.trim() || !isValidCanvasDimension(width) || !isValidCanvasDimension(height))) {
      setError(`Enter a title and whole-number canvas dimensions from ${MIN_CANVAS_DIMENSION} to ${MAX_CANVAS_DIMENSION}px.`);
      return;
    }
    onApply(contributorsOnly ? { pendingContributors: contributors } : {
      title: name.trim(), canvas_width: Number(width), canvas_height: Number(height),
      tags: tag, is_published: published, is_hidden: !published && hidden,
    });
    onClose();
  }

  return (
    <div className="project-settings-backdrop" onMouseDown={event => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="project-settings-modal draft-settings-modal" role="dialog" aria-modal="true" aria-labelledby={headingId} ref={dialogRef}>
        <div className="project-settings-heading">
          <h2 id={headingId}>{contributorsOnly ? 'Manage contributors' : 'Project settings'}</h2>
          <button className="discrete-btn" type="button" aria-label="Close settings" onClick={onClose}>×</button>
        </div>
        <form className="project-settings-form" onSubmit={apply}>
          {contributorsOnly ? (
            <>
              <p>Choose contributors now. Invitations will be sent when you first save the program; access begins after they accept.</p>
              <label htmlFor={`${headingId}-username`}>Contributor username</label>
              <div className="project-collab-input">
                <input id={`${headingId}-username`} value={username} disabled={busy}
                  role="combobox" aria-autocomplete="list" aria-expanded={matches.length > 0}
                  aria-controls={`${headingId}-suggestions`}
                  aria-activedescendant={matches.length ? `${headingId}-suggestion-${suggestionIndex}` : undefined}
                  autoComplete="off"
                  onChange={event => {
                    setUsername(event.target.value);
                    setSuggestions(null);
                    setSuggestionIndex(0);
                  }} onKeyDown={event => {
                    if (matches.length && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
                      event.preventDefault();
                      const direction = event.key === 'ArrowDown' ? 1 : -1;
                      setSuggestionIndex(index => (index + direction + matches.length) % matches.length);
                    } else if (event.key === 'Enter') {
                      event.preventDefault();
                      if (matches.length) chooseSuggestion(matches[suggestionIndex] ?? matches[0]);
                      else void addContributor();
                    } else if (event.key === 'Escape' && matches.length) {
                      event.preventDefault();
                      event.stopPropagation();
                      setSuggestions(null);
                    }
                  }} placeholder="@username" />
                {matches.length > 0 && <div id={`${headingId}-suggestions`} className="project-collab-suggestions" role="listbox" aria-label="Username suggestions">
                  {matches.map((profile, index) => <button key={profile.id} id={`${headingId}-suggestion-${index}`}
                    className={`project-collab-suggestion${index === suggestionIndex ? ' is-active' : ''}`}
                    type="button" role="option" aria-selected={index === suggestionIndex}
                    onMouseDown={event => event.preventDefault()} onMouseEnter={() => setSuggestionIndex(index)}
                    onClick={() => chooseSuggestion(profile)}>
                    <ProfileAvatar avatarUrl={profile.avatar_url} size="small" />
                    <span>@{profile.username}</span>
                  </button>)}
                </div>}
              </div>
              {suggestions?.query === query && suggestions.error && <p className="project-settings-error" role="alert">{suggestions.error}</p>}
              <button className="button-secondary" type="button" disabled={busy || !username.trim()} onClick={() => void addContributor()}>
                {busy ? 'Looking up…' : 'Add to invitations'}
              </button>
              <ul className="draft-contributor-list">
                {contributors.map(profile => <li key={profile.id}>
                  <span>@{profile.username}</span>
                  <button className="button-secondary" type="button" aria-label={`Remove @${profile.username}`}
                    onClick={() => setContributors(current => current.filter(item => item.id !== profile.id))}>Remove</button>
                </li>)}
              </ul>
            </>
          ) : (
            <>
              <label htmlFor={`${headingId}-title`}>Project title</label>
              <input id={`${headingId}-title`} value={name} onChange={event => setName(event.target.value)} />
              <div className="project-settings-dimensions">
                <label>Canvas width<input type="number" min={MIN_CANVAS_DIMENSION} max={MAX_CANVAS_DIMENSION} step="1" value={width} onChange={event => setWidth(event.target.value)} /></label>
                <label>Canvas height<input type="number" min={MIN_CANVAS_DIMENSION} max={MAX_CANVAS_DIMENSION} step="1" value={height} onChange={event => setHeight(event.target.value)} /></label>
              </div>
              <p className="project-settings-dimensions-note">Canvas size or HTML preview viewport. Changes apply to this draft immediately.</p>
              <label htmlFor={`${headingId}-tag`}>Project tag</label>
              <select id={`${headingId}-tag`} value={tag} onChange={event => setTag(event.target.value)}>
                {['other', 'game', 'animation', 'graphic', 'simulation', 'mathematics', 'demo'].map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
              </select>
              <label className="project-settings-visibility">
                <span><strong>Publish on first save</strong><small>Publish this project to the hot list for the community to see once you save it.</small></span>
                <input type="checkbox" checked={published} onChange={event => setPublished(event.target.checked)} />
              </label>
              {!published && <label className="project-settings-visibility">
                <span><strong>Hide project</strong><small>Keep this unpublished program off your profile.</small></span>
                <input type="checkbox" checked={hidden} onChange={event => setHidden(event.target.checked)} />
              </label>}
              <p>These settings stay in your draft until you save the program.</p>
            </>
          )}
          {error && <p className="project-settings-error" role="alert">{error}</p>}
          <div className="project-settings-actions">
            <button className="button-secondary" type="button" onClick={onClose}>Cancel</button>
            <button className="button-primary" type="submit" disabled={busy}>Apply to draft</button>
          </div>
        </form>
      </section>
    </div>
  );
}