# Studio: a new REPL shell

A ground-up replacement for the website REPL UI, built as a new workspace app (`studio/`) next to `website/`. The engine packages stay as they are; everything above them (editor integration, widgets, transport UI, pattern storage, layout) is redesigned from scratch and existing pieces are pulled in only when they're needed. `website/` stays as the docs and reference site, and since upstream changes to `website/src/repl` no longer touch the new UI, replays and restacks get fewer conflicts.

## Principles

- Opinionated shell: a running session with a transport, a code buffer, and actions on them. Nothing in `website/src/repl` is assumed to carry over.
- Keyboard first: everything should be reachable without the mouse, though the mouse still works everywhere.
- The session is framework-agnostic and React only renders it, so engine and transport behaviour can be tested without a DOM.
- No fullscreen pattern visuals (pianoroll, scope and the like drawn over the whole page): they live in or next to the code that produced them.
- Minimalist look: near black and white with gray midtones.

## Stack

- Vite + React 19 (the repo is on 19.3.1), TypeScript in strict mode
- Tailwind v4 + DaisyUI 5 with a custom monochrome theme, plus clsx
- Storybook for components, with stories covering their key states
- CodeMirror 6 straight from the `@codemirror/*` packages via the pnpm catalog, with no dependency on `@strudel/codemirror`
- No nanostores: the session extends a `Notifier` (copied from `~/herd/packages/react-helpers`), and React reads it with `useSyncExternalStore(session.subscribe, session.getSnapshot)`

## Layers

- Engine, unchanged: core, mini, tonal, transpiler, webaudio/superdough, plus midi, osc and linectrl later. `repl()` from core counts as part of the engine because it owns the language-level runtime: `$:` labels, solo, `all`/`each`, `setcpm`, `hush`.
- Session: wraps `repl()` and owns the transport and output state, exposed as an immutable snapshot plus actions.
- Shell: React components, the editor integration, and later widgets, keybindings and the pattern store.

## Session semantics

In core, "playing" is tied to the scheduler running: `evaluate(code, autostart = true)` starts it, and `scheduler.stop()` stops the clock and resets `lastEnd`. The first steps keep these semantics:

- Go: `repl.evaluate(code)`, which installs the pattern and starts the transport if it isn't running. A failed evaluation keeps the previous pattern playing. `evaluate` doesn't throw; it reports the error as `evalError` through `onUpdateState`.
- Stop: `repl.stop()`, which stops the clock and resets the cycle position.

The target is to separate the transport from the output, so the session API and snapshot should keep the two concepts apart from the start even while they move together:

- Go: `repl.evaluate(code, false)`, then start the transport only if it isn't running.
- Stop: `repl.setPattern(silence, false)`. Output goes silent while the transport keeps running, so cycle position is preserved.
- Restart transport: a separate action (`scheduler.stop()` + `start()`) that resets the cycle position.

This also fits an external MIDI clock, where the shell doesn't own the transport and Go/Stop only gate the output.

Once Stop no longer stops the scheduler, repl's `onToggle(false)` cleanup (`reset_state`) only runs on a transport restart. Whatever that resets has to be checked at that point.

## M0: minimal shell

### M0.1 Empty app

- `studio/` workspace package: Vite, React, TS, Tailwind + DaisyUI with the monochrome theme, Storybook
- A near-vanilla CodeMirror `EditorView`: JS language, default keymap, no Strudel extensions
- Dev server under portless; no sound yet

### M0.2 Engine, session, Go/Stop

- Engine boot: `evalScope` over core, mini, tonal and webaudio; default samples from `packages/repl/prebake.mjs`; audio init inside the first Go click, since that's a user gesture
- Session: `Notifier` subclass with snapshot `{ transportRunning, outputOn, pending, error }`; `go(code)` and `stop()` with core's semantics for now; `repl({ onSchedule: webaudioOutput, getTime, transpiler, onUpdateState })`
- UI: editor, Go and Stop buttons, the evaluation error as plain text, a running/output indicator
- Out of scope: keybindings, separate transport restart, highlighting, settings, persistence (code resets on reload), OSC/SuperDirt and other outputs (webaudio only)
- Done when: Go plays; editing and pressing Go again swaps the pattern on the next scheduling tick; Stop silences; a broken edit shows the error while the old pattern carries on

### M0.3 Keyboard model

A design step first: the command vocabulary, focus model and key map for a mostly mouse-free UI, written down in this doc before any implementation. Go and Stop are the first bindings.

### M0.4 Transport and output split

- Stop gates the output and leaves the transport running, as described in Session semantics
- Restart transport action and button
- Bare status readout: transport running, output on, current cycle

## Later

- Hap highlighting: active-hap marks in the editor, ported from `@strudel/codemirror`'s `highlight.mjs`
- Widgets: the transpiler already emits `{type, from, to, index, id}` records and the pattern method hands over an element via `setWidget`, so placement is the shell's choice. Inline for small ones (sliders); anchored pop-outs for larger ones (pianoroll, plots, scope), either in a right-margin lane with a leader line to the call site or floating over the editor, with pinning or collapsing. Needs the widget element factory moved out of `@strudel/codemirror`, which currently patches `Pattern.prototype` and creates DOM elements.
- Transport UI: a clock-source picker (internal, MIDI clock follow) and operator tempo (tap or typed BPM). Open question: whether shell tempo or `setcpm` in code wins; for live use the shell probably should, with code tempo as a default and a visible mismatch indicator.
- Pattern store: content-addressed immutable revisions per pattern, with a head pointer; IndexedDB locally, synced to a small endpoint by exchanging missing revisions. A conflict shows up as a fork of the head rather than a text merge.
- Pattern search: a local full-text index over code and metadata, plus structural facets from the transpiler's parse (functions, sounds and banks used)
- Other outputs and rig integrations from `website/src/repl/useReplContext.jsx`, brought over as needed: OSC/SuperDirt engine target, MIDI, linectrl widgets and evaluation hooks, vis/OSC publishing, orbit tracking, audio export

## Open questions

- Package name: `studio` is a working name
- Whether `Notifier` should become a shared package rather than a copy
