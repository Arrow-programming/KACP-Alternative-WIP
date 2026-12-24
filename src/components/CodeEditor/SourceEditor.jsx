import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { ExternalChange, useCodeMirror } from '@uiw/react-codemirror';
import { EditorState } from '@codemirror/state';

// local transactions already updated the editor; only synchronize external edits
const SourceEditor = forwardRef(function SourceEditor({ value, onChange, ...options }, ref) {
  const [initialState] = useState(() => ({ json: EditorState.create({ doc: value }).toJSON() }));
  const localValue = useRef(value);
  const { view, state, setContainer } = useCodeMirror({
    ...options,
    initialState,
    onChange(next, update) {
      localValue.current = next;
      onChange?.(next, update);
    },
  });

  useImperativeHandle(ref, () => ({ view, state }), [view, state]);

  useLayoutEffect(() => {
    if (!view || value === localValue.current) return;
    const current = view.state.doc.toString();
    localValue.current = value;
    if (current === value) return;
    let from = 0;
    while (from < current.length && from < value.length && current[from] === value[from]) from++;
    let to = current.length;
    let end = value.length;
    while (to > from && end > from && current[to - 1] === value[end - 1]) { to--; end--; }
    view.dispatch({
      changes: { from, to, insert: value.slice(from, end) },
      annotations: ExternalChange.of(true),
    });
  }, [value, view]);

  return <div ref={setContainer} />;
});

export default SourceEditor;