import { Notifier } from '../helpers/notifier.ts';
import type { Session } from './session.ts';

export class SessionDeck extends Notifier {
  private session: Session | null = null;

  constructor(private readonly createSession: () => Session) {
    super();
  }

  getSnapshot = (): Session | null => this.session;

  go = async (code: string, source: string): Promise<void> => {
    if (this.session?.getSnapshot().live) return this.session.go(code, source);

    const next = this.createSession();
    this.session = next;
    this.notify();

    await next.go(code, source);
    if (next.getSnapshot().error !== null) next.stop();
  };

  stop = (): void => {
    this.session?.stop();
  };
}
