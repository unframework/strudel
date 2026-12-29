import { useEffect, useRef } from 'react';
import { useSessionState } from '../session/SessionDeckProvider.tsx';

const beats = [0, 1, 2, 3];

export function BeatDisplay() {
  const { live, transport } = useSessionState();
  const cellsRef = useRef<HTMLSpanElement[]>([]);

  useEffect(() => {
    const paint = (activeBeat: number) =>
      cellsRef.current.forEach((cell, beat) => cell.classList.toggle('bg-base-content', beat === activeBeat));

    if (!live || transport === null) return paint(-1);

    let frame = 0;
    const render = () => {
      paint(Math.floor(transport.currentCycle()) % 4);
      frame = requestAnimationFrame(render);
    };
    render();
    return () => cancelAnimationFrame(frame);
  }, [live, transport]);

  return (
    <span className="flex gap-1">
      {beats.map((beat) => (
        <span
          key={beat}
          ref={(cell) => void (cellsRef.current[beat] = cell!)}
          className="h-3 w-2.5 rounded-xs border border-base-content/40"
        />
      ))}
    </span>
  );
}
