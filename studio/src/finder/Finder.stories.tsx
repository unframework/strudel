import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';
import { createMockPatternStore, type PatternStore, type StoredPattern } from '../patterns/patternStore.ts';
import { PatternStoreProvider } from '../patterns/PatternStoreProvider.tsx';
import { seedPatterns } from '../patterns/seed.ts';
import { Finder } from './Finder.tsx';

function FinderWith({
  patterns,
  latencyMs,
  failsWhenTyped = false,
}: {
  patterns: readonly StoredPattern[];
  latencyMs: number;
  failsWhenTyped?: boolean;
}) {
  const store = useMemo((): PatternStore => {
    const mock = createMockPatternStore(patterns, () => latencyMs);
    if (!failsWhenTyped) return mock;
    return {
      ...mock,
      search: async (query) => {
        const results = await mock.search(query);
        if (query !== '') throw new Error('pattern index unavailable');
        return results;
      },
    };
  }, [patterns, latencyMs, failsWhenTyped]);
  return (
    <PatternStoreProvider store={store}>
      <Finder loadedId={seedPatterns[0].id} onLoad={() => {}} />
    </PatternStoreProvider>
  );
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
