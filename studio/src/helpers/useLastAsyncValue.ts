import { useState } from 'react';
import type { AsyncState } from './async.ts';

/** The latest settled value, kept on screen while the next run is pending or after it fails. */
export function useLastAsyncValue<T>([value]: AsyncState<T>): T | undefined {
  const [last, setLast] = useState(value);
  if (value !== undefined && value !== last) setLast(value);
  return value ?? last;
}
