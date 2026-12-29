# X-TOUCH layout constant

Branch: `nm/linectrl-controls`. Status: idea, not started.

## Intent

Sketches address controls by number (`IN(12)`, `BIN(36)`), which is hard to read and to remember. A constant `XT` predeclares every control on the X-TOUCH COMPACT, grouped the way the hardware is laid out, so a sketch reads `IN(XT.ch3.fader)`. The device has a finite set of controls, so the whole table is written once by hand.

## Shape

```js
$: s("bd*4").gain(IN(XT.ch1.fader))
$: s("hh*8").mask(IN(XT.ch2.rec, 1))        // button names to be taken from the device
```

- Column first, matching how the device reads: nine channel strips `XT.ch1` … `XT.ch9`, each with its fader, encoder and the buttons lined up with it. Controls outside the strips (side encoders, transport buttons) get their own groups, e.g. `XT.side.e1`.
- Names follow the labels printed on the device. No numeric keys (`XT[3]`): they autocomplete badly and invite off-by-one between index and strip label.
- Entries are descriptors `{ kind: 'cc' | 'note', num }` rather than bare numbers, and `IN` accepts them, reading a CC value or a note toggle by kind. This rules out reading a button's note number as a CC, and `align` stays `IN`'s second argument. `BIN` remains for raw note numbers.
- The numbers depend on the device's mode and layer (A/B). They are collected by pressing each control and reading the controller popover's message log.
- Plain data in `linectrl/controls/layouts/xtouch.mjs`, exposed as a sketch global. Sketches using it still play without the device, so it bends the "sketches never name the device" rule in [midi-inputs.md](midi-inputs.md) only by name; moving to another controller means editing them.
- The table is also where per-control hardware traits live (motorized fader, encoder with LED ring, momentary button), which [driven controls](midi-inputs.md#driven-controls-idea) need to decide how to send feedback.

## Editor

- Widgets and learn: `findControlCalls` in `linectrl/controls/calls.mjs` only matches number literals, so `IN(XT.ch3.fader)` gets no widget until it resolves the static member chain against the table. Learn can then write the name back by reverse lookup: arm `IN()`, move a fader, get `IN(XT.ch3.fader)`.
- Autocomplete: `codemirror/autocomplete.mjs` only completes top-level names from `doc.json`. A small extra completion source offers the keys of the table at the path being typed after `XT.` or `XT.ch3.`. The table is the single source for both.
