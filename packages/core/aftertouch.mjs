import { errorLogger } from '@strudel/pattern';

const pollMs = 10;

const changedControls = (sent, value) => {
  const changes = Object.entries(value).filter(([key, v]) => v !== sent[key]);
  return changes.length ? Object.fromEntries(changes) : undefined;
};

// Keeps triggered haps with live values subscribed to their inputs until they stop sounding
export class Aftertouch {
  constructor(getTime) {
    this.getTime = getTime;
    this.touches = new Map();
    this.nextId = 0;
    this.interval = undefined;
  }

  track(hap, until, onTouch) {
    const touchid = this.nextId++;
    this.touches.set(touchid, { live: hap.live, sent: hap.value, until, onTouch });
    this.interval ??= setInterval(() => this.poll(), pollMs);
    return hap.withValue((value) => ({ ...value, touchid }));
  }

  poll() {
    const now = this.getTime();
    for (const [touchid, touch] of this.touches) {
      if (now > touch.until) {
        this.touches.delete(touchid);
        continue;
      }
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
    if (!this.touches.size) {
      clearInterval(this.interval);
      this.interval = undefined;
    }
  }
}
