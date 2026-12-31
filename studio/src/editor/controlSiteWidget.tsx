import { createControl } from '@strudel/linectrl/controls/editor.mjs';
import clsx from 'clsx';
import { useLayoutEffect, useRef } from 'react';
import { Notifier } from '../helpers/notifier.ts';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import type { Mount } from '../session/session.ts';
import type { SiteRevision } from './editLog.ts';
import type { SiteContext, SiteWidget } from './siteWidget.ts';

export interface ControlMount extends Mount {
  type: 'control';
  kind: 'cc' | 'note';
  num: number;
  align: number;
}

const literalNumber = /^(B?IN\s*\(\s*)\d+(?=\s*[,)])/;

const isSameControl = (a: ControlMount, b: ControlMount) => a.kind === b.kind && a.num === b.num && a.align === b.align;

/** Shows the controls a call reads. A learned number is written into the call and waits there for Go. */
export class ControlSiteWidget extends Notifier implements SiteWidget {
  readonly node = (<ControlView widget={this} />);
  readonly mounts: ControlMount[];
  private revision: SiteRevision;
  private snapshot = { isStale: false };

  constructor(private readonly site: SiteContext<ControlMount>) {
    super();
    this.mounts = site.mounts.filter((mount, i, all) => all.findIndex((other) => isSameControl(mount, other)) === i);
    this.revision = site.initialRevision;
  }

  getSnapshot = () => this.snapshot;

  update(revision: SiteRevision) {
    this.revision = revision;
    this.snapshot = { isStale: revision.text !== this.site.initialRevision.text };
    this.notify();
  }

  handleCaretFocus() {
    return null;
  }

  learn = (num: number) => {
    this.site.onEdit(this.revision.text.replace(literalNumber, (_call, head: string) => head + num));
  };
}

function ControlView({ widget }: { widget: ControlSiteWidget }) {
  const { isStale } = useSnapshot(widget);
  return widget.mounts.map((mount, i) => (
    <ControlItemView key={i} mount={mount} isStale={isStale} onLearn={widget.learn} />
  ));
}

function ControlItemView({
  mount: { kind, num, align },
  isStale,
  onLearn,
}: {
  mount: ControlMount;
  isStale: boolean;
  onLearn: (num: number) => void;
}) {
  const hostRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const control = createControl({ kind, num, align, onLearn });
    hostRef.current!.appendChild(control);
    return () => control.remove();
  }, [kind, num, align, onLearn]);

  return <span ref={hostRef} className={clsx('mr-1', isStale && 'opacity-40')} />;
}
