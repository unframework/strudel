import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { EditorState, type Extension } from '@codemirror/state';
import { drawSelection, EditorView, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { hapHighlights } from './hapHighlights.ts';

const monoTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      color: 'var(--color-base-content)',
      backgroundColor: 'var(--color-base-100)',
      fontSize: '14px',
    },
    '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.5' },
    '.cm-content': { caretColor: 'var(--color-primary)' },
    '.cm-cursor': { border: 'none', width: '1ch', backgroundColor: 'var(--color-primary)', mixBlendMode: 'difference' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {
      backgroundColor: 'var(--color-base-300)',
    },
    '.cm-activeLine': { backgroundColor: 'var(--color-base-200)' },
    '.cm-gutters': {
      backgroundColor: 'var(--color-base-100)',
      color: 'var(--color-neutral)',
      border: 'none',
    },
    '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--color-secondary)' },
    '&.cm-focused .cm-matchingBracket': { backgroundColor: 'var(--color-base-300)', outline: 'none' },
    '&.cm-focused': { outline: 'none' },
  },
  { dark: true },
);

const monoHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.definitionKeyword], fontWeight: 'bold' },
  { tag: [tags.string, tags.special(tags.string)], color: 'oklch(72% 0 0)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'oklch(80% 0 0)' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'oklch(50% 0 0)', fontStyle: 'italic' },
  { tag: [tags.punctuation, tags.bracket, tags.operator], color: 'oklch(62% 0 0)' },
  { tag: tags.invalid, color: 'var(--color-error)' },
]);

const baseSetup: Extension = [
  lineNumbers(),
  drawSelection(),
  bracketMatching(),
  javascript(),
  syntaxHighlighting(monoHighlight),
  monoTheme,
];

const defaultKeymapWithout = (...keys: string[]) => defaultKeymap.filter((binding) => !keys.includes(binding.key!));

export const editorSetup: Extension = [
  baseSetup,
  history(),
  highlightActiveLine(),
  indentOnInput(),
  hapHighlights,
  keymap.of([...defaultKeymapWithout('Mod-Enter'), ...historyKeymap, indentWithTab]),
];

export const viewerSetup: Extension = [
  baseSetup,
  keymap.of(defaultKeymapWithout('Escape')),
  EditorState.readOnly.of(true),
];
