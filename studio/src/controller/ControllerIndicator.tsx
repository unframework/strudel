import { FloatingFocusManager, FloatingPortal } from '@floating-ui/react';
import clsx from 'clsx';
import type { ControllerStatus } from '@strudel/linectrl/controls/rig.mjs';
import { useAsync } from '../helpers/async.ts';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import { popoverSurfaceClass, usePopover } from '../interaction/popover.ts';
import { paneButtonClass } from '../pane/SidePane.tsx';
import {
  controllerStatus,
  recentControllerMessages,
  resyncController,
  selectControllerDevice,
} from './controllerDevice.ts';

const statusStyles: Record<ControllerStatus['phase'], { mark: string; className: string }> = {
  idle: { mark: '–', className: 'text-base-content/40' },
  waiting: { mark: '○', className: 'text-warning' },
  connected: { mark: '●', className: 'text-base-content/60' },
  unavailable: { mark: '✗', className: 'text-error' },
};

const statusTexts: Record<ControllerStatus['phase'], string> = {
  idle: 'no controller',
  waiting: 'waiting for device',
  connected: 'connected',
  unavailable: 'unavailable',
};

const messageLabels = { cc: 'cc', noteon: 'on', noteoff: 'off' };

export function ControllerIndicator() {
  const status = useSnapshot(controllerStatus);
  const style = statusStyles[status.phase];
  const details = usePopover('bottom-end');

  return (
    <>
      <button
        {...details.triggerProps()}
        className="btn btn-ghost btn-xs px-1 text-xs font-normal text-base-content/60"
        aria-label="MIDI controller"
      >
        midi: <span className={clsx('inline-block w-[1ch]', style.className)}>{style.mark}</span>
      </button>
      {details.isOpen && (
        <FloatingPortal>
          <FloatingFocusManager context={details.context} modal={false} initialFocus={-1}>
            <div {...details.surfaceProps()} className={clsx(popoverSurfaceClass, 'flex w-64 flex-col gap-1 text-xs')}>
              <ControllerDetails status={status} />
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}

function ControllerDetails({ status }: { status: ControllerStatus }) {
  const device = status.phase === 'idle' ? '' : status.device;
  const [inputNames = []] = useAsync(() => import('@strudel/midi').then((midi) => midi.getMidiInputNames()), []);
  const devices = [...new Set([device, ...inputNames])].filter(Boolean);

  return (
    <>
      <select
        className="select select-xs w-full"
        aria-label="controller device"
        value={device}
        onChange={(event) => selectControllerDevice(event.target.value)}
      >
        <option value="">no controller</option>
        {devices.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <p className={statusStyles[status.phase].className}>
        {statusTexts[status.phase]}
        {status.phase === 'unavailable' && `: ${status.error}`}
      </p>
      <MessageLog />
      <button
        className={clsx(paneButtonClass, 'self-end')}
        disabled={status.phase !== 'connected'}
        title="Send stored knob and fader positions and lights to the device"
        onClick={resyncController}
      >
        [resync]
      </button>
    </>
  );
}

function MessageLog() {
  const messages = useSnapshot(recentControllerMessages);

  return (
    <div className="h-32 overflow-y-auto bg-base-100 px-1 font-mono text-[10px] leading-tight tabular-nums">
      {messages.length === 0 && <p className="text-base-content/40">no messages yet</p>}
      {messages.map(({ seq, type, channel, num, value }) => (
        <div key={seq} className="grid grid-cols-[3ch_4ch_4ch_4ch] gap-1">
          <span className="text-base-content/40">{channel}</span>
          <span>{messageLabels[type]}</span>
          <span className="text-right">{num}</span>
          <span className="text-right text-base-content/60">{value}</span>
        </div>
      ))}
    </div>
  );
}
