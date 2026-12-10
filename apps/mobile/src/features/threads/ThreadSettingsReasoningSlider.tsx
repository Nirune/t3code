import { Slider } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  accessibilityValue,
  disabled,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";

import { NativeThemeHost } from "../../components/ui/NativeThemeHost";
import { useControlTheme } from "../../components/ui/useControlTheme";
import {
  clampSliderIndex,
  ReasoningSliderFrame,
  resolveCurrentSliderIndex,
  type ReasoningSliderRowProps,
} from "./ThreadSettingsReasoningSlider.shared";

export type {
  ReasoningSliderChoice,
  ReasoningSliderRowProps,
} from "./ThreadSettingsReasoningSlider.shared";

export function ThreadSettingsReasoningSliderRow(props: ReasoningSliderRowProps) {
  const { colors } = useControlTheme();
  const count = props.choices.length;
  const maxIndex = Math.max(0, count - 1);
  const currentIndex = resolveCurrentSliderIndex(props.choices, props.currentId);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const draftIndex = useRef<number | null>(null);
  const editing = useRef(false);

  const displayedIndex = clampSliderIndex(dragIndex ?? currentIndex, count);
  const displayedChoice = props.choices[displayedIndex];
  const valueLabel =
    dragIndex !== null
      ? (displayedChoice?.label ?? "")
      : (props.valueLabelOverride ?? displayedChoice?.label ?? "");

  const commitIndex = (index: number) => {
    if (props.lockedByPrompt) return;
    const clamped = clampSliderIndex(index, count);
    const choice = props.choices[clamped];
    if (!choice) return;
    if (choice.id === props.currentId && !props.valueLabelOverride) return;
    void Haptics.selectionAsync().catch(() => undefined);
    props.onSelect(choice.id);
  };

  return (
    <ReasoningSliderFrame
      label={props.label}
      valueLabel={valueLabel}
      choices={props.choices}
      displayedIndex={displayedIndex}
      lockedByPrompt={props.lockedByPrompt}
      isLast={props.isLast}
      onSelectIndex={commitIndex}
      slider={
        <NativeThemeHost key={`${props.label}:${count}`} style={{ width: "100%", height: 40 }}>
          <Slider
            min={0}
            max={maxIndex}
            step={1}
            value={displayedIndex}
            modifiers={[
              tint(colors["--color-primary"]),
              disabled(Boolean(props.lockedByPrompt)),
              accessibilityLabel(props.label),
              accessibilityValue(valueLabel),
            ]}
            onValueChange={(raw) => {
              const snapped = clampSliderIndex(raw, count);
              if (editing.current) {
                if (snapped !== draftIndex.current) {
                  draftIndex.current = snapped;
                  setDragIndex(snapped);
                  void Haptics.selectionAsync().catch(() => undefined);
                }
              } else {
                commitIndex(snapped);
              }
            }}
            onEditingChanged={(isEditing) => {
              editing.current = isEditing;
              const next = draftIndex.current;
              draftIndex.current = null;
              setDragIndex(null);
              if (!isEditing && next !== null) commitIndex(next);
            }}
          />
        </NativeThemeHost>
      }
    />
  );
}
