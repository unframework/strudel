import { computed } from 'nanostores';
import { followMidiClock, stopMidiClock } from '@strudel/midi/midiclock.mjs';
import { settingsMap } from '../settings.mjs';

export function connectMidiInputs() {
  computed(settingsMap, (s) => s.midiClockInput).subscribe((input) =>
    input ? followMidiClock(input) : stopMidiClock(),
  );
}
