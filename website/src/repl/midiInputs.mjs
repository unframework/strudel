import { computed } from 'nanostores';
import { followMidiClock, stopMidiClock } from '@strudel/midi/midiclock.mjs';
import { controller } from '@strudel/linectrl/controls/rig.mjs';
import { settingsMap } from '../settings.mjs';

export function connectMidiInputs() {
  computed(settingsMap, (s) => s.midiClockInput).subscribe((input) =>
    input ? followMidiClock(input) : stopMidiClock(),
  );
  computed(settingsMap, (s) => s.controllerInput).subscribe((device) => controller.setDevice(device));
}
