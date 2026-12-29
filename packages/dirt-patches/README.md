# @strudel/dirt-patches

SuperDirt patches for [drone-server](https://github.com/unframework/drone-server) and the Strudel controls that drive them, documented in the REPL like built-in ones. The `.mjs` files register and document the controls; `scd/` holds the SuperCollider side, which the drone-server engine loads from this checkout (`DIRT_PATCHES` points at `scd/`, default `~/strudel/packages/dirt-patches/scd`). After editing a patch, `dronectl dirt reload` re-applies it to the running SuperDirt.

| Patch | Adds |
| --- | --- |
| `scd/synths.scd` | superdough-compatible synths, ADSR, `lpf`/`hpf`/`bpf` and their envelopes, Strudel's `gain`, `clip` and `delaysync` semantics |
| `scd/corpus.scd` | `cr…` Corpus resonator |
| `scd/drone.scd` | `dsaw`, `dsine`, `dtri`, `dsquare`, `dpulse` steered drone voices with gliding FM |
| `scd/grit.scd` | `grit…` orbit saturator |
| `scd/ofilters.scd` | `olpf`/`ohpf`/`obpf` orbit filters |
| `scd/daverb.scd` | `daverb`/`dv…` Dattorro plate reverb, needs the DaVerb UGen |
| `scd/tremolo.scd` | Strudel's `tremolo`/`tremolosync` with `tremolodepth`, `tremoloskew`, `tremolophase`, `tremoloshape` |
| `scd/duck.scd` | Strudel's `duckorbit` sidechain with `duckdepth`, `duckonset`, `duckattack` |
| `scd/aftertouch.scd` | live `gain`, filters, synth controls and orbit effects on queued and sounding notes, for controls fed by `cc()` or sliders |

`scd/oscillators.scd` is not a patch but the through-zero polyBLEP oscillators and FM operator shared by `synths` and `drone`. `scd/touches.scd` is not a patch either: it holds the touch table that `aftertouch` and `drone` register notes into, and `index.scd` passes it to every patch. `scd/index.scd` loads the patches in order; `ofilters` places itself after `grit`, `daverb` after SuperDirt's reverb, `corpus` runs after the amplitude envelope, and `tremolo` takes the place of SuperDirt's own `tremolo` module (`tremolorate`), so it follows `corpus`. `duck` goes last on each orbit, just ahead of SuperDirt's meter and output. `aftertouch` loads last so its level node is the final module before SuperDirt's gate.

## daverb

`ugens/DaVerb` is a scsynth port of superdough's `dattorro-reverb` worklet and renders the same output sample for sample. Unlike the browser, where each event has its own send level, `daverb` and the `dv…` parameters apply orbit-wide and the latest event wins, so give reverbed layers their own orbit.

### Building the DaVerb UGen

```sh
sudo apt install cmake
git clone --depth 1 -b Version-3.13.0 https://github.com/supercollider/supercollider ~/src/supercollider  # match scsynth -v
cmake -S ugens/DaVerb -B build -DSC_PATH=~/src/supercollider -DCMAKE_BUILD_TYPE=Release
cmake --build build && cmake --install build
```

This installs into `~/.local/share/SuperCollider/Extensions/DaVerb`. Restart the engine afterwards, since sclang only picks up new classes on startup and `dirt reload` is not enough.

## duck

As in superdough, an event with `duckorbit` dips the whole output of its target orbits, delay and reverb tails included, and drone voices too since they play into the orbit. `duckorbit("2:3")` and the per-orbit `duckdepth`/`duckonset`/`duckattack` lists reach SuperDirt as `:`-joined strings, which `@strudel/osc` encodes. Targets map to orbits the way `orbit` does, wrapping past the last one. The ducking event itself must go through SuperDirt's normal playback, so a drone voice can be ducked but cannot trigger ducking.

## aftertouch

An event with a `touchid` (sent by `@strudel/osc` for notes whose controls read a knob) keeps its filter and level nodes addressable until its gate ends. `/dirt/touch <touchid> <control> <value>…` then `n_set`s them, timed at the note's onset if it is still queued. The note's `gain` moves from `dirt_gate`, where it is fixed at creation, to a `strudel_level` node with the same law. Filter cutoffs stay live under a filter envelope, as the envelope is in ratios of the cutoff. Synth controls (`fmi`, `fmh`, `vib`, `vibmod`, `pw`, `pwrate`, `pwsweep`, `detune`, `spread`, `noise`) are set on the note's group, since SuperDirt doesn't keep the instrument's node id. Any other control that an orbit effect takes (`delay`, `delaytime`, `delayfeedback`, `delaysync`, `room`, `size`, `daverb` and its `dv` controls, `olpf` and the other orbit filters, …) is set on that effect while the note lasts, so a knob moving after the orbit's last note has ended waits for the next note. Drones register their own touches: `freq`/`note`, `gain`, `fmi`, `fmh`, `pw` and `pan` are set on the voice with a short glide instead of the event's, and orbit effects follow as for notes. Other controls are ignored.

## Strudel compatibility

`synths.scd` makes SuperDirt behave like Strudel's built-in synth engine (superdough), so patterns written for the browser sound roughly the same over OSC:

- **Synths:** `sine`, `sawtooth`, `square`, `triangle` (and `sin`/`saw`/`sqr`/`tri`), `pulse` (`pw`, `pwrate`, `pwsweep`), `supersaw` (`unison` up to 16, `spread`, `detune`; replaces SuperDirt's own `supersaw`), and the noises `white`, `pink`, `brown`, `crackle` (`density`). With no note they play C2, like Strudel. The oscillators take `noise`, vibrato (`vib`, `vibmod`), the pitch envelope (`penv`, `pattack`…, `panchor`) and single-operator FM (`fm`, `fmh`, `fmwave`, `fmattack`…, `fmenv`).
- **Envelope:** `attack`/`decay`/`sustain`/`release` are Strudel's ADSR, with the release after the note ends, on these synths and on samples. `sustain` is the level (0–1), never SuperDirt's note length, so `.sustain(0)` plucks instead of dropping the note.
- **Filters:** `lpf`/`hpf`/`bpf` follow Strudel: `resonance` in its 0–50 dB scale, filter envelopes (`lpenv`, `lpattack`…, `fanchor`), and `ftype` `12db`/`24db`/`ladder` (ladder is lowpass only).
- **Delay:** `delaysync` sets the delay time in cycles, which the browser converts to seconds itself and SuperDirt would ignore. Any event with `delay` gets Strudel's defaults: 3/16 of a cycle and feedback 0.5, capped at 0.98. An explicit `delaytime` in seconds still wins.
- **Levels and length:** `gain` is linear like Strudel (SuperDirt's own curve is gain⁴), and `clip`/`legato` set note length (Strudel sends `clip`, which stock SuperDirt ignores).

It installs through SuperDirt's own extension points: a `~diversion` hook renames Strudel's `sustain` before SuperDirt computes note length, a `~play` hook resolves the envelopes once it has, and the `envelope`, `lpf`, `hpf` and `bpf` modules are replaced. Not ported: filter LFOs (`lprate`…), FM operators beyond the first, noise FM waves, `partials`, `bank`, and the exponential pitch envelope curve.

## Parity harness

`pnpm parity` renders each pattern in `parity/cases.mjs` through both engines and compares the results: overall level, octave-band spectrum, RMS envelope over time, and the strongest spectral peaks. A case passes when all three differences stay within `--tolerance` dB (default 1). Differences more than 40 dB below the loudest part of a render are ignored, so near-silent residue doesn't swamp the result.

```sh
pnpm parity                                    # every case
pnpm parity fm lpf --detail                    # cases whose name contains "fm" or "lpf", with full tables
pnpm parity --code 'note("c2").s("sawtooth").fm("2:4.01")'   # ad-hoc pattern
```

Both sides run the real code. Strudel renders through `@strudel/render` (superdough in headless Chromium on an `OfflineAudioContext`). SuperDirt runs in a separate sclang with these patches loaded, against a server that is never booted: its OSC output is recorded and played through `scsynth` in non-realtime mode, so the live drone engine is never touched. Each hap reaches SuperDirt as the same controls `@strudel/osc` would send it. Orbit `amp` is 1, so levels compare the synthesis, not the engine's mix. Renders, the event list and `report.json` land in `parity/out/<case>/` for listening.

To cover a newly ported feature, add a case with a pattern that isolates it.
