import { DEFAULT_OSC_URL } from '@strudel/osc';
import { useRef } from 'react';
import { useAutoFocus } from '../interaction/focusArea.tsx';
import { SubmitArea } from '../interaction/keyboard.tsx';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import { settings } from './settings.ts';
import { ToggledTextField } from './ToggledTextField.tsx';

export function SettingsView({ onDone }: { onDone: () => void }) {
  const { customOscUrl } = useSnapshot(settings);
  const firstControlRef = useRef<HTMLInputElement>(null);
  useAutoFocus(firstControlRef);

  return (
    <SubmitArea onSubmit={onDone}>
      <section className="flex min-h-0 flex-col overflow-y-auto px-2">
        <fieldset className="fieldset">
          <legend className="fieldset-legend">OSC bridge URL</legend>
          <ToggledTextField
            ref={firstControlRef}
            label="use custom URL"
            textLabel="custom OSC bridge URL"
            placeholder={DEFAULT_OSC_URL}
            enabled={customOscUrl.enabled}
            text={customOscUrl.text}
            onEnabledChange={(enabled) => settings.update('customOscUrl', (value) => ({ ...value, enabled }))}
            onTextChange={(text) => settings.update('customOscUrl', (value) => ({ ...value, text }))}
            onDone={onDone}
          />
        </fieldset>
      </section>
    </SubmitArea>
  );
}
