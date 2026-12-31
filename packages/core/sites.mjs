// A site is a call in evaluated code. What it returns can mount live state there for editor widgets to show and change.

const mountKey = Symbol('mount');

/** Name under which transpiled code finds the evaluation's `site` */
export const SITE_BINDING = '__site';

const siteFunctions = new Set();

/**
 * Has the transpiler wrap calls of these functions or pattern methods in sites, for functions that return values marked with `withMount`
 * @param {...string} names
 * @returns {void}
 */
export function registerSiteFunctions(...names) {
  names.forEach((name) => siteFunctions.add(name));
}

/**
 * Whether calls of a function are wrapped in sites
 * @param {string} name
 * @returns {boolean}
 */
export const isSiteFunction = (name) => siteFunctions.has(name);

/**
 * Marks a value so that the call site producing it mounts it into the evaluation running it
 * @template T
 * @param {T} value usually a pattern returned by a function such as `IN`
 * @param {function(AbortSignal): object} mount holds the value's state until the signal aborts and returns what widgets show for it
 * @returns {T} the same value
 */
export function withMount(value, mount) {
  value[mountKey] = mount;
  return value;
}

/** Values mounted at transpiled call sites while one evaluation runs */
export class SiteMounts {
  /** @type {{ from: number, to: number, model: object }[]} */
  mounts = [];
  #mounted = new WeakSet();
  #isCommitted = false;

  /**
   * Starts collecting for one evaluation
   * @param {AbortSignal} signal lifetime of the evaluation's mounts
   */
  constructor(signal) {
    this.signal = signal;
  }

  /**
   * Mounts the value produced at a call site, bound as `__site` in transpiled code
   * @param {number} from
   * @param {number} to
   * @param {*} value
   * @returns {*} the same value
   */
  site = (from, to, value) => {
    const mount = !this.#isCommitted && value?.[mountKey];
    if (mount && !this.#mounted.has(value)) {
      this.#mounted.add(value);
      this.mounts.push({ from, to, model: mount(this.signal) });
    }
    return value;
  };

  /**
   * Ends the evaluation's mounts, so that sites reached later at query time mount nothing
   * @returns {void}
   */
  commit() {
    this.#isCommitted = true;
  }
}
