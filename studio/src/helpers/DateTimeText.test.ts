import { test } from 'vitest';
import assert from 'node:assert/strict';
import { formatDateTime } from './DateTimeText.tsx';

test('formats local time as yyyy-mm-dd hh:mm', () => {
  assert.equal(formatDateTime(new Date(2026, 2, 3, 9, 5).getTime()), '2026-03-03 09:05');
});
