import { useSyncExternalStore } from 'react';
import cx from '@src/cx.mjs';
import { controller } from '@strudel/linectrl/controls/rig.mjs';
import { settingsMap, useSettings } from '../../../settings.mjs';
import { ChipPopover, PopoverAction, PopoverRow } from './ChipPopover.jsx';
import { MidiInputSelect } from './MidiInputSelect.jsx';

const subscribe = (listener) => controller.subscribe(listener);
const getStatus = () => controller.getStatus();

const dotColors = {
  idle: 'bg-muted',
  waiting: 'bg-yellow-400',
  connected: 'bg-green-500',
  unavailable: 'bg-red-500',
};

const descriptions = {
  idle: () => 'off',
  waiting: () => 'waiting for device',
  connected: () => 'connected',
  unavailable: ({ error }) => `unavailable: ${error}`,
};

export function ControllerWidget() {
  const { controllerInput } = useSettings();
  const status = useSyncExternalStore(subscribe, getStatus, getStatus);
  const label = (
    <>
      <span className={cx('w-2 h-2 rounded-full', dotColors[status.phase])} />
      <span>{status.phase === 'idle' ? 'no controller' : status.device}</span>
    </>
  );

  return (
    <ChipPopover label={label} title="MIDI controller">
      <PopoverRow label="controller">
        <MidiInputSelect
          value={controllerInput}
          noneLabel="no controller"
          onChange={(value) => settingsMap.setKey('controllerInput', value)}
        />
      </PopoverRow>
      <PopoverRow label="status">
        <span className="text-right">{descriptions[status.phase](status)}</span>
      </PopoverRow>
      <PopoverAction
        disabled={status.phase !== 'connected'}
        onClick={() => controller.resync()}
        title="Send stored knob and fader positions and lights to the device"
      >
        resync device
      </PopoverAction>
    </ChipPopover>
  );
}
