import { useAtomValue } from "@effect/atom-react";
import { useNavigation } from "@react-navigation/native";
import {
  DEFAULT_RUNTIME_MODE,
  type EnvironmentId,
  type ModelSelection,
  type ProjectId,
  type RuntimeMode,
} from "@t3tools/contracts";
import { Atom } from "effect/reactivity";

import { buildModelOptions, groupByProvider } from "../../lib/modelOptions";
import { resolveProviderOptionDescriptors } from "../../lib/providerOptions";
import { appAtomRegistry } from "../../state/atom-registry";
import { useEnvironmentServerConfig } from "../../state/entities";
import { ThreadSettingsPickerScreen } from "../threads/ThreadSettingsSheet";

interface BotModelPick {
  /** The editor that opened the picker, so a later editor does not take its pick. */
  readonly session: string;
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId | null;
  readonly model: ModelSelection | undefined;
  readonly runtimeMode: RuntimeMode | undefined;
}

export const botModelPickAtom = Atom.make<BotModelPick | null>(null).pipe(Atom.keepAlive);

/** The thread settings picker, editing the model and permissions a bot's new threads start with. */
export function BotModelScreen() {
  const navigation = useNavigation();
  const pick = useAtomValue(botModelPickAtom);
  const config = useEnvironmentServerConfig(pick?.environmentId ?? null);
  if (pick === null) return null;

  const selected = pick.model ?? null;
  const models = buildModelOptions(config, selected, undefined, pick.projectId);
  const option = models.find(
    (entry) =>
      entry.selection.instanceId === selected?.instanceId &&
      entry.selection.model === selected.model,
  );
  const update = (patch: Partial<BotModelPick>) =>
    appAtomRegistry.set(botModelPickAtom, { ...pick, ...patch });

  return (
    <ThreadSettingsPickerScreen
      environmentId={pick.environmentId}
      projectId={pick.projectId}
      cwd={null}
      providerGroups={groupByProvider(models)}
      selectedModel={selected}
      prompt=""
      onPromptChange={() => {}}
      onSelectModel={(entry) => update({ model: entry.selection })}
      optionDescriptors={resolveProviderOptionDescriptors({
        capabilities: option?.capabilities,
        selections: selected?.options,
      })}
      onUpdateOptionSelections={(options) => {
        if (pick.model) update({ model: { ...pick.model, options } });
      }}
      runtimeMode={pick.runtimeMode ?? DEFAULT_RUNTIME_MODE}
      onUpdateRuntimeMode={(runtimeMode) => update({ runtimeMode })}
      onClose={() => navigation.goBack()}
    />
  );
}
