import { useMemo, useState } from 'react';

export interface ListSelector<T extends { id: string | number }> {
  selected: T | undefined;
  select(id: T['id']): void;
  step(move: number): void;
}

const NO_ITEMS: readonly never[] = [];

/**
 * The selected item of a list: an explicit pick while it stays listed, else the first
 * item. A pick that drops out of the list is forgotten. `items` must keep its identity
 * between renders until it really changes, e.g. memoized or settled async results.
 */
export function useListSelector<T extends { id: string | number }>(items: readonly T[] = NO_ITEMS): ListSelector<T> {
  const [pickedId, setPickedId] = useState<T['id'] | null>(null);
  const [seenItems, setSeenItems] = useState(items);

  if (items !== seenItems) {
    setSeenItems(items);
    if (pickedId !== null && !items.some((item) => item.id === pickedId)) setPickedId(null);
  }

  const pickedIndex = useMemo(() => items.findIndex((item) => item.id === pickedId), [items, pickedId]);
  const index = Math.max(0, pickedIndex);

  return {
    selected: items[index],
    select: setPickedId,
    step: (move) => {
      if (items.length > 0) setPickedId(items[Math.max(0, Math.min(items.length - 1, index + move))].id);
    },
  };
}
