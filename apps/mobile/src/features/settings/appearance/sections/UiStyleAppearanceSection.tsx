import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { useGT } from "gt-react-native";
import { View } from "react-native";

import { SymbolView } from "../../../../components/ui/AppSymbol";
import { ListChoiceRow } from "../../../../components/ui/ListChoiceRow";
import type { UiStyle } from "../../../../persistence/mobile-preferences";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../../../state/preferences";
import { useAtomCommand } from "../../../../state/use-atom-command";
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

  return (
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
}
