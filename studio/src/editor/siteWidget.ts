import type { ReactNode } from 'react';
import type { Mount } from '../session/session.ts';
import type { SiteRevision } from './editLog.ts';

export interface SiteContext<M extends Mount> {
  mounts: M[];
  initialRevision: SiteRevision;
  onEdit(text: string): SiteRevision | null;
  signal: AbortSignal;
}

export interface SiteWidget {
  readonly node: ReactNode;
  update(revision: SiteRevision): void;
}

export type SiteWidgetClass<M extends Mount> = new (site: SiteContext<M>) => SiteWidget;
