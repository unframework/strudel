import { Prec, type EditorState, type Extension, type Text } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type PluginValue,
  type ViewUpdate,
} from '@codemirror/view';
import { controlWidgetSupport } from '@strudel/linectrl/controls/editor.mjs';
import { ControlSiteWidget } from './controlSiteWidget.tsx';
import { currentRegions, editLog, startGesture, widgetEdit, type SiteRevision, type WidgetGesture } from './editLog.ts';
import { HarmonySiteWidget } from './harmonySiteWidget.tsx';
import { PlotSiteWidget } from './plotSiteWidget.tsx';
import { sitePlacements, type Placement } from './sitePlacements.ts';
import type { PlayingFeed } from './playing.ts';
import { getPortalsForView } from './widgetPortals.ts';
import type { KeyHandler, SiteWidget, SiteWidgetClass, WidgetPosition } from './siteWidget.ts';
import { SliderSiteWidget } from './sliderSiteWidget.tsx';

// keyed by the type of the mounts each class takes
const widgetClasses: Record<string, SiteWidgetClass<any> | undefined> = {
  control: ControlSiteWidget,
  harmony: HarmonySiteWidget,
  plot: PlotSiteWidget,
  slider: SliderSiteWidget,
};

class SiteWidgetType extends WidgetType {
  constructor(
    private readonly view: EditorView,
    private readonly widget: SiteWidget,
  ) {
    super();
  }

  toDOM() {
    const dom = document.createElement('span');
    getPortalsForView(this.view).add(dom, this.widget.node);
    return dom;
  }

  destroy(dom: HTMLElement) {
    getPortalsForView(this.view).remove(dom);
  }

  // the editor still handles shortcuts from a focused widget, e.g. undo after a drag
  ignoreEvent(event: Event) {
    const isShortcut = event instanceof KeyboardEvent && (event.ctrlKey || event.metaKey);
    return !isShortcut;
  }
}

/** The smallest change turning `before`, found at `offset`, into `after`. */
function changeBetween(offset: number, before: string, after: string) {
  const shorter = Math.min(before.length, after.length);
  let head = 0;
  while (head < shorter && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < shorter - head && before.at(-1 - tail) === after.at(-1 - tail)) tail++;
  return { from: offset + head, to: offset + before.length - tail, insert: after.slice(head, after.length - tail) };
}

function offsetAt(doc: Text, { from, to }: Placement, position: WidgetPosition): number {
  if (position === 'before') return from;
  return position === 'after' ? to : doc.lineAt(to).to;
}

interface HostedSite {
  index: number;
  position: WidgetPosition;
  widget: SiteWidget;
  decoration: Decoration;
  delivered: SiteRevision;
}

interface CaretFocus {
  site: HostedSite | null;
  scope: AbortController;
  handleKey: KeyHandler | null;
}

class EvaluationWidgetHost {
  private readonly scope = new AbortController();
  private readonly sites: HostedSite[];
  private seen = 1;
  private caretFocus: CaretFocus = { site: null, scope: new AbortController(), handleKey: null };

  constructor(
    private readonly view: EditorView,
    readonly feed: PlayingFeed,
    initial: (Placement | null)[],
  ) {
    this.sites = feed.sites.flatMap(({ mounts }, index) => {
      const WidgetClass = widgetClasses[mounts[0].type];
      if (WidgetClass === undefined) return [];
      const { revision: initialRevision } = initial[index]!;
      const onEdit = (text: string, gesture = startGesture()) => this.edit(index, text, gesture);
      const widget = new WidgetClass({ mounts, initialRevision, onEdit, signal: this.scope.signal });
      const decoration = Decoration.widget({ widget: new SiteWidgetType(view, widget), side: 1 });
      return [{ index, position: WidgetClass.position, widget, decoration, delivered: initialRevision }];
    });
  }

  deliverRevisions(steps: readonly (Placement | null)[][]) {
    for (const placed of steps.slice(this.seen)) {
      for (const site of this.sites) {
        const revision = placed[site.index]?.revision;
        if (revision === undefined || revision === site.delivered) continue;
        this.deliver(site, revision);
      }
    }
    this.seen = steps.length;
  }

  decorate(doc: Text, placed: (Placement | null)[]): DecorationSet {
    return Decoration.set(
      this.sites.flatMap(({ index, position, decoration }) => {
        const placement = placed[index];
        return placement === null ? [] : [decoration.range(offsetAt(doc, placement, position))];
      }),
      true,
    );
  }

  updateCaretFocus() {
    const site = this.view.hasFocus ? this.siteNearestCaret() : null;
    if (site === this.caretFocus.site) return;

    this.caretFocus.scope.abort();
    const scope = new AbortController();
    this.caretFocus = { site, scope, handleKey: site?.widget.handleCaretFocus(scope.signal) ?? null };
  }

  handleKey(event: KeyboardEvent): boolean {
    return this.caretFocus.handleKey?.(event) ?? false;
  }

  dispose() {
    this.caretFocus.scope.abort();
    this.scope.abort();
  }

  /** The nearest site among those on the caret's line. */
  private siteNearestCaret(): HostedSite | null {
    const { doc, selection } = this.view.state;
    const { head } = selection.main;
    const line = doc.lineAt(head);
    let nearest: HostedSite | null = null;
    let nearestDistance = Infinity;
    for (const site of this.sites) {
      const placement = this.placement(site.index);
      if (placement === null || placement.from > line.to || placement.to < line.from) continue;
      const distance = Math.max(placement.from - head, head - placement.to, 0);
      if (distance >= nearestDistance) continue;
      nearest = site;
      nearestDistance = distance;
    }
    return nearest;
  }

  private deliver(site: HostedSite, revision: SiteRevision) {
    site.delivered = revision;
    // lets the caller of onEdit take note of the revision first
    queueMicrotask(() => {
      if (!this.scope.signal.aborted) site.widget.update(revision);
    });
  }

  private edit(index: number, text: string, gesture: WidgetGesture): SiteRevision | null {
    const placement = this.placement(index);
    if (placement === null || this.view.state.readOnly) return null;
    if (text === placement.revision.text) {
      this.deliver(
        this.sites.find((site) => site.index === index)!,
        placement.revision,
      );
      return placement.revision;
    }
    this.view.dispatch({
      changes: changeBetween(placement.from, placement.revision.text, text),
      annotations: widgetEdit(gesture),
    });
    return this.placement(index)?.revision ?? null;
  }

  private placement(index: number): Placement | null {
    return this.scope.signal.aborted ? null : currentRegions(this.view.state.field(sitePlacements))![index];
  }
}

class SiteWidgetHost implements PluginValue {
  decorations: DecorationSet = Decoration.none;
  private hosted: EvaluationWidgetHost | null = null;

  constructor(private readonly view: EditorView) {
    this.sync(view.state);
  }

  update({ startState, state, selectionSet, focusChanged }: ViewUpdate) {
    const isMoved = startState.field(sitePlacements) !== state.field(sitePlacements);
    if (isMoved) this.sync(state);
    if (isMoved || selectionSet || focusChanged) this.hosted?.updateCaretFocus();
  }

  handleKey(event: KeyboardEvent): boolean {
    return this.hosted?.handleKey(event) ?? false;
  }

  destroy() {
    this.hosted?.dispose();
  }

  private sync(state: EditorState) {
    const tracked = state.field(sitePlacements);
    if (this.hosted !== null && this.hosted.feed !== tracked?.feed) {
      this.hosted.dispose();
      this.hosted = null;
    }
    if (tracked === null) {
      this.decorations = Decoration.none;
      return;
    }
    this.hosted ??= new EvaluationWidgetHost(this.view, tracked.feed, tracked.steps[0]);
    this.hosted.deliverRevisions(tracked.steps);
    this.decorations = this.hosted.decorate(state.doc, currentRegions(tracked)!);
  }
}

const siteWidgetHost = ViewPlugin.fromClass(SiteWidgetHost, { decorations: (host) => host.decorations });

export const siteWidgets: Extension = [
  editLog,
  sitePlacements,
  siteWidgetHost,
  // ahead of the editor's own keymap
  Prec.high(
    EditorView.domEventHandlers({
      keydown: (event, view) => view.plugin(siteWidgetHost)?.handleKey(event) ?? false,
    }),
  ),
  controlWidgetSupport,
];
