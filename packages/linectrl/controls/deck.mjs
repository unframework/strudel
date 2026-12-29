import { ControlLog } from './log.mjs';

/**
 * Mirror of the device shared by every sketch: each CC's latest value (`cc:12`) and a toggle per
 * button (`note:36`), persisted to storage, plus the alignments that live evaluations read them with.
 */
export class Deck {
  /**
   * Loads stored control values
   * @param {object} storage `load()` and `save(values)` of the control key → value map
   * @param {object} clock `now()` returns the current cycle and `run()` the run signal, both null while stopped
   */
  constructor(storage, clock) {
    this._storage = storage;
    this._clock = clock;

    this._controls = new Map();
    this._run = null;

    for (const [key, value] of Object.entries(storage.load())) {
      const [kind, num] = key.split(':');
      if (kind === 'cc' || kind === 'note') {
        this._ensureControl(kind, Number(num)).log.reset(value);
      }
    }
  }

  /**
   * A reader for one control
   * @param {'cc' | 'note'} kind
   * @param {number} num CC or note number
   * @param {number} align cycles to align changes to, 0 for immediate
   * @returns {function(number): number} cycle → value
   */
  reader(kind, num, align) {
    const { log } = this._ensureControl(kind, num);
    return (cycle) => {
      this._syncRun();
      return log.valueAt(cycle, align);
    };
  }

  /**
   * Subscribes a live evaluation to a control with an alignment, until the signal aborts
   * @param {'cc' | 'note'} kind
   * @param {number} num CC or note number
   * @param {number} align cycles to align changes to, 0 for immediate
   * @param {AbortSignal} signal lifetime of the subscription
   * @returns {void}
   */
  subscribe(kind, num, align, signal) {
    const { subscriptions } = this._ensureControl(kind, num);
    if (signal.aborted) {
      return;
    }
    const subscription = { align };
    subscriptions.add(subscription);
    signal.addEventListener('abort', () => subscriptions.delete(subscription), { once: true });
  }

  /**
   * Current transport cycle
   * @returns {number | null} current cycle, null while the transport is stopped
   */
  now() {
    return this._syncRun();
  }

  /**
   * Numbers of the known controls of a kind
   * @param {'cc' | 'note'} kind
   * @returns {number[]} every CC or note number seen or stored
   */
  nums(kind) {
    return [...this._controls.values()].filter((control) => control.kind === kind).map(({ num }) => num);
  }

  /**
   * Latest value of a control, ignoring alignment
   * @param {'cc' | 'note'} kind
   * @param {number} num
   * @returns {number} latest value, 0 for an untouched control
   */
  value(kind, num) {
    return this._controls.get(controlKey(kind, num))?.log.value ?? 0;
  }

  /**
   * Whether a control has a change that some reader has not heard yet
   * @param {'cc' | 'note'} kind
   * @param {number} num
   * @returns {boolean} whether a subscribed alignment has yet to hear the latest change
   */
  isPending(kind, num) {
    const now = this._syncRun();
    const control = this._controls.get(controlKey(kind, num));
    if (now === null || !control) {
      return false;
    }
    const { log, subscriptions } = control;
    return [...subscriptions].some(({ align }) => log.valueAt(now, align) !== log.value);
  }

  /**
   * Records an incoming message: a CC sets its value, a note-on flips its toggle
   * @param {'cc' | 'noteon' | 'noteoff'} type
   * @param {number} num CC or note number
   * @param {number} value raw 0-127
   * @returns {void}
   */
  receive(type, num, value) {
    const now = this._syncRun();
    if (type === 'noteoff') {
      return;
    }

    const { log, subscriptions } = this._ensureControl(type === 'cc' ? 'cc' : 'note', num);
    const next = type === 'cc' ? value / 127 : 1 - log.value;
    if (next === log.value) {
      return;
    }
    if (now === null) {
      log.reset(next);
    } else {
      log.prune(now - Math.max(0, ...[...subscriptions].map(({ align }) => align)) - 1);
      log.record(now, next);
    }
    this._save();
  }

  /**
   * The control's entry, created at 0 on first use
   * @param {'cc' | 'note'} kind
   * @param {number} num
   * @returns {{ kind: string, num: number, log: ControlLog, subscriptions: Set<{ align: number }> }}
   */
  _ensureControl(kind, num) {
    const key = controlKey(kind, num);
    if (!this._controls.has(key)) {
      this._controls.set(key, { kind, num, log: new ControlLog(0), subscriptions: new Set() });
    }
    return this._controls.get(key);
  }

  /**
   * Cycle position restarts with the run, so pending changes settle whenever it ends
   * @returns {number | null} the current cycle
   */
  _syncRun() {
    const run = this._clock.run();
    if (run !== this._run) {
      this._controls.forEach(({ log }) => log.collapse());
      this._run = run;
    }
    return this._clock.now();
  }

  /**
   * Persists every control's latest value
   * @returns {void}
   */
  _save() {
    const values = {};
    for (const [key, { log }] of this._controls) {
      values[key] = log.value;
    }
    this._storage.save(values);
  }
}

function controlKey(kind, num) {
  return `${kind}:${num}`;
}
