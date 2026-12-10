# Cued ramps: enter and exit

Branch: `nm/cues` (based on `nm/dirt-patches`). Status: implemented except the wrap shortcut.

## Intent

While live editing I want a change to start when I evaluate it, or on the next bar boundary (1, 2 or 4 bars away), and optionally ramp in over a few bars instead of jumping. Strudel has no state that lasts across evaluations to support this.

The building block is a signal that rises from 0 to 1 starting at evaluation time: `enter`. Its mirror image `exit` falls from 1 to 0. Everything else is ordinary pattern code on top: `range` to morph a parameter, `mul` or `mgain` to fade, `mask` for a hard switch, `x` to turn a voice into a target by degrees, `late` to stagger. My main use is fading a voice out in a funky way, closing its filter before dropping its gain, and then removing the voice by hand later. Silent events in the meantime are fine.

The code holds only a stable identity for each ramp. On its first evaluation, an `enter` or `exit` call gets a random id written into it, and that id never changes after that. The timing state (which cycle the ramp starts on) is kept in memory by the current run of the sketch, under that id. It only matters for that uninterrupted run, and is dropped when the transport stops. Nothing is persisted, so reloads and other tabs can't see or disturb it. The code is therefore never rewritten while it plays, so undo and redo history only ever contains edits you made yourself, plus the one-time insertion of the id.

The hardware controls (`IN`/`BIN` on `Deck`) keep their own value log, because a knob's position is device state rather than code state. The two features share the idea of aligning changes to boundaries, but nothing else.

## Design

### Syntax

```js
$bass: note("c2 eb2 g2 bb2").s("sawtooth").lpf(2000)
  .mul(lp(exit4)).mgain(exit4.late(2))           // filter closes over 4 cycles, gain follows 2 cycles behind

$lead: note("c4 g4").lpf(enter.rangex(800, 2000)) // rise over 1 cycle, starting right away
  .room(enter(4, 4).range(.2, .6))                 // next multiple of 4 cycles, then rise over 4

$pad: note("c3 g3").s("sawtooth").lpf(1200)
  .x(exit8, lp(0).gain(0))                         // filter closes on a log scale while the gain fades

$drums: stack(
  s("bd*4, hh*8").mask(exit(0, 4)),                // hard switch on the next multiple of 4 cycles
  s("bd*8, hh*16").mask(enter(0, 4)),
)
```

- Signature: `enter(len = 1, align = 0, id?)` and the same for `exit`, all positional, with the id after whichever numbers are written. `len` is the ramp length in cycles, 0 to jump. `align` is the boundary in cycles, 0 to start as soon as the scheduler can play it (about 0.1 s after evaluation).
- Shorthands `enter2`, `enter4`, `enter8`, `enter16`, `enter24`, `enter32` and `exit2` … `exit32` fix `len`, taking only `align` and the id.
- They are continuous signals, sampled at the start of each queried span. Used as a control or a mask, they are read at each note's onset, so notes that start before the boundary hear the old value, and each note gets its own step of the ramp. `_plot()` shows a smooth ramp.
- Without an id (outside the editor, in `@strudel/web` or scripts, or once the transport has restarted) `enter` stays at 1 and `exit` at 0, i.e. the ramp has already happened.
- `.mul(lp(exit4))` only scales a cutoff the voice already sets: in control arithmetic, a field missing on the left is copied from the right, so it would set the cutoff to below 1 Hz instead.

### One-shots: `go`

`go(align = 0, pat?, id?)` plays the first cycle of `pat` once, with the pattern's cycle 0 moved to the aligned start, e.g. `go(4, s("vox:3").slow(2))`. Time transforms belong inside the call. After it they would scale around cycle 0 and move the event far from the boundary, so only value methods, `late` and `early` are safe there. Without a pattern it is a single empty event one cycle long, for chaining controls (`go(4).s("crash")`, or a bare `go.s("crash")`) or for use as a mask. It shares ids, minting and run state with the ramps (stored with `len` 0), so it fires once per id and plays nothing without an entry. The widget shows the waiting arc, then the check once it has fired.

### Id token

- The first evaluation of an `enter` or `exit` call without an id appends one without filling in defaults: `enter(4,'#k3x9')`. A bare reference becomes a call: `exit4.late(2)` turns into `exit4('#k3x9').late(2)`. Ids are `#` plus 4 random base-36 characters (about 1.7 million possible), with no meaning of their own and not meant to be edited by hand. The `#` makes them easy for the editor to find.
- Each mention is its own ramp with its own id. Two mentions evaluated together start together.
- The transpiler mints ids, but only when an editor is attached (`cueRun.isMinting`). Without one it still turns bare references into calls, with no id. Property names (`x.enter`), object keys and names the code declares itself (`const enter = …`, parameters) are left alone.
- The editor writes ids into the code after a successful evaluation, and only ids whose call actually ran. If the code was edited while the evaluation ran, it writes nothing and logs a warning, and the next evaluation mints again. Inserting one is the only rewrite this feature makes during playback, and it happens at eval time, when you expect the code to change.
- A new id must not match any id minted earlier in the same run, or any id already in the document. Ids from earlier runs, other sketches or the undo history have no entry, so they can't pick up someone else's timing.

### Ramp state

- The run (`cueRun` in core) keeps an in-memory map of id → `{ armedAt, at, len }` for the ramps it has started, e.g. `{ '#k3x9': { armedAt: 130.6, at: 132, len: 4 } }`. Only ids minted during this run are ever in it.
- The signal reads that entry at query time: 0 before `at`, rising to 1 over `len` cycles, then 1 (inverted for `exit`). No entry reads as already settled.
- Life cycle:
  - **Call has no id:** evaluating mints an id and stores a start of `nextBoundary(now + 0.1 s, align)`. Stamping a little ahead of the scheduler's position stops a boundary from landing inside events that are already scheduled.
  - **Id with an entry:** re-evaluating keeps the entry, so editing around a pending ramp doesn't restart it.
  - **Id with no entry:** the id comes from an earlier run, so the ramp reads as settled. To ramp again, delete the id and evaluate.
  - **Transport stops or starts:** the run ends and its map is dropped, since cycle numbers restart. A page reload has the same effect.
- What undo does:
  - Undoing the id insertion removes the id, so the next evaluation mints a new one and starts the ramp again. That matches what the text now says.
  - Undoing or redoing other edits leaves ids alone, so pending ramps keep their timing.
- A copied and pasted call shares its id, and therefore its timing, with the original. Deleting the id of one of them gives it a fresh start.

### Widget

- An inline widget sits on top of the id (a CodeMirror replace decoration), so the id isn't visible and its length never changes.
- A `MatchDecorator` finds `'#xxxx'` literals anywhere in the code, so widgets appear on load, paste and undo without waiting for an evaluation. The id is an atomic range, so the cursor skips over it and backspace deletes it whole.
- Waiting: a blinking arc that fills as the boundary approaches. Ramping: the arc shows the ramp's progress. Settled: a dim ring with a checkmark.
- The widget reads its state from the run's map and never edits the code. It shows the ramp's own timing, so a `.late(2)` after it isn't reflected.

### Life cycle of one cue

A cue is page-level state keyed by its id, like a MIDI control keyed by its number, except that the key is minted on demand and the state lives only in memory. Its parts: the `'#k3x9'` literal in the text, and in `cueRun` the set of ids minted this page session (`_minted`), the minted ids no call has run yet (`_fresh`) and the timing map (`_cues`). The audio reads it through the signal `enter` returns, the widget by id.

1. **Written:** `enter(4, 4)` without an id. Nothing in memory, no widget.
2. **Minted** while transpiling, only with an editor attached (`isMinting`): the plugin picks an id that is neither in the document nor in `_minted`, adds it to both `_minted` and `_fresh`, passes it to the call in the transpiled code, and records the text insertion in `meta.cueMints`. Without an editor nothing is minted and the call reads as settled for good.
3. **Armed** when the call runs: `arm()` takes the id out of `_fresh` (it is now claimed) and, if the transport is running, stores `{ armedAt, at, len }`. While stopped nothing is stored and the cue reads as settled for good, which includes the evaluation that starts playback. A call that never runs (dead code, an earlier throw) leaves its id fresh and unused.
4. **Written into the text** after evaluation: `insertCueIds` inserts claimed ids if the document did not change during the evaluation. Otherwise it warns, the next evaluation mints again, and the old id is left in memory unread. A failed evaluation never gets here, though step 3 may already have stored its timing.
5. **Live:** the scheduler queries the signal, which reads `get(id)` at each note onset. The `MatchDecorator` finds the literal and the widget reads `get(id)` every frame (waiting, ramping, then settled, where its loop stops). The widget knows nothing about evaluation: it only needs the id that evaluation wrote into the text.
6. **Re-evaluated:** the literal is there, so nothing is minted, and `arm()` does nothing because the id is no longer fresh. Timing is kept.
7. **Edited:** a pasted copy shares the timing. Undoing the insertion or deleting the id goes back to step 1. Other undo and redo leaves it alone.
8. **Transport stops or starts:** the next `_syncTransport()` that notices clears `_cues`. The id stays in the text and in `_minted` but can never be armed again, so it reads as settled until it is deleted.
9. **Reload, another tab or sketch:** memory is gone and the literal reads as settled.

### Code

- `packages/core/cue.mjs`: `CueRun`, `enter`, `exit`, the shorthands and `go`.
- `packages/transpiler/plugin-cues.mjs`: mints ids into calls and turns bare references into calls.
- `packages/codemirror/cues.mjs`: writes minted ids after evaluation, and the arc widget.

## Later

- A keyboard shortcut that wraps the expression under the cursor in a common fade, such as appending `.mgain(exit4)`.
- Show `exit` ramps as an emptying arc rather than a filling one.
- Aftertouch for ramps: a long note (e.g. a 16-bar sample) reads `enter`/`exit` once at its onset, so a fade never progresses while it sounds. Ramps should opt into live rereads (`hap.withLive`, like `IN`) so sounding notes follow the ramp, as a deliberate exception: `sine`, `perlin` and other signals stay frozen at onset. Ramps change without any input, so instead of `refsChanged()` on a message they need a periodic push tick while a ramp is in progress (see [aftertouch](aftertouch.md)).

## Known limitations

- Block evaluation only checks the evaluated block for ids already in use, so a new id could in theory match one in another block (about 1 in 1.7 million per id).
- If an evaluation fails after transpiling, its minted ids are never written and simply go unused.
- Destructured declarations (`const { enter } = …`) are not seen as shadowing, so references to them get an id.
- On long lines the widget can wrap onto its own line.

## Acceptance testing

1. Play `$: s("bd*4").gain(.3)`, then change it to `$: s("bd*4").gain(enter(0, 2).range(.3, 1))` and evaluate. An id appears in the call, drawn as an arc that fills up, and the kick gets louder exactly on the next even cycle.
2. Evaluate again without changes: nothing restarts and the ring stays dim.
3. Use `.lpf(2000).mul(lp(exit4)).mgain(exit4.late(2))` on a sawtooth voice: two ids appear, the filter closes over 4 cycles and the gain fades 2 cycles behind.
4. Use a bare `enter8` in a fresh call: it becomes `enter8('#…')` and the arc tracks an 8-cycle ramp.
5. Start a ramp, then stop before it finishes and start again: the ramp reads as settled right away.
6. Undo the id insertion and evaluate: a new id is minted and the ramp starts again.
7. Evaluate a block with `enter` with block-based evaluation enabled: the id lands in the right call.
