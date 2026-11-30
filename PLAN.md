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

- MIDI controller bespoke surface
- [cued ramps](plans/cued-changes.md): `enter`/`exit` signals that ramp 0→1 or 1→0 from evaluation time or the next aligned cycle, with shorthands like `exit4`, composed with `range`, `mgain`, `mask` or `xfade`; state is an id in code plus in-memory timing for the current run
- [aftertouch](plans/aftertouch.md): knobs and sliders update the controls of queued and sounding notes without waiting for the lookahead, via recompute closures carried on haps; superdough and SuperDirt done with push-on-change, superdough filter envelopes next
- [visualizer data feeds](plans/vis.md): push source, highlight activations and other live data to a separate visualizer (TouchDesigner or custom Godot) as timetagged OSC through the stock bridge; highlights measured at a few KB/s; source and highlight feed plus `pnpm vis-tty` terminal reference visualizer built on `nm/vis`; the visualizer may also drive stage lights over sACN/Art-Net
- Continuation mode: after a tab refresh or an accidental stop, resume evaluation at the right moment by preserving clock time instead of restarting from cycle 0

## TBD
