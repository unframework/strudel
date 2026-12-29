import { StateField, type EditorState, type Extension, type Transaction } from '@codemirror/state';
import { Decoration, EditorView, type WidgetType } from '@codemirror/view';
import { ControlWidget, controlWidgetSupport } from '@strudel/linectrl/controls/editor.mjs';
import type { Mount } from '../session/session.ts';
import { matchingFeed, playingChanged } from './playing.ts';

interface ControlModel {
  type: 'control';
  kind: 'cc' | 'note';
  num: number;
  align: number;
}

interface Placed extends Mount {
  isStale: boolean;
}

const isControl = (model: Mount['model']): model is ControlModel => model.type === 'control';

const place = (state: EditorState): Placed[] =>
  (matchingFeed(state)?.mounts ?? []).map((mount) => ({ ...mount, isStale: false }));

function follow(placed: Placed[], tr: Transaction): Placed[] {
  return placed.flatMap((mount) => {
    const from = tr.changes.mapPos(mount.from, 1);
    const to = tr.changes.mapPos(mount.to, -1);
    if (from >= to) return [];

    let isStale = mount.isStale;
    tr.changes.iterChangedRanges((changedFrom, changedTo) => {
      if (changedFrom < mount.to && changedTo > mount.from) isStale = true;
    });
    return [{ ...mount, from, to, isStale }];
  });
}

const placedField = StateField.define<Placed[]>({
  create: place,
  update: (placed, tr) => (playingChanged(tr) ? place(tr.state) : tr.docChanged ? follow(placed, tr) : placed),
});

function widgetFor({ model, isStale }: Placed): WidgetType | null {
  if (isControl(model)) return new ControlWidget(model.kind, model.num, { align: model.align, isStale });
  return null;
}

const widgets = EditorView.decorations.compute([placedField], (state) =>
  Decoration.set(
    state.field(placedField).flatMap((placed) => {
      const widget = widgetFor(placed);
      return widget === null ? [] : [Decoration.widget({ widget, side: 1 }).range(placed.to)];
    }),
    true,
  ),
);

export const siteWidgets: Extension = [placedField, widgets, controlWidgetSupport];
