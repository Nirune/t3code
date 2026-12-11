import type { ProviderInstanceId, ProviderOptionDescriptor, RuntimeMode } from "@t3tools/contracts";
import * as Haptics from "expo-haptics";
import { useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ProviderIcon } from "../../components/ProviderIcon";
import { AppBar } from "../../components/ui/AppBar";
import { AppText as Text, AppTextInput as TextInput } from "../../components/ui/AppText";
import { READABLE_WIDTH_STYLE } from "../../components/ui/listMetrics";
import { ScreenContent } from "../../components/ui/ScreenContent";
import type { ModelOption } from "../../lib/modelOptions";
import type { ModelProfile, ModelProfileOption } from "../../persistence/mobile-preferences";
import { selectableChoices, type RuntimeModeChoice } from "./thread-settings-options";
import { createProfileId } from "./thread-settings-profiles";
import { ChoiceRow } from "./ThreadSettingsRows";

type PinnedOptionsMap = Readonly<Record<string, string | boolean>>;

function initialPinnedOptions(
  profile: ModelProfile | null,
  descriptors: ReadonlyArray<ProviderOptionDescriptor>,
): PinnedOptionsMap {
  const map: Record<string, string | boolean> = {};
  if (profile) {
    for (const entry of profile.options ?? []) {
      map[entry.id] = entry.value;
    }
    return map;
  }
  for (const descriptor of descriptors) {
    if (descriptor.currentValue !== undefined) {
      map[descriptor.id] = descriptor.currentValue;
    }
  }
  return map;
}

function serializePinnedOptions(
  map: PinnedOptionsMap,
  descriptors: ReadonlyArray<ProviderOptionDescriptor>,
): ReadonlyArray<ModelProfileOption> | undefined {
  const knownIds = new Set(descriptors.map((entry) => entry.id));
  const options: ModelProfileOption[] = [];
  for (const [id, value] of Object.entries(map)) {
    if (knownIds.size > 0 && !knownIds.has(id)) continue;
    options.push({ id, value });
  }
  return options.length > 0 ? options : undefined;
}

export function ThreadSettingsProfileEditor(props: {
  readonly initialProfile: ModelProfile | null;
  readonly provider: ProviderInstanceId;
  readonly modelSlug: string;
  readonly modelOption: ModelOption | null;
  readonly descriptors: ReadonlyArray<ProviderOptionDescriptor>;
  readonly currentRuntimeMode: RuntimeMode;
  readonly runtimeModeChoices: ReadonlyArray<RuntimeModeChoice>;
  readonly onSave: (profile: ModelProfile) => void;
  readonly onDelete?: (profileId: string) => void;
  readonly onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const gt = useGT();
  const m = useMessages();
  const isNew = props.initialProfile === null;
  const [name, setName] = useState(
    () => props.initialProfile?.name ?? props.modelOption?.label ?? props.modelSlug,
  );
  const [pinnedOptions, setPinnedOptions] = useState<PinnedOptionsMap>(() =>
    initialPinnedOptions(props.initialProfile, props.descriptors),
  );
  const [pinnedRuntimeMode, setPinnedRuntimeMode] = useState<RuntimeMode | null>(() =>
    props.initialProfile ? (props.initialProfile.runtimeMode ?? null) : props.currentRuntimeMode,
  );

  const trimmedName = name.trim();
  const setOptionPin = (id: string, value: string | boolean | null) => {
    void Haptics.selectionAsync();
    setPinnedOptions((current) => {
      if (value === null) {
        return Object.fromEntries(Object.entries(current).filter(([key]) => key !== id));
      }
      return { ...current, [id]: value };
    });
  };

  const handleSave = () => {
    if (trimmedName.length === 0) return;
    void Haptics.selectionAsync();
    const options = serializePinnedOptions(pinnedOptions, props.descriptors);
    const saved: ModelProfile = {
      id: props.initialProfile?.id ?? createProfileId(),
      name: trimmedName,
      provider: props.provider,
      model: props.modelSlug,
      ...(options ? { options } : {}),
      ...(pinnedRuntimeMode !== null ? { runtimeMode: pinnedRuntimeMode } : {}),
    };
    props.onSave(saved);
    props.onBack();
  };

  const handleDelete = () => {
    if (!props.initialProfile || !props.onDelete) return;
    void Haptics.selectionAsync();
    props.onDelete(props.initialProfile.id);
    props.onBack();
  };

  const modelTitle = props.modelOption?.label ?? props.modelSlug;
  const modelMeta = [props.modelOption?.providerLabel, props.modelOption?.subtitle]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <AppBar
        title={isNew ? gt`New profile` : gt`Edit profile`}
        onBack={props.onBack}
        confirm={{
          label: gt({ context: "verb, button" })`Save`,
          disabled: trimmedName.length === 0,
          onPress: handleSave,
        }}
        optionsVersion={[trimmedName.length === 0]}
        hideBottomBorder
      />
      <ScreenContent>
        <ScrollView
          className="flex-1 bg-sheet"
          style={READABLE_WIDTH_STYLE}
          contentContainerStyle={{
            paddingBottom: insets.bottom + 24,
            paddingHorizontal: 16,
            paddingTop: 12,
            gap: 16,
          }}
          contentInsetAdjustmentBehavior="automatic"
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="gap-2">
            <Text className="px-1 text-sm font-t3-medium text-foreground-muted">
              {gt({ context: "profile name field label" })`Name`}
            </Text>
            <TextInput
              accessibilityLabel={gt`Profile name`}
              placeholder={modelTitle}
              returnKeyType="done"
              value={name}
              onChangeText={setName}
            />
          </View>

          <View className="gap-2">
            <Text className="px-1 text-sm font-t3-medium text-foreground-muted">
              {gt({ context: "section heading for the model targeted by a profile" })`Model`}
            </Text>
            <View className="flex-row items-center gap-3 rounded-2xl bg-grouped-card px-4 py-3">
              <ProviderIcon
                iconUrl={props.modelOption?.providerIconUrl}
                provider={props.modelOption?.providerDriver ?? props.provider}
                size={18}
              />
              <View className="min-w-0 flex-1">
                <Text
                  className="text-base font-t3-medium text-foreground"
                  numberOfLines={1}
                  ellipsizeMode="middle"
                >
                  {modelTitle}
                </Text>
                {modelMeta ? (
                  <Text className="text-xs text-foreground-muted" numberOfLines={1}>
                    {modelMeta}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>

          {props.descriptors.map((descriptor) => {
            const pinnedValue = pinnedOptions[descriptor.id];
            if (descriptor.type === "select") {
              const choices = selectableChoices(descriptor);
              return (
                <View key={descriptor.id} className="gap-2">
                  <Text className="px-1 text-sm font-t3-medium text-foreground-muted">
                    {descriptor.label}
                  </Text>
                  <View className="overflow-hidden rounded-2xl bg-grouped-card">
                    <ChoiceRow
                      label={gt`Keep current`}
                      description={gt`Leave the thread's setting unchanged.`}
                      selected={pinnedValue === undefined}
                      isLast={choices.length === 0}
                      onPress={() => setOptionPin(descriptor.id, null)}
                    />
                    {choices.map((choice, index) => (
                      <ChoiceRow
                        key={choice.id}
                        label={choice.label}
                        description={choice.description}
                        selected={pinnedValue === choice.id}
                        isLast={index === choices.length - 1}
                        onPress={() => setOptionPin(descriptor.id, choice.id)}
                      />
                    ))}
                  </View>
                </View>
              );
            }
            return (
              <View key={descriptor.id} className="gap-2">
                <Text className="px-1 text-sm font-t3-medium text-foreground-muted">
                  {descriptor.label}
                </Text>
                <View className="overflow-hidden rounded-2xl bg-grouped-card">
                  <ChoiceRow
                    label={gt`Keep current`}
                    description={gt`Leave the thread's setting unchanged.`}
                    selected={pinnedValue === undefined}
                    isLast={false}
                    onPress={() => setOptionPin(descriptor.id, null)}
                  />
                  <ChoiceRow
                    label={gt({ context: "boolean option enabled" })`On`}
                    selected={pinnedValue === true}
                    isLast={false}
                    onPress={() => setOptionPin(descriptor.id, true)}
                  />
                  <ChoiceRow
                    label={gt({ context: "boolean option disabled" })`Off`}
                    selected={pinnedValue === false}
                    isLast
                    onPress={() => setOptionPin(descriptor.id, false)}
                  />
                </View>
              </View>
            );
          })}

          <View className="gap-2">
            <Text className="px-1 text-sm font-t3-medium text-foreground-muted">
              {gt({ context: "agent permission mode setting" })`Runtime`}
            </Text>
            <View className="overflow-hidden rounded-2xl bg-grouped-card">
              <ChoiceRow
                label={gt`Keep current`}
                description={gt`Leave the thread's runtime mode unchanged.`}
                selected={pinnedRuntimeMode === null}
                isLast={props.runtimeModeChoices.length === 0}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setPinnedRuntimeMode(null);
                }}
              />
              {props.runtimeModeChoices.map((choice, index) => (
                <ChoiceRow
                  key={choice.mode}
                  label={m(choice.label)}
                  description={choice.disabledReason ?? m(choice.description)}
                  disabled={choice.disabledReason !== undefined}
                  selected={pinnedRuntimeMode === choice.mode}
                  isLast={index === props.runtimeModeChoices.length - 1}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setPinnedRuntimeMode(choice.mode);
                  }}
                />
              ))}
            </View>
          </View>

          {!isNew && props.onDelete ? (
            <Pressable
              accessibilityRole="button"
              onPress={handleDelete}
              className="min-h-12 items-center justify-center rounded-2xl bg-grouped-card px-4 py-3 active:bg-subtle"
            >
              <Text className="text-base font-t3-medium text-danger-foreground">
                {gt`Delete profile`}
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </ScreenContent>
    </>
  );
}
