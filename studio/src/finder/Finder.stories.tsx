import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';
import type { StoredPattern } from '../patterns/patternStore.ts';
import { seedPatterns } from '../patterns/seed.ts';
import { Finder } from './Finder.tsx';
import { createPatternSearch } from './patternSearch.ts';

function FinderWith({
  patterns,
  latencyMs,
  failsWhenTyped = false,
}: {
  patterns: readonly StoredPattern[];
  latencyMs: number;
  failsWhenTyped?: boolean;
}) {
  const search = useMemo(() => {
    const searchPatterns = createPatternSearch(patterns, () => latencyMs);
    return failsWhenTyped
      ? async (query: string, signal: AbortSignal) => {
          const hits = await searchPatterns(query, signal);
          if (query !== '') throw new Error('pattern index unavailable');
          return hits;
        }
      : searchPatterns;
  }, [patterns, latencyMs, failsWhenTyped]);
  return <Finder search={search} patterns={patterns} loadedId={seedPatterns[0].id} onLoad={() => {}} />;
}

const meta = {
  component: FinderWith,
  args: { patterns: seedPatterns, latencyMs: 100 },
  argTypes: { latencyMs: { control: { type: 'number', min: 0, step: 100 } } },
  decorators: [(Story) => <div className="h-screen w-2/5 border-r border-base-300">{Story()}</div>],
} satisfies Meta<typeof FinderWith>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ShortLatency: Story = { args: { latencyMs: 20 } };

export const LongLatency: Story = { args: { latencyMs: 2000 } };

export const StuckSearch: Story = { args: { latencyMs: 60_000 } };

export const FailsWhenTyped: Story = { args: { failsWhenTyped: true } };

export const Empty: Story = { args: { patterns: [] } };
