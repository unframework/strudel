import { logger, refsChanged } from '@strudel/core';

/** @import { Deck } from './deck.mjs' */
/** @import { Surface } from './surface.mjs' */

const IDLE = { phase: 'idle' };
const RECENT_MESSAGE_COUNT = 50;

/**
 * Which controller drives the deck and shows it on its surface, and whether it is connected.
 *
 * Status is `{ phase: 'idle' } | { phase: 'waiting', device } | { phase: 'connected', device }
 * | { phase: 'unavailable', device, error }`.
 */
export class ControllerSession {
  /**
   * Starts idle, with no device
   * @param {Deck} deck
   * @param {Surface} surface
   * @param {function(string): Promise<object>} openInput device name → single-use input handle with
   *   `onMessage`, `onConnectionChange`, `isConnected`, `close`, and the surface's output methods
   */
  constructor(deck, surface, openInput) {
    this._deck = deck;
    this._surface = surface;
    this._openInput = openInput;

    this._status = IDLE;
    this._listeners = new Set();
    this._input = null;
    this._attempt = null;

    this._recentMessages = [];
    this._messageListeners = new Set();
    this._messageSeq = 0;
    this._learner = null;
  }

  /**
   * Current status, see the class description
   * @returns {object}
   */
  getStatus() {
    return this._status;
  }

  /**
   * Listens for status changes
   * @param {function(): void} listener called after every status change
   * @returns {function(): void} unsubscribe
   */
  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  /**
   * Recent incoming messages, for the controller popover
   * @returns {Array<{ seq: number, type: 'cc' | 'noteon' | 'noteoff', channel: number, num: number, value: number }>}
   *   the latest messages from the current device, newest first
   */
  getRecentMessages() {
    return this._recentMessages;
  }

  /**
   * Listens for incoming messages
   * @param {function(): void} listener called after every incoming message
   * @returns {function(): void} unsubscribe
   */
  subscribeMessages(listener) {
    this._messageListeners.add(listener);
    return () => this._messageListeners.delete(listener);
  }

  /**
   * Hand the number of the next incoming message of a type to `onLearned`. Arming a new learner
   * disarms the previous one. The message still reaches the deck.
   * @param {'cc' | 'noteon'} type
   * @param {function(number): void} onLearned called with the CC or note number
   * @returns {{ isArmed: boolean, cancel: function(): void }}
   */
  learn(type, onLearned) {
    this._disarm();
    const learner = {
      type,
      onLearned,
      isArmed: true,
      cancel: () => this._learner === learner && this._disarm(),
    };
    this._learner = learner;
    return learner;
  }

  /**
   * Whether a learner is armed
   * @returns {boolean}
   */
  isLearning() {
    return this._learner !== null;
  }

  /**
   * Disarms the current learner, if any
   * @returns {void}
   */
  stopLearning() {
    this._disarm();
  }

  /**
   * Switch to another device, closing the current one.
   * @param {string} device MIDI input name, or '' for none
   * @returns {Promise<void>}
   */
  async setDevice(device) {
    const attempt = (this._attempt = {});
    this._closeInput();
    this._setRecentMessages([]);

    if (device === '') {
      this._setStatus(IDLE);
      return;
    }
    this._setStatus({ phase: 'waiting', device });

    let input;
    try {
      input = await this._openInput(device);
    } catch (err) {
      if (attempt === this._attempt) {
        logger(`[linectrl] ${device} unavailable, controls play stored values: ${err.message}`, 'warning');
        this._setStatus({ phase: 'unavailable', device, error: err.message });
      }
      return;
    }

    if (attempt !== this._attempt) {
      input.close();
      return;
    }

    /**
     * Follows the device as it connects and disconnects
     * @param {boolean} isConnected
     * @returns {void}
     */
    const onConnectionChange = (isConnected) => {
      isConnected ? this._surface.attach(input) : this._surface.detach();
      this._setStatus({ phase: isConnected ? 'connected' : 'waiting', device });
    };

    this._input = input;
    input.onMessage((type, channel, num, value) => {
      this._deck.receive(type, num, value);
      refsChanged();
      this._surface.receive(type, num);
      this._recordMessage({ type, channel, num, value });
      if (this._learner?.type === type) {
        const { onLearned } = this._learner;
        this._disarm();
        onLearned(num);
      }
    });
    input.onConnectionChange(onConnectionChange);
    if (input.isConnected) {
      onConnectionChange(true);
    }
  }

  /**
   * Push stored knob and fader positions to the device and repaint every light.
   * @returns {void}
   */
  resync() {
    if (this._status.phase !== 'connected') {
      throw new Error(`[linectrl] cannot resync while ${this._status.phase}`);
    }
    this._surface.attach(this._input);
  }

  /**
   * Closes the current input and detaches the surface from it
   * @returns {void}
   */
  _closeInput() {
    if (this._input) {
      this._input.close();
      this._surface.detach();
      this._input = null;
    }
  }

  /**
   * Marks the current learner as no longer armed and drops it
   * @returns {void}
   */
  _disarm() {
    if (this._learner) {
      this._learner.isArmed = false;
      this._learner = null;
    }
  }

  /**
   * Prepends a message to the recent list, keeping the latest few
   * @param {object} message
   * @returns {void}
   */
  _recordMessage(message) {
    const recent = [{ seq: this._messageSeq++, ...message }, ...this._recentMessages];
    this._setRecentMessages(recent.slice(0, RECENT_MESSAGE_COUNT));
  }

  /**
   * Replaces the recent messages and notifies message listeners
   * @param {object[]} messages
   * @returns {void}
   */
  _setRecentMessages(messages) {
    this._recentMessages = messages;
    this._messageListeners.forEach((listener) => listener());
  }

  /**
   * Replaces the status and notifies status listeners
   * @param {object} status
   * @returns {void}
   */
  _setStatus(status) {
    this._status = status;
    this._listeners.forEach((listener) => listener());
  }
}
