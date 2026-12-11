import {
  getPromptControlledTraits,
  getTraitSelectChange,
  isReasoningSelect,
} from "@t3tools/client-runtime/model-traits";
import { T, useGT, useLocale, useMessages } from "gt-react-native";
import * as Dialog from "../../components/ui/Dialog";
import { createV5StackNavigator as createNativeStackNavigator } from "../../native/createV5StackNavigator";
import { useSheetStackOptions } from "../layout/nested-stacks";
import { DEFAULT_SERVER_SETTINGS, ProviderInstanceId } from "@t3tools/contracts";
import { resolveModelFavoriteSlug, resolveModelPreferences } from "@t3tools/shared/serverSettings";
import type {
  EnvironmentId,
  ModelSelection,
  ProjectId,
  ProviderOptionDescriptor,
  ProviderOptionSelection,
  RuntimeMode,
  ThreadId,
} from "@t3tools/contracts";
import type { LegendListRenderItemProps } from "@legendapp/list/react-native";
import { RegistryContext, useAtomMount, useAtomValue } from "@effect/atom-react";
import { AnimatedLegendList } from "@legendapp/list/reanimated";
import {
  getProviderOptionCurrentLabel,
  getProviderOptionCurrentValue,
} from "@t3tools/shared/model";
import {
  useNavigation,
  useRoute,
  type RouteProp,
  type StaticScreenProps,
} from "@react-navigation/native";
import { type NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as Haptics from "expo-haptics";
import { AsyncResult } from "effect/reactivity";
import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Pressable, ScrollView, View } from "react-native";
import { READABLE_WIDTH_STYLE, ROW_MIN_HEIGHT } from "../../components/ui/listMetrics";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useReducedMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { AppBar } from "../../components/ui/AppBar";
import { ThemedSwitch } from "../../components/ui/ThemedSwitch";
import { cn } from "../../lib/cn";
import { useReduceMotionEnabled } from "../../lib/appState";
import {
  buildModelOptions,
  groupByProvider,
  serverConfigForCwd,
  type ModelOption,
  type ProviderGroup,
  withStoredThreadModelOptions,
} from "../../lib/modelOptions";
import { applyProviderOptionSelection } from "../../lib/providerOptions";
import { resolveProviderOptionDescriptors } from "../../lib/providerOptions";
import {
  rememberModelOptions,
  withRememberedModelOptions,
} from "../../state/use-model-option-memory";
import { ChatGptSharingStatus } from "./ChatGptSharingStatus";
import { useEnvironmentQuery } from "../../state/query";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { useThreadReportedModelSelection } from "../../state/entities";
import {
  setComposerDraftText,
  updateComposerDraftSettings,
  useComposerDraft,
  useComposerDraftSettings,
} from "../../state/use-composer-drafts";
import { useQuietThreadStructure } from "../../state/use-thread-detail";
import { activeComposerDraftKey, useQueuedRunEdit } from "../../state/queued-run-edit";
import { selectThreadModel } from "../../state/thread-model-selection";
import { useThreadSelection } from "../../state/use-thread-selection";
import { useSelectedThreadWorktree } from "../../state/use-selected-thread-worktree";
import { providerWorkspaceSnapshotRefresh } from "../../state/provider-workspace-snapshot-refresh";
import { threadAllowsProviderSwitch } from "../../state/thread-provider-switching";
import { environmentServerConfigsAtom, serverEnvironment } from "../../state/server";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import type { ModelProfile } from "../../persistence/mobile-preferences";
import { useAtomCommand } from "../../state/use-atom-command";
import { useNewTaskFlow } from "./new-task-flow-provider";
import { ScreenContent } from "../../components/ui/ScreenContent";
import {
  createProviderCatalogRefreshRunner,
  providerCatalogRefreshError,
} from "./provider-catalog-refresh";
import { useSearchToolbarInset } from "../../components/ui/useBarInset";
import type { AppBarSearch } from "../../components/ui/AppBar";
import { ModelRow, ChoiceRow } from "./ThreadSettingsRows";
import {
  compatibleRuntimeModeForChoices,
  runtimeModeChoicesForBoth,
  runtimeModeChoicesForSupportedModes,
  withManagedRuntimeModeLimits,
  withProviderRuntimeModeLimits,
  type RuntimeModeChoice,
  selectableChoices,
} from "./thread-settings-options";
import { canCommitPendingModel, pendingModelAfterPress } from "./thread-settings-sheet-state";
import {
  buildThreadSettingsCatalogItems,
  PROFILES_TAB,
  resolveCatalogTab,
  type CatalogModelItem,
  type ThreadSettingsCatalogItem,
} from "./thread-settings-catalog";
import {
  importFavoritesAsProfiles,
  isCustomizedProfile,
  profileMatchesDisplayedState,
  profileModelKeys,
  profileSubtitleParts,
  quickProfileForModel,
  removeProfile,
  resolveProfileModel,
  resolveProfileSelection,
  upsertProfile,
} from "./thread-settings-profiles";
import {
  ThreadSettingsCatalogGroupRow,
  ThreadSettingsCatalogRefreshButton,
  ThreadSettingsCatalogSection,
  ThreadSettingsCatalogTabs,
  ThreadSettingsProfileRow,
  ThreadSettingsSaveProfileRow,
} from "./ThreadSettingsCatalog";
import { ThreadSettingsProfileEditor } from "./ThreadSettingsProfileEditor";
import { ThreadSettingsReasoningSliderRow } from "./ThreadSettingsReasoningSlider";
import { formatProviderUpdateRequiredNotice } from "@t3tools/client-runtime/providerUpdateRequiredModels";

/** Keep measured size changes stable; let catalog mutations return underflowing filtered lists to the top. */
const THREAD_SETTINGS_MAINTAIN_VISIBLE_CONTENT_POSITION = {
  data: false,
  size: true,
} as const;
const THREAD_SETTINGS_CATALOG_LAYOUT_TRANSITION = LinearTransition.duration(180);
const THREAD_SETTINGS_OPTIONS_LAYOUT_TRANSITION = LinearTransition.duration(180);
const THREAD_SETTINGS_OPTION_ENTER_TRANSITION = FadeIn.duration(140);
const THREAD_SETTINGS_OPTION_EXIT_TRANSITION = FadeOut.duration(100);
const EMPTY_MODEL_FAVORITES: ReadonlyArray<{
  readonly provider: ProviderInstanceId;
  readonly model: string;
}> = [];
const EMPTY_MODEL_PROFILES: ReadonlyArray<ModelProfile> = [];
function DisclosureRow(props: {
  readonly label: string;
  readonly value: string | undefined;
  readonly onPress: () => void;
  readonly isLast?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      className={cn(
        "flex-row items-center gap-2 bg-grouped-card px-4 py-2 active:bg-subtle",
        !props.isLast && "border-b border-border-subtle",
      )}
      style={{ minHeight: ROW_MIN_HEIGHT.item }}
    >
      <Text className="text-sm font-t3-medium text-foreground">{props.label}</Text>
      <View className="flex-1" />
      {props.value ? (
        <Text className="text-sm text-foreground-muted" numberOfLines={1}>
          {props.value}
        </Text>
      ) : null}
      <SymbolView
        name="chevron.right"
        size={12}
        tintColorClassName="accent-icon-subtle"
        type="monochrome"
      />
    </Pressable>
  );
}

function SwitchRow(props: {
  readonly label: string;
  readonly value: boolean;
  readonly onValueChange: (value: boolean) => void;
  readonly isLast?: boolean;
}) {
  return (
    <View
      className={cn(
        "min-h-11 flex-row items-center justify-between bg-grouped-card px-4 py-1",
        !props.isLast && "border-b border-border-subtle",
      )}
    >
      <Text className="text-sm font-t3-medium text-foreground">{props.label}</Text>
      <ThemedSwitch
        accessibilityLabel={props.label}
        onValueChange={props.onValueChange}
        value={props.value}
      />
    </View>
  );
}

type ThreadSettingsSubmenuPage =
  | { readonly kind: "descriptor"; readonly id: string }
  | { readonly kind: "runtime" };

type ThreadSettingsSessionProps = {
  readonly environmentId: EnvironmentId | null;
  readonly projectId: ProjectId | null;
  readonly cwd: string | null;
  readonly providerInstanceId?: ProviderInstanceId;
  readonly lockedProviderInstanceId?: ProviderInstanceId;
  readonly providerGroups: ReadonlyArray<ProviderGroup>;
  readonly selectedModel: ModelSelection | null;
  readonly prompt: string;
  readonly onPromptChange: (prompt: string) => void;
  readonly reportedModelSelection?: ModelSelection | null;
  readonly onSelectModel: (option: ModelOption) => void;
  readonly restoreSelection?: (selection: ModelSelection) => ModelSelection;
  readonly optionDescriptors: ReadonlyArray<ProviderOptionDescriptor>;
  readonly onUpdateOptionSelections: (selections: ReadonlyArray<ProviderOptionSelection>) => void;
  readonly runtimeMode: RuntimeMode;
  readonly onUpdateRuntimeMode: (mode: RuntimeMode) => void;
};

/** The composer draft the sheet edits: the thread's own, or a queued message being edited. */
export type ExistingThreadSettingsRouteParams = {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly draftKey: string;
};

type ThreadSettingsSessionValue = {
  readonly environmentId: EnvironmentId | null;
  readonly providerInstanceId?: ProviderInstanceId;
  readonly lockedProviderInstanceId?: ProviderInstanceId;
  readonly providerGroups: ReadonlyArray<ProviderGroup>;
  readonly profiles: ReadonlyArray<ModelProfile>;
  readonly activeProfileId: string | null;
  readonly favoriteKeys: ReadonlySet<string>;
  readonly favoritesLoaded: boolean;
  readonly toggleFavorite: (option: ModelOption) => void;
  readonly pressProfile: (profile: ModelProfile) => void;
  readonly saveProfile: (profile: ModelProfile) => void;
  readonly deleteProfile: (profileId: string) => void;
  readonly isProfileSelected: (profile: ModelProfile) => boolean;
  readonly toggleHidden: (option: ModelOption) => void;
  readonly pendingHiddenKeys: ReadonlySet<string>;
  readonly manageHidden: boolean;
  readonly setManageHidden: (value: boolean) => void;
  readonly runtimeMode: RuntimeMode;
  readonly runtimeModeChoices: ReadonlyArray<RuntimeModeChoice>;
  readonly runtimeModeChoicesForModel: (
    model: ModelOption | null,
  ) => ReadonlyArray<RuntimeModeChoice>;
  readonly onUpdateRuntimeMode: (mode: RuntimeMode) => void;
  readonly displayedDescriptors: ReadonlyArray<ProviderOptionDescriptor>;
  readonly promptTraits: ReturnType<typeof getPromptControlledTraits>;
  readonly displayedModelOption: ModelOption | null;
  readonly displayedModelSelection: ModelSelection | null;
  readonly reportedModelSelection: ModelSelection | null;
  readonly providerExpansionOverrides: ReadonlySet<string>;
  readonly hasLegacyModels: boolean;
  readonly pendingModel: ModelOption | null;
  readonly hasPendingChanges: boolean;
  readonly profilesOnly: boolean;
  readonly providerFilter: string | null;
  readonly searchQuery: string;
  readonly showLegacy: boolean;
  readonly applyOptionChange: (id: string, value: string | boolean) => void;
  readonly commitPendingModel: () => boolean;
  readonly isApplied: (option: ModelOption) => boolean;
  readonly isDisplayed: (option: ModelOption) => boolean;
  readonly pressModel: (option: ModelOption) => void;
  readonly setProfilesOnly: (profilesOnly: boolean) => void;
  readonly setProviderFilter: (providerKey: string | null) => void;
  readonly setSearchQuery: (query: string) => void;
  readonly setShowLegacy: (showLegacy: boolean) => void;
  readonly toggleProvider: (providerKey: string) => void;
  /** The provider whose catalog for this folder the picker keeps fresh. */
  readonly workspaceScan: { readonly instanceId: ProviderInstanceId; readonly cwd: string } | null;
};

const ThreadSettingsSessionContext = createContext<ThreadSettingsSessionValue | null>(null);

function ThreadSettingsSessionProvider(
  props: ThreadSettingsSessionProps & { readonly children: ReactNode },
) {
  const gt = useGT();
  const messages = useMessages();
  const preferences = useAtomValue(mobilePreferencesAtom);
  const configs = useAtomValue(environmentServerConfigsAtom);
  const config = props.environmentId ? configs.get(props.environmentId) : undefined;
  const settings = config?.settings;
  const [manageHidden, setManageHidden] = useState(false);
  const pendingHidden = useRef(new Set<string>());
  const attemptedProfileImport = useRef(false);
  const [pendingHiddenKeys, setPendingHiddenKeys] = useState<ReadonlySet<string>>(() => new Set());
  const providerGroups =
    manageHidden && config
      ? groupByProvider(
          buildModelOptions(
            serverConfigForCwd(config, props.cwd),
            props.selectedModel,
            props.lockedProviderInstanceId,
            props.projectId,
            true,
          ),
        )
      : props.providerGroups;
  const preferencesLoaded = AsyncResult.isSuccess(preferences);
  const legacyFavorites = preferencesLoaded
    ? (preferences.value.modelFavorites ?? EMPTY_MODEL_FAVORITES)
    : EMPTY_MODEL_FAVORITES;
  const serverFavoritesLoaded =
    settings !== undefined && (settings.favorites !== null || preferencesLoaded);
  const modelFavorites = resolveModelPreferences(settings ?? DEFAULT_SERVER_SETTINGS, {
    favorites: legacyFavorites,
  }).favorites;
  const saveSettings = useAtomCommand(serverEnvironment.updateSettings, "model hidden update");
  const savePreferences = useAtomCommand(saveMobilePreferences, "model profiles update");
  const catalogProviders = serverConfigForCwd(config, props.cwd)?.providers ?? [];
  const storedProfiles = preferencesLoaded ? preferences.value.modelProfiles : undefined;
  const profilesImported = preferencesLoaded && preferences.value.modelProfilesImported === true;
  const importedFromServer =
    storedProfiles === undefined && !profilesImported && serverFavoritesLoaded
      ? importFavoritesAsProfiles({
          favorites: modelFavorites.map((favorite) => ({
            provider: favorite.provider,
            model: resolveModelFavoriteSlug(catalogProviders, favorite),
          })),
          providerGroups: props.providerGroups,
        })
      : null;
  const profiles = storedProfiles ?? importedFromServer ?? EMPTY_MODEL_PROFILES;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- imports server favorites into phone-local profiles once on first open
  useEffect(() => {
    if (
      attemptedProfileImport.current ||
      !preferencesLoaded ||
      profilesImported ||
      storedProfiles !== undefined ||
      importedFromServer === null
    ) {
      return;
    }
    attemptedProfileImport.current = true;
    void savePreferences({
      modelProfiles: importedFromServer,
      modelProfilesImported: true,
    });
  }, [importedFromServer, preferencesLoaded, profilesImported, savePreferences, storedProfiles]);
  const favoritesLoaded = preferencesLoaded;
  const favoriteKeys = profileModelKeys(profiles);

  const saveProfile = (profile: ModelProfile) => {
    void savePreferences({
      transform: (current) => ({
        modelProfiles: upsertProfile(current.modelProfiles ?? profiles, profile),
        modelProfilesImported: true,
      }),
    });
  };
  const deleteProfile = (profileId: string) => {
    void Haptics.selectionAsync();
    if (activeProfileId === profileId) {
      setActiveProfileId(null);
    }
    void savePreferences({
      transform: (current) => ({
        modelProfiles: removeProfile(current.modelProfiles ?? profiles, profileId),
        modelProfilesImported: true,
      }),
    });
  };
  const toggleFavorite = (option: ModelOption) => {
    if (!preferencesLoaded) return;
    const matching = profiles.filter(
      (profile) =>
        profile.provider === option.selection.instanceId && profile.model === option.slug,
    );
    if (matching.length === 0) {
      void Haptics.selectionAsync();
      saveProfile(quickProfileForModel(option));
      return;
    }
    const removeAll = () => {
      void Haptics.selectionAsync();
      const ids = new Set(matching.map((entry) => entry.id));
      if (activeProfileId !== null && ids.has(activeProfileId)) {
        setActiveProfileId(null);
      }
      void savePreferences({
        transform: (current) => ({
          modelProfiles: (current.modelProfiles ?? profiles).filter((entry) => !ids.has(entry.id)),
          modelProfilesImported: true,
        }),
      });
    };
    if (matching.some((entry) => isCustomizedProfile(entry, option))) {
      Dialog.confirm({
        title: gt`Remove saved profiles?`,
        message: gt`This removes the custom profile settings saved for ${{ model: option.label }}.`,
        confirmText: gt`Remove`,
        destructive: true,
        onConfirm: removeAll,
      });
      return;
    }
    removeAll();
  };
  const toggleHidden = (option: ModelOption) => {
    if (
      !settings ||
      !props.environmentId ||
      !option.canHide ||
      pendingHidden.current.has(option.key)
    )
      return;
    pendingHidden.current.add(option.key);
    setPendingHiddenKeys(new Set(pendingHidden.current));
    void Haptics.selectionAsync();
    void saveSettings({
      environmentId: props.environmentId,
      input: {
        patch: {
          setModelsHidden: [
            {
              provider: option.selection.instanceId,
              model: option.slug,
              hidden: !option.isHidden,
            },
          ],
        },
      },
    }).then(() => {
      pendingHidden.current.delete(option.key);
      setPendingHiddenKeys(new Set(pendingHidden.current));
    });
  };
  const [showLegacyToggle, setShowLegacyToggle] = useState(false);
  const [profilesOnly, setProfilesOnly] = useState(false);
  const [providerFilter, setProviderFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [providerExpansionOverrides, setProviderExpansionOverrides] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [pendingModel, setPendingModel] = useState<ModelOption | null>(null);
  const [pendingRuntimeMode, setPendingRuntimeMode] = useState<RuntimeMode | null>(null);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  // A staged prompt rewrites the draft text it was made from; if that text changes while the
  // sheet is open (outbox recovery appends a message), the rewrite is dropped, not saved over it.
  const [stagedPrompt, setStagedPrompt] = useState<{
    readonly source: string;
    readonly prompt: string;
  } | null>(null);
  const pendingPrompt =
    stagedPrompt !== null && stagedPrompt.source === props.prompt ? stagedPrompt.prompt : null;
  const displayedPrompt = pendingModel ? (pendingPrompt ?? props.prompt) : props.prompt;

  const isApplied = (option: ModelOption) =>
    option.selection.instanceId === props.selectedModel?.instanceId &&
    option.selection.model === props.selectedModel.model;
  const isDisplayed = (option: ModelOption) =>
    pendingModel ? option.key === pendingModel.key : isApplied(option);

  const displayedDescriptors = pendingModel
    ? resolveProviderOptionDescriptors({
        capabilities: pendingModel.capabilities,
        selections: pendingModel.selection.options,
      })
    : props.optionDescriptors;
  const promptTraits = getPromptControlledTraits(displayedDescriptors, displayedPrompt);
  const appliedModel =
    props.providerGroups.flatMap((group) => group.models).find((option) => isApplied(option)) ??
    null;
  // The sheet mounts when it opens, which asks again once the last answer is a few seconds old.
  const runtimeModeLimitsFor = (model: ModelOption | null) =>
    props.environmentId && props.cwd && model
      ? serverEnvironment.providerRuntimeModeLimits({
          environmentId: props.environmentId,
          input: { instanceId: model.selection.instanceId, cwd: props.cwd },
        })
      : null;
  const appliedRuntimeModeLimits = useEnvironmentQuery(runtimeModeLimitsFor(appliedModel)).data
    ?.limits;
  const pendingRuntimeModeLimits = useEnvironmentQuery(runtimeModeLimitsFor(pendingModel)).data
    ?.limits;
  const runtimeModeChoicesFor = (
    model: ModelOption | null,
    limits: typeof appliedRuntimeModeLimits,
  ) =>
    withProviderRuntimeModeLimits(
      withManagedRuntimeModeLimits(
        runtimeModeChoicesForSupportedModes(model?.supportedRuntimeModes),
        [config?.managedPolicy],
        messages,
      ),
      limits,
      messages,
    );
  const appliedRuntimeModeChoices = runtimeModeChoicesFor(appliedModel, appliedRuntimeModeLimits);
  const runtimeModeChoices = pendingModel
    ? runtimeModeChoicesForBoth(
        runtimeModeChoicesFor(pendingModel, pendingRuntimeModeLimits),
        appliedRuntimeModeChoices,
      )
    : appliedRuntimeModeChoices;
  const compatibleRuntimeMode = compatibleRuntimeModeForChoices(
    pendingRuntimeMode ?? props.runtimeMode,
    runtimeModeChoices,
  );
  const runtimeModeChoicesForModel = (model: ModelOption | null) => {
    const key = model?.key;
    if (key === pendingModel?.key) return runtimeModeChoicesFor(model, pendingRuntimeModeLimits);
    if (key === appliedModel?.key) return runtimeModeChoicesFor(model, appliedRuntimeModeLimits);
    return runtimeModeChoicesFor(model, undefined);
  };

  const hasLegacyModels = props.providerGroups.some((group) =>
    group.models.some((model) => model.isLegacy),
  );
  const hasPendingChanges = pendingModel !== null || pendingRuntimeMode !== null;
  const commitPendingModel = () => {
    if (pendingModel) {
      if (!canCommitPendingModel(pendingModel, props.providerGroups)) {
        Dialog.alert(
          gt`Model unavailable`,
          gt`Set up this provider on web or desktop, or select another model.`,
        );
        return false;
      }
      void Haptics.selectionAsync();
      if (isApplied(pendingModel)) {
        props.onUpdateOptionSelections(pendingModel.selection.options ?? []);
      } else {
        props.onSelectModel(pendingModel);
      }
      if (pendingPrompt !== null && pendingPrompt !== props.prompt) {
        props.onPromptChange(pendingPrompt);
      }
    }
    // The sheet previews the staged model or profile's runtime; Save keeps what it showed.
    if (compatibleRuntimeMode !== props.runtimeMode) {
      if (!pendingModel) {
        void Haptics.selectionAsync();
      }
      props.onUpdateRuntimeMode(compatibleRuntimeMode);
    }
    return true;
  };

  const updateRuntimeMode = (mode: RuntimeMode) => {
    setActiveProfileId(null);
    if (pendingModel || pendingRuntimeMode !== null) {
      setPendingRuntimeMode(mode);
    } else {
      props.onUpdateRuntimeMode(mode);
    }
  };

  const applyOptionChange = (id: string, value: string | boolean) => {
    setActiveProfileId(null);
    const descriptor = displayedDescriptors.find((entry) => entry.id === id);
    const change =
      descriptor?.type === "select" && typeof value === "string"
        ? getTraitSelectChange(
            { ...promptTraits, descriptors: displayedDescriptors },
            descriptor,
            displayedPrompt,
            value,
          )
        : null;
    if (descriptor?.type === "select") {
      if (!change) return;
      if (change.prompt !== displayedPrompt) {
        if (pendingModel) {
          setStagedPrompt({ source: props.prompt, prompt: change.prompt });
        } else {
          props.onPromptChange(change.prompt);
        }
      }
    }
    const next = change
      ? (change.modelOptions ?? [])
      : applyProviderOptionSelection(displayedDescriptors, { id, value });
    if (!next) {
      return;
    }
    if (pendingModel) {
      setPendingModel({
        ...pendingModel,
        selection: { ...pendingModel.selection, options: next },
      });
    } else {
      props.onUpdateOptionSelections(next);
    }
  };

  const toggleProvider = (providerKey: string) => {
    setProviderExpansionOverrides((current) => {
      const next = new Set(current);
      if (!next.delete(providerKey)) {
        next.add(providerKey);
      }
      return next;
    });
  };

  const pressModel = (option: ModelOption) => {
    void Haptics.selectionAsync();
    setActiveProfileId(null);
    setPendingRuntimeMode(null);
    if (isApplied(option) || option.key !== pendingModel?.key) {
      setStagedPrompt(null);
    }
    setPendingModel((current) =>
      pendingModelAfterPress({
        current,
        pressed: option,
        pressedIsApplied: isApplied(option),
        restoreSelection: props.restoreSelection,
      }),
    );
  };

  const pressProfile = (profile: ModelProfile) => {
    const option = resolveProfileModel(profile, providerGroups);
    if (!option || option.isUnavailable || option.isHidden) return;
    const resolved = resolveProfileSelection({
      profile,
      option,
      appliedSelection: props.selectedModel,
      restoreSelection: props.restoreSelection,
      runtimeModeChoices: runtimeModeChoicesForModel(option),
    });
    void Haptics.selectionAsync();
    setStagedPrompt(null);
    setPendingModel(resolved.stagedModel);
    setPendingRuntimeMode(resolved.pinnedRuntimeMode);
    setActiveProfileId(profile.id);
  };

  const displayedModelSelection = pendingModel?.selection ?? props.selectedModel;
  const displayedModelOption = pendingModel ?? appliedModel;
  const isProfileSelected = (profile: ModelProfile) => {
    if (activeProfileId !== null) {
      return profile.id === activeProfileId;
    }
    return profileMatchesDisplayedState({
      profile,
      displayedSelection: displayedModelSelection,
      displayedDescriptors,
      displayedRuntimeMode: compatibleRuntimeMode,
    });
  };

  const environmentId = props.environmentId;
  // Like the web picker's open tab: scanning every provider would spawn a probe per provider.
  const scannedInstanceId =
    providerFilter !== null ? ProviderInstanceId.make(providerFilter) : props.providerInstanceId;
  const workspaceScan =
    props.cwd && scannedInstanceId ? { instanceId: scannedInstanceId, cwd: props.cwd } : null;

  const value = {
    environmentId,
    providerInstanceId: props.providerInstanceId,
    lockedProviderInstanceId: props.lockedProviderInstanceId,
    providerGroups,
    profiles,
    activeProfileId,
    manageHidden,
    setManageHidden,
    toggleHidden,
    pendingHiddenKeys,
    runtimeMode: compatibleRuntimeMode,
    runtimeModeChoices,
    runtimeModeChoicesForModel,
    onUpdateRuntimeMode: updateRuntimeMode,
    displayedDescriptors,
    promptTraits,
    displayedModelOption,
    displayedModelSelection,
    reportedModelSelection: pendingModel ? null : (props.reportedModelSelection ?? null),
    favoriteKeys,
    favoritesLoaded,
    providerExpansionOverrides,
    hasLegacyModels,
    pendingModel,
    hasPendingChanges,
    profilesOnly,
    providerFilter,
    searchQuery,
    showLegacy: showLegacyToggle,
    applyOptionChange,
    commitPendingModel,
    isApplied,
    isDisplayed,
    isProfileSelected,
    pressModel,
    pressProfile,
    saveProfile,
    deleteProfile,
    setProfilesOnly,
    setProviderFilter,
    setSearchQuery,
    setShowLegacy: setShowLegacyToggle,
    toggleProvider,
    toggleFavorite,
    workspaceScan,
  } satisfies ThreadSettingsSessionValue;

  return (
    <ThreadSettingsSessionContext.Provider value={value}>
      {environmentId && workspaceScan ? (
        <ProviderWorkspaceSnapshotScan
          key={workspaceScan.instanceId}
          environmentId={environmentId}
          instanceId={workspaceScan.instanceId}
          cwd={workspaceScan.cwd}
        />
      ) : null}
      {props.children}
    </ThreadSettingsSessionContext.Provider>
  );
}

/** A project's own provider config can add models only its workspace scan lists. */
function ProviderWorkspaceSnapshotScan(props: {
  readonly environmentId: EnvironmentId;
  readonly instanceId: ProviderInstanceId;
  readonly cwd: string;
}) {
  useAtomMount(providerWorkspaceSnapshotRefresh(props));
  return null;
}

function useThreadSettingsSession() {
  const value = use(ThreadSettingsSessionContext);
  if (!value) {
    throw new Error("useThreadSettingsSession must be used inside ThreadSettingsSessionProvider.");
  }
  return value;
}

type ThreadSettingsListItem =
  | ThreadSettingsCatalogItem
  | { readonly kind: "options"; readonly key: "options" };

function ThreadSettingsModelListRow(props: { readonly item: CatalogModelItem }) {
  const session = useThreadSettingsSession();
  const { option } = props.item;

  return (
    <ModelRow
      isFirst={props.item.isFirst}
      isLast={props.item.isLast}
      nested={props.item.nested}
      subtitle={props.item.subtitle}
      showFavoriteMark={props.item.showFavoriteMark}
      editing={session.manageHidden}
      onPress={() => session.pressModel(option)}
      isFavorite={session.favoriteKeys.has(option.key)}
      favoritesLoaded={session.favoritesLoaded}
      onToggleFavorite={() => session.toggleFavorite(option)}
      onToggleHidden={
        session.manageHidden && option.canHide ? () => session.toggleHidden(option) : undefined
      }
      hiddenUpdatePending={session.pendingHiddenKeys.has(option.key)}
      option={option}
      selected={session.isDisplayed(option)}
    />
  );
}

function ThreadSettingsOptionsItem(props: {
  readonly animationsReady: boolean;
  readonly bottomInset: number;
  readonly onOpenSubmenu: (submenu: ThreadSettingsSubmenuPage) => void;
}) {
  const insets = useSafeAreaInsets();
  const gt = useGT();
  const m = useMessages();
  const session = useThreadSettingsSession();
  const configs = useAtomValue(environmentServerConfigsAtom);
  const selectedProvider = session.environmentId
    ? (configs
        .get(session.environmentId)
        ?.providers.find((provider) => provider.instanceId === session.providerInstanceId) ?? null)
    : null;

  return (
    <View style={{ paddingBottom: insets.bottom + props.bottomInset + 12 }}>
      <ChatGptSharingStatus provider={selectedProvider} />
      <Text className="px-5 pb-2 pt-2 text-sm font-t3-medium text-foreground-muted">
        <T>Options</T>
      </Text>
      <Animated.View
        className="mx-4 overflow-hidden rounded-2xl bg-grouped-card"
        layout={THREAD_SETTINGS_OPTIONS_LAYOUT_TRANSITION}
      >
        {session.displayedDescriptors.map((descriptor) => {
          if (descriptor.type === "select") {
            const isPrimary = descriptor.id === session.promptTraits.primarySelectDescriptor?.id;
            const ultrathinkActive = isPrimary && session.promptTraits.ultrathinkPromptControlled;
            const choices = selectableChoices(descriptor);
            if (isReasoningSelect(descriptor) && choices.length >= 2) {
              const currentValue = getProviderOptionCurrentValue(
                descriptor,
                session.displayedModelSelection,
                session.reportedModelSelection,
              );
              return (
                <Animated.View
                  key={descriptor.id}
                  entering={
                    props.animationsReady ? THREAD_SETTINGS_OPTION_ENTER_TRANSITION : undefined
                  }
                  exiting={
                    props.animationsReady ? THREAD_SETTINGS_OPTION_EXIT_TRANSITION : undefined
                  }
                  layout={THREAD_SETTINGS_OPTIONS_LAYOUT_TRANSITION}
                >
                  <ThreadSettingsReasoningSliderRow
                    label={descriptor.label}
                    choices={choices}
                    currentId={typeof currentValue === "string" ? currentValue : undefined}
                    valueLabelOverride={ultrathinkActive ? "Ultrathink" : undefined}
                    lockedByPrompt={isPrimary && session.promptTraits.ultrathinkInBodyText}
                    onSelect={(value) => session.applyOptionChange(descriptor.id, value)}
                  />
                </Animated.View>
              );
            }
            return (
              <Animated.View
                key={descriptor.id}
                entering={
                  props.animationsReady ? THREAD_SETTINGS_OPTION_ENTER_TRANSITION : undefined
                }
                exiting={props.animationsReady ? THREAD_SETTINGS_OPTION_EXIT_TRANSITION : undefined}
                layout={THREAD_SETTINGS_OPTIONS_LAYOUT_TRANSITION}
              >
                <DisclosureRow
                  label={descriptor.label}
                  value={
                    ultrathinkActive
                      ? "Ultrathink"
                      : getProviderOptionCurrentLabel(
                          descriptor,
                          session.displayedModelSelection,
                          session.reportedModelSelection,
                        )
                  }
                  onPress={() => props.onOpenSubmenu({ kind: "descriptor", id: descriptor.id })}
                />
              </Animated.View>
            );
          }
          return (
            <Animated.View
              key={descriptor.id}
              entering={props.animationsReady ? THREAD_SETTINGS_OPTION_ENTER_TRANSITION : undefined}
              exiting={props.animationsReady ? THREAD_SETTINGS_OPTION_EXIT_TRANSITION : undefined}
              layout={THREAD_SETTINGS_OPTIONS_LAYOUT_TRANSITION}
            >
              <SwitchRow
                label={descriptor.label}
                value={descriptor.currentValue ?? false}
                onValueChange={(value) => session.applyOptionChange(descriptor.id, value)}
              />
            </Animated.View>
          );
        })}
        <Animated.View layout={THREAD_SETTINGS_OPTIONS_LAYOUT_TRANSITION}>
          <DisclosureRow
            isLast
            label={gt({ context: "agent permission mode setting" })`Runtime`}
            value={(() => {
              const label = session.runtimeModeChoices.find(
                (choice) => choice.mode === session.runtimeMode,
              )?.label;
              return label === undefined ? undefined : m(label);
            })()}
            onPress={() => props.onOpenSubmenu({ kind: "runtime" })}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function ThreadSettingsMainContent(props: {
  readonly bottomInset: number;
  readonly onOpenSubmenu: (submenu: ThreadSettingsSubmenuPage) => void;
  readonly onOpenProfileEditor: (profileId?: string) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const locale = useLocale();
  const session = useThreadSettingsSession();
  const refreshProvidersCommand = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  const refreshProviderCatalog = createProviderCatalogRefreshRunner(refreshProvidersCommand);
  const registry = use(RegistryContext);
  const refreshModelCatalog = useEffectEvent(() => {
    const environmentId = session.environmentId;
    if (!environmentId) return;
    // An older server drops the field and probes every provider.
    const config = registry.get(environmentServerConfigsAtom).get(environmentId);
    if (config?.environment.capabilities.modelCatalogRefresh !== true) return;
    void refreshProvidersCommand({ environmentId, input: { modelCatalogOnly: true } });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- asks the server for newly released models when the model list opens
  useEffect(() => {
    refreshModelCatalog();
  }, []);
  const [isRefreshingProviders, setIsRefreshingProviders] = useState(false);
  const refreshProviders = () => {
    if (!session.environmentId || isRefreshingProviders) return;
    void Haptics.selectionAsync();
    setIsRefreshingProviders(true);
    const environmentId = session.environmentId;
    const workspaceScan = session.workspaceScan;
    void refreshProviderCatalog(environmentId)
      .then(async (result) => {
        // A project's own models are read per folder, so the machine refresh alone keeps them stale.
        // A failed folder read keeps its previous models and retries, so only the machine result alerts.
        if (result._tag === "Success" && workspaceScan) {
          await refreshProvidersCommand({
            environmentId,
            input: { ...workspaceScan, fresh: true },
          });
        }
        return result;
      })
      .then((result) => {
        setIsRefreshingProviders(false);
        const error = providerCatalogRefreshError(result);
        if (error) Dialog.alert(gt`Could not refresh models`, error);
      });
  };
  const [listLoaded, setListLoaded] = useState(false);
  // Android can drop the first frame of a reduced-motion fade, leaving rows invisible.
  const reducedMotion = useReducedMotion();
  const reduceMotionEnabled = useReduceMotionEnabled();
  const animationsReady = listLoaded && !reducedMotion && !reduceMotionEnabled;
  const displayedProviderKey =
    session.providerGroups.find((group) => group.models.some(session.isDisplayed))?.providerKey ??
    session.providerInstanceId ??
    null;
  const searching = session.searchQuery.trim().length > 0;
  const tab = resolveCatalogTab({
    providerGroups: session.providerGroups,
    profilesOnly: session.profilesOnly,
    providerFilter: session.providerFilter,
    hasProfiles: session.profiles.length > 0,
    selectedProviderKey: displayedProviderKey,
  });
  const selectTab = (next: string) => {
    session.setSearchQuery("");
    session.setProfilesOnly(next === PROFILES_TAB);
    session.setProviderFilter(next === PROFILES_TAB ? null : next);
  };
  const canSaveCurrentProfile = session.displayedModelSelection !== null;
  const listItems: ReadonlyArray<ThreadSettingsListItem> = [
    ...buildThreadSettingsCatalogItems({
      providerGroups: session.providerGroups,
      profiles: session.profiles,
      lockedProviderInstanceId: session.lockedProviderInstanceId,
      canSaveCurrentProfile,
      tab,
      query: session.searchQuery,
      favoriteKeys: session.favoriteKeys,
      editing: session.manageHidden,
      showLegacy: session.showLegacy,
      expansionOverrides: session.providerExpansionOverrides,
      isDisplayed: session.isDisplayed,
      updateRequiredNotice: (group) =>
        group.updateRequired
          ? formatProviderUpdateRequiredNotice(group.updateRequired, session.searchQuery, m, locale)
          : null,
    }),
    { kind: "options", key: "options" },
  ];
  const firstSectionKey = listItems.find((item) => item.kind === "section")?.key ?? null;
  const runtimeLabel = (mode: RuntimeMode) => {
    const match = session.runtimeModeChoices.find((choice) => choice.mode === mode);
    if (match) return m(match.label);
    const fallback = runtimeModeChoicesForSupportedModes(undefined).find(
      (choice) => choice.mode === mode,
    );
    return fallback ? m(fallback.label) : mode;
  };
  const booleanLabels = {
    on: gt({ context: "boolean option enabled" })`On`,
    off: gt({ context: "boolean option disabled" })`Off`,
  };
  // Rows recycle without an entering fade: keyed fades remounted every row scrolled into view and
  // showed it half transparent. The list's item layout animation still moves rows on filter changes.
  const renderCatalogItem = (itemProps: LegendListRenderItemProps<ThreadSettingsListItem>) => {
    const item = itemProps.item;
    if (item.kind === "tabs") {
      return (
        <ThreadSettingsCatalogTabs
          providerGroups={session.providerGroups}
          selectedTab={searching ? null : tab}
          currentProviderKey={displayedProviderKey}
          editing={session.manageHidden}
          onSelectTab={selectTab}
        />
      );
    }
    if (item.kind === "section") {
      return (
        <ThreadSettingsCatalogSection
          provider={item.provider}
          sectionKind={item.sectionKind}
          count={item.count}
          refresh={
            session.environmentId && item.key === firstSectionKey
              ? { refreshing: isRefreshingProviders, onPress: refreshProviders }
              : undefined
          }
        />
      );
    }
    if (item.kind === "profile") {
      const subtitle = profileSubtitleParts({
        profile: item.profile,
        option: item.option,
        runtimeLabel,
        booleanLabels,
      }).join(" · ");
      return (
        <ThreadSettingsProfileRow
          item={item}
          subtitle={subtitle}
          selected={session.isProfileSelected(item.profile)}
          editing={session.manageHidden}
          onPress={() => session.pressProfile(item.profile)}
          onEdit={() => props.onOpenProfileEditor(item.profile.id)}
          onDelete={() => session.deleteProfile(item.profile.id)}
        />
      );
    }
    if (item.kind === "save-profile") {
      return <ThreadSettingsSaveProfileRow onPress={() => props.onOpenProfileEditor()} />;
    }
    if (item.kind === "group") {
      return (
        <ThreadSettingsCatalogGroupRow
          item={item}
          onToggle={() => session.toggleProvider(item.expansionKey)}
        />
      );
    }
    if (item.kind === "model") {
      return <ThreadSettingsModelListRow item={item} />;
    }
    if (item.kind === "notice") {
      return <Text className="mx-8 mt-2 text-xs text-foreground-muted">{item.text}</Text>;
    }
    if (item.kind === "empty") {
      return (
        <View className="items-center gap-1 px-8 py-14">
          <Text className="text-center text-sm text-foreground-muted">
            {item.reason === "profiles"
              ? gt`No profiles yet`
              : item.reason === "search"
                ? gt`No matching models`
                : gt`No available models`}
          </Text>
          {item.reason === "profiles" ? (
            <Text className="text-center text-xs text-foreground-muted">
              {gt`Save your current setup as a profile, or choose Edit in the menu to star models.`}
            </Text>
          ) : null}
          {item.reason === "profiles" && canSaveCurrentProfile ? (
            <View className="mt-3 w-full">
              <ThreadSettingsSaveProfileRow onPress={() => props.onOpenProfileEditor()} />
            </View>
          ) : null}
          {session.environmentId ? (
            <View className="mt-3">
              <ThreadSettingsCatalogRefreshButton
                refreshing={isRefreshingProviders}
                onPress={refreshProviders}
              />
            </View>
          ) : null}
        </View>
      );
    }
    return (
      <ThreadSettingsOptionsItem
        animationsReady={animationsReady}
        bottomInset={props.bottomInset}
        onOpenSubmenu={props.onOpenSubmenu}
      />
    );
  };

  return (
    // oxlint-disable-next-line t3code/require-registered-list-scroll -- Sheet content; sheets sit outside workspace columns and keep their own header handling.
    <AnimatedLegendList
      alwaysBounceVertical
      automaticallyAdjustsScrollIndicatorInsets
      className="flex-1 bg-sheet"
      style={READABLE_WIDTH_STYLE}
      contentContainerStyle={{ paddingTop: 4 }}
      contentInsetAdjustmentBehavior="automatic"
      data={listItems}
      estimatedItemSize={ROW_MIN_HEIGHT.item}
      extraData={`${animationsReady ? 1 : 0}:${isRefreshingProviders ? 1 : 0}:${session.activeProfileId ?? ""}:${session.displayedModelSelection?.instanceId ?? ""}:${session.displayedModelSelection?.model ?? ""}:${session.runtimeMode}:${session.manageHidden ? 1 : 0}`}
      getItemType={(item) => item.kind}
      itemLayoutAnimation={THREAD_SETTINGS_CATALOG_LAYOUT_TRANSITION}
      keyExtractor={(item) => item.key}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      maintainVisibleContentPosition={THREAD_SETTINGS_MAINTAIN_VISIBLE_CONTENT_POSITION}
      recycleItems
      onLoad={() => setListLoaded(true)}
      renderItem={renderCatalogItem}
      showsVerticalScrollIndicator={false}
    />
  );
}

function ThreadSettingsChoiceContent(props: {
  readonly submenu: ThreadSettingsSubmenuPage;
  readonly onSelected: () => void;
}) {
  const insets = useSafeAreaInsets();
  const gt = useGT();
  const m = useMessages();
  const session = useThreadSettingsSession();
  const descriptorId = props.submenu.kind === "descriptor" ? props.submenu.id : null;

  const activeDescriptor =
    descriptorId !== null
      ? session.displayedDescriptors.find(
          (descriptor) => descriptor.type === "select" && descriptor.id === descriptorId,
        )
      : undefined;

  const submenuContent =
    props.submenu.kind === "runtime"
      ? {
          rows: session.runtimeModeChoices.map((choice) => ({
            id: choice.mode,
            label: m(choice.label),
            description: choice.disabledReason ?? m(choice.description),
            disabled: choice.disabledReason !== undefined,
            selected: choice.mode === session.runtimeMode,
            onPress: () => {
              void Haptics.selectionAsync();
              session.onUpdateRuntimeMode(choice.mode);
              props.onSelected();
            },
          })),
        }
      : activeDescriptor?.type === "select"
        ? {
            rows: selectableChoices(activeDescriptor).map((choice) => ({
              id: choice.id,
              label: choice.label,
              description: choice.description,
              disabled: false,
              selected:
                choice.id ===
                (session.promptTraits.ultrathinkPromptControlled &&
                activeDescriptor.id === session.promptTraits.primarySelectDescriptor?.id
                  ? "ultrathink"
                  : getProviderOptionCurrentValue(
                      activeDescriptor,
                      session.displayedModelSelection,
                      session.reportedModelSelection,
                    )),
              onPress: () => {
                void Haptics.selectionAsync();
                if (
                  session.promptTraits.ultrathinkInBodyText &&
                  activeDescriptor.id === session.promptTraits.primarySelectDescriptor?.id
                ) {
                  Dialog.alert(
                    gt`Reasoning controlled by prompt`,
                    gt`Your prompt contains "ultrathink" in the text. Remove it to change this option.`,
                  );
                  return;
                }
                session.applyOptionChange(activeDescriptor.id, choice.id);
                props.onSelected();
              },
            })),
          }
        : null;

  if (!submenuContent) {
    return <View className="flex-1 bg-sheet" />;
  }

  return (
    <ScrollView
      className="flex-1 bg-sheet"
      style={READABLE_WIDTH_STYLE}
      contentContainerStyle={{
        paddingBottom: insets.bottom + 12,
        paddingHorizontal: 16,
        paddingTop: 16,
      }}
      contentInsetAdjustmentBehavior="automatic"
      showsVerticalScrollIndicator={false}
    >
      <View className="overflow-hidden rounded-2xl bg-grouped-card">
        {submenuContent.rows.map((row, index) => (
          <ChoiceRow
            key={row.id}
            description={row.description}
            isLast={index === submenuContent.rows.length - 1}
            label={row.label}
            selected={row.selected}
            disabled={row.disabled}
            onPress={row.onPress}
          />
        ))}
      </View>
    </ScrollView>
  );
}

type ThreadSettingsPickerStackParams = {
  ThreadSettingsModels: undefined;
  ThreadSettingsChoice: ThreadSettingsSubmenuPage & { readonly title: string };
  ThreadSettingsProfileEditor: { readonly profileId?: string };
};

type ThreadSettingsPickerPresentation = {
  readonly onClose: () => void;
};

const ThreadSettingsPickerStack = createNativeStackNavigator<ThreadSettingsPickerStackParams>();
const ThreadSettingsPickerPresentationContext =
  createContext<ThreadSettingsPickerPresentation | null>(null);

function useThreadSettingsPickerPresentation() {
  const value = use(ThreadSettingsPickerPresentationContext);
  if (!value) {
    throw new Error(
      "useThreadSettingsPickerPresentation must be used inside ThreadSettingsPickerNavigator.",
    );
  }
  return value;
}

function ThreadSettingsModelsScreen() {
  const gt = useGT();
  const session = useThreadSettingsSession();
  const presentation = useThreadSettingsPickerPresentation();
  const navigation = useNavigation<NativeStackNavigationProp<ThreadSettingsPickerStackParams>>();
  const toggleEditing = () => {
    session.setManageHidden(!session.manageHidden);
  };
  const commitAndClose = useEffectEvent(() => {
    if (!session.commitPendingModel()) return;
    presentation.onClose();
  });
  const search: AppBarSearch = {
    value: session.searchQuery,
    onChangeText: session.setSearchQuery,
    placeholder: gt`Find a model`,
    clearAccessibilityLabel: gt`Clear model search`,
    mode: "inline",
    compactToolbar: true,
  };
  const searchToolbarInset = useSearchToolbarInset(search);

  return (
    <>
      <AppBar
        title={gt`Thread settings`}
        onClose={presentation.onClose}
        closeAccessibilityLabel={gt`Cancel thread settings`}
        search={search}
        menus={[
          {
            title: gt`Model list options`,
            icon: "ellipsis.circle",
            items: [
              {
                id: "edit-models",
                title: gt`Edit profiles and hidden models`,
                selected: session.manageHidden,
                onPress: toggleEditing,
              },
              ...(session.hasLegacyModels
                ? [
                    {
                      id: "show-legacy",
                      title: gt`Show legacy models`,
                      selected: session.showLegacy,
                      onPress: () => session.setShowLegacy(!session.showLegacy),
                    },
                  ]
                : []),
            ],
          },
        ]}
        optionsVersion={[session.manageHidden, session.showLegacy, session.hasLegacyModels]}
        confirm={
          session.manageHidden
            ? {
                label: gt({ context: "button that ends editing the model list" })`Done`,
                onPress: toggleEditing,
              }
            : {
                label: session.hasPendingChanges
                  ? gt({ context: "verb, button" })`Save`
                  : gt({ context: "button that closes the sheet" })`Done`,
                onPress: commitAndClose,
              }
        }
        hideBottomBorder
      />
      <ScreenContent>
        <ThreadSettingsMainContent
          bottomInset={searchToolbarInset}
          onOpenProfileEditor={(profileId) =>
            navigation.navigate("ThreadSettingsProfileEditor", { profileId })
          }
          onOpenSubmenu={(submenu) => {
            const title =
              submenu.kind === "runtime"
                ? gt({ context: "agent permission mode setting" })`Runtime`
                : (session.displayedDescriptors.find(
                    (descriptor) => descriptor.type === "select" && descriptor.id === submenu.id,
                  )?.label ?? gt`Option`);
            navigation.navigate("ThreadSettingsChoice", { ...submenu, title });
          }}
        />
      </ScreenContent>
    </>
  );
}

function ThreadSettingsProfileEditorScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ThreadSettingsPickerStackParams>>();
  const route =
    useRoute<RouteProp<ThreadSettingsPickerStackParams, "ThreadSettingsProfileEditor">>();
  const session = useThreadSettingsSession();
  const initialProfile = route.params.profileId
    ? (session.profiles.find((entry) => entry.id === route.params.profileId) ?? null)
    : null;
  const targetModelOption = initialProfile
    ? resolveProfileModel(initialProfile, session.providerGroups)
    : session.displayedModelOption;
  const provider =
    initialProfile?.provider ??
    targetModelOption?.selection.instanceId ??
    session.displayedModelSelection?.instanceId ??
    null;
  const modelSlug =
    initialProfile?.model ??
    targetModelOption?.slug ??
    session.displayedModelSelection?.model ??
    null;

  if (!provider || !modelSlug) {
    return <View className="flex-1 bg-sheet" />;
  }

  const descriptors = initialProfile
    ? resolveProviderOptionDescriptors({
        capabilities: targetModelOption?.capabilities,
        selections: initialProfile.options,
      })
    : session.displayedDescriptors;
  const runtimeModeChoices = initialProfile
    ? session.runtimeModeChoicesForModel(targetModelOption)
    : session.runtimeModeChoices;

  return (
    <ThreadSettingsProfileEditor
      initialProfile={initialProfile}
      provider={provider}
      modelSlug={modelSlug}
      modelOption={targetModelOption}
      descriptors={descriptors}
      currentRuntimeMode={session.runtimeMode}
      runtimeModeChoices={runtimeModeChoices}
      onSave={session.saveProfile}
      onDelete={initialProfile ? session.deleteProfile : undefined}
      onBack={() => navigation.goBack()}
    />
  );
}

function ThreadSettingsChoiceScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ThreadSettingsPickerStackParams>>();
  const route = useRoute<RouteProp<ThreadSettingsPickerStackParams, "ThreadSettingsChoice">>();

  return (
    <>
      <AppBar title={route.params.title} onBack={() => navigation.goBack()} hideBottomBorder />
      <ScreenContent>
        <ThreadSettingsChoiceContent
          submenu={route.params}
          onSelected={() => navigation.goBack()}
        />
      </ScreenContent>
    </>
  );
}

function ThreadSettingsPickerNavigator(props: ThreadSettingsPickerPresentation) {
  const screenOptions = useSheetStackOptions();
  const gt = useGT();
  const presentation = {
    onClose: props.onClose,
  };

  return (
    <ThreadSettingsPickerPresentationContext.Provider value={presentation}>
      <ThreadSettingsPickerStack.Navigator
        initialRouteName="ThreadSettingsModels"
        screenOptions={screenOptions}
      >
        <ThreadSettingsPickerStack.Screen
          name="ThreadSettingsModels"
          component={ThreadSettingsModelsScreen}
          options={{ headerBackVisible: false, title: gt`Thread settings` }}
        />
        <ThreadSettingsPickerStack.Screen
          name="ThreadSettingsChoice"
          component={ThreadSettingsChoiceScreen}
          options={({ route }) => ({ title: route.params.title })}
        />
        <ThreadSettingsPickerStack.Screen
          name="ThreadSettingsProfileEditor"
          component={ThreadSettingsProfileEditorScreen}
          options={({ route }) => ({
            title: route.params.profileId ? gt`Edit profile` : gt`New profile`,
          })}
        />
      </ThreadSettingsPickerStack.Navigator>
    </ThreadSettingsPickerPresentationContext.Provider>
  );
}

export function ThreadSettingsPickerScreen(
  props: ThreadSettingsSessionProps & { readonly onClose: () => void },
) {
  return (
    <ThreadSettingsSessionProvider {...props}>
      <ThreadSettingsPickerNavigator onClose={props.onClose} />
    </ThreadSettingsSessionProvider>
  );
}

export function ExistingThreadSettingsRouteScreen({
  route,
}: StaticScreenProps<ExistingThreadSettingsRouteParams>) {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  // Reads the same environmentId/threadId params as the Thread route beneath it.
  const { selectedThread, selectedThreadDetailRef, selectedEnvironmentRuntime } =
    useThreadSelection();
  const { selectedThreadCwd } = useSelectedThreadWorktree();
  // Streamed text would otherwise re-render the whole model picker on every delta.
  const structure = useQuietThreadStructure(selectedThreadDetailRef);
  const reportedModelSelection = useThreadReportedModelSelection(selectedThreadDetailRef);
  const threadKey = scopedThreadKey(route.params.environmentId, route.params.threadId);
  const queuedRunEdit = useQueuedRunEdit(threadKey);
  // A queued edit can end while the sheet is open; the prompt then belongs to the thread's draft.
  const draftKey = activeComposerDraftKey(threadKey, route.params.draftKey, queuedRunEdit);
  const draftSettings = useComposerDraftSettings(draftKey);
  const threadDraftSettings = useComposerDraftSettings(threadKey);
  const prompt = useComposerDraft(draftKey).text;

  if (!selectedThread) {
    return <View className="flex-1 bg-sheet" />;
  }

  const serverConfig = serverConfigForCwd(
    selectedEnvironmentRuntime?.serverConfig ?? null,
    selectedThreadCwd,
  );
  const modelSelection = draftSettings.modelSelection ?? selectedThread.modelSelection;
  const lockedProviderInstanceId = threadAllowsProviderSwitch({
    thread: selectedThread,
    projection: structure?.projection,
  })
    ? undefined
    : modelSelection.instanceId;
  const modelOptions = buildModelOptions(
    serverConfig,
    modelSelection,
    lockedProviderInstanceId,
    selectedThread.projectId,
  );
  const currentModelOption =
    modelOptions.find(
      (option) =>
        option.selection.instanceId === modelSelection.instanceId &&
        option.selection.model === modelSelection.model,
    ) ?? null;
  const updateModelSelection = (selection: ModelSelection) =>
    selectThreadModel(route.params, selection);

  return (
    <ThreadSettingsPickerScreen
      // A pick staged for a queued edit that has since ended must not land on the thread's draft.
      key={draftKey}
      environmentId={selectedThread.environmentId}
      projectId={selectedThread.projectId}
      cwd={selectedThreadCwd}
      providerInstanceId={modelSelection.instanceId}
      {...(lockedProviderInstanceId ? { lockedProviderInstanceId } : {})}
      providerGroups={groupByProvider(modelOptions)}
      selectedModel={modelSelection}
      prompt={prompt}
      onPromptChange={(text) => setComposerDraftText(draftKey, text)}
      reportedModelSelection={reportedModelSelection}
      onSelectModel={(option) => {
        const selection = withStoredThreadModelOptions(
          option.selection,
          selectedThread.modelSelection,
        );
        rememberModelOptions(selection.instanceId, selection.model, selection.options ?? []);
        updateModelSelection(selection);
      }}
      restoreSelection={withRememberedModelOptions}
      optionDescriptors={resolveProviderOptionDescriptors({
        capabilities: currentModelOption?.capabilities,
        selections: modelSelection.options,
      })}
      onUpdateOptionSelections={(options) => {
        rememberModelOptions(modelSelection.instanceId, modelSelection.model, options ?? []);
        updateModelSelection({ ...modelSelection, options });
      }}
      runtimeMode={threadDraftSettings.runtimeMode ?? selectedThread.runtimeMode}
      onUpdateRuntimeMode={(runtimeMode) => updateComposerDraftSettings(threadKey, { runtimeMode })}
      onClose={() => navigation.goBack()}
    />
  );
}

/** RNS owns nested sheet dismissal; Reasoning and Runtime remain ordinary pushes. */
export function NewTaskThreadSettingsRouteScreen() {
  const flow = useNewTaskFlow();
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const optionDescriptors = resolveProviderOptionDescriptors({
    capabilities: flow.selectedModelOption?.capabilities,
    selections: flow.selectedModel?.options,
  });

  return (
    <ThreadSettingsPickerScreen
      environmentId={flow.selectedEnvironmentId}
      projectId={flow.selectedProject?.id ?? null}
      cwd={flow.workspaceCwd}
      {...(flow.selectedModel ? { providerInstanceId: flow.selectedModel.instanceId } : {})}
      providerGroups={flow.providerGroups}
      selectedModel={flow.selectedModel}
      prompt={flow.prompt}
      onPromptChange={flow.setPrompt}
      onSelectModel={(option) => flow.setSelectedModelKey(option.key, option.selection.options)}
      restoreSelection={withRememberedModelOptions}
      optionDescriptors={optionDescriptors}
      onUpdateOptionSelections={flow.setSelectedModelOptions}
      runtimeMode={flow.runtimeMode}
      onUpdateRuntimeMode={flow.setRuntimeMode}
      onClose={() => navigation.goBack()}
    />
  );
}
