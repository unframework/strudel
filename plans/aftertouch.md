# Aftertouch: live knobs on queued and sounding notes

Branch: `worktree-aftertouch` (based on `nm/dirt-patches`). Status: superdough and SuperDirt paths implemented, pushed on knob changes.

## Intent

Turning a knob should be heard right away, not after the ~100 ms lookahead plus the next note onset. A control fed by `cc()` or `slider()` is normally read once when the note is queried, so long notes and drones ignore the knob until the next note. The mental model is aftertouch: every note sent to the engine subscribes to the knobs its controls were computed from, from the moment it is queued until its release ends.

Semantics stay those of a query: only the knob is read again. Signals such as `sine` stay frozen at the sampled time, and anything where a knob decides structure (`fast(cc)`, picking an inner pattern) falls back to the normal scheduled path.

## Design

- Live closures: `ref()` with a plain value tags its haps with `context.live = { value, read }`; `Hap.withValue` and `Hap.app` compose `read` as values combine. A closure is only valid while `live.value === hap.value`, so values replaced any other way drop back to the scheduled path.
- Registry (`packages/core/aftertouch.mjs`): `getTrigger` tracks haps with a live value when the output has an `aftertouch` handler, tags them with a sequential `touchid`, and pushes changed controls until the note's end plus release. Writers of ref state (MIDI CC input including cue mutations, slider moves) call `refsChanged()`, which coalesces bursts into one push per microtask across all REPLs with sounding touches; ended notes expire on track and push.
- SuperDirt (`packages/osc/osc.mjs`, `packages/dirt-patches/scd/aftertouch.scd`): touch ids are prefixed with a per-REPL session so REPLs sharing a SuperDirt don't collide. The OSC side sends at most one `/dirt/touch` per touch per 20 ms, merging changes so the latest value of each control wins. The SC side keeps a touch table from the event's filter and level nodes, and `n_set`s them in a bundle timed at the note's onset while it is still queued. Covers gain, cutoff, resonance, hcutoff, hresonance, bandf and bandq, including filters with envelopes. Synth controls (FM, vibrato, pulse width, supersaw detune and spread, noise) are `n_set` on the note's group with lagged controls, and orbit effect params (delay, reverb, daverb, orbit filters) on the orbit's `GlobalDirtEffect` nodes while the note lasts, keeping their state cache in sync. Drones register touches from their own play function and retouch the long-lived voice with a short glide; `touches.scd` holds the shared table.
- superdough (`packages/superdough/aftertouch.mjs`): a `Touch` per note is opened before the async sample load and attached once nodes exist; changes are applied with `setTargetAtTime`. Covers gain, velocity, postgain, cutoff, resonance, hcutoff and hresonance.

## Next

- Dependency keys: every touch is recomputed on any knob move. Observable cells with dependency keys would recompute only notes reading the moved knob, and plain `ref(() => x)` accessors would stop being live without a nudge.
- Tighten closures: `Hap.app` should capture operand values instead of whole haps, and only write `context.live` when a side is live.
- Filter envelopes: cutoff is skipped when the filter has an envelope, because the envelope bakes cutoff into automation on the same `frequency` param. Scheduling the envelope on the biquad `detune` param (cents) instead would let cutoff move freely; the ladder worklet needs a detune param for this.
- Time-driven pushes: `enter`/`exit` ramps ([cued-changes.md](cued-changes.md#later)) and driven controls ([midi-inputs.md](midi-inputs.md#driven-controls-idea)) change without input, so they need a periodic `refsChanged()` tick while active, as an intended exception to signals staying frozen.
- superdough orbit effects, FM and FX chains are not touched; SuperDirt is the focus. `pan` is a candidate for the group path once its synths lag it.
