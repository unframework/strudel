# Aftertouch: live knobs on queued and sounding notes

Branch: `worktree-aftertouch` (based on `nm/dirt-patches`). Status: superdough and SuperDirt paths implemented.

## Intent

Turning a knob should be heard right away, not after the ~100 ms lookahead plus the next note onset. A control fed by `cc()` or `slider()` is normally read once when the note is queried, so long notes and drones ignore the knob until the next note. The mental model is aftertouch: every note sent to the engine subscribes to the knobs its controls were computed from, from the moment it is queued until its release ends.

Semantics stay those of a query: only the knob is read again. Signals such as `sine` stay frozen at the sampled time, and anything where a knob decides structure (`fast(cc)`, picking an inner pattern) falls back to the normal scheduled path.

## Design

- Live closures: `ref()` with a plain value tags its haps with `context.live = { value, read }`; `Hap.withValue` and `Hap.app` compose `read` as values combine. A closure is only valid while `live.value === hap.value`, so values replaced any other way drop back to the scheduled path.
- Registry (`packages/core/aftertouch.mjs`): `getTrigger` tracks haps with a live value when the output has an `aftertouch` handler, tags them with a sequential `touchid`, and pushes changed controls until the note's end plus release.
- SuperDirt (`packages/osc/osc.mjs`, `packages/dirt-patches/scd/aftertouch.scd`): touch ids are prefixed with a per-REPL session so REPLs sharing a SuperDirt don't collide. The OSC side sends at most one `/dirt/touch` per touch per 20 ms, merging changes so the latest value of each control wins. The SC side keeps a touch table from the event's filter and level nodes, and `n_set`s them in a bundle timed at the note's onset while it is still queued. Covers gain, cutoff, resonance, hcutoff, hresonance, bandf and bandq, including filters with envelopes.
- superdough (`packages/superdough/aftertouch.mjs`): a `Touch` per note is opened before the async sample load and attached once nodes exist; changes are applied with `setTargetAtTime`. Covers gain, velocity, postgain, cutoff, resonance, hcutoff and hresonance.

## Next

- Push instead of poll: the registry currently re-reads every tracked note every 10 ms, even when no knob moves. A global nudge would replace the interval: the MIDI CC handler (`packages/midi/input.mjs`, including cue mutations) and the slider update (`packages/codemirror/slider.mjs`) call `aftertouch.refsChanged()` after writing, which coalesces bursts into one push per microtask. Zero idle work and no poll delay, at the cost of every writer having to remember the call and every touch being recomputed on any knob move. Expiry moves to `track` and push time. The later step is observable cells with dependency keys so only notes reading the moved knob are recomputed, and plain `ref(() => x)` accessors stop being live.
- Tighten closures: `Hap.app` should capture operand values instead of whole haps, and only write `context.live` when a side is live.
- Filter envelopes: cutoff is skipped when the filter has an envelope, because the envelope bakes cutoff into automation on the same `frequency` param. Scheduling the envelope on the biquad `detune` param (cents) instead would let cutoff move freely; the ladder worklet needs a detune param for this.
- Orbit-level controls (room, delay, duck, dirt patch orbit effects) and FX chains are not touched yet.
