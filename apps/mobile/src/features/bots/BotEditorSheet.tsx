import * as Haptics from "expo-haptics";
import { useAtomValue } from "@effect/atom-react";
import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import { useGT, useMessages } from "gt-react-native";
import { buildTraitsTriggerDisplay } from "@t3tools/client-runtime/model-traits";
import type { ProjectReadFileResult } from "@t3tools/contracts";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText as Text, AppTextInput as TextInput } from "../../components/ui/AppText";
import * as Dialog from "../../components/ui/Dialog";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { AsyncResult } from "effect/reactivity";
import { useEnvironmentServerConfig, useProjects } from "../../state/entities";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { buildModelOptions } from "../../lib/modelOptions";
import { resolveProviderOptionDescriptors } from "../../lib/providerOptions";
import { uuidv4 } from "../../lib/uuid";
import { appAtomRegistry } from "../../state/atom-registry";
import { useRemoteConnectionStatus } from "../../state/use-remote-environment-registry";
import { projectEnvironment } from "../../state/projects";
import { useEnvironmentQuery } from "../../state/query";
import { useAtomCommand } from "../../state/use-atom-command";
import { BotAvatar } from "./BotAvatar";
import { BotNotesTab } from "./BotNotesTab";
import { useBotWorkspace } from "./useBotWorkspace";
import { botModelPickAtom } from "./BotModelScreen";
import {
  BOT_AVATARS,
  BOT_COLORS,
  BOT_FILE,
  createBotId,
  upsertBot,
  removeBot,
  type BotAvatar as BotAvatarShape,
  type BotNotesKind,
} from "./bots";

type BotEditorParams = { readonly botId?: string };

function AvatarChoice(props: {
  readonly shape: BotAvatarShape;
  readonly color: string;
  readonly selected: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      className={`h-12 w-12 items-center justify-center rounded-2xl border-2 ${
        props.selected ? "border-primary bg-subtle" : "border-transparent"
      }`}
    >
      <BotAvatar shape={props.shape} color={props.color} size={30} />
    </Pressable>
  );
}

function ColorChoice(props: {
  readonly color: string;
  readonly selected: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      className={`h-11 w-11 items-center justify-center rounded-full border-2 ${
        props.selected ? "border-primary" : "border-transparent"
      }`}
    >
      <View className="h-8 w-8 rounded-full" style={{ backgroundColor: props.color }} />
    </Pressable>
  );
}

/** Creates or edits a saved bot: name, avatar, color, and the role instructions a new thread starts with. */
export function BotEditorSheet({ route }: StaticScreenProps<BotEditorParams>) {
  const gt = useGT();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const preferences = useAtomValue(mobilePreferencesAtom);
  const savePreferences = useAtomCommand(saveMobilePreferences);
  const botId = route.params?.botId;
  const existing = AsyncResult.isSuccess(preferences)
    ? ((preferences.value.bots ?? []).find((bot) => bot.id === botId) ?? null)
    : null;
  const [name, setName] = useState(existing?.name ?? "");
  const [avatar, setAvatar] = useState<BotAvatarShape>(existing?.avatar ?? "circle");
  const [color, setColor] = useState(existing?.color ?? BOT_COLORS[0]!);
  const [tab, setTab] = useState<"profile" | BotNotesKind>("profile");
  const [instructionsDraft, setInstructionsDraft] = useState<string | null>(null);
  const { writeInstructions } = useBotWorkspace();
  const projects = useProjects();
  const workspace = existing?.workspace;
  const project = projects.find(
    (entry) => entry.environmentId === workspace?.environmentId && entry.id === workspace.projectId,
  );
  // BOT.md is the source of truth once the bot has a project: an agent may have edited it.
  const botFile = useEnvironmentQuery(
    project === undefined
      ? null
      : projectEnvironment.readFile({
          environmentId: project.environmentId,
          input: { cwd: project.workspaceRoot, relativePath: BOT_FILE, allowMissing: true },
        }),
  );
  const fileData = botFile.data as ProjectReadFileResult | null;
  const instructions =
    instructionsDraft ??
    (fileData !== null && fileData.exists !== false ? fileData.contents : null) ??
    existing?.instructions ??
    "";
  const [session] = useState(uuidv4);
  const pick = useAtomValue(botModelPickAtom);
  const chosen = pick?.session === session ? pick : existing;
  const model = chosen?.model;
  const runtimeMode = chosen?.runtimeMode;
  const { connectedEnvironments } = useRemoteConnectionStatus();
  const modelEnvironmentId =
    project?.environmentId ?? connectedEnvironments[0]?.environmentId ?? null;
  const modelProjectId = project?.id ?? null;
  const config = useEnvironmentServerConfig(modelEnvironmentId);
  const m = useMessages();
  const modelOption =
    model === undefined
      ? undefined
      : buildModelOptions(config, model, undefined, modelProjectId).find(
          (option) =>
            option.selection.instanceId === model.instanceId &&
            option.selection.model === model.model,
        );
  const reasoningSummary =
    model === undefined
      ? ""
      : buildTraitsTriggerDisplay(
          {
            descriptors: resolveProviderOptionDescriptors({
              capabilities: modelOption?.capabilities,
              selections: model.options,
            }),
            primarySelectDescriptorId: null,
            ultrathinkPromptControlled: false,
            modelSelection: model,
          },
          m,
        ).label;
  const modelLabel =
    model === undefined
      ? gt({ context: "bot model setting" })`Default`
      : [modelOption?.label ?? model.model, reasoningSummary].filter(Boolean).join(" · ");
  const setPick = (next: {
    readonly model: typeof model;
    readonly runtimeMode: typeof runtimeMode;
  }) => {
    if (modelEnvironmentId === null) return;
    appAtomRegistry.set(botModelPickAtom, {
      session,
      environmentId: modelEnvironmentId,
      projectId: modelProjectId,
      ...next,
    });
  };
  const openModelPicker = () => {
    if (modelEnvironmentId === null) return;
    setPick({ model, runtimeMode });
    void navigation.navigate("BotModel");
  };
  const trimmedName = name.trim();
  const isNew = existing === null;

  const close = () => navigation.goBack();
  const handleSave = () => {
    if (trimmedName.length === 0 || !AsyncResult.isSuccess(preferences)) return;
    void Haptics.selectionAsync();
    const saved = {
      id: existing?.id ?? createBotId(),
      name: trimmedName,
      avatar,
      color,
      instructions: instructions.trim(),
      ...(existing?.workspace ? { workspace: existing.workspace } : {}),
      ...(model ? { model } : {}),
      ...(runtimeMode ? { runtimeMode } : {}),
    };
    void savePreferences({
      transform: (current) => ({ bots: upsertBot(current.bots ?? [], saved) }),
    });
    if (existing) void writeInstructions(existing, saved.instructions);
    close();
  };
  const handleDelete = () => {
    if (existing === null || !AsyncResult.isSuccess(preferences)) return;
    void Haptics.selectionAsync();
    Dialog.confirm({
      title: gt`Delete bot?`,
      message: gt`Delete ${{ name: existing.name }}? Its folder and files stay on the server.`,
      confirmText: gt({ context: "verb, confirm button" })`Delete`,
      destructive: true,
      onConfirm: () => {
        void savePreferences({
          transform: (current) => ({ bots: removeBot(current.bots ?? [], existing.id) }),
        });
        close();
      },
    });
  };

  return (
    <>
      <SheetHeader
        title={isNew ? gt`New bot` : gt`Edit bot`}
        onClose={close}
        confirm={{
          label: gt({ context: "verb, button" })`Save`,
          disabled: trimmedName.length === 0,
          onPress: handleSave,
        }}
      />
      <ScreenContent>
        <ScrollView
          className="flex-1"
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-5 px-5 pt-4"
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
          showsVerticalScrollIndicator={false}
        >
          <View className="items-center">
            <BotAvatar shape={avatar} color={color} size={64} />
          </View>

          {existing ? (
            <View className="flex-row gap-1 rounded-2xl bg-grouped-card p-1">
              {(
                [
                  ["profile", gt({ context: "bot editor tab" })`Profile`],
                  ["memory", gt({ context: "bot editor tab" })`Memory`],
                  ["skills", gt({ context: "bot editor tab" })`Skills`],
                ] as const
              ).map(([id, label]) => (
                <Pressable
                  key={id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === id }}
                  onPress={() => setTab(id)}
                  className={`min-h-10 flex-1 items-center justify-center rounded-xl ${
                    tab === id ? "bg-subtle" : ""
                  }`}
                >
                  <Text
                    className={`text-sm font-t3-medium ${
                      tab === id ? "text-foreground" : "text-foreground-muted"
                    }`}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {existing && tab !== "profile" ? <BotNotesTab bot={existing} kind={tab} /> : null}

          {tab === "profile" ? (
            <>
              <View className="gap-2">
                <Text className="px-1 text-sm font-t3-medium text-foreground-muted">
                  {gt({ context: "bot name field label" })`Name`}
                </Text>
                <TextInput
                  accessibilityLabel={gt`Bot name`}
                  placeholder={gt`What should this bot be called?`}
                  returnKeyType="done"
                  value={name}
                  onChangeText={setName}
                />
              </View>

              <View className="gap-2">
                <Text className="px-1 text-sm font-t3-medium text-foreground-muted">
                  {gt({ context: "bot model setting" })`Model`}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={modelEnvironmentId === null}
                  onPress={openModelPicker}
                  className="min-h-12 justify-center rounded-2xl bg-grouped-card px-4 py-3 active:bg-subtle"
                >
                  <Text className="text-base text-foreground" numberOfLines={1}>
                    {modelLabel}
                  </Text>
                </Pressable>
                {model || runtimeMode ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setPick({ model: undefined, runtimeMode: undefined })}
                    className="min-h-10 justify-center px-1"
                  >
                    <Text className="text-sm text-primary">{gt`Use default`}</Text>
                  </Pressable>
                ) : null}
              </View>

              <View className="gap-2">
                <Text className="px-1 text-sm font-t3-medium text-foreground-muted">
                  {gt({ context: "bot avatar picker label" })`Avatar`}
                </Text>
                <View className="flex-row flex-wrap gap-1">
                  {BOT_AVATARS.map((shape) => (
                    <AvatarChoice
                      key={shape}
                      shape={shape}
                      color={color}
                      selected={avatar === shape}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setAvatar(shape);
                      }}
                    />
                  ))}
                </View>
              </View>

              <View className="gap-2">
                <Text className="px-1 text-sm font-t3-medium text-foreground-muted">
                  {gt({ context: "bot color picker label" })`Color`}
                </Text>
                <View className="flex-row flex-wrap gap-1">
                  {BOT_COLORS.map((entry) => (
                    <ColorChoice
                      key={entry}
                      color={entry}
                      selected={color === entry}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setColor(entry);
                      }}
                    />
                  ))}
                </View>
              </View>

              <View className="gap-2">
                <Text className="px-1 text-sm font-t3-medium text-foreground-muted">
                  {gt({ context: "bot role instructions field label" })`Role instructions`}
                </Text>
                <TextInput
                  accessibilityLabel={gt`Role instructions`}
                  placeholder={gt`What should this bot help with?`}
                  multiline
                  textAlignVertical="top"
                  value={instructions}
                  onChangeText={setInstructionsDraft}
                  className="min-h-24"
                />
                <Text className="px-1 text-xs text-foreground-muted">
                  {gt`Saved as BOT.md in the bot's folder. New threads start by reading it.`}
                </Text>
              </View>

              {!isNew ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={handleDelete}
                  className="min-h-12 items-center justify-center rounded-2xl bg-grouped-card px-4 py-3 active:bg-subtle"
                >
                  <Text className="text-base font-t3-medium text-danger-foreground">
                    {gt`Delete bot`}
                  </Text>
                </Pressable>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      </ScreenContent>
    </>
  );
}
