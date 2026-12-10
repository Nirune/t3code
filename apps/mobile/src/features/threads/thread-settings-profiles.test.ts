import { describe, expect, it } from "@effect/vitest";

import { ProviderInstanceId, type ModelCapabilities } from "@t3tools/contracts";

import type { ModelOption, ProviderGroup } from "../../lib/modelOptions";
import { resolveProviderOptionDescriptors } from "../../lib/providerOptions";
import type { ModelProfile } from "../../persistence/mobile-preferences";
import { RUNTIME_MODE_CHOICES } from "./thread-settings-options";
import {
  importFavoritesAsProfiles,
  profileMatchesDisplayedState,
  profileSubtitleParts,
  resolveProfileSelection,
} from "./thread-settings-profiles";

const effortCapabilities: ModelCapabilities = {
  optionDescriptors: [
    {
      id: "reasoningEffort",
      label: "Thinking Level",
      type: "select",
      options: [
        { id: "low", label: "Low" },
        { id: "medium", label: "Medium", isDefault: true },
        { id: "high", label: "High" },
      ],
      currentValue: "medium",
    },
    {
      id: "fastMode",
      label: "Fast mode",
      type: "boolean",
      currentValue: false,
    },
  ],
};

function makeOption(provider: string, model: string, label = model): ModelOption {
  return {
    key: `${provider}:${model}`,
    slug: model,
    label,
    subtitle: "",
    providerKey: provider,
    providerLabel: provider,
    providerDriver: provider,
    isDefault: false,
    isLegacy: false,
    capabilities: effortCapabilities,
    selection: { instanceId: ProviderInstanceId.make(provider), model, options: [] },
  };
}

describe("thread-settings-profiles", () => {
  it("imports server favorites once without duplicates and leaves pins as Keep", () => {
    const opus = makeOption("claude", "claude-opus", "Claude Opus");
    const groups: ReadonlyArray<ProviderGroup> = [
      { providerKey: "claude", providerLabel: "Claude", models: [opus] },
    ];
    const imported = importFavoritesAsProfiles({
      favorites: [
        { provider: ProviderInstanceId.make("claude"), model: "claude-opus" },
        { provider: ProviderInstanceId.make("claude"), model: "claude-opus" },
      ],
      providerGroups: groups,
    });
    expect(imported).toHaveLength(1);
    expect(imported[0]).toMatchObject({
      name: "Claude Opus",
      provider: "claude",
      model: "claude-opus",
    });
    expect(imported[0]?.options).toBeUndefined();
    expect(imported[0]?.runtimeMode).toBeUndefined();
  });

  it("applies pinned options and runtime mode while honoring Keep for omitted pins", () => {
    const opus = makeOption("claude", "claude-opus", "Claude Opus");
    const profile: ModelProfile = {
      id: "p-deep",
      name: "Deep Review",
      provider: ProviderInstanceId.make("claude"),
      model: "claude-opus",
      options: [{ id: "reasoningEffort", value: "high" }],
      runtimeMode: "approval-required",
    };
    const resolved = resolveProfileSelection({
      profile,
      option: opus,
      appliedSelection: {
        instanceId: ProviderInstanceId.make("claude"),
        model: "claude-opus",
        options: [{ id: "fastMode", value: true }],
      },
      runtimeModeChoices: RUNTIME_MODE_CHOICES,
    });

    expect(resolved.pinnedRuntimeMode).toBe("approval-required");
    expect(resolved.stagedModel.selection.options).toEqual(
      expect.arrayContaining([
        { id: "reasoningEffort", value: "high" },
        { id: "fastMode", value: true },
      ]),
    );
  });

  it("distinguishes two profiles on the same model by their pinned options", () => {
    const opus = makeOption("claude", "claude-opus", "Claude Opus");
    const lowProfile: ModelProfile = {
      id: "p-low",
      name: "Fast",
      provider: ProviderInstanceId.make("claude"),
      model: "claude-opus",
      options: [{ id: "reasoningEffort", value: "low" }],
    };
    const highProfile: ModelProfile = {
      id: "p-high",
      name: "Deep",
      provider: ProviderInstanceId.make("claude"),
      model: "claude-opus",
      options: [{ id: "reasoningEffort", value: "high" }],
    };
    const selection = {
      instanceId: ProviderInstanceId.make("claude"),
      model: "claude-opus",
      options: [{ id: "reasoningEffort", value: "high" }],
    };
    const descriptors = resolveProviderOptionDescriptors({
      capabilities: opus.capabilities,
      selections: selection.options,
    });

    expect(
      profileMatchesDisplayedState({
        profile: highProfile,
        displayedSelection: selection,
        displayedDescriptors: descriptors,
        displayedRuntimeMode: "full-access",
      }),
    ).toBe(true);
    expect(
      profileMatchesDisplayedState({
        profile: lowProfile,
        displayedSelection: selection,
        displayedDescriptors: descriptors,
        displayedRuntimeMode: "full-access",
      }),
    ).toBe(false);
  });

  it("formats concise subtitle parts omitting duplicate model name", () => {
    const opus = makeOption("claude", "claude-opus", "Claude Opus");
    const custom: ModelProfile = {
      id: "p-custom",
      name: "Planning",
      provider: ProviderInstanceId.make("claude"),
      model: "claude-opus",
      options: [{ id: "reasoningEffort", value: "high" }],
      runtimeMode: "approval-required",
    };
    expect(
      profileSubtitleParts({
        profile: custom,
        option: opus,
        runtimeLabel: (mode) => (mode === "approval-required" ? "Supervised" : mode),
        booleanLabels: { on: "On", off: "Off" },
      }),
    ).toEqual(["Claude Opus", "High", "Supervised"]);
  });
});
