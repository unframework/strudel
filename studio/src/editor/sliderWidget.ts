import { EditorView, WidgetType } from '@codemirror/view';
import type { SliderModel } from '../session/slider.ts';
import { placedMounts, widgetEdit } from './placedMounts.ts';

const valueLiteral = /^slider\(\s*(-?(?:\d+\.?\d*|\.\d+))/;

function writeValue(view: EditorView, model: SliderModel, value: string) {
  const placed = view.state.field(placedMounts).find((mount) => mount.model === model);
  const match = placed && valueLiteral.exec(view.state.sliceDoc(placed.from, placed.to));
  if (!placed || !match) return;

  const from = placed.from + match[0].length - match[1].length;
  view.dispatch({ changes: { from, to: from + match[1].length, insert: value }, annotations: widgetEdit.of(true) });
}

export class SliderWidget extends WidgetType {
  constructor(
    readonly model: SliderModel,
    readonly isStale: boolean,
  ) {
    super();
  }

  eq(other: SliderWidget) {
    return other.model === this.model && other.isStale === this.isStale;
  }

  toDOM(view: EditorView) {
    const { min, max, step = (max - min) / 1000 } = this.model;
    const input = document.createElement('input');
    input.type = 'range';
    input.className = 'cm-slider';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(this.model.get());
    input.disabled = this.isStale;
    input.addEventListener('input', () => {
      this.model.set(input.valueAsNumber);
      writeValue(view, this.model, input.value);
    });
    return input;
  }

  ignoreEvent() {
    return true;
  }
}

export const sliderTheme = EditorView.baseTheme({
  '.cm-slider': {
    width: '64px',
    height: '1em',
    margin: '0 2px 0 4px',
    verticalAlign: 'middle',
  },
  '.cm-slider:disabled': {
    opacity: '0.4',
  },
});
