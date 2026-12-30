import type { Extension } from '@codemirror/state';
import { Decoration, EditorView, type WidgetType } from '@codemirror/view';
import { ControlWidget, controlWidgetSupport } from '@strudel/linectrl/controls/editor.mjs';
import type { Mount } from '../session/session.ts';
import type { SliderModel } from '../session/slider.ts';
import { placedMounts, type Placed } from './placedMounts.ts';
import { SliderWidget, sliderTheme } from './sliderWidget.ts';

interface ControlModel {
  type: 'control';
  kind: 'cc' | 'note';
  num: number;
  align: number;
}

const isControl = (model: Mount['model']): model is ControlModel => model.type === 'control';
const isSlider = (model: Mount['model']): model is SliderModel => model.type === 'slider';

function widgetFor({ model, isStale }: Placed): WidgetType | null {
  if (isControl(model)) return new ControlWidget(model.kind, model.num, { align: model.align, isStale });
  if (isSlider(model)) return new SliderWidget(model, isStale);
  return null;
}

const widgets = EditorView.decorations.compute([placedMounts], (state) =>
  Decoration.set(
    state.field(placedMounts).flatMap((placed) => {
      const widget = widgetFor(placed);
      return widget === null ? [] : [Decoration.widget({ widget, side: 1 }).range(placed.to)];
    }),
    true,
  ),
);

export const siteWidgets: Extension = [placedMounts, widgets, controlWidgetSupport, sliderTheme];
