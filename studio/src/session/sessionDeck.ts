import { Notifier } from '../helpers/notifier.ts';
import type { Output, Session } from './session.ts';

export class SessionDeck extends Notifier {
  private session: Session | null = null;

  constructor(
    readonly output: Output,
    private readonly createSession: (output: Output) => Session,
  ) {
    super();
  }

  getSnapshot = (): Session | null => this.session;

  go = async (code: string, id: string): Promise<void> => {
    if (this.session?.getSnapshot().live) return this.session.go(code, id);

    const next = this.createSession(this.output);
    this.session = next;
    this.notify();

    await next.go(code, id);
    if (next.getSnapshot().pattern === null) next.stop();
  };

  stop = (): void => {
    this.session?.stop();
  };
}
