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
- Drones are keyed by the resolved orbit index, so `-1` and `19` share a drone voice.
- After promotion, haps already queued in the lookahead still play in the headphones, and preview drones keep sounding until they release.

## Done

- Engine (`~/drone-server/engine.scd`): 4 output channels, SuperDirt started with `(0 ! 15) ++ (2 ! 5)`, and `~dirtSetAmp` applies the voiceover duck only to main orbits so the headphones don't dip. Recording and the level meter already read only bus 0, 2 channels.
- daverb, grit, duck and ofilters already use `DirtPause`, so the extra idle orbits should cost little.

## Routing (drone-server, TBD)

Today scsynth runs under `pw-jack` and connects to `engine_bus`, a virtual sink from `pw-loopback` in `engine.sh`. Its `engine_out` stream follows the default sink that `dronectl out` sets. With 4 outputs, channels 3–4 are expected to stay unconnected until routing is added (check with `pw-link -l`).

- Add a second loopback, `preview_bus` → `preview_out`, the same way as the first.
- Connect all four outputs explicitly: `SC_JACK_DEFAULT_OUTPUTS` takes a comma-separated port list, e.g. `engine_bus:playback_FL,engine_bus:playback_FR,preview_bus:playback_FL,preview_bus:playback_FR`. Set `ENGINE_JACK_OUTPUTS` the same, since `engine.scd` restores the variable from it at startup.
- Pin `preview_out` to the headphone device with `target.object=<sink name>`, in its playback props or at runtime via `pw-metadata <id> target.object <sink>`, which is the natural basis for a `dronectl preview <sink>` command.
- Make it fail silent: by default WirePlumber moves an orphaned stream to the default sink, which is the PA. Set `node.dont-fallback=true` and `node.dont-reconnect=true` on `preview_out`, if the installed WirePlumber supports them.
- Two devices on separate clocks are fine: one drives the graph and the loopback resamples the other, adding a few milliseconds.
- A single 4-out interface could skip the second loopback by using the pro-audio profile and pinning channels 3–4, but the loopback handles any headphone device.
- With two machines, the headphones must plug into the engine box. Streaming preview back over the network adds too much latency.

## Later

- `.preview()` sugar, and possibly a Strudel-side guard against orbits outside -5…19 (needs the engine's orbit count, hardcoded or as a setting).
- Release or fade preview drones on promotion.
