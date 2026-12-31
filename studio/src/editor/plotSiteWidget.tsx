import type { PlotMount } from '@strudel/draw/inline-plot.mjs';
import clsx from 'clsx';
import { useRef } from 'react';
import { useFrameLoop } from '../helpers/useFrameLoop.ts';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import { SimpleSiteWidget } from './simpleSiteWidget.ts';

export class PlotSiteWidget extends SimpleSiteWidget<PlotMount> {
  static readonly position = 'after';
  readonly node = (<PlotView widget={this} />);
  readonly mounts = this.site.mounts;
}

function PlotView({ widget }: { widget: PlotSiteWidget }) {
  const { isStale } = useSnapshot(widget);
  return widget.mounts.map((mount, i) => <PlotCanvas key={i} mount={mount} isStale={isStale} />);
}

function PlotCanvas({ mount: { width, height, draw }, isStale }: { mount: PlotMount; isStale: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useFrameLoop(() => {
    const canvas = canvasRef.current!;
    const { color } = getComputedStyle(canvas);
    draw(canvas.getContext('2d')!, { color, playheadColor: color });
  });

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="plot"
      className={clsx('ml-2 inline-block align-middle', isStale && 'opacity-40')}
      width={width * devicePixelRatio}
      height={height * devicePixelRatio}
      style={{ width, height }}
    />
  );
}
