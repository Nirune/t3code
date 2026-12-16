import { rankModelPickerSearch } from "@t3tools/client-runtime/model-search";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { resolveThreadActivityTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import type { ModelOption, ProviderGroup } from "../../lib/modelOptions";
import type { EnvironmentId, ModelSelection, ProviderInstanceId } from "@t3tools/contracts";

export function modelFavoriteKey(provider: ProviderInstanceId, model: string): string {
  return `${provider}:${model}`;
}

export function isCatalogModelVisible(model: ModelOption): boolean {
  return !model.isRetired || model.isUnavailable === true;
}

export function searchCatalogModels(
  groups: ReadonlyArray<ProviderGroup>,
  query: string,
  favoriteKeys: ReadonlySet<string>,
) {
  return rankModelPickerSearch(
    groups.flatMap((group) => group.models),
    query,
    (option) => ({
      driverKind: option.providerDriver,
      providerDisplayName: option.providerLabel,
      name: option.label,
      slug: option.selection.model,
      shortName: option.shortName ?? "",
      subProvider: option.subtitle,
      isFavorite: favoriteKeys.has(option.key),
    }),
  ).filter(isCatalogModelVisible);
}

export function favoriteCatalogModels(
  providerGroups: ReadonlyArray<ProviderGroup>,
  favoriteKeys: ReadonlySet<string>,
): ReadonlyArray<ModelOption> {
  if (favoriteKeys.size === 0) {
    return [];
  }
  return providerGroups.flatMap((group) =>
    group.models.filter(
      (model) =>
        favoriteKeys.has(model.key) &&
        isCatalogModelVisible(model) &&
        !group.subProviders?.some(
          (subProvider) =>
            subProvider.name === model.subtitle && subProvider.unavailableReason !== undefined,
        ),
    ),
  );
}

/** Keys of the models this environment's most recently active threads use, newest first. */
export function recentModelKeys(
  threads: ReadonlyArray<
    Pick<
      EnvironmentThreadShell,
      "environmentId" | "modelSelection" | "latestUserMessageAt" | "latestRun" | "updatedAt"
    >
  >,
  environmentId: EnvironmentId,
  keyOf: (selection: ModelSelection) => string,
  limit = 8,
): ReadonlyArray<string> {
  const recent = threads
    .filter((thread) => thread.environmentId === environmentId)
    .map((thread) => ({
      thread,
      at: Date.parse(resolveThreadActivityTimestamp(thread) ?? thread.updatedAt),
    }))
    .sort((left, right) => right.at - left.at);
  const keys: string[] = [];
  for (const { thread } of recent) {
    const key = keyOf(thread.modelSelection);
    if (!keys.includes(key)) keys.push(key);
    if (keys.length === limit) break;
  }
  return keys;
}

/** The catalog rows behind recent keys, in recency order; models no longer listed drop out. */
export function recentCatalogModels(
  providerGroups: ReadonlyArray<ProviderGroup>,
  keys: ReadonlyArray<string>,
): ReadonlyArray<ModelOption> {
  const byKey = new Map(
    providerGroups.flatMap((group) =>
      group.models.filter(isCatalogModelVisible).map((model) => [model.key, model] as const),
    ),
  );
  return keys.flatMap((key) => byKey.get(key) ?? []);
}

export function pendingModelAfterPress(input: {
  readonly current?: ModelOption | null;
  readonly pressed: ModelOption;
  readonly pressedIsApplied: boolean;
  readonly restoreSelection?: (selection: ModelSelection) => ModelSelection;
}): ModelOption | null {
  if (input.pressedIsApplied) {
    return null;
  }
  if (input.current?.key === input.pressed.key) {
    return input.current;
  }
  return input.restoreSelection
    ? { ...input.pressed, selection: input.restoreSelection(input.pressed.selection) }
    : input.pressed;
}

export function canCommitPendingModel(
  pending: ModelOption,
  groups: ReadonlyArray<ProviderGroup>,
): boolean {
  return groups.some((group) =>
    group.models.some(
      (model) => model.key === pending.key && !model.isUnavailable && !model.isHidden,
    ),
  );
}

export function providerSectionIsCollapsed(input: {
  readonly defaultExpanded: boolean;
  readonly hasExpansionOverride: boolean;
}): boolean {
  return input.defaultExpanded ? input.hasExpansionOverride : !input.hasExpansionOverride;
}
