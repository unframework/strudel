import { useEffect, useState } from 'react';
import cx from '@src/cx.mjs';
import { getRecentOrbits } from '../../orbitUsage.mjs';

const MIN_COLUMNS = 12;
const POLL_MS = 250;

function range(from, count, step) {
  return Array.from({ length: count }, (_, i) => from + i * step);
}

function sameMembers(a, b) {
  return a.size === b.size && [...a].every((item) => b.has(item));
}

function Chip({ orbit, isUsed }) {
  return (
    <div
      className={cx(
        'w-3.5 h-3.5 rounded-full border flex items-center justify-center font-mono text-[7px] leading-none tabular-nums',
        !isUsed && 'border-muted text-muted',
        isUsed && (orbit < 0 ? 'border-sky-400 text-sky-400' : 'border-foreground text-foreground'),
      )}
    >
      <span className="block [text-box:trim-both_cap_alphabetic]">{orbit}</span>
    </div>
  );
}

export function OrbitChips({ usedOrbits }) {
  const orbits = [...usedOrbits];
  const columns = Math.max(MIN_COLUMNS, ...orbits.map((orbit) => orbit + 1));
  const previewCount = Math.max(0, ...orbits.map((orbit) => -orbit));

  return (
    <div className="flex gap-0.5 self-center shrink-0">
      {[...range(0, columns, 1), ...range(-1, previewCount, -1)].map((orbit) => (
        <Chip key={orbit} orbit={orbit} isUsed={usedOrbits.has(orbit)} />
      ))}
    </div>
  );
}

export function RecentOrbitChips() {
  const [usedOrbits, setUsedOrbits] = useState(getRecentOrbits);

  useEffect(() => {
    const id = setInterval(() => {
      const next = getRecentOrbits();
      setUsedOrbits((prev) => (sameMembers(prev, next) ? prev : next));
    }, POLL_MS);
    return () => clearInterval(id);
  }, []);

  return <OrbitChips usedOrbits={usedOrbits} />;
}
