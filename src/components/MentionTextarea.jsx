/**
 * Textarea with @username suggestions.
 * @module components/MentionTextarea
 */
import { useEffect, useRef, useState } from 'react';
import ProfileAvatar from './ProfileAvatar';
import { supabase } from '../lib/supabase';

/**
 * Finds the mention being typed at the cursor.
 * @param {string} value
 * @param {number} cursor
 * @returns {?Object} `query` and `start`.
 * @function getActiveMention
 * @memberof module:components/MentionTextarea~
 */
function getActiveMention(value, cursor) {
  const beforeCursor = value.slice(0, cursor);
  const match = beforeCursor.match(/(^|[^a-zA-Z0-9_])@([a-zA-Z0-9_]*)$/);
  if (!match) return null;
  return {
    query: match[2],
    start: cursor - match[2].length - 1,
  };
}

/**
 * @param {Object} props `value`, `onChange` and other textarea props.
 * @function MentionTextarea
 * @memberof module:components/MentionTextarea~
 */
export default function MentionTextarea({ value, onChange, ...props }) {
  const textareaRef = useRef(null);
  const [cursor, setCursor] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [suggestions, setSuggestions] = useState([]);
  const [lookupError, setLookupError] = useState('');
  const activeMention = getActiveMention(value, cursor);
  const mentionQuery = activeMention?.query ?? null;
  const mentionStart = activeMention?.start ?? null;

  useEffect(() => {
    let active = true;
    if (mentionQuery === null) return () => { active = false; };

    const timer = window.setTimeout(async () => {
      try {
        const { data, error } = await supabase.from('profiles')
          .select('id,username,avatar_url')
          .ilike('username', `${mentionQuery}%`)
          .order('username')
          .limit(8);

        if (!active) return;
        setSuggestions({ query: mentionQuery, profiles: error ? [] : data ?? [] });
        setLookupError(error?.message ?? '');
        setActiveIndex(0);
      } catch (error) {
        if (active) {
          setSuggestions({ query: mentionQuery, profiles: [] });
          setLookupError(error instanceof Error ? error.message : String(error));
        }
      }
    }, 120);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [mentionQuery, mentionStart]);

  const visibleSuggestions = mentionQuery !== null && suggestions?.query === mentionQuery
    ? suggestions.profiles
    : [];
  /**
   * Inserts the chosen username.
   * @param {Object} profile
   * @function chooseSuggestion
   * @memberof module:components/MentionTextarea~
   */
  function chooseSuggestion(profile) {
    if (!activeMention) return;
    const nextValue = `${value.slice(0, activeMention.start)}@${profile.username} ${value.slice(cursor)}`;
    const nextCursor = activeMention.start + profile.username.length + 2;
    onChange(nextValue);
    setSuggestions(null);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(nextCursor, nextCursor);
      setCursor(nextCursor);
    });
  }

  /**
   * Arrow keys move, Enter or Tab chooses, Escape closes.
   * @param {KeyboardEvent} event
   * @function handleKeyDown
   * @memberof module:components/MentionTextarea~
   */
  function handleKeyDown(event) {
    if (visibleSuggestions.length && activeMention) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex(index => (index + 1) % visibleSuggestions.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex(index => (index + visibleSuggestions.length - 1) % visibleSuggestions.length);
      } else if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        chooseSuggestion(visibleSuggestions[activeIndex]);
      } else if (event.key === 'Escape') {
        setSuggestions(null);
      }
    }
    props.onKeyDown?.(event);
  }

  return (
    <div className="mention-input">
      <textarea
        {...props}
        ref={textareaRef}
        value={value}
        onChange={event => {
          onChange(event.target.value);
          setCursor(event.target.selectionStart);
        }}
        onClick={event => setCursor(event.target.selectionStart)}
        onKeyDown={handleKeyDown}
        onKeyUp={event => setCursor(event.target.selectionStart)}
      />
      {lookupError && activeMention && <p className="mention-error" role="alert">Couldn’t load username suggestions: {lookupError}</p>}
      {visibleSuggestions.length > 0 && activeMention && (
        <div className="mention-suggestions" role="listbox" aria-label="Username suggestions">
          {visibleSuggestions.map((profile, index) => (
            <button
              aria-selected={index === activeIndex}
              className={`mention-suggestion${index === activeIndex ? ' is-active' : ''}`}
              key={profile.id}
              onMouseDown={event => event.preventDefault()}
              onClick={() => chooseSuggestion(profile)}
              role="option"
              type="button"
            >
              <ProfileAvatar avatarUrl={profile.avatar_url} size="small" />
              <span>@{profile.username}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
