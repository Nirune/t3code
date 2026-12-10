import { describe, expect, it } from "@effect/vitest";

import { ProviderInstanceId } from "@t3tools/contracts";

import type { ModelOption, ProviderGroup } from "../../lib/modelOptions";
import type { ModelProfile } from "../../persistence/mobile-preferences";
import {
  buildThreadSettingsCatalogItems,
  PROFILES_TAB,
  type ThreadSettingsCatalogInput,
} from "./thread-settings-catalog";

function option(provider: string, model: string, subtitle = ""): ModelOption {
  return {
    key: `${provider}:${model}`,
    slug: model,
    label: model,
    subtitle,
    providerKey: provider,
    providerLabel: provider,
    providerDriver: provider,
    isDefault: false,
    isLegacy: false,
    capabilities: null,
    selection: { instanceId: ProviderInstanceId.make(provider), model, options: [] },
  };
}

const claude: ProviderGroup = {
  providerKey: "claude",
  providerLabel: "Claude",
  models: [option("claude", "opus"), option("claude", "sonnet")],
};
// Big enough to fold by router; one model has no router.
const opencode: ProviderGroup = {
  providerKey: "opencode",
  providerLabel: "OpenCode",
  models: Array.from({ length: 24 }, (_, index) =>
    option("opencode", `m${index}`, index === 0 ? "" : index % 2 === 0 ? "Nvidia" : "OmniRoute"),
  ),
};

const sampleProfiles: ReadonlyArray<ModelProfile> = [
  {
    id: "p1",
    name: "Quick Sonnet",
    provider: ProviderInstanceId.make("claude"),
    model: "sonnet",
  },
  {
    id: "p2",
    name: "Deep OpenCode",
    provider: ProviderInstanceId.make("opencode"),
    model: "m3",
    runtimeMode: "approval-required",
  },
];

function build(overrides: Partial<ThreadSettingsCatalogInput>) {
  return buildThreadSettingsCatalogItems({
    providerGroups: [claude, opencode],
    profiles: sampleProfiles,
    canSaveCurrentProfile: true,
    tab: PROFILES_TAB,
    query: "",
    favoriteKeys: new Set(["claude:sonnet", "opencode:m3"]),
    editing: false,
    showLegacy: false,
    expansionOverrides: new Set(),
    isDisplayed: (model) => model.key === "opencode:m4",
    updateRequiredNotice: () => null,
    ...overrides,
  });
}

const modelKeys = (items: ReturnType<typeof build>) =>
  items.flatMap((item) => (item.kind === "model" ? [item.option.key] : []));

describe("buildThreadSettingsCatalogItems", () => {
  it("lists profiles once under the Profiles section with save-profile row", () => {
    const items = build({});
    const profiles = items.flatMap((item) => (item.kind === "profile" ? [item] : []));
    expect(profiles.map((entry) => entry.profile.id)).toEqual(["p1", "p2"]);
    expect(profiles[0]?.isFirst).toBe(true);
    expect(profiles[1]?.isLast).toBe(true);
    expect(items.some((item) => item.kind === "save-profile")).toBe(true);
  });

  it("marks profiles from other providers as locked when thread provider is locked", () => {
    const items = build({
      providerGroups: [claude],
      lockedProviderInstanceId: ProviderInstanceId.make("claude"),
    });
    const profiles = items.flatMap((item) => (item.kind === "profile" ? [item] : []));
    expect(profiles.map((entry) => [entry.profile.id, entry.disabledReason])).toEqual([
      ["p1", null],
      ["p2", "locked"],
    ]);
  });

  it("folds a large provider by router and opens the router holding the thread's model", () => {
    const items = build({ tab: "opencode" });
    const groups = items.flatMap((item) => (item.kind === "group" ? [item] : []));
    expect(groups.map((group) => [group.label, group.count, group.collapsed])).toEqual([
      ["Nvidia", 11, false],
      ["OmniRoute", 12, true],
      ["OpenCode", 1, true],
    ]);
    expect(modelKeys(items)).toHaveLength(11);
    expect(items.at(-1)).toMatchObject({ kind: "group", label: "OpenCode", isLast: true });
  });

  it("searches profiles and every provider regardless of the open tab", () => {
    const items = build({ tab: "claude", query: "Deep" });
    const profiles = items.flatMap((item) => (item.kind === "profile" ? [item.profile.id] : []));
    expect(profiles).toEqual(["p2"]);

    const modelItems = build({ tab: "claude", query: "m1" });
    expect(modelKeys(modelItems)).toEqual(
      ["m1", "m10", "m11", "m12", "m13", "m14", "m15", "m16", "m17", "m18", "m19"].map(
        (model) => `opencode:${model}`,
      ),
    );
  });
});
