import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';
import { createPatternLoad } from '../patterns/loadPattern.ts';
import { PatternStore, type StoredPattern } from '../patterns/patternStore.ts';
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
      ? async (query: string) => {
          const results = await searchPatterns(query);
          if (query !== '') throw new Error('pattern index unavailable');
          return results;
        }
      : searchPatterns;
  }, [patterns, latencyMs, failsWhenTyped]);
  const loadPattern = useMemo(
    () => createPatternLoad(new PatternStore(patterns), () => latencyMs),
    [patterns, latencyMs],
  );
  return <Finder search={search} loadPattern={loadPattern} loadedId={seedPatterns[0].id} onLoad={() => {}} />;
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
