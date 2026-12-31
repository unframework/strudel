import { defaultKeymap, historyKeymap, indentWithTab, redo, selectLine } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { EditorState, type Extension } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { cuePlugin } from '@strudel/codemirror/cues.mjs';
import { editHistory, editLog } from './editLog.ts';
import { siteWidgets } from './siteWidgetHost.ts';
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
    '.cm-cursor, .cm-dropCursor': { borderLeft: '2px solid var(--color-primary)' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': {
      backgroundColor: 'var(--color-base-300)',
    },
    '.cm-selectionMatch': { backgroundColor: 'var(--color-base-200)', outline: '1px solid var(--color-base-300)' },
    '.cm-searchMatch': { backgroundColor: 'var(--color-base-300)' },
    '.cm-searchMatch-selected': { outline: '1px solid var(--color-secondary)' },
    '.cm-panels': { backgroundColor: 'var(--color-base-200)', color: 'var(--color-base-content)' },
    '.cm-panels-bottom': { borderTop: '1px solid var(--color-base-300)' },
    '.cm-panel input, .cm-panel button': { font: 'inherit' },
    '.cm-activeLine': { backgroundColor: 'color-mix(in oklch, var(--color-base-content) 4%, transparent)' },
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
  {
    tag: [
      tags.string,
      tags.special(tags.string),
      tags.regexp,
      tags.escape,
      tags.number,
      tags.bool,
      tags.null,
      tags.atom,
    ],
    color: 'var(--color-code-constant)',
  },
  { tag: [tags.variableName, tags.propertyName, tags.labelName], color: 'oklch(76% 0 0)' },
  {
    tag: [tags.keyword, tags.operatorKeyword, tags.definitionKeyword, tags.modifier, tags.controlKeyword],
    color: 'oklch(68% 0 0)',
  },
  { tag: [tags.punctuation, tags.bracket, tags.operator], color: 'oklch(58% 0 0)' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'oklch(48% 0 0)', fontStyle: 'italic' },
  { tag: tags.invalid, color: 'var(--color-error)' },
]);

const baseSetup: Extension = [
  lineNumbers(),
  drawSelection(),
  bracketMatching(),
  javascript(),
  syntaxHighlighting(monoHighlight),
  EditorState.allowMultipleSelections.of(true),
  EditorView.clickAddsSelectionRange.of((event) => event.altKey),
  rectangularSelection({ eventFilter: (event) => event.altKey && event.shiftKey }),
  search(),
  highlightSelectionMatches(),
  cuePlugin,
  keymap.of(searchKeymap),
  monoTheme,
];

const defaultKeymapWithout = (...keys: string[]) => defaultKeymap.filter((binding) => !keys.includes(binding.key!));

export const editorSetup: Extension = [
  baseSetup,
  editLog,
  editHistory,
  highlightActiveLine(),
  indentOnInput(),
  hapHighlights,
  siteWidgets,
  keymap.of([
    ...defaultKeymapWithout('Mod-Enter'),
    ...historyKeymap,
    { key: 'Mod-Shift-z', run: redo, preventDefault: true },
    { key: 'Mod-l', run: selectLine, preventDefault: true },
    indentWithTab,
  ]),
];

export const viewerSetup: Extension = [
  baseSetup,
  keymap.of(defaultKeymapWithout('Escape')),
  EditorState.readOnly.of(true),
];
