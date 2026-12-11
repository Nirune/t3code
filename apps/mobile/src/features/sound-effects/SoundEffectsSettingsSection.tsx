import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { useGT } from "gt-react-native";

import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { useAtomCommand } from "../../state/use-atom-command";
import { SettingsSection } from "../settings/components/SettingsSection";
import { SettingsSwitchRow } from "../settings/components/SettingsSwitchRow";
import { playSoundEffect } from "./SoundEffectsCoordinator";

export function SoundEffectsSettingsSection() {
  const gt = useGT();
  const savePreferences = useAtomCommand(saveMobilePreferences);
  const result = useAtomValue(mobilePreferencesAtom);
  const preferences = AsyncResult.isSuccess(result) ? result.value : null;
  const enabled = preferences?.soundEffectsEnabled !== false;
  const send = preferences?.soundEffectsSend !== false;

  return (
    <SettingsSection
      title={gt`Sound effects`}
      footer={gt`Plays while the app is open or still running in the background. Uses media volume.`}
    >
      <SettingsSwitchRow
        icon="speaker.wave.2"
        label={gt`Sound effects`}
        subtitle={gt`A thread finishes, fails, hits a limit, or needs your input.`}
        value={enabled}
        onValueChange={(value) => {
          void savePreferences({ soundEffectsEnabled: value });
          if (value) playSoundEffect("replyDone", { preview: true });
        }}
      />
      {enabled ? (
        <SettingsSwitchRow
          icon="arrow.up"
          label={gt`Send sound`}
          value={send}
          onValueChange={(value) => {
            void savePreferences({ soundEffectsSend: value });
            if (value) playSoundEffect("send", { preview: true });
          }}
        />
      ) : null}
    </SettingsSection>
  );
}
