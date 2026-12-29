import { useEffect, useRef } from 'react';
import { useDeck } from '../session/SessionDeckProvider.tsx';

const displayLevel = (rms: number) => Math.min(Math.sqrt(rms * 2.5), 1);

function paint(bar: HTMLSpanElement, level: number) {
  bar.style.width = `${level * 100}%`;
  bar.style.backgroundColor =
    level > 0.9 ? 'var(--color-error)' : level > 0.7 ? 'var(--color-warning)' : 'var(--color-base-content)';
}

export function LevelMeter() {
  const { output } = useDeck();
  const barRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (output === null) return paint(barRef.current!, 0);

    let frame = 0;
    const render = () => {
      paint(barRef.current!, displayLevel(output.readLevel()));
      frame = requestAnimationFrame(render);
    };
    render();
    return () => cancelAnimationFrame(frame);
  }, [output]);

  return (
    <span className="relative h-3 w-16 overflow-hidden rounded-xs bg-base-300">
      <span ref={barRef} className="absolute inset-y-0 left-0" />
    </span>
  );
}
