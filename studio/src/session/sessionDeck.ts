import { Notifier } from '../helpers/notifier.ts';
import type { Output, Session, TextInsert } from './session.ts';

export const unprepared = (): TextInsert[] => [];

export class SessionDeck extends Notifier {
  private session: Session | null = null;

  constructor(
    readonly output: Output,
    private readonly createSession: (output: Output) => Session,
    readonly prepare: (code: string) => TextInsert[] = unprepared,
  ) {
    super();
  }

  getSnapshot = (): Session | null => this.session;

  go = async (code: string, meta?: unknown): Promise<void> => {
    if (this.session?.getSnapshot().live) return this.session.go(code, meta);

    const next = this.createSession(this.output);
    this.session = next;
    this.notify();

    await next.go(code, meta);
    if (next.getSnapshot().pattern === null) next.stop();
  };

  stop = (): void => {
    this.session?.stop();
  };
}
