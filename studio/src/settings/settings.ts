import { Notifier } from '../helpers/notifier.ts';

export interface ToggledText {
  enabled: boolean;
  text: string;
}

export interface Settings {
  customOscUrl: ToggledText;
}

const defaults: Settings = {
  customOscUrl: { enabled: false, text: '' },
};

export class SettingsStore extends Notifier {
  #current: Settings;

  constructor(
    private readonly storage: Storage,
    private readonly key = 'studio.settings',
  ) {
    super();
    this.#current = { ...defaults, ...this.#read() };
  }

  #read(): Partial<Settings> {
    try {
      return JSON.parse(this.storage.getItem(this.key) ?? '{}');
    } catch {
      return {};
    }
  }

  getSnapshot = () => this.#current;

  update<K extends keyof Settings>(key: K, change: (value: Settings[K]) => Settings[K]) {
    this.#current = { ...this.#current, [key]: change(this.#current[key]) };
    this.storage.setItem(this.key, JSON.stringify(this.#current));
    this.notify();
  }
}

export const settings = new SettingsStore(localStorage);
