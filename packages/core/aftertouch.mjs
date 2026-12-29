import { errorLogger } from '@strudel/pattern';

const changedControls = (sent, value) => {
  const changes = Object.entries(value).filter(([key, v]) => v !== sent[key]);
  return changes.length ? Object.fromEntries(changes) : undefined;
};

const touching = new Set();
let nudged = false;

/**
 * Writers of ref() state call this after a write; bursts coalesce into one push per microtask
 * @returns {void}
 */
export const refsChanged = () => {
  if (nudged) {
    return;
  }
  nudged = true;
  queueMicrotask(() => {
    nudged = false;
    touching.forEach((aftertouch) => aftertouch.push());
  });
};

/**
 * Keeps triggered haps with live values subscribed to their inputs until they stop sounding
 */
export class Aftertouch {
  /**
   * Creates an empty touch table
   * @param {function(): number} getTime current time on the clock that `until` in track() is measured on
   */
  constructor(getTime) {
    this.getTime = getTime;
    this.touches = new Map();
    this.nextId = 0;
  }

  /**
   * Subscribes a hap with a live value until it stops sounding
   * @param {Hap} hap
   * @param {number} until time after which the hap no longer sounds
   * @param {function(number, object): void} onTouch receives the touch id and the controls that changed
   * @returns {Hap} the hap with its touch id added to the value
   */
  track(hap, until, onTouch) {
    this.expire();
    const touchid = this.nextId++;
    this.touches.set(touchid, { live: hap.live, sent: hap.value, until, onTouch });
    touching.add(this);
    return hap.withValue((value) => ({ ...value, touchid }));
  }

  /**
   * Rereads every live value and sends the controls that changed
   * @returns {void}
   */
  push() {
    this.expire();
    for (const [touchid, touch] of this.touches) {
      try {
        const value = touch.live.read();
        const changes = changedControls(touch.sent, value);
        if (changes) {
          touch.sent = value;
          touch.onTouch(touchid, changes);
        }
      } catch (err) {
        this.touches.delete(touchid);
        errorLogger(err, 'aftertouch');
      }
    }
  }

  /**
   * Drops haps that have stopped sounding
   * @returns {void}
   */
  expire() {
    const now = this.getTime();
    this.touches.forEach((touch, touchid) => now > touch.until && this.touches.delete(touchid));
    this.touches.size || touching.delete(this);
  }
}
