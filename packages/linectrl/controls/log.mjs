/**
 * The cycle a change stamped at `stamp` is heard at, for a reader aligned to `align` cycles
 * @param {number} stamp
 * @param {number} align 0 for immediate
 * @returns {number}
 */
export function alignStamp(stamp, align) {
  return align > 0 ? Math.ceil(stamp / align) * align : stamp;
}

/**
 * Value history of one control, stamped in cycles. Alignment is applied at read time, so the
 * same input can be heard immediately by one reader and on the next half-bar by another.
 */
export class ControlLog {
  /**
   * Starts with a settled value and no history
   * @param {number} value
   */
  constructor(value) {
    this.base = value;
    this.events = [];
  }

  /**
   * Latest value, ignoring alignment
   * @returns {number}
   */
  get value() {
    return this.events.at(-1)?.value ?? this.base;
  }

  /**
   * Appends a change; a stamp earlier than the last one means the cycle restarted, so history collapses first
   * @param {number} stamp
   * @param {number} value
   * @returns {void}
   */
  record(stamp, value) {
    if (this.events.length && stamp < this.events.at(-1).stamp) {
      this.collapse();
    }
    this.events.push({ stamp, value });
  }

  /**
   * Replaces the history with a settled value
   * @param {number} value
   * @returns {void}
   */
  reset(value) {
    this.base = value;
    this.events = [];
  }

  /**
   * Settles on the latest value, dropping history
   * @returns {void}
   */
  collapse() {
    this.reset(this.value);
  }

  /**
   * The value a reader aligned to `align` hears at `cycle`
   * @param {number} cycle
   * @param {number} align
   * @returns {number}
   */
  valueAt(cycle, align) {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const event = this.events[i];
      if (alignStamp(event.stamp, align) <= cycle) {
        return event.value;
      }
    }
    return this.base;
  }

  /**
   * Folds changes stamped at or before `before` into the settled value
   * @param {number} before
   * @returns {void}
   */
  prune(before) {
    const keepFrom = this.events.findIndex((event) => event.stamp > before);
    const settledCount = keepFrom === -1 ? this.events.length : keepFrom;
    if (settledCount > 0) {
      this.base = this.events[settledCount - 1].value;
      this.events = this.events.slice(settledCount);
    }
  }
}
