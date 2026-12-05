const BEATS_PER_CYCLE = 4;
const LIT_VELOCITY = 127;
const REFRESH_MS = 20;

const isOnBeat = (cycle) => (cycle * BEATS_PER_CYCLE) % 1 < 0.5;

/**
 * Button light scheme: steady when settled, pulsing on the beat while a change is pending.
 * @param {boolean} isLit latest toggle state
 * @param {boolean} isPending whether a reader has yet to hear it, only while the transport runs
 * @param {number | null} cycle current cycle, null while the transport is stopped
 * @returns {boolean} whether the LED is lit
 */
export function lightFor(isLit, isPending, cycle) {
  return isPending ? isOnBeat(cycle) : isLit;
}

/**
 * Renders the deck onto the device: fader and knob positions on attach, button lights continuously.
 */
export class Surface {
  /**
   * @param {Deck} deck
   * @param {Object} clock `now()` returns the current cycle, null while the transport is stopped
   * @param {number} channel MIDI channel for outgoing messages
   */
  constructor(deck, clock, channel) {
    this._deck = deck;
    this._clock = clock;
    this._channel = channel;

    this._sentVelocities = new Map();
    this._output = null;
    this._refreshTimer = null;
  }

  /**
   * @param {Object} output with `sendCC(cc, value, chan)` and `sendNote(note, velocity, chan)`
   */
  attach(output) {
    this.detach();
    this._output = output;

    for (const num of this._deck.nums('cc')) {
      output.sendCC(num, Math.round(this._deck.value('cc', num) * 127), this._channel);
    }

    this._refreshTimer = setInterval(() => this.refresh(), REFRESH_MS);
  }

  detach() {
    clearInterval(this._refreshTimer);
    this._refreshTimer = null;
    this._output = null;
    this._sentVelocities.clear();
  }

  /**
   * @param {'cc' | 'noteon' | 'noteoff'} type
   * @param {number} num CC or note number
   */
  receive(type, num) {
    // Hardware darkens the button on release
    if (type === 'noteoff') {
      this._sentVelocities.delete(num);
    }
  }

  refresh() {
    const now = this._clock.now();
    for (const num of this._deck.nums('note')) {
      const isLit = this._deck.value('note', num) > 0;
      const isPending = this._deck.isPending('note', num);
      this._sendLight(num, lightFor(isLit, isPending, now) ? LIT_VELOCITY : 0);
    }
  }

  _sendLight(note, velocity) {
    if (this._sentVelocities.get(note) !== velocity) {
      this._output?.sendNote(note, velocity, this._channel);
      this._sentVelocities.set(note, velocity);
    }
  }
}
