import { Notifier } from '../helpers/notifier.ts';

export interface StoredPattern {
  id: string;
  name: string;
  code: string;
}

export class PatternStore extends Notifier {
  constructor(private patterns: readonly StoredPattern[]) {
    super();
  }

  getSnapshot = (): readonly StoredPattern[] => this.patterns;

  get(id: string): StoredPattern {
    const pattern = this.patterns.find((p) => p.id === id);
    if (pattern === undefined) throw new Error(`no pattern ${id}`);
    return pattern;
  }

  save(id: string, code: string): void {
    this.get(id);
    this.patterns = this.patterns.map((p) => (p.id === id ? { ...p, code } : p));
    this.notify();
  }
}
