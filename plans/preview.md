# Preview orbits

Headphone preview for SuperDirt, like the cue button on DJ decks: mark a pattern as preview and it plays only in the headphones, fully bypassing the main output. Preview gets its own set of orbits, so when a pattern is promoted to main it starts from main's orbit state, not whatever the preview orbit had built up. No superdough support, and no main/cue blend.

## Design

One SuperDirt with 20 orbits: 0–14 are main, 15–19 are preview and output to scsynth channels 3–4. SuperDirt picks orbits with `orbits @@ index`, and sclang's `@@` wraps negative numbers from the end, so `.orbit(-1)` to `.orbit(-5)` reach orbits 19–15 with no Strudel changes. `duckorbit` goes through the same lookup, so `.duck(-2)` from a preview kick ducks a preview orbit. Promoting a pattern means changing its orbit number to a main one.

Alternatives considered:

- Two SuperDirt instances on one scsynth, with preview on its own UDP port (the bridge already honours a per-message `port`, so `.oscport(57121)` would route it). This gives cleaner separation but needs per-instance patch loading, a fix for the global `OSCdef(\strudelTouch)` in `touches.scd`, and aftertouch remembering which port a hap went to.
- Two scsynth servers driven by one sclang. Preview CPU overload couldn't glitch the PA, and the preview server could output straight to the headphone device. This costs loading samples twice and sending SynthDefs to both servers. It's the upgrade path if previewing ever causes dropouts on main.

Caveats:

- Wrapping continues past the range: `-6` lands on main orbit 14 and `20` on orbit 0, so a typo plays on the PA without any error.
- Preview and main share one DSP thread.
- SuperDirt logs `event falls out of existing orbits` for every negative-orbit event. The event still plays on `orbits @@ index`, but `warnOutOfOrbit` can't silence it because the `index < 0` test sits outside the flag (`SuperDirt.sc` around line 296).
- Drones are keyed by the resolved orbit index, so `-1` and `19` share a drone voice.
- After promotion, haps already queued in the lookahead still play in the headphones, and preview drones keep sounding until they release.

## Done

- Engine (`~/drone-server/engine.scd`): 4 output channels, SuperDirt started with `(0 ! 15) ++ (2 ! 5)`, and `~dirtSetAmp` applies the voiceover duck only to main orbits so the headphones don't dip. Recording and the level meter already read only bus 0, 2 channels.
- `memSize` doubled to `8192 * 64`: with 20 orbits the per-orbit global effects ran out of RT memory (`DelayC_Ctor: alloc failed`) and scsynth exited on `/dirt/start`.
- daverb, grit, duck and ofilters already use `DirtPause`, so the extra idle orbits should cost little.
- Routing (`~/drone-server/engine.sh`): scsynth's four outputs are wired explicitly via `SC_JACK_DEFAULT_OUTPUTS` (and `ENGINE_JACK_OUTPUTS`), 1-2 into `engine_bus` and 3-4 into a second loopback `preview_bus` → `preview_out`. `preview_out` starts on `preview_off`, a lingering null sink `engine.sh` creates if missing, with `node.dont-fallback=true node.linger=true`.
- Controls (`dronectl`): `preview analog | usb | bt [mac] | <sink node.name>` retargets `preview_out` on the running engine via `pw-metadata <id> target.object <name>`, resolving sinks the same way as `out`; `preview off` goes back to `preview_off`; `preview` alone shows the target and what it is actually linked to; `vol preview` sets the `preview_out` volume. No casting (seconds of latency, and `cast_bus` would mix with main), and `cast_bus` is refused as a target. The choice is not stored and resets to off whenever the engine exits. The web panel hides `preview_bus` and `preview_off` from its sinks.

## Routing findings

Verified by hand on PipeWire 1.4.2 / WirePlumber 0.5.8 (2026-12-02), against fake headphone sinks that could be unplugged and replugged, with the engine playing `sine` on orbit -1 and sink monitors recorded via `pw-record -P stream.capture.sink=true --target <sink>`.

- Fail-silent works: with the target unplugged, `preview_out` sits unlinked while preview keeps playing into `preview_bus`, and the PA measured exact silence. It relinks by itself when the target reappears.
- Both flags are needed. Without `node.dont-fallback`, an unplug moves `preview_out` straight to the default sink (the PA). Without `node.linger`, WirePlumber destroys the node and the whole `pw-loopback` exits, taking `preview_bus` with it. `node.dont-fallback` only applies when there is a target, so `preview_out` must always have one (hence `preview_off`). Don't add `node.dont-reconnect`, which (per `prepare-link.lua`, untested) stops relinking on replug.
- Turning preview off must go through WirePlumber. A target of `-1` or a missing name only blocks the next autolink and leaves an existing link playing, and deleting the links with `pw-link -d` leaves WirePlumber believing the stream is still linked, so retargeting to the same sink later never relinks. Retargeting to the `preview_off` sink moves the links cleanly both ways.
- Runtime targets aren't restored on restart (the startup node property wins), but `preview_out` volume is restored per stream name, so `vol preview` persists as a headphone level.
- WirePlumber 0.5 lists loopback sinks under Filters, not Sinks, so `out`/`preview` can't pick them by name. Real ALSA and Bluetooth devices are unaffected.
- Two devices on separate clocks are fine: one drives the graph and the loopback resamples the other, adding a few milliseconds.
- A single 4-out interface could skip the second loopback by using the pro-audio profile and pinning channels 3–4, but the loopback handles any headphone device.
- With two machines, the headphones must plug into the engine box. Streaming preview back over the network adds too much latency.

## Later

- Web panel: a preview row in the output picker, driving `dronectl preview`.
- `.preview()` sugar, and possibly a Strudel-side guard against orbits outside -5…19 (needs the engine's orbit count, hardcoded or as a setting).
- Release or fade preview drones on promotion.
