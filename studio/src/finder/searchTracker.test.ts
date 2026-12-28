import { describe, expect, it } from 'vitest';
import { SearchTracker, type Search } from './searchTracker.ts';

function controlledSearch() {
  const runs: {
    query: string;
    signal: AbortSignal;
    resolve: (hits: string[]) => void;
    reject: (err: Error) => void;
  }[] = [];
  const search: Search<string> = (query, signal) =>
    new Promise((resolve, reject) => runs.push({ query, signal, resolve, reject }));
  return { search, runs };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('SearchTracker', () => {
  it('keeps showing the previous hits while the next query is pending', async () => {
    const { search, runs } = controlledSearch();
    const tracker = new SearchTracker<string>();

    tracker.run(search, 'a');
    runs[0].resolve(['alpha']);
    await settle();
    tracker.run(search, 'ab');

    expect(tracker.getSnapshot()).toEqual({ results: { query: 'a', hits: ['alpha'] }, pending: true, error: null });
  });

  it('aborts a superseded run and ignores its late hits', async () => {
    const { search, runs } = controlledSearch();
    const tracker = new SearchTracker<string>();

    tracker.run(search, 'a');
    tracker.run(search, 'ab');
    runs[1].resolve(['abba']);
    runs[0].resolve(['alpha']);
    await settle();

    expect(runs[0].signal.aborted).toBe(true);
    expect(tracker.getSnapshot()).toEqual({ results: { query: 'ab', hits: ['abba'] }, pending: false, error: null });
  });

  it('keeps the last hits on failure and clears the error on the next success', async () => {
    const { search, runs } = controlledSearch();
    const tracker = new SearchTracker<string>();

    tracker.run(search, 'a');
    runs[0].resolve(['alpha']);
    await settle();
    tracker.run(search, 'ab');
    runs[1].reject(new Error('index offline'));
    await settle();

    expect(tracker.getSnapshot()).toEqual({
      results: { query: 'a', hits: ['alpha'] },
      pending: false,
      error: 'index offline',
    });

    tracker.run(search, 'abc');
    runs[2].resolve([]);
    await settle();

    expect(tracker.getSnapshot()).toEqual({ results: { query: 'abc', hits: [] }, pending: false, error: null });
  });
});
