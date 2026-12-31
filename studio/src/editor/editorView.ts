import { isolateHistory } from '@codemirror/commands';
import { Compartment, EditorState, type Extension, type Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TextInsert } from '../session/session.ts';
import { getEditLogMarker } from './editLog.ts';
import { playing, type PlayingFeed } from './playing.ts';
import { editorSetup } from './setup.ts';

const readOnlyCompartment = new Compartment();
const playingCompartment = new Compartment();

const createState = (doc: string, readOnly: Extension, playing: Extension) =>
  EditorState.create({
    doc,
    extensions: [editorSetup, readOnlyCompartment.of(readOnly), playingCompartment.of(playing)],
  });

/** An editor view living as long as the calling component, reporting each doc change. */
export function useEditorView(onDocChange: (doc: Text) => void): EditorView | null {
  const [view, setView] = useState<EditorView | null>(null);
  const onDocChangeRef = useRef(onDocChange);
  useLayoutEffect(() => {
    onDocChangeRef.current = onDocChange;
  });

  useEffect(() => {
    const view = new EditorView({
      state: createState('', EditorState.readOnly.of(true), []),
      dispatchTransactions: (trs, view) => {
        view.update(trs);
        if (trs.some((tr) => tr.docChanged)) onDocChangeRef.current(view.state.doc);
      },
    });
    setView(view);
    return () => view.destroy();
  }, []);

  return view;
}

/** Replaces the doc with fresh history and selection, keeping the read-only and playing config. */
export function loadDoc(view: EditorView, doc: string) {
  view.setState(createState(doc, readOnlyCompartment.get(view.state)!, playingCompartment.get(view.state)!));
}

export function setReadOnly(view: EditorView, readOnly: boolean) {
  view.dispatch({ effects: readOnlyCompartment.reconfigure(EditorState.readOnly.of(readOnly)) });
}

export function setPlaying(view: EditorView, feed: PlayingFeed | null) {
  view.dispatch({ effects: playingCompartment.reconfigure(playing(feed)) });
}

export interface Source {
  code: string;
  meta: unknown;
}

/** Applies the inserts `transform` gives for the doc as an undo step of its own, returning the new doc. */
export function rewrite(view: EditorView, transform: (code: string) => TextInsert[]): Source {
  const inserts = transform(view.state.doc.toString());
  if (inserts.length > 0) {
    view.dispatch({
      changes: inserts.map(({ at, text }) => ({ from: at, insert: text })),
      annotations: isolateHistory.of('full'),
    });
  }
  return { code: view.state.doc.toString(), meta: getEditLogMarker(view.state) };
}
