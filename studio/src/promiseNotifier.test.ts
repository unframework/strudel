import { describe, expect, it } from 'vitest';
import { PromiseNotifier } from './promiseNotifier.ts';

describe('PromiseNotifier', () => {
  it('starts pending', () => {
    expect(new PromiseNotifier(new Promise(() => {})).getSnapshot()).toEqual({ status: 'pending' });
  });

  it('settles to the fulfilled value and notifies', async () => {
    const notifier = new PromiseNotifier(Promise.resolve(42));
    let notified = 0;
    notifier.subscribe(() => notified++);

    await Promise.resolve();

    expect(notifier.getSnapshot()).toEqual({ status: 'fulfilled', value: 42 });
    expect(notified).toBe(1);
  });

  it('settles to the rejection message', async () => {
    const notifier = new PromiseNotifier(Promise.reject(new Error('no samples')));

    await Promise.resolve();

    expect(notifier.getSnapshot()).toEqual({ status: 'rejected', error: 'no samples' });
  });
});
