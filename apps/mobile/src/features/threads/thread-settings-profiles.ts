import type {
  ModelSelection,
  ProviderInstanceId,
  ProviderOptionDescriptor,
  RuntimeMode,
} from "@t3tools/contracts";

import type { ModelOption, ProviderGroup } from "../../lib/modelOptions";
import {
  applyProviderOptionSelection,
  resolveProviderOptionDescriptors,
} from "../../lib/providerOptions";
import type { ModelProfile } from "../../persistence/mobile-preferences";
import type { RuntimeModeChoice } from "./thread-settings-options";
import { modelFavoriteKey } from "./thread-settings-sheet-state";

export const PROFILES_TAB = "profiles";

let profileIdCounter = 0;

export function createProfileId(): string {
  profileIdCounter += 1;
  return `profile_${Date.now().toString(36)}_${profileIdCounter.toString(36)}`;
}

export function resolveProfileModel(
  profile: ModelProfile,
  providerGroups: ReadonlyArray<ProviderGroup>,
): ModelOption | null {
  const key = modelFavoriteKey(profile.provider, profile.model);
  for (const group of providerGroups) {
    const match = group.models.find((model) => model.key === key);
    if (!match) continue;
    const blockedBySubProvider = group.subProviders?.some(
      (subProvider) =>
        subProvider.name === match.subtitle && subProvider.unavailableReason !== undefined,
    );
    if (blockedBySubProvider) return null;
    return match;
  }
  return null;
}

export function importFavoritesAsProfiles(input: {
  readonly favorites: ReadonlyArray<{
    readonly provider: ProviderInstanceId;
    readonly model: string;
  }>;
  readonly providerGroups: ReadonlyArray<ProviderGroup>;
}): ReadonlyArray<ModelProfile> {
  const seen = new Set<string>();
  const profiles: ModelProfile[] = [];
  for (const favorite of input.favorites) {
    const key = modelFavoriteKey(favorite.provider, favorite.model);
    if (seen.has(key)) continue;
    seen.add(key);
    const matched = input.providerGroups
      .flatMap((group) => group.models)
      .find((model) => model.key === key);
    const name = matched?.label.trim() || favorite.model.trim();
    if (name.length === 0) continue;
    profiles.push({
      id: createProfileId(),
      name,
      provider: favorite.provider,
      model: favorite.model,
    });
  }
  return profiles;
}

export function isCustomizedProfile(profile: ModelProfile, option: ModelOption | null): boolean {
  if ((profile.options?.length ?? 0) > 0 || profile.runtimeMode !== undefined) {
    return true;
  }
  if (!option) return false;
  return profile.name.trim() !== option.label.trim();
}

export function profileModelKeys(profiles: ReadonlyArray<ModelProfile>): ReadonlySet<string> {
  return new Set(profiles.map((profile) => modelFavoriteKey(profile.provider, profile.model)));
}

export function quickProfileForModel(option: ModelOption): ModelProfile {
  return {
    id: createProfileId(),
    name: option.label.trim() || option.slug,
    provider: option.selection.instanceId,
    model: option.slug,
  };
}

export function resolveProfileSelection(input: {
  readonly profile: ModelProfile;
  readonly option: ModelOption;
  readonly appliedSelection: ModelSelection | null;
  readonly restoreSelection?: (selection: ModelSelection) => ModelSelection;
  readonly runtimeModeChoices: ReadonlyArray<RuntimeModeChoice>;
}): {
  readonly stagedModel: ModelOption;
  readonly pinnedRuntimeMode: RuntimeMode | null;
} {
  const isAppliedModel =
    input.appliedSelection?.instanceId === input.option.selection.instanceId &&
    input.appliedSelection.model === input.option.selection.model;

  const baseSelection: ModelSelection = isAppliedModel
    ? {
        ...input.option.selection,
        options: input.appliedSelection?.options ?? input.option.selection.options,
      }
    : input.restoreSelection
      ? input.restoreSelection(input.option.selection)
      : input.option.selection;

  let options = baseSelection.options;
  for (const pin of input.profile.options ?? []) {
    const descriptors = resolveProviderOptionDescriptors({
      capabilities: input.option.capabilities,
      selections: options,
    });
    const nextOptions = applyProviderOptionSelection(descriptors, pin);
    if (nextOptions !== null) {
      options = nextOptions;
    }
  }
  const selection: ModelSelection =
    options === baseSelection.options ? baseSelection : { ...baseSelection, options };

  const pinnedRuntime = input.profile.runtimeMode;
  const pinnedRuntimeMode =
    pinnedRuntime !== undefined &&
    input.runtimeModeChoices.some(
      (choice) => choice.mode === pinnedRuntime && choice.disabledReason === undefined,
    )
      ? pinnedRuntime
      : null;

  return {
    stagedModel: { ...input.option, selection },
    pinnedRuntimeMode,
  };
}

export function profileMatchesDisplayedState(input: {
  readonly profile: ModelProfile;
  readonly displayedSelection: ModelSelection | null;
  readonly displayedDescriptors: ReadonlyArray<ProviderOptionDescriptor>;
  readonly displayedRuntimeMode: RuntimeMode;
}): boolean {
  if (
    !input.displayedSelection ||
    input.displayedSelection.instanceId !== input.profile.provider ||
    input.displayedSelection.model !== input.profile.model
  ) {
    return false;
  }
  for (const pin of input.profile.options ?? []) {
    const descriptor = input.displayedDescriptors.find((entry) => entry.id === pin.id);
    if (!descriptor) continue;
    if (descriptor.currentValue !== pin.value) {
      return false;
    }
  }
  if (
    input.profile.runtimeMode !== undefined &&
    input.profile.runtimeMode !== input.displayedRuntimeMode
  ) {
    return false;
  }
  return true;
}

export function profileSubtitleParts(input: {
  readonly profile: ModelProfile;
  readonly option: ModelOption | null;
  readonly runtimeLabel: (mode: RuntimeMode) => string;
  readonly booleanLabels: { readonly on: string; readonly off: string };
}): ReadonlyArray<string> {
  const parts: string[] = [];
  const option = input.option;
  const trimmedName = input.profile.name.trim().toLocaleLowerCase();

  if (option) {
    if (option.label.trim().toLocaleLowerCase() !== trimmedName) {
      parts.push(option.label);
    } else if (option.subtitle.trim().length > 0) {
      parts.push(option.subtitle.trim());
    }
  } else {
    parts.push(input.profile.model);
  }

  if (option && (input.profile.options?.length ?? 0) > 0) {
    const descriptors = resolveProviderOptionDescriptors({
      capabilities: option.capabilities,
      selections: option.selection.options,
    });
    for (const pin of input.profile.options ?? []) {
      const descriptor = descriptors.find((entry) => entry.id === pin.id);
      if (!descriptor) continue;
      if (descriptor.type === "select" && typeof pin.value === "string") {
        const choice = descriptor.options.find((entry) => entry.id === pin.value);
        if (choice) parts.push(choice.label);
      } else if (descriptor.type === "boolean" && typeof pin.value === "boolean") {
        parts.push(
          `${descriptor.label}: ${pin.value ? input.booleanLabels.on : input.booleanLabels.off}`,
        );
      }
    }
  }

  if (input.profile.runtimeMode !== undefined) {
    parts.push(input.runtimeLabel(input.profile.runtimeMode));
  }

  if (parts.length === 0 && option) {
    parts.push(option.providerLabel);
  }

  return parts;
}

export function profileMatchesQuery(input: {
  readonly profile: ModelProfile;
  readonly option: ModelOption | null;
  readonly query: string;
}): boolean {
  const query = input.query.trim().toLocaleLowerCase().normalize("NFC");
  if (query.length === 0) return true;
  return [
    input.profile.name,
    input.profile.model,
    input.option?.label ?? "",
    input.option?.subtitle ?? "",
    input.option?.providerLabel ?? "",
  ].some((value) => value.toLocaleLowerCase().normalize("NFC").includes(query));
}

export function upsertProfile(
  profiles: ReadonlyArray<ModelProfile>,
  profile: ModelProfile,
): ReadonlyArray<ModelProfile> {
  const exists = profiles.some((entry) => entry.id === profile.id);
  return exists
    ? profiles.map((entry) => (entry.id === profile.id ? profile : entry))
    : [profile, ...profiles];
}

export function removeProfile(
  profiles: ReadonlyArray<ModelProfile>,
  profileId: string,
): ReadonlyArray<ModelProfile> {
  return profiles.filter((entry) => entry.id !== profileId);
}
