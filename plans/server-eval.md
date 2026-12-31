# Server eval

Run evaluation and the scheduler on the box that already runs SuperDirt, with [Studio](studio.md) in the browser as its editor and remote display.

## Why

- The transport survives browser reloads and crashes.
- An external MIDI clock plugs straight into the machine that follows it.
- OSC timestamps no longer depend on the laptop and server clocks agreeing.

The link is almost always local Wi-Fi, so some lag is fine, but nothing across it can be synchronous.

## Where each piece goes

The whole `Session` moves, not only the scheduler. Everything shares one WebSocket.

| Browser | Server |
|---|---|
| Text, edit log, placements, undo | Evaluation, scheduler, transport |
| Widget rendering and gestures | Mounts, aftertouch |
| Cue minting | Cue arming and timing |
| Hap highlights, beat display | Haps, transport anchor and cps |
| Controller connection, MIDI learn | `Deck` (control values), MIDI clock, OSC output |

- **Session:** the browser sends code and gets back the version, locations and sites. The session stops only on an explicit Stop, not when the page goes away.
- **Clock:** the browser estimates its offset from the server clock with pings, then works out the cycle locally from the transport anchor and cps.
- **Highlights:** haps are sent ahead of time with their start and end, and `queryHaps` stays in the browser.
- **Mounts:** plain data plus synced values, addressed by evaluation version and mount index. Messages for an old evaluation are dropped. There are two kinds of channel:
  - Value, browser to server: only the latest one matters, so no replies or queue. Used by `slider`.
  - Feed, server to browser: runs only while a widget shows it. Used by `_plot` and `_harmony`.
- **Slider:** edits still loop through the editor, and only the final `mount.set()` crosses over. Aftertouch sits below that call, so it needs nothing of its own.
- **Plot:** samples are sent by cycle position, with corrections when an input changes. The browser draws and scrolls them.
- **Cues:** minting only needs the code and a random id, so it stays synchronous next to the editor. Each Go carries the minted ids that have not yet been in a successful evaluation, for the server to arm. The server sends back each cue's timing, and the widget works out its phase.
- **MIDI controls:** the controller stays plugged in near the laptop, and the browser acts as a remote MIDI port at the `MidiInput` boundary: messages in, `sendCC` and `sendNote` out. `Deck` keeps the last values while the browser is away.

## Implications

- **Reconnecting:** a fresh page has the evaluated code but no edit log from it to the current text. Whatever is easiest will do, including no widgets until the next Go.
- **Shared thread:** evaluation, plot sampling and the scheduler block each other, so an infinite loop in a pattern stops the music. Saving the last good code and the transport anchor would let a restarted server resume in place.
- **Access:** the server runs any code it is sent, so it must only be reachable over the tailnet.
- **Webaudio:** stays available by running the session in the page, behind the same message boundary. The level meter has no source when SuperDirt makes the sound.

## Steps

- Put the message boundary between the session and the UI with both ends still in the page, with mounts as data and channels
- Move the far end to a Node process: OSC over UDP, without the `@strudel/webaudio` import in `osc.mjs`
- MIDI clock on the server
- Controller through the browser as a remote MIDI port
