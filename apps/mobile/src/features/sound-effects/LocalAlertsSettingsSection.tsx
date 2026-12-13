import { useAtomValue } from "@effect/atom-react";
import * as Exit from "effect/Exit";
import { AsyncResult } from "effect/reactivity";
import { useGT } from "gt-react-native";
import { Linking } from "react-native";

import * as Dialog from "../../components/ui/Dialog";
import { runtime } from "../../lib/runtime";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { useAtomCommand } from "../../state/use-atom-command";
import { supportsAndroidAgentNotifications } from "../agent-awareness/androidNotifications";
import { requestAgentNotificationPermission } from "../agent-awareness/notificationPermissions";
import { SettingsSection } from "../settings/components/SettingsSection";
import { SettingsSwitchRow } from "../settings/components/SettingsSwitchRow";

/** Notifications from this app's own thread state, for builds without a push relay. Android only. */
export function LocalAlertsSettingsSection() {
  const gt = useGT();
  const savePreferences = useAtomCommand(saveMobilePreferences);
  const result = useAtomValue(mobilePreferencesAtom);
  const enabled = AsyncResult.isSuccess(result) && result.value.localAlertsEnabled === true;
  if (!supportsAndroidAgentNotifications()) return null;

  const toggle = async (value: boolean) => {
    if (!value) {
      void savePreferences({ localAlertsEnabled: false });
      return;
    }
    const permission = await runtime.runPromiseExit(requestAgentNotificationPermission);
    if (Exit.isSuccess(permission) && permission.value.type === "granted") {
      void savePreferences({ localAlertsEnabled: true });
      return;
    }
    Dialog.alert(
      gt`Notification permission needed`,
      gt`Enable notifications in system Settings to get background alerts.`,
      [
        { text: gt`Cancel`, style: "cancel" },
        { text: gt`Open Settings`, onPress: () => void Linking.openSettings() },
      ],
    );
  };

  return (
    <SettingsSection
      title={gt`Background alerts`}
      footer={gt`Shown while the app is out of sight but still running. Android can stop it after a while: set the battery of ${{ product: "T3 Code" }} to No restrictions.`}
    >
      <SettingsSwitchRow
        icon="bell.badge"
        label={gt`Notify me`}
        subtitle={gt`A thread finishes, fails, or needs your input.`}
        value={enabled}
        onValueChange={(value) => void toggle(value)}
      />
    </SettingsSection>
  );
}
