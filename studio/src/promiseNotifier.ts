import { errorMessage } from './helpers/errorMessage.ts';
import { Notifier } from './helpers/notifier.ts';

export type PromiseSnapshot<T> =
  { status: 'pending' } | { status: 'fulfilled'; value: T } | { status: 'rejected'; error: string };

export class PromiseNotifier<T> extends Notifier {
  private snapshot: PromiseSnapshot<T> = { status: 'pending' };

  constructor(promise: Promise<T>) {
    super();
    promise.then(
      (value) => this.settle({ status: 'fulfilled', value }),
      (err: unknown) => this.settle({ status: 'rejected', error: errorMessage(err) }),
    );
  }

  getSnapshot = (): PromiseSnapshot<T> => this.snapshot;

  private settle(snapshot: PromiseSnapshot<T>) {
    this.snapshot = snapshot;
    this.notify();
  }
}
