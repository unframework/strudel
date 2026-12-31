import { type EditorState, type Extension } from '@codemirror/state';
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
import { currentRegions, editLog, widgetEdit, type SiteRevision } from './editLog.ts';
import { sitePlacements, type Placement } from './sitePlacements.ts';
import type { PlayingFeed } from './playing.ts';
import { getPortalsForView } from './widgetPortals.ts';
import type { SiteWidget, SiteWidgetClass } from './siteWidget.ts';
import { SliderSiteWidget } from './sliderSiteWidget.tsx';

// keyed by the type of the mounts each class takes
const widgetClasses: Record<string, SiteWidgetClass<any> | undefined> = {
  control: ControlSiteWidget,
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

interface HostedSite {
  index: number;
  widget: SiteWidget;
  decoration: Decoration;
  delivered: SiteRevision;
}

class EvaluationWidgetHost {
  private readonly abort = new AbortController();
  private readonly sites: HostedSite[];
  private seen = 1;

  constructor(
    private readonly view: EditorView,
    readonly feed: PlayingFeed,
    initial: (Placement | null)[],
  ) {
    this.sites = feed.sites.flatMap(({ mounts }, index) => {
      const WidgetClass = widgetClasses[mounts[0].type];
      if (WidgetClass === undefined) return [];
      const { revision: initialRevision } = initial[index]!;
      const onEdit = (text: string) => this.edit(index, text);
      const widget = new WidgetClass({ mounts, initialRevision, onEdit, signal: this.abort.signal });
      const decoration = Decoration.widget({ widget: new SiteWidgetType(view, widget), side: 1 });
      return [{ index, widget, decoration, delivered: initialRevision }];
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

  decorate(placed: (Placement | null)[]): DecorationSet {
    return Decoration.set(
      this.sites.flatMap(({ index, decoration }) => {
        const placement = placed[index];
        return placement === null ? [] : [decoration.range(placement.to)];
      }),
      true,
    );
  }

  dispose() {
    this.abort.abort();
  }

  private deliver(site: HostedSite, revision: SiteRevision) {
    site.delivered = revision;
    // lets the caller of onEdit take note of the revision first
    queueMicrotask(() => {
      if (!this.abort.signal.aborted) site.widget.update(revision);
    });
  }

  private edit(index: number, text: string): SiteRevision | null {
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
      annotations: widgetEdit.of(true),
    });
    return this.placement(index)?.revision ?? null;
  }

  private placement(index: number): Placement | null {
    return this.abort.signal.aborted ? null : currentRegions(this.view.state.field(sitePlacements))![index];
  }
}

class SiteWidgetHost implements PluginValue {
  decorations: DecorationSet = Decoration.none;
  private hosted: EvaluationWidgetHost | null = null;

  constructor(private readonly view: EditorView) {
    this.sync(view.state);
  }

  update({ startState, state }: ViewUpdate) {
    if (startState.field(sitePlacements) !== state.field(sitePlacements)) this.sync(state);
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
    this.decorations = this.hosted.decorate(currentRegions(tracked)!);
  }
}

export const siteWidgets: Extension = [
  editLog,
  sitePlacements,
  ViewPlugin.fromClass(SiteWidgetHost, { decorations: (host) => host.decorations }),
  controlWidgetSupport,
];
