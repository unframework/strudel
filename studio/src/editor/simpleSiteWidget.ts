import type { ReactNode } from 'react';
import { Notifier } from '../helpers/notifier.ts';
import type { Mount } from '../session/session.ts';
import type { SiteRevision } from './editLog.ts';
import type { KeyHandler, SiteContext, SiteWidget } from './siteWidget.ts';

/** A widget whose mounts only another evaluation can change, stale while its call reads differently. */
export abstract class SimpleSiteWidget<M extends Mount> extends Notifier implements SiteWidget {
  abstract readonly node: ReactNode;
  protected revision: SiteRevision;
  private snapshot = { isStale: false };

  constructor(protected readonly site: SiteContext<M>) {
    super();
    this.revision = site.initialRevision;
  }

  getSnapshot = () => this.snapshot;

  update(revision: SiteRevision) {
    this.revision = revision;
    this.snapshot = { isStale: revision.text !== this.site.initialRevision.text };
    this.notify();
  }

  handleCaretFocus(): KeyHandler | null {
    return null;
  }
}
