import { createControl } from '@strudel/linectrl/controls/editor.mjs';
import { useLayoutEffect, useRef } from 'react';
import { Notifier } from '../helpers/notifier.ts';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import type { Mount } from '../session/session.ts';
import type { SiteRevision } from './editLog.ts';
import type { SiteContext, SiteWidget } from './siteWidget.ts';

export interface ControlModel extends Mount {
  type: 'control';
  kind: 'cc' | 'note';
  num: number;
  align: number;
}

const literalNumber = /^(B?IN\s*\(\s*)\d+(?=\s*[,)])/;

const isSameControl = (a: ControlModel, b: ControlModel) => a.kind === b.kind && a.num === b.num && a.align === b.align;

/** Shows the controls a call reads. A learned number is written into the call and waits there for Go. */
export class ControlSite extends Notifier implements SiteWidget {
  readonly node = (<Controls site={this} />);
  readonly models: ControlModel[];
  private revision: SiteRevision;

  constructor(private readonly site: SiteContext<ControlModel>) {
    super();
    this.models = site.mounts.filter((model, i, all) => all.findIndex((other) => isSameControl(model, other)) === i);
    this.revision = site.initialRevision;
  }

  /** Whether the call was changed since it was evaluated. */
  getSnapshot = () => this.revision.text !== this.site.initialRevision.text;

  update(revision: SiteRevision) {
    this.revision = revision;
    this.notify();
  }

  learn = (num: number) => {
    this.site.onEdit(this.revision.text.replace(literalNumber, (_call, head: string) => head + num));
  };
}

function Controls({ site }: { site: ControlSite }) {
  const isStale = useSnapshot(site);
  return site.models.map((model, i) => <Control key={i} model={model} isStale={isStale} onLearn={site.learn} />);
}

function Control({
  model: { kind, num, align },
  isStale,
  onLearn,
}: {
  model: ControlModel;
  isStale: boolean;
  onLearn: (num: number) => void;
}) {
  const hostRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const control = createControl({ kind, num, align, onLearn });
    hostRef.current!.appendChild(control);
    return () => control.remove();
  }, [kind, num, align, onLearn]);

  return <span ref={hostRef} className={isStale ? 'opacity-40' : undefined} />;
}
