import type { EditorView } from '@codemirror/view';
import type { ReactNode } from 'react';
import { Notifier } from '../helpers/notifier.ts';

export interface Portal {
  key: string;
  dom: HTMLElement;
  node: ReactNode;
}

class PortalTracker extends Notifier {
  private portals: Portal[] = [];
  private lastKey = 0;

  getSnapshot = () => this.portals;

  add(dom: HTMLElement, node: ReactNode) {
    this.portals = [...this.portals, { key: String(++this.lastKey), dom, node }];
    this.notify();
  }

  remove(dom: HTMLElement) {
    this.portals = this.portals.filter((portal) => portal.dom !== dom);
    this.notify();
  }
}

const trackers = new WeakMap<EditorView, PortalTracker>();

export function getPortalsForView(view: EditorView): PortalTracker {
  let tracker = trackers.get(view);
  if (tracker === undefined) trackers.set(view, (tracker = new PortalTracker()));
  return tracker;
}
