import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { msg, useGT, useMessages, type Msg } from "gt-react-native";
import { View } from "react-native";

import { SymbolView } from "../../../../components/ui/AppSymbol";
import { ListChoiceRow } from "../../../../components/ui/ListChoiceRow";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../../../state/preferences";
import { useAtomCommand } from "../../../../state/use-atom-command";
import {
  ThinkingAnimationIcon,
  resolveThinkingAnimation,
  type ThinkingAnimation,
} from "../../../threads/ThinkingAnimationIcon";
import { SettingsSection } from "../../components/SettingsSection";

const OPTIONS: ReadonlyArray<{ readonly value: ThinkingAnimation; readonly label: string | Msg }> =
  [
    { value: "shimmer", label: msg({ context: "thinking animation" })`Shimmer` },
    { value: "pixel", label: msg({ context: "thinking animation" })`Pixel` },
    { value: "lightbulb", label: msg({ context: "thinking animation" })`Lightbulb` },
    { value: "brain", label: msg({ context: "thinking animation" })`Brain` },
    { value: "star", label: msg({ context: "thinking animation" })`Star` },
    { value: "spark", label: msg({ context: "thinking animation" })`Spark` },
  ];

export function ThinkingAppearanceSection() {
  const gt = useGT();
  const m = useMessages();
  const savePreferences = useAtomCommand(saveMobilePreferences);
  const preferences = useAtomValue(mobilePreferencesAtom);
  const selected = AsyncResult.isSuccess(preferences)
    ? resolveThinkingAnimation(preferences.value.thinkingAnimation)
    : null;

  return (
    <SettingsSection
      title={gt`Thinking`}
      footer={gt`How the Thinking row moves while a model reasons. Lightbulb, Brain, Star, and Spark stay lit once reasoning ends.`}
    >
      <View accessibilityRole="radiogroup">
        {OPTIONS.map((option, index) => (
          <ListChoiceRow
            key={option.value}
            label={m(option.label)}
            {...(option.value === "spark"
              ? { description: gt`Swaps Thinking for a changing word.` }
              : {})}
            leading={
              option.value === "shimmer" ? (
                <SymbolView
                  name="brain"
                  size={16}
                  tintColorClassName="accent-icon-subtle"
                  type="monochrome"
                />
              ) : (
                // Only the chosen one moves; the rest show how they rest once reasoning ends.
                <ThinkingAnimationIcon
                  animation={option.value}
                  live={selected === option.value}
                  size={18}
                />
              )
            }
            selected={selected === option.value}
            separated={index > 0}
            disabled={selected === null}
            onPress={() => {
              void savePreferences({ thinkingAnimation: option.value });
            }}
          />
        ))}
      </View>
    </SettingsSection>
  );
}
