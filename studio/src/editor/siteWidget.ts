import type { ReactNode } from 'react';
import type { Mount } from '../session/session.ts';
import type { SiteRevision, WidgetGesture } from './editLog.ts';

export interface SiteContext<M extends Mount> {
  mounts: M[];
  initialRevision: SiteRevision;
  onEdit(text: string, gesture?: WidgetGesture): SiteRevision | null;
  signal: AbortSignal;
}

/** Returns whether it handled the key. */
export type KeyHandler = (event: KeyboardEvent) => boolean;

export interface SiteWidget {
  readonly node: ReactNode;
  update(revision: SiteRevision): void;
  /**
   * Called when this becomes the widget nearest to the caret, until `signal` aborts. Returns a handler for the keys
   * pressed meanwhile, if it takes any. Runs during an editor update, so only the handler may edit.
   */
  handleCaretFocus(signal: AbortSignal): KeyHandler | null;
}

/** Where a widget shows relative to its call, `below` being the end of its line, for widgets that render as a block. */
export type WidgetPosition = 'before' | 'after' | 'below';

export interface SiteWidgetClass<M extends Mount> {
  new (site: SiteContext<M>): SiteWidget;
  readonly position: WidgetPosition;
}
