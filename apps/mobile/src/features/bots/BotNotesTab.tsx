import type { ProjectReadFileResult } from "@t3tools/contracts";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { useGT } from "gt-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text, AppTextInput as TextInput } from "../../components/ui/AppText";
import { SymbolView } from "../../components/ui/AppSymbol";
import { useProjects } from "../../state/entities";
import { projectEnvironment } from "../../state/projects";
import { useEnvironmentQuery } from "../../state/query";
import { useAtomCommand } from "../../state/use-atom-command";
import { noteNames, notePath, noteSlug, type Bot, type BotNotesKind } from "./bots";
import { useBotWorkspace } from "./useBotWorkspace";

function ActionButton(props: {
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      onPress={props.onPress}
      className={`min-h-11 flex-1 items-center justify-center rounded-2xl px-4 py-2.5 active:opacity-70 ${
        props.primary ? "bg-primary" : "bg-grouped-card"
      } ${props.disabled ? "opacity-50" : ""}`}
    >
      <Text
        className={`text-base font-t3-medium ${props.primary ? "text-primary-foreground" : "text-foreground"}`}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

function NoteEditor(props: {
  readonly project: EnvironmentProject;
  readonly kind: BotNotesKind;
  /** The note being edited; null starts a new one. */
  readonly name: string | null;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const writeFile = useAtomCommand(projectEnvironment.writeFile, { reportFailure: false });
  const [nameDraft, setNameDraft] = useState("");
  const [bodyDraft, setBodyDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const slug = props.name ?? noteSlug(nameDraft);
  const file = useEnvironmentQuery(
    props.name === null
      ? null
      : projectEnvironment.readFile({
          environmentId: props.project.environmentId,
          input: {
            cwd: props.project.workspaceRoot,
            relativePath: notePath(props.kind, props.name),
            allowMissing: true,
          },
        }),
  );
  const loaded = file.data as ProjectReadFileResult | null;
  const body = bodyDraft ?? (loaded?.exists === false ? "" : (loaded?.contents ?? ""));

  const save = async () => {
    if (slug.length === 0 || saving) return;
    setSaving(true);
    await writeFile({
      environmentId: props.project.environmentId,
      input: {
        cwd: props.project.workspaceRoot,
        relativePath: notePath(props.kind, slug),
        contents: body,
      },
    });
    setSaving(false);
    props.onClose();
  };

  return (
    <View className="gap-3">
      {props.name === null ? (
        <View className="gap-2">
          <Text className="px-1 text-sm font-t3-medium text-foreground-muted">
            {gt({ context: "bot name field label" })`Name`}
          </Text>
          <TextInput value={nameDraft} onChangeText={setNameDraft} returnKeyType="next" />
        </View>
      ) : (
        <Text className="px-1 text-base font-t3-medium text-foreground">{props.name}</Text>
      )}
      <TextInput
        accessibilityLabel={gt`Note content`}
        multiline
        textAlignVertical="top"
        value={body}
        onChangeText={setBodyDraft}
        className="min-h-40"
      />
      <View className="flex-row gap-2">
        <ActionButton label={gt`Cancel`} onPress={props.onClose} />
        <ActionButton
          primary
          label={gt({ context: "verb, button" })`Save`}
          disabled={slug.length === 0 || saving}
          onPress={() => void save()}
        />
      </View>
    </View>
  );
}

function NotesList(props: { readonly project: EnvironmentProject; readonly kind: BotNotesKind }) {
  const gt = useGT();
  const [editing, setEditing] = useState<{ readonly name: string | null } | null>(null);
  const list = useEnvironmentQuery(
    projectEnvironment.listEntries({
      environmentId: props.project.environmentId,
      input: { cwd: props.project.workspaceRoot, directoryPath: props.kind },
    }),
  );
  const names = noteNames(props.kind, list.data?.entries ?? []);

  if (editing !== null) {
    return (
      <NoteEditor
        project={props.project}
        kind={props.kind}
        name={editing.name}
        onClose={() => {
          setEditing(null);
          list.refresh();
        }}
      />
    );
  }
  return (
    <View className="gap-3">
      {names.length === 0 ? (
        <Text className="px-1 py-6 text-center text-base text-foreground-muted">
          {props.kind === "memory" ? gt`No memories yet` : gt`No skills yet`}
        </Text>
      ) : (
        <View className="overflow-hidden rounded-2xl bg-grouped-card">
          {names.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              onPress={() => setEditing({ name })}
              className="min-h-12 flex-row items-center justify-between px-4 py-3 active:bg-subtle"
            >
              <Text className="flex-1 text-base text-foreground" numberOfLines={1}>
                {name}
              </Text>
              <SymbolView name="chevron.right" size={14} className="text-foreground-muted" />
            </Pressable>
          ))}
        </View>
      )}
      <View className="flex-row">
        <ActionButton
          primary
          label={gt({ context: "verb, button" })`Create`}
          onPress={() => setEditing({ name: null })}
        />
      </View>
    </View>
  );
}

/** A bot's memory notes (`memory/*.md`) or skills (`skills/<name>/SKILL.md`), kept in its project. */
export function BotNotesTab(props: { readonly bot: Bot; readonly kind: BotNotesKind }) {
  const gt = useGT();
  const projects = useProjects();
  const { resolve } = useBotWorkspace();
  const [creating, setCreating] = useState(false);
  const workspace = props.bot.workspace;
  const project = projects.find(
    (entry) => entry.environmentId === workspace?.environmentId && entry.id === workspace.projectId,
  );
  if (project === undefined) {
    return (
      <View className="flex-row">
        <ActionButton
          primary
          disabled={creating}
          label={gt`Create workspace`}
          onPress={() => {
            setCreating(true);
            void resolve(props.bot).finally(() => setCreating(false));
          }}
        />
      </View>
    );
  }
  return <NotesList project={project} kind={props.kind} />;
}
