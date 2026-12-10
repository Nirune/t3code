import type { ProviderInstanceId, ServerProviderSubProvider } from "@t3tools/contracts";
import { groupModelsBySubProvider } from "@t3tools/client-runtime/providerSubProviders";

import type { ModelOption, ProviderGroup } from "../../lib/modelOptions";
import type { ModelProfile } from "../../persistence/mobile-preferences";
import { PROFILES_TAB, profileMatchesQuery, resolveProfileModel } from "./thread-settings-profiles";
import {
  modelMatchesCatalogQuery,
  providerSectionIsCollapsed,
} from "./thread-settings-sheet-state";

export { PROFILES_TAB };

/** Smaller providers stay flat even when their models name a router. */
const GROUP_BY_ROUTER_MIN_MODELS = 20;

type CardEdges = { readonly isFirst: boolean; readonly isLast: boolean };

export type CatalogProfileItem = CardEdges & {
  readonly kind: "profile";
  readonly key: string;
  readonly profile: ModelProfile;
  readonly option: ModelOption | null;
  readonly disabledReason: "locked" | "unavailable" | null;
};

export type CatalogModelItem = CardEdges & {
  readonly kind: "model";
  readonly key: string;
  readonly option: ModelOption;
  readonly subtitle: string;
  readonly showFavoriteMark: boolean;
  readonly nested: boolean;
};

export type CatalogGroupItem = CardEdges & {
  readonly kind: "group";
  readonly key: string;
  readonly expansionKey: string;
  readonly label: string;
  readonly detail: string | undefined;
  readonly count: number;
  readonly collapsed: boolean;
};

export type ThreadSettingsCatalogItem =
  | { readonly kind: "tabs"; readonly key: "tabs" }
  | {
      readonly kind: "section";
      readonly key: string;
      /** Null for a tab-level heading ("Profiles" or "Models"). */
      readonly provider: ProviderGroup | null;
      readonly sectionKind: "profiles" | "models";
      readonly count: number;
    }
  | CatalogProfileItem
  | { readonly kind: "save-profile"; readonly key: "save-profile" }
  | CatalogGroupItem
  | CatalogModelItem
  | { readonly kind: "notice"; readonly key: string; readonly text: string }
  | {
      readonly kind: "empty";
      readonly key: "empty";
      readonly reason: "profiles" | "search" | "models";
    };

export type ThreadSettingsCatalogInput = {
  readonly providerGroups: ReadonlyArray<ProviderGroup>;
  readonly profiles: ReadonlyArray<ModelProfile>;
  readonly lockedProviderInstanceId?: ProviderInstanceId;
  readonly canSaveCurrentProfile: boolean;
  readonly tab: string;
  readonly query: string;
  /** Model keys saved in at least one profile; held still while editing. */
  readonly favoriteKeys: ReadonlySet<string>;
  readonly editing: boolean;
  readonly showLegacy: boolean;
  readonly expansionOverrides: ReadonlySet<string>;
  readonly isDisplayed: (option: ModelOption) => boolean;
  readonly updateRequiredNotice: (group: ProviderGroup) => string | null;
};

/** No tab picked yet opens Profiles, or the provider of the thread's model when there are none. */
export function resolveCatalogTab(input: {
  readonly providerGroups: ReadonlyArray<ProviderGroup>;
  readonly profilesOnly: boolean;
  readonly providerFilter: string | null;
  readonly hasProfiles: boolean;
  readonly selectedProviderKey: string | null;
}): string {
  if (input.profilesOnly) return PROFILES_TAB;
  const keys = input.providerGroups.map((group) => group.providerKey);
  if (input.providerFilter !== null && keys.includes(input.providerFilter)) {
    return input.providerFilter;
  }
  if (input.hasProfiles) return PROFILES_TAB;
  if (input.selectedProviderKey !== null && keys.includes(input.selectedProviderKey)) {
    return input.selectedProviderKey;
  }
  return keys[0] ?? PROFILES_TAB;
}

export function buildThreadSettingsCatalogItems(
  input: ThreadSettingsCatalogInput,
): ReadonlyArray<ThreadSettingsCatalogItem> {
  const tabs = { kind: "tabs", key: "tabs" } as const;
  if (input.query.trim().length > 0) return [tabs, ...searchItems(input)];
  if (input.tab === PROFILES_TAB) return [tabs, ...profileTabItems(input)];
  const group = input.providerGroups.find((entry) => entry.providerKey === input.tab);
  return [tabs, ...(group ? providerItems(input, group) : [emptyItem("models")])];
}

function emptyItem(reason: "profiles" | "search" | "models"): ThreadSettingsCatalogItem {
  return { kind: "empty", key: "empty", reason };
}

/** A router named in the model's own label would read twice. */
function visibleSubtitle(option: ModelOption): string {
  const subtitle = option.subtitle.trim();
  return subtitle.length > 0 &&
    !option.label.toLocaleLowerCase().includes(subtitle.toLocaleLowerCase())
    ? subtitle
    : "";
}

function profileItem(
  profile: ModelProfile,
  input: {
    readonly keyPrefix: string;
    readonly providerGroups: ReadonlyArray<ProviderGroup>;
    readonly lockedProviderInstanceId?: ProviderInstanceId;
  },
): CatalogProfileItem {
  const option = resolveProfileModel(profile, input.providerGroups);
  const disabledReason =
    input.lockedProviderInstanceId !== undefined &&
    profile.provider !== input.lockedProviderInstanceId
      ? "locked"
      : option === null || option.isUnavailable || option.isHidden
        ? "unavailable"
        : null;
  return {
    kind: "profile",
    key: `${input.keyPrefix}:${profile.id}`,
    profile,
    option,
    disabledReason,
    isFirst: false,
    isLast: false,
  };
}

function modelItem(
  option: ModelOption,
  input: {
    readonly keyPrefix: string;
    readonly subtitle: string;
    readonly showFavoriteMark: boolean;
    readonly nested?: boolean;
  },
): CatalogModelItem {
  return {
    kind: "model",
    key: `${input.keyPrefix}:${option.key}`,
    option,
    subtitle: input.subtitle,
    showFavoriteMark: input.showFavoriteMark,
    nested: input.nested === true,
    isFirst: false,
    isLast: false,
  };
}

function withCardEdges<Row extends CardEdges>(rows: ReadonlyArray<Row>): ReadonlyArray<Row> {
  return rows.map((row, index) => ({
    ...row,
    isFirst: index === 0,
    isLast: index === rows.length - 1,
  }));
}

function profileTabItems(
  input: ThreadSettingsCatalogInput,
): ReadonlyArray<ThreadSettingsCatalogItem> {
  if (input.profiles.length === 0) {
    return [emptyItem("profiles")];
  }
  const rows = withCardEdges(
    input.profiles.map((profile) =>
      profileItem(profile, {
        keyPrefix: "profile",
        providerGroups: input.providerGroups,
        lockedProviderInstanceId: input.lockedProviderInstanceId,
      }),
    ),
  );
  return [
    {
      kind: "section",
      key: "section:profiles",
      provider: null,
      sectionKind: "profiles",
      count: rows.length,
    },
    ...rows,
    ...(input.canSaveCurrentProfile
      ? [{ kind: "save-profile" as const, key: "save-profile" as const }]
      : []),
  ];
}

function searchItems(input: ThreadSettingsCatalogInput): ReadonlyArray<ThreadSettingsCatalogItem> {
  const matchingProfiles = input.profiles
    .map((profile) =>
      profileItem(profile, {
        keyPrefix: "search-profile",
        providerGroups: input.providerGroups,
        lockedProviderInstanceId: input.lockedProviderInstanceId,
      }),
    )
    .filter((item) =>
      profileMatchesQuery({
        profile: item.profile,
        option: item.option,
        query: input.query,
      }),
    );

  const profileSection: ReadonlyArray<ThreadSettingsCatalogItem> =
    matchingProfiles.length > 0
      ? [
          {
            kind: "section",
            key: "section:search:profiles",
            provider: null,
            sectionKind: "profiles",
            count: matchingProfiles.length,
          },
          ...withCardEdges(matchingProfiles),
        ]
      : [];

  const modelSections = input.providerGroups.flatMap(
    (group): ReadonlyArray<ThreadSettingsCatalogItem> => {
      const models = group.models.filter((model) =>
        modelMatchesCatalogQuery({ model, providerLabel: group.providerLabel, query: input.query }),
      );
      const notice = input.updateRequiredNotice(group);
      if (models.length === 0 && !notice) return [];
      return [
        {
          kind: "section",
          key: `section:search:${group.providerKey}`,
          provider: group,
          sectionKind: "models",
          count: models.length,
        },
        ...withCardEdges(
          models.map((option) =>
            modelItem(option, {
              keyPrefix: "search",
              subtitle: visibleSubtitle(option),
              showFavoriteMark: true,
            }),
          ),
        ),
        ...(notice
          ? [{ kind: "notice" as const, key: `notice:${group.providerKey}`, text: notice }]
          : []),
      ];
    },
  );

  const items = [...profileSection, ...modelSections];
  return items.length > 0 ? items : [emptyItem("search")];
}

type RouterGroup = {
  readonly subProvider: ServerProviderSubProvider;
  readonly models: ReadonlyArray<ModelOption>;
};

/**
 * fx declares its backends; OpenCode only names a router on each model, so a large catalog
 * folds by that name, and models without one fold under the provider's own name.
 */
function routerGroups(
  group: ProviderGroup,
  models: ReadonlyArray<ModelOption>,
): {
  readonly ungrouped: ReadonlyArray<ModelOption>;
  readonly groups: ReadonlyArray<RouterGroup>;
} | null {
  if (group.subProviders?.length) {
    return groupModelsBySubProvider(models, group.subProviders, (model) => model.subtitle);
  }
  const routerOf = (model: ModelOption) => model.subtitle || group.providerLabel;
  const names = [...new Set(models.map(routerOf))].sort((a, b) => a.localeCompare(b));
  if (models.length < GROUP_BY_ROUTER_MIN_MODELS || names.length < 2) return null;
  return groupModelsBySubProvider(
    models,
    names.map((name) => ({ name })),
    routerOf,
  );
}

function providerItems(
  input: ThreadSettingsCatalogInput,
  group: ProviderGroup,
): ReadonlyArray<ThreadSettingsCatalogItem> {
  const models = group.models.filter(
    (model) =>
      !model.isLegacy ||
      input.showLegacy ||
      input.editing ||
      input.isDisplayed(model) ||
      input.favoriteKeys.has(model.key),
  );
  const split = routerGroups(group, models);
  const rows: Array<CatalogModelItem | CatalogGroupItem> = [];
  const flat = split ? split.ungrouped : models;
  rows.push(
    ...flat.map((option) =>
      modelItem(option, {
        keyPrefix: "model",
        subtitle: visibleSubtitle(option),
        showFavoriteMark: true,
      }),
    ),
  );
  for (const { subProvider, models: routed } of split?.groups ?? []) {
    const expansionKey = `${group.providerKey}:sub-provider:${subProvider.name}`;
    const collapsed =
      subProvider.unavailableReason !== undefined ||
      providerSectionIsCollapsed({
        defaultExpanded: routed.some(input.isDisplayed),
        hasExpansionOverride: input.expansionOverrides.has(expansionKey),
        isNarrowed: false,
      });
    rows.push({
      kind: "group",
      key: `group:${expansionKey}`,
      expansionKey,
      label: subProvider.name,
      detail: subProvider.unavailableReason,
      count: routed.length,
      collapsed,
      isFirst: false,
      isLast: false,
    });
    if (!collapsed) {
      rows.push(
        ...routed.map((option) =>
          modelItem(option, {
            keyPrefix: "model",
            subtitle: "",
            showFavoriteMark: true,
            nested: true,
          }),
        ),
      );
    }
  }
  const notice = input.updateRequiredNotice(group);
  if (rows.length === 0 && !notice) return [emptyItem("models")];
  return [
    {
      kind: "section",
      key: `section:${group.providerKey}`,
      provider: null,
      sectionKind: "models",
      count: models.length,
    },
    ...withCardEdges(rows),
    ...(notice
      ? [{ kind: "notice" as const, key: `notice:${group.providerKey}`, text: notice }]
      : []),
  ];
}
