import { controller, type ControllerStatus } from '@strudel/linectrl/controls/rig.mjs';

const STORAGE_KEY = 'studio.controllerDevice';

export const controllerStatus = {
  subscribe: (listener: () => void) => controller.subscribe(listener),
  getSnapshot: (): ControllerStatus => controller.getStatus(),
};

export const recentControllerMessages = {
  subscribe: (listener: () => void) => controller.subscribeMessages(listener),
  getSnapshot: () => controller.getRecentMessages(),
};

export function selectControllerDevice(device: string) {
  localStorage.setItem(STORAGE_KEY, device);
  void controller.setDevice(device);
}

export function connectStoredControllerDevice() {
  const device = localStorage.getItem(STORAGE_KEY);
  if (device) void controller.setDevice(device);
}

export const resyncController = () => controller.resync();
