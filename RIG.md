# Live rig

A personal guide to performing with this fork: what the pieces are, how they connect, how to pack and set up for a show, and how to run one. `PLAN.md` and `plans/` track how features get built. This file covers using them together. It's a first draft, so expect sections marked TBD.

## The pieces

```
 X-TOUCH COMPACT ──MIDI──┐
 external MIDI clock ────┤
                         ▼
               browser REPL (linectrl fork)
               sketches, snippets, cues, IN/BIN, plot
                  │                      │
          superdough (WebAudio)    OSC over websocket
          headphones / preview           │
                                         ▼
                                    OSC bridge ──OSC──► drone-server box
                                                         sclang engine + SuperDirt
                                                         + dirt-patches/scd
                                                         └► PipeWire ► PA / USB interface
               sample server ◄── samples('local:'), warps
               visuals (TBD) ◄── hap stream?
```

- **REPL**: this repo's website, deployed as the linectrl build. Settings, the controller deck and snippets live in the browser's localStorage, keyed by origin.
- **Sound engine**: [drone-server](https://github.com/unframework/drone-server) (`~/drone-server`) runs one sclang engine with SuperDirt as a layer: `dronectl dirt start`. It loads `packages/dirt-patches/scd` (`DIRT_PATCHES`), so drone voices, daverb, corpus, grit, orbit filters, tremolo and duck sound like superdough. After editing a patch, run `dronectl dirt reload`. After changing the DaVerb UGen, restart the engine.
- **OSC bridge**: turns the REPL's websocket messages into OSC for SuperDirt (`pnpm osc`). Its URL is a REPL setting, so the bridge can run on the engine box instead of the laptop.
- **Controller**: Behringer X-TOUCH COMPACT, picked in the top bar. Sketches only use `IN(cc)` / `BIN(note)` and never name the device, so they still play without it, using the stored values.
- **Clock**: either the REPL's own clock or an external MIDI clock, picked in the top bar.
- **Samples**: `pnpm sampler` serves `samples/` along with beat-warped renders for `beatsync`/`beatwarp`/`cue`.
- **Recording/rendering**: `dronectl rec start` records the engine output, and `packages/render` renders sketches offline (audio, and keyframed code video) to turn sessions into finished pieces.
- **Visuals**: TBD, see below.

## Feature map

Feature branches are replayed onto upstream in layers by `restack.py` (its `REPLAY` list is the authoritative order), and the fork's `main` and `dev` sit on the merged head of all of them, so a show build is just `dev`. Roughly: helpers and repo tooling first, then the top bar and MIDI basics, then the SuperDirt foundation, then features that each carry their own superdough, OSC and SuperDirt pieces, with the controller controls on top. `nm/sample-cues` sits outside the stack for now and has to be merged in by hand.

| Feature | Where | Used live for |
| --- | --- | --- |
| `at`, `above`, `below`, `lstep`, `mgain`, `tr`/`trl`, `setBpm` helpers | `nm/linectrl` | everyday pattern shorthand in sketches |
| Supabase private pattern sync | `nm/supasync` | same sketches on every device |
| Offline audio and keyframed code video renders | `nm/record` | turning sessions into finished pieces |
| Top bar: level meter, beat display, orbit chips, MIDI clock follow | `nm/midi` | locking to other gear, knowing where the bar is |
| Snippets tab | `nm/snippets` | searchable library of patterns to copy into the stage sketch |
| Screen wake lock while playing | `nm/deploy-tweaks` | OSC-only sessions where the browser makes no sound |
| OSC bridge URL setting, safe control encoding, dirt-patches, parity harness | `nm/superdirt` | pointing the REPL at the engine box, SuperDirt sounding like the browser, drone voices, orbit FX |
| `plot` / `plot1` | `nm/plot` | checking slow modulators before letting them loose |
| `enter`/`exit` cued ramps, `x`, `go` | `nm/cues` | edits that land on the bar and ease in instead of jumping |
| Visualizer feed (source, highlights, plots over OSC) | `nm/vis` | driving visuals from the playing sketch |
| Aftertouch: knob moves reshape sounding notes | `nm/aftertouch` | drones and long notes that follow the controller |
| `IN`/`BIN`, MIDI learn, controller widget | `nm/linectrl-controls` | hands-on mixing and bar-cued toggles |
| `markers`, `beatsync`, `beatwarp`, `cue`, `fitbpm` | `nm/sample-cues` | voice and recorded material locked to the grid |

## Traveling rig

### Pack list

- Laptop running the REPL, plus its charger
- Engine box running drone-server, or the laptop itself running the engine (TBD: decide which; one box means fewer failure points, two boxes keep the audio safe from browser hiccups)
- USB audio interface, cables to the PA (TRS/XLR, DI box)
- X-TOUCH COMPACT and its USB cable, plus a hub if needed
- Headphones, for previewing
- Network: the travel router (GL.iNet Opal) and an Ethernet cable for the engine box. Don't rely on venue Wi-Fi alone, since the OSC bridge needs a fixed link between the laptop and the engine box; see Network below.
- Offline copies: the `samples/` folder, all sketches exported to local files in case Supabase can't be reached

### Before leaving

1. Build and deploy the show build (the merged leaf branches), then confirm the deployed URL loads.
2. Run `pnpm parity` on the engine box to catch patch regressions.
3. Play every scene of the set start to finish on the real engine.
4. `dronectl rec start` during a full run-through, then listen back.
5. Deploy the engine box if its last deploy is more than a month old, since its HTTPS cert only renews on deploy.
6. Point the public name back at the travel LAN address if it was moved to a home address.

### At the venue

1. Network: power the router, plug the engine box into a LAN port, join the laptop to the router's Wi-Fi, and if the venue has Wi-Fi, join it as the router's repeater uplink in the router's admin page.
2. Engine: `dronectl out usb`, `dronectl dirt start`, then wait for `dirt` 2 in `dronectl status`.
3. Bridge: check the REPL's OSC URL setting is `wss://gary.live.linectrl.art:8443/osc`.
4. Controller: plug it in, pick it in the top bar, resync so the faders match the stored values.
5. Clock: internal, or follow the house clock if there's other gear.
6. Line check with a sine on each orbit, and set the PA gain with `dronectl vol`.
7. `dronectl rec start` before doors.

### Network

The travel router joins venue Wi-Fi in repeater (WISP) mode for internet and serves its own LAN, `10.11.222.0/24`, so the rig keeps the same addresses at every venue. The router is at `.1`, the engine box (gary) has a reserved lease at `.3`, and the laptop joins the router's Wi-Fi. The Opal has two LAN ports, enough for the engine box plus one more box (visuals or a DMX node); bring a small switch for more.

A REPL served over HTTPS can only reach the bridge as `wss://`, since browsers block plain `ws://` to anything but localhost from a secure page. So the engine box serves drone-web over HTTPS on a public name that points at its private address:

- bridge: `wss://gary.live.linectrl.art:8443/osc`
- panel: `https://gary.live.linectrl.art:8443` (plain `http://gary.local:8790` keeps working)

The cert is a Let's Encrypt DNS-01 cert, issued on the deploy machine and copied over on each deploy. The router answers the name itself with a local DNS entry, so it resolves with no internet, and has a rebind-protection exception for it, since OpenWrt drops public answers that point at private addresses. The public A record still matters for devices that bypass the router's DNS (Chrome secure DNS, Android Private DNS, iCloud Private Relay). It points at the travel LAN address, and has to be moved to the engine box's home address when it's on a home LAN, then back before a gig.

For maintenance with the rig on a home network, behind the travel router, Tailscale is easier than moving that record: the engine box is on the tailnet wherever it has internet, serving the panel and bridge on its tailnet name (port 8791), and SSH works the same way. At a gig stick to the public name above, since it works without internet and without Tailscale on the laptop.

### Engine box hardware

gary is a Raspberry Pi 5 running Raspberry Pi OS Lite.

- No analog out (the Pi 5 has no headphone jack), so sound goes through a USB DAC (`dronectl out usb`). It needs the official 27W USB-C supply for full USB power.
- It rebooted in a loop while mounted on the back of an LCD panel (heat, or a short against the mount); mount it with standoffs and an Active Cooler.
- Power loss is how a gig normally ends. The SD card once silently dropped writes until reseated, so plan on a High Endurance card or an NVMe HAT, a persistent journal capped around 100M (the default journal is RAM-only, so logs vanish with the power), and eventually a read-only root.

### Lighting (Art-Net)

To drive a venue's lighting network, give the sending box a USB Ethernet adapter with a static address in their range (often `2.0.0.0/8`) rather than routing through the travel router, which drops ArtPoll broadcasts. An own DMX node can just sit on the router's LAN.

## Multiple REPL instances

A browser keeps localStorage per origin, so deploying the same build under two domains gives two fully independent REPLs: separate settings, sketch, controller deck, OSC URL and audio output. Possible roles:

- **Stage**: sends OSC to SuperDirt, holds the controller, and plays only the current scene.
- **Prep**: uses superdough to headphones. Here I audition the next scene or snippet, tweak it until it's ready, then paste it into the stage tab with a `.c()` so it comes in on the bar. Because of the parity work, what I hear in the prep tab is close to what the PA will play.

Things to work out:

- Timing between tabs. Each tab runs its own clock, so a prep tab won't share a downbeat with the stage tab. To align them, both tabs could follow one MIDI clock source (the clock follower is in `nm/midi`), or the prep tab could stay loose since it's only for headphones.
- Two tabs on one origin share the controller deck and settings. That's another reason to use separate domains rather than two tabs of the same deploy.
- If both tabs ever send OSC, keep them on separate orbits so their orbit FX (daverb, duck, grit) don't overwrite each other.

## Running a show

Sets are mostly ambient, so the job is to keep a slow arc going and avoid fast switching.

- **Scenes as sketches.** Each scene is a sketch (like `raingrains.js`) with a few named layers on their own orbits. For each scene, write down where it starts (its key, tempo and the layer that comes in first), where it ends, and which layers can carry over into the next scene.
- **Transitions.** Bring the next scene's layers into the stage sketch one at a time with `.c()`, at a long `ease` and `align` set to the phrase length, then drop the old scene's layers the same way. Use duck and daverb tails to cover any seams.
- **Hands.** Map one fader to each layer's `mgain` and a few knobs to slow macros (filter sweep, verb size, drone pitch). Use `BIN(note, 4)` toggles to bring layers in and out on the phrase. Keep the mapping the same in every scene so I can play by muscle memory.
- **Setlist file.** TBD: one file listing scene order, key/tempo, carry-over layers and fallback notes, open in a third tab or printed out.
- **Safety nets.** Have a drone that can hold by itself (`dronectl drone start` plays without the browser) to cover a browser crash or reload. Keep a panic action that fades everything out (TBD: decide between a controller button and `dronectl vol`).

## Visuals

A separate, GPU-heavy renderer, probably on the engine box so one machine handles both sound and image. The feature plan, including the data streams it needs, is in [plans/vis.md](plans/vis.md).

## Open questions

- One machine or two?
- Should the bridge live on the engine box permanently?
- Setlist format, and whether scenes should be sketches, snippets or both.
- Whether to deploy a dedicated show build or always use the merged branch tips.
