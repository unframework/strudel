# Strudel (linectrl fork) Plan

## Goals

- Personal live-coding rig on top of upstream Strudel
- SuperCollider/SuperDirt as an alternative engine
- Hardware-friendly performance: MIDI clock follow, MIDI widgets and buttons, level and measure displays
- Recording, rendering and snippet tooling for turning sessions into finished pieces
- See [RIG.md](RIG.md) for how the pieces fit together in a live setup

## Context

- Pattern-level features are preferred over engine-level ones so that they work for superdough and OSC/SuperDirt alike

## Tasks

- [live MIDI inputs](plans/midi-inputs.md): controller state outside the sketch, read by ambient controls
  - ✅ `IN`/`BTN`/`PUSH`/`RADIO` controls with bar-aligned changes and pending-change LEDs, `MidiInput` slimmed to connection and raw I/O
  - ✅ top-bar status widgets: meters on one shared frame loop, chip/popover widgets for MIDI clock and controller with device picker and resync
  - ✅ in-editor MIDI learn: inline value + learn widget on each control call, writing the next CC/note number into the code
  - ✅ deck mirrors the device: only `IN` and `BIN` remain, every CC and note is tracked and persisted without registration
  - ✅ evaluation declares the alignments in use, so blinking ends as soon as a re-evaluation drops one; lights split from deck bookkeeping
- [cued ramps](plans/cued-changes.md): `enter`/`exit` signals that ramp 0→1 or 1→0 from evaluation time or the next aligned cycle, with shorthands like `exit4`, composed with `range`, `mgain`, `mask` or `xfade`; state is an id in code plus in-memory timing for the current run
- [preview orbits](plans/preview.md): headphone-only preview for SuperDirt, with orbits 15–19 (`.orbit(-1)` to `-5`) on scsynth outputs 3–4; engine side done in drone-server, PipeWire routing to the headphone device next
- [aftertouch](plans/aftertouch.md): knobs and sliders update the controls of queued and sounding notes without waiting for the lookahead, via recompute closures carried on haps; superdough and SuperDirt done with push-on-change, superdough filter envelopes next
- [visualizer data feeds](plans/vis.md): push source, highlight activations and other live data to a separate visualizer (TouchDesigner or custom Godot) as timetagged OSC through the stock bridge; highlights measured at a few KB/s; source and highlight feed plus `pnpm vis-tty` terminal reference visualizer built on `nm/vis`; the visualizer may also drive stage lights over sACN/Art-Net
- Continuation mode: after a tab refresh or an accidental stop, resume evaluation at the right moment by preserving clock time instead of restarting from cycle 0
- Clean up [RIG.md](RIG.md): it has grown section by section from separate notes, so tighten it into one coherent guide
- ✅ [patches](plans/patches.md): replace the `nm/*` branches and `restack.py` with a plain patch stack (one prefixed commit per feature) merged into `main`, which takes over `dev`'s role and is never rewritten; compaction merges have a zero diff, intakes replay the stack onto a new upstream
- [studio](plans/studio.md): ground-up REPL shell as a new `studio/` app (Vite, React, Tailwind + DaisyUI, Storybook) on the unchanged engine, keyboard first, eventually with Go/Stop gating output while the transport keeps running
  - M0: empty app with vanilla CodeMirror, then webaudio engine + session + Go/Stop buttons, then keyboard model, then transport/output split with restart and status
  - TBD: hap highlighting, pop-out widgets, transport UI with tap tempo, versioned pattern store with sync and search
  - TBD: re-add MIDI support
- TBD: [X-TOUCH layout constant](plans/xtouch.md): `XT.ch3.fader`-style names for every control, accepted by `IN`, with widgets, learn and autocomplete
- TBD: [driven controls](plans/midi-inputs.md#driven-controls-idea): a signal feeds a control and the hardware follows it until taken over by hand, gliding back to automation on release
- TBD: [aftertouch for ramps](plans/cued-changes.md#later): long notes follow `enter`/`exit` while they sound, via a periodic push tick

## TBD

- `x` with a live presence (e.g. `x(cc(1), lpf(100))`) already retouches notes via aftertouch, but at presence 1 controls the source does not set stay unset, so no filter node is built and moving the knob later has nothing to retouch (gain always works); fix by having `x` write the neutral value for target controls, possibly only when presence is live, to avoid a filter on every note
- studio: the stage owns the CodeMirror `EditorState` (a `StageDoc` created by `useStage` once the pattern is ready, with `dispatch`, `attach(view)` via `dispatchTransactions`, and `rewrite`), so programmatic edits such as cue ids go through the stage's gating instead of an editor ref, `draftRef` and `onChange` mirroring go away, and undo history and selection survive remounts and pattern switches; open points are who supplies the editor extensions (a factory from the editor module, or `appendConfig` on attach) and notifying React only when the modified flag changes
