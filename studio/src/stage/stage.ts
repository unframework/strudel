import { Notifier } from '../notifier.ts';
import type { PatternStore, StoredPattern } from '../patterns/patternStore.ts';

export class Stage extends Notifier {
  private pattern: StoredPattern;
  private code: string;

  constructor(
    private readonly store: PatternStore,
    id: string,
  ) {
    super();
    this.pattern = store.get(id);
    this.code = this.pattern.code;
  }

  getSnapshot = (): StoredPattern => this.pattern;

  getCode = (): string => this.code;

  edit = (code: string): void => {
    this.code = code;
  };

  load = (id: string): void => {
    if (id === this.pattern.id) return;
    this.store.save(this.pattern.id, this.code);

    this.pattern = this.store.get(id);
    this.code = this.pattern.code;
    this.notify();
  };
}
