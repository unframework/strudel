# Studio: a new REPL shell

A ground-up replacement for the website REPL UI, built as a new workspace app (`studio/`) next to `website/`. The engine packages stay as they are; everything above them (editor integration, widgets, transport UI, pattern storage, layout) is redesigned from scratch and existing pieces are pulled in only when they're needed. `website/` stays as the docs and reference site, and since upstream changes to `website/src/repl` no longer touch the new UI, replays and restacks get fewer conflicts.

## Principles

- Opinionated shell: a running session with a transport, a code buffer, and actions on them. Nothing in `website/src/repl` is assumed to carry over.
- Keyboard first: everything should be reachable without the mouse, though the mouse still works everywhere.
- The session is framework-agnostic and React only renders it, so engine and transport behaviour can be tested without a DOM.
- No fullscreen pattern visuals (pianoroll, scope and the like drawn over the whole page): they live in or next to the code that produced them.
- Minimalist look: near black and white with gray midtones.
- Headless litmus test: the same session should be able to run in a Node process with OSC as its only output, just by swapping pieces (time base, outputs, their vocabulary). Nothing needs to be built for this now, but the structure should not rule it out.
- Invalid states unrepresentable: an object that needs something loaded is only obtainable once it's loaded, instead of carrying a "not ready yet" flag. For example, the language runtime and the webaudio output start loading at page load (eval scope, synth registration, sample maps), and a session can only be constructed from the loaded instances, so there's no session that exists but can't evaluate.

## Stack

- Vite + React 19 (the repo is on 19.3.1), TypeScript in strict mode
- Tailwind v4 + DaisyUI 5 with a custom monochrome theme, plus clsx
- Storybook for components, with stories covering their key states
- CodeMirror 6 straight from the `@codemirror/*` packages via the pnpm catalog, with no dependency on `@strudel/codemirror`
- No nanostores: the session extends a `Notifier` (copied from `~/herd/packages/react-helpers`), and React reads it with `useSyncExternalStore(session.subscribe, session.getSnapshot)`

## Roles

Split by lifecycle rather than by package. The engine packages are reused, with small additive changes in core where a role boundary needs one.

- Language runtime: core, mini, tonal, transpiler, plus the language half of core's `repl()` (`$:` labels, solo, `all`/`each`, `hush`). Loaded once at startup and ready for good after that; needs no user gesture or device, so it works as is in Node.
- Transport: the scheduler (Cyclist) and its time base. Starts, stops and restarts; the cycle position advances whether or not anything is listening.
- Outputs: `onSchedule(hap, time, cps)` sinks such as webaudio, OSC and MIDI. Each one loads early (webaudio: synth registration, sample maps) and contributes its own vocabulary to the eval scope (`samples()`, `aliasBank` and `.scope()` belong to webaudio, not the language). Unlike the runtime, readiness can be lost again (a suspended AudioContext, a dropped websocket), so it's a live status rather than a construction precondition. Activation is a synchronous `activate()` the orchestrator calls when it knows it has to, e.g. AudioContext `resume()` from the Go click.
- Session: constructed from a loaded runtime, a transport and loaded outputs. Owns the evaluation queue (one evaluation at a time, in order) and output on/off, exposed as an immutable snapshot plus actions.
- Shell: React components, the editor integration, and later widgets, keybindings and the pattern store. Tracks whether the runtime and outputs have loaded, creates the session once they have, and calls output activation from user gestures.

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
- UI: editor, Go and Stop buttons, the evaluation error as plain text, a running/output indicator
- Out of scope: keybindings, separate transport restart, highlighting, settings, persistence (code resets on reload), OSC/SuperDirt and other outputs (webaudio only)
- Done when: Go plays; editing and pressing Go again swaps the pattern on the next scheduling tick; Stop silences; a broken edit shows the error while the old pattern carries on

### M0.3 Stage, pane and keyboard model

Two use cases shape this without a mode switch: studio work (moving between patterns, shaping sounds) and live sets (one pattern built up over the set by borrowing from others). Picking what to play and browsing code to borrow from are different acts, so they get different places.

- Stage: the one editable buffer, bound to a stored pattern id. Go evaluates it. A live set is just a pattern made for the occasion.
- Pane: a second area next to the stage that shows one view at a time. The finder is the first view; settings, docs, MIDI debugging and pinned widgets are candidates for later. Views keep their own state while hidden and don't persist it across reloads unless they choose to.
- Views never write to the stage. Borrowing is copy-paste from read-only previews. The one exception is the finder's load, which swaps the stage buffer but doesn't evaluate it, so it's allowed while playing; Go is still the only thing that changes the sound. When the playing pattern isn't the one on stage, a warning bar above the stage status line says so.
- Switching the stage saves its buffer to the pattern it was showing.
- Finder: VS Code-style quick open by pattern name (subsequence match), with a results list and a read-only CodeMirror preview of the selected pattern. Later, content search hits can scroll the preview to the matching range instead of adding a separate snippets concept.
- Layout: a top bar with the transport, the stage on the left with a small status bar under it (pattern name, later save state and the like), and the pane on the right at 40% width that never closes (resizable later). Below the `md` breakpoint the pane becomes an overlay that opens with its view's command and closes on Esc.
- Keys: Mod-Enter submits whatever has focus (Go in the stage, load in the finder), Mod-. Stop, Mod-P show the finder and focus its query. The finder is an intent nested in the stage, and Esc steps back out one level: from the preview to the query, and from anywhere else in the pane to the stage editor, which ends the finder (back and [close] end it too). Inside the finder: arrows move the selection, Enter or Tab moves into the preview, Mod-Enter or [load] loads the selected pattern. Keys follow DOM bubbling: global bindings listen on window and skip events an inner handler already took.
- The pattern store is an in-memory placeholder seeded with a few patterns until the real store is designed.

### M0.4 Intent scopes

The affordance tree as a runtime structure, replacing per-component Esc handlers and the pane's focus-on-open effect. Each node is a scope with a home (the element that gets focus when the user is at that node): the root scope's home is the stage editor, the finder's is its query, the preview's is the code view.

- Generic behaviours: Esc leaves the innermost scope (ends its intent if it has one, then focuses the parent's home); a press on a non-focusable element inside a scope focuses that scope's home (clicking a finder row or empty pane space lands on the query).
- Structural scopes (the preview) hold no state: the user is in one exactly when focus is inside it. Stateful scopes (the finder) own an intent that can outlive focus, so the intent stays the single source of truth; focus arriving inside a closed stateful scope starts its intent, and focus arriving in a sibling region ends it. Extra elements can count as inside a scope (the top bar for the finder), so pressing Go doesn't end it.
- `scope.enter()` is the command form (Mod-P, [find], Enter into the preview): opens closed stateful scopes on the way down, waits until they're visible, then focuses the home. Focus-driven starts leave focus where the user put it.
- Mechanics: one listener each for `keydown`, `pointerdown` and `focusin` on window, in the bubble phase and skipping events already handled, so CodeMirror and later dropdowns can still claim Esc. The innermost scope is found by walking up the DOM from the event target to the nearest registered scope wrapper; portals would need an explicit link.
- The finder intent becomes a history entry on wide screens too, so the same state renders as the overlay on narrow and as an engaged inline pane on wide, and crossing the breakpoint needs no handling.
- Active highlight: while the finder intent is open, the whole pane gets a visible active treatment (and its top-bar tab is engaged), so it's always clear whether keys go to the pane or the stage.
- Open: whether scopes later take over the overlay focus trap from floating-ui.

## Later

- Hap highlighting: active-hap marks in the editor, ported from `@strudel/codemirror`'s `highlight.mjs`
- Finder: list recently loaded patterns first when the query is empty
- Settings screen stub
- Parity: 4-bar cycle indicator, orbit tracking UI
- Parity: OSC output
- Transport UI: a clock-source picker (internal, MIDI clock follow) and operator tempo (tap or typed BPM). Open question: whether shell tempo or `setcpm` in code wins; for live use the shell probably should, with code tempo as a default and a visible mismatch indicator.
- Pattern store: content-addressed immutable revisions per pattern, with a head pointer; IndexedDB locally, synced to a small endpoint by exchanging missing revisions.
- Pattern search: a local full-text index over code and metadata, plus structural facets from the transpiler's parse (functions, sounds and banks used)
- Widgets: the transpiler already emits `{type, from, to, index, id}` records and the pattern method hands over an element via `setWidget`, so placement is the shell's choice. Inline for small ones (sliders); anchored pop-outs for larger ones (pianoroll, plots, scope), either in a right-margin lane with a leader line to the call site or floating over the editor, with pinning or collapsing. Needs the widget element factory moved out of `@strudel/codemirror`, which currently patches `Pattern.prototype` and creates DOM elements.
- Other features from `website/src/repl/useReplContext.jsx`

## Exploration: draft eval

Parked for now because it touches core in several places, but worth picking up together with quantized swaps (apply at the next bar) or shell-owned tempo, since both need the same install step.

Idea: split core's `repl.evaluate` into `compile(code)`, which runs the user code against an incoming draft `Evaluation`, and `install(evaluation)`, which swaps it in at the last moment. A failed compile discards the draft by aborting its controller, so nothing leaks into the live engine. The session then only accepts finished evaluations, and the UI can track the launch (pending, eval error) the way `useAction` in `~/herd/packages/react-helpers` does.

What an eval writes today, and where:

- `$:` / `.p(id)`, `all`, `each`, `hush`: `pPatterns`, `anonymousIndex`, `allTransforms` and `eachTransform` in the repl closure. They are already reset on every eval, so they map directly onto draft fields.
- `setcpm` / `setcps`: `scheduler.setCps` live and immediately, so a later error in the same eval still changes the tempo of the old pattern. The draft would record the requested cps and `install` would apply it in the same synchronous step as `setPattern` (same Cyclist tick; NeoCyclist's async `setPattern` can still land a tick apart).
- Reads have to go through the draft too: `cpm` divides by `scheduler.cps` during construction, so `setcpm(30); $: s("bd").cpm(60)` would need `draft.cps ?? scheduler.cps`.
- linectrl declarations: already scoped by the evaluation `AbortSignal`, which is the draft model.
- `useRNG`: `RNG_MODE` in `pattern/signal.mjs` is read at query time, so it changes the running pattern immediately. Would be buffered like `setcpm`.
- `setDefaultJoin`: `DEFAULT_ALIGNMENT` in `pattern/operators.mjs` is read during construction, so the draft value would have to be installed into the global for the duration of the eval and restored afterwards.
- `samples()`, `register()`, user writes to globals: global and not draftable, but additive, so leaking them is harmless.

Not a route to parallel evals: user code finds its target through ambient globals (`Pattern.prototype.p`, `setcpm` on `globalThis` via `evalScope`) and code runs through `Function()`, and browsers have no async context to tell overlapping awaits apart. One draft slot means one eval in flight, enforced by `compile` throwing if a draft is already open. Passing `setcpm`/`all`/`each`/`hush` as `safeEval` parameters and emitting `__ev.p(pat, '$')` from the transpiler would make some bindings lexical, but direct `.p()` calls, `setDefaultJoin` and `register` stay ambient.

Website-visible change if done: `setcpm` in a failing eval would stop taking effect.

## Exploration: runtime vs output isolation

How the roles above could map onto concrete objects, keeping the headless litmus test open.

Why so much global state today:

- `evalScope` copies exports onto `globalThis` because user code runs through `Function()`, which only sees globals; `strudelScope` is a second registry for by-name lookups (`register()`, transpiled top-level definitions, mondo). Passing the scope as parameters (`new Function(...names, body)(...values)`) would remove most of this.
- `register()` adds methods to `Pattern.prototype`, and `repl()` injects `.p()` there as a closure over its own state, so the last repl created owns `.p` for the whole realm. This one is a real constraint of the method-chaining language.
- `schedulerState.mjs` exists because patterns are plain values with no handle on the runtime, yet draw, hydra's `H()`, MIDI input triggering, cue and linectrl need "now" or the running pattern.

Conclusion: accept the runtime as one per realm and make it explicit. A memoized `loadRuntime()` is the only code that writes the globals, so two runtimes in one realm can't be constructed. Fine headless (one process, one session); tests keep using a fake engine.

Loading and activation:

- Runtime and outputs start loading at page load; the shell tracks each with a "loaded yet" notifier and constructs the session only from loaded instances.
- `session.go(code)` calls `output.activate()` synchronously first (it runs inside the click handler; a no-op headless), then queues the evaluation. No launch object is needed for startup.
- The Go button can still track its evaluation, but since the session queues rather than locks out, herd's `useAction` (which throws on `run` while pending) doesn't fit as is: either each Go gets its own launch with the UI showing the latest, or pending comes from the session's queue.

Clock: keep the AudioContext time base, but give it an owner. A `WebaudioClock` creates the AudioContext and hands it to superdough via `setAudioContext` (superdough's global becomes a downstream mirror), supplies `now()` to the transport as Cyclist's `getTime`, gives the webaudio output its context, and owns `resume()`. Resume belongs to the clock rather than the output: with an AudioContext time base, a suspended context stops time itself, not just sound. The webaudio output's `activate()` delegates to it.

```
            ┌───────────────────────────────┐
            │ Shell (React)                 │  waits for runtime + outputs to load,
            │ editor, Go/Stop, status       │  then constructs the Session
            └───────┬───────────────────────┘
                    │ go(code) / stop()  — sync from the click
                    ▼
            ┌───────────────────────────────┐
            │ Session                       │  eval queue, output on/off,
            │                               │  snapshot (Notifier)
            └──┬─────────────┬──────────┬───┘
     evaluate  │             │ start/   │ activate() (sync)
               ▼             ▼ restart  ▼
     ┌──────────────┐  ┌───────────┐  onSchedule  ┌─────────────────────┐
     │ Runtime      │  │ Transport │ ───────────► │ Outputs             │
     │ core, mini,  │  │ Cyclist   │ (hap,t,cps)  │ webaudio, (osc,     │
     │ tonal,       │  └─────┬─────┘              │ midi later)         │
     │ transpiler   │        │ now()              └──────┬──────────┬───┘
     │ + output     │        ▼                           │ context, │ vocabulary:
     │ vocabulary ◄─┼───────────────────────────────────────────────┘ samples(),
     └──────────────┘  ┌───────────────────────┐         │   now()    aliasBank, .scope()
                       │ WebaudioClock         │ ◄───────┘
                       │ AudioContext, resume()│
                       └───────────────────────┘
```

Headless, the boxes swap and the arrows stay: `WebaudioClock` becomes a `PerformanceClock` (`performance.now()`, nothing to activate), the webaudio output becomes a UDP OSC output, its vocabulary becomes OSC's or none, and the shell becomes a CLI or file watcher. Known blockers today: `packages/osc/osc.mjs` imports `@strudel/webaudio` for the clock bridge, and OSC goes over a websocket to `server.js` rather than UDP.

## Open questions

- Package name: `studio` is a working name
- Whether `Notifier` should become a shared package rather than a copy
