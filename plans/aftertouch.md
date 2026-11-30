# Aftertouch: live knobs on queued and sounding notes

Branch: `worktree-aftertouch` (based on `nm/dirt-patches`). Status: superdough path implemented, SuperDirt not started.

## Intent

Turning a knob should be heard right away, not after the ~100 ms lookahead plus the next note onset. A control fed by `cc()` or `slider()` is normally read once when the note is queried, so long notes and drones ignore the knob until the next note. The mental model is aftertouch: every note sent to the engine subscribes to the knobs its controls were computed from, from the moment it is queued until its release ends.

Semantics stay those of a query: only the knob is read again. Signals such as `sine` stay frozen at the sampled time, and anything where a knob decides structure (`fast(cc)`, picking an inner pattern) falls back to the normal scheduled path.

## Design

- Live closures: `ref()` with a plain value tags its haps with `context.live = { value, read }`; `Hap.withValue` and `Hap.app` compose `read` as values combine. A closure is only valid while `live.value === hap.value`, so values replaced any other way drop back to the scheduled path.
- Registry (`packages/core/aftertouch.mjs`): `getTrigger` tracks haps with a live value when the output has an `aftertouch` handler, tags them with a sequential `touchid`, and pushes changed controls until the note's end plus release.
- superdough (`packages/superdough/aftertouch.mjs`): a `Touch` per note is opened before the async sample load and attached once nodes exist; changes are applied with `setTargetAtTime`. Covers gain, velocity, postgain, cutoff, resonance, hcutoff and hresonance.

## Next

- Push instead of poll: the registry currently re-reads every tracked note every 10 ms, even when no knob moves. A global nudge would replace the interval: the MIDI CC handler (`packages/midi/input.mjs`, including cue mutations) and the slider update (`packages/codemirror/slider.mjs`) call `aftertouch.refsChanged()` after writing, which coalesces bursts into one push per microtask. Zero idle work and no poll delay, at the cost of every writer having to remember the call and every touch being recomputed on any knob move. Expiry moves to `track` and push time. The later step is observable cells with dependency keys so only notes reading the moved knob are recomputed, and plain `ref(() => x)` accessors stop being live.
- Tighten closures: `Hap.app` should capture operand values instead of whole haps, and only write `context.live` when a side is live.
- SuperDirt: send `touchid` with the event, keep a per-touch override table in SC applied at synth creation, then `n_set` the event's nodes; throttle per touch to cap OSC traffic.
- Filter envelopes: cutoff is skipped when the filter has an envelope, because the envelope bakes cutoff into automation on the same `frequency` param. Scheduling the envelope on the biquad `detune` param (cents) instead would let cutoff move freely; the ladder worklet needs a detune param for this.
- Orbit-level controls (room, delay, duck, dirt patch orbit effects) and FX chains are not touched yet.
