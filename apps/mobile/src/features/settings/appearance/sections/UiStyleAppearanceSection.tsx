import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { Image } from "expo-image";
import { useGT } from "gt-react-native";
import { View } from "react-native";

import { SymbolView } from "../../../../components/ui/AppSymbol";
import * as Dialog from "../../../../components/ui/Dialog";
import { ListChoiceRow } from "../../../../components/ui/ListChoiceRow";
import { deleteUserAvatar, pickUserAvatar, userAvatarUri } from "../../../../lib/userAvatar";
import type { UiStyle } from "../../../../persistence/mobile-preferences";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../../../state/preferences";
import { useAtomCommand } from "../../../../state/use-atom-command";
import { SettingsRow } from "../../components/SettingsRow";
import { SettingsSection } from "../../components/SettingsSection";

export function UiStyleAppearanceSection() {
  const gt = useGT();
  const savePreferences = useAtomCommand(saveMobilePreferences);
  const preferences = useAtomValue(mobilePreferencesAtom);
  const selected: UiStyle | null = AsyncResult.isSuccess(preferences)
    ? (preferences.value.uiStyle ?? "t3")
    : null;

  const options: ReadonlyArray<{
    readonly value: UiStyle;
    readonly label: string;
    readonly description: string;
    readonly icon: "square.grid.2x2" | "bubble.left.and.bubble.right";
  }> = [
    {
      value: "t3",
      label: gt`T3 Code`,
      description: gt`Cards with shelves for Working, Snoozed, and Settled threads.`,
      icon: "square.grid.2x2",
    },
    {
      value: "chat",
      label: gt`Chat`,
      description: gt`One quiet list like a messaging app. A thread's status shows where the time is.`,
      icon: "bubble.left.and.bubble.right",
    },
  ];

  const avatarFile = AsyncResult.isSuccess(preferences)
    ? preferences.value.userAvatarFile
    : undefined;
  const avatarUri = userAvatarUri(avatarFile);

  const choosePhoto = () => {
    void pickUserAvatar().then(
      (next) => {
        if (next === null) return;
        void savePreferences({ userAvatarFile: next });
        deleteUserAvatar(avatarFile);
      },
      (error: unknown) => {
        console.warn("[user-avatar] could not set the photo", error);
        Dialog.alert(gt`Profile photo`, gt`Could not set the photo.`);
      },
    );
  };

  const removePhoto = () => {
    void savePreferences({ userAvatarFile: undefined });
    deleteUserAvatar(avatarFile);
  };

  const styleSection = (
    <SettingsSection
      title={gt`Interface style`}
      footer={gt`Changes how the thread list looks. Your own thread row layout still wins.`}
    >
      <View accessibilityRole="radiogroup">
        {options.map((option, index) => (
          <ListChoiceRow
            key={option.value}
            label={option.label}
            description={option.description}
            leading={
              <SymbolView
                name={option.icon}
                size={16}
                tintColorClassName="accent-icon-subtle"
                type="monochrome"
              />
            }
            selected={selected === option.value}
            separated={index > 0}
            disabled={selected === null}
            onPress={() => {
              void savePreferences({ uiStyle: option.value });
            }}
          />
        ))}
      </View>
    </SettingsSection>
  );

  if (selected !== "chat") return styleSection;
  return (
    <>
      {styleSection}
      <SettingsSection
        title={gt`Profile photo`}
        footer={gt`Shown next to your messages in the Chat style.`}
      >
        {avatarUri ? (
          <View className="items-center py-3">
            <Image
              source={{ uri: avatarUri }}
              style={{ width: 72, height: 72, borderRadius: 36 }}
              contentFit="cover"
            />
          </View>
        ) : null}
        <SettingsRow icon="person.crop.circle" label={gt`Choose photo`} onPress={choosePhoto} />
        {avatarUri ? (
          <SettingsRow icon="trash" label={gt`Remove photo`} onPress={removePhoto} />
        ) : null}
      </SettingsSection>
    </>
  );
}
