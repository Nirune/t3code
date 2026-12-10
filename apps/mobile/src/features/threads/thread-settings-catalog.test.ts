import { describe, expect, it } from "@effect/vitest";

import { ProviderInstanceId } from "@t3tools/contracts";

import type { ModelOption, ProviderGroup } from "../../lib/modelOptions";
import {
  buildThreadSettingsCatalogItems,
  FAVORITES_TAB,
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

function build(overrides: Partial<ThreadSettingsCatalogInput>) {
  return buildThreadSettingsCatalogItems({
    providerGroups: [claude, opencode],
    tab: FAVORITES_TAB,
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
  it("lists favorites once, under their provider", () => {
    const items = build({});
    expect(modelKeys(items)).toEqual(["claude:sonnet", "opencode:m3"]);
    expect(items.filter((item) => item.kind === "section")).toHaveLength(2);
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

  it("searches every provider regardless of the open tab", () => {
    const items = build({ tab: "claude", query: "m1" });
    expect(modelKeys(items)).toEqual(
      ["m1", "m10", "m11", "m12", "m13", "m14", "m15", "m16", "m17", "m18", "m19"].map(
        (model) => `opencode:${model}`,
      ),
    );
  });
});
