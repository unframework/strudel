import { useRef, useState } from 'react';
import { getAudioContext } from '@strudel/webaudio';
import cx from '@src/cx.mjs';
import { useSettings } from '../../../settings.mjs';
import { useFrame } from './useFrame.mjs';

const PPQN = 24;
const NBSP = ' ';
const OFF = { deviceName: null, bpm: 0, isRunning: false, beat: 0 };

function formatBpm(bpm) {
  if (!bpm) {
    return `---${NBSP}${NBSP}`;
  }
  const [intPart, dec] = bpm.toFixed(1).split('.');
  const frac = dec === '0' ? `${NBSP}${NBSP}` : `.${dec}`;
  return `${intPart.padStart(3, NBSP)}${frac}`;
}

function readFollower(scheduler) {
  const follower = scheduler?.clockSource;
  if (!follower) {
    return OFF;
  }
  const now = getAudioContext().currentTime;
  const cycle = follower.cycleAt(now);
  const beatsPerCycle = follower.ticksPerCycle / PPQN;
  return {
    deviceName: follower.deviceName ?? null,
    bpm: follower.bpm ?? 0,
    isRunning: follower.isRunning(now),
    beat: Math.floor((cycle - Math.floor(cycle)) * beatsPerCycle),
  };
}

function chipFor(hasFollower, { deviceName, bpm, isRunning }) {
  if (!hasFollower) {
    return { dotColor: 'bg-muted', text: `no clock ♩ ${formatBpm(0)}` };
  }
  return {
    dotColor: isRunning ? 'bg-green-500' : 'bg-yellow-400',
    text: `${deviceName ?? 'waiting…'} ♩ ${formatBpm(bpm)}`,
  };
}

export function ClockWidget({ context }) {
  const { isCSSAnimationDisabled } = useSettings();
  const scheduler = () => context.editorRef?.current?.repl?.scheduler;
  const [hasFollower, setHasFollower] = useState(false);
  const [deviceName, setDeviceName] = useState(null);
  const [bpm, setBpm] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const dotRef = useRef(null);

  useFrame(() => {
    const s = readFollower(scheduler());
    setHasFollower(s !== OFF);
    setDeviceName(s.deviceName);
    setBpm(Math.round(s.bpm * 10) / 10);
    setIsRunning(s.isRunning);
    if (dotRef.current) {
      dotRef.current.style.opacity = s.isRunning && !isCSSAnimationDisabled && s.beat % 2 === 1 ? 0.4 : 1;
    }
  }, true);

  const recue = () => {
    const follower = scheduler().clockSource;
    follower.recue(getAudioContext().currentTime);
    scheduler().wake?.();
  };

  const { dotColor, text } = chipFor(hasFollower, { deviceName, bpm, isRunning });

  return (
    <button
      type="button"
      disabled={!isRunning}
      onClick={recue}
      className="flex items-center gap-1.5 shrink-0 whitespace-nowrap px-2 h-6 rounded-sm text-sm font-medium text-foreground enabled:hover:bg-background focus:outline-none"
      title="MIDI clock: click to re-cue the downbeat to now"
    >
      <span ref={dotRef} className={cx('w-2 h-2 rounded-full', dotColor)} />
      <span>{text}</span>
    </button>
  );
}
