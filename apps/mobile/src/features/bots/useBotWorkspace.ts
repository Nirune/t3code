import { AuthOrchestrationOperateScope, CommandId, ProjectId } from "@t3tools/contracts";
import type { EnvironmentId } from "@t3tools/contracts";
import {
  buildProjectCreateCommand,
  canCreateProjectInEnvironment,
} from "@t3tools/client-runtime/operations/projects";
import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { msg } from "gt-react-native";

import * as Dialog from "../../components/ui/Dialog";
import { m } from "../../i18n/messages";
import { uuidv4 } from "../../lib/uuid";
import { useProjects, waitForProject } from "../../state/entities";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { projectEnvironment } from "../../state/projects";
import { readEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { useRemoteConnectionStatus } from "../../state/use-remote-environment-registry";
import {
  BOT_FILE,
  BOT_IDENTITY_FILES,
  botIdentity,
  botWorkspaceRoot,
  type Bot,
  type BotWorkspace,
} from "./bots";

export interface ResolvedBotWorkspace {
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly workspaceRoot: string;
  /** True once BOT.md holds the bot's instructions. */
  readonly botFile: boolean;
  /** True when this open is the one that wrote BOT.md. */
  readonly firstOpen: boolean;
}

/**
 * Finds a bot's project, creating it on first use (the server makes the folder), and makes sure
 * BOT.md exists in it. The project is remembered on the bot.
 */
export function useBotWorkspace() {
  const createProject = useAtomCommand(projectEnvironment.create, { reportFailure: false });
  const writeFile = useAtomCommand(projectEnvironment.writeFile, { reportFailure: false });
  const savePreferences = useAtomCommand(saveMobilePreferences);
  const preferences = useAtomValue(mobilePreferencesAtom);
  const projects = useProjects();
  const { connectedEnvironments } = useRemoteConnectionStatus();

  const remember = (botId: string, workspace: BotWorkspace) =>
    void savePreferences({
      transform: (current) => ({
        bots: (current.bots ?? []).map((entry) =>
          entry.id === botId ? { ...entry, workspace } : entry,
        ),
      }),
    });

  const resolve = async (bot: Bot): Promise<ResolvedBotWorkspace | null> => {
    const latest = AsyncResult.isSuccess(preferences)
      ? (preferences.value.bots?.find((entry) => entry.id === bot.id) ?? bot)
      : bot;
    let workspace = latest.workspace;
    let project = projects.find(
      (entry) =>
        entry.environmentId === workspace?.environmentId && entry.id === workspace.projectId,
    );
    if (project === undefined) {
      const workspaceRoot = botWorkspaceRoot(latest.name);
      const environment = connectedEnvironments.find(
        (entry) =>
          canCreateProjectInEnvironment(entry.connectionState) &&
          readEnvironmentScope(entry.environmentId, AuthOrchestrationOperateScope),
      );
      if (!environment) {
        Dialog.alert(
          m(msg("Project not added")),
          m(
            msg`This connection cannot add projects right now. Any existing files remain at ${{ path: workspaceRoot }}.`,
          ),
        );
        return null;
      }
      const projectId = ProjectId.make(uuidv4());
      const result = await createProject({
        environmentId: environment.environmentId,
        input: {
          ...buildProjectCreateCommand({
            commandId: CommandId.make(uuidv4()),
            projectId,
            workspaceRoot,
          }),
          title: latest.name,
        },
      });
      if (AsyncResult.isFailure(result)) {
        Dialog.alert(m(msg("Project not added")), String(result.cause));
        return null;
      }
      // A successful command can precede its project in the client store, and the draft treats a
      // missing project as a reason to return to the chooser.
      const created = await waitForProject(
        { environmentId: environment.environmentId, projectId },
        15_000,
      );
      if (created === null) return null;
      project = created;
      workspace = { environmentId: environment.environmentId, projectId };
    }
    if (workspace === undefined) return null;
    // Rewritten on every open so a renamed bot is introduced by its current name.
    await Promise.all(
      BOT_IDENTITY_FILES.map((relativePath) =>
        writeFile({
          environmentId: project.environmentId,
          input: { cwd: project.workspaceRoot, relativePath, contents: botIdentity(latest.name) },
        }),
      ),
    );
    const wasWritten = workspace.fileWritten === true;
    let fileWritten = wasWritten;
    if (!fileWritten) {
      const written = await writeFile({
        environmentId: project.environmentId,
        input: {
          cwd: project.workspaceRoot,
          relativePath: BOT_FILE,
          contents: latest.instructions,
        },
      });
      fileWritten = AsyncResult.isSuccess(written);
    }
    if (
      workspace !== latest.workspace ||
      fileWritten !== (latest.workspace?.fileWritten === true)
    ) {
      remember(latest.id, { ...workspace, fileWritten });
    }
    return {
      environmentId: project.environmentId,
      projectId: project.id,
      workspaceRoot: project.workspaceRoot,
      botFile: fileWritten,
      firstOpen: fileWritten && !wasWritten,
    };
  };

  /** Writes a saved bot's instructions to BOT.md; a bot with no project has no file yet. */
  const writeInstructions = async (bot: Bot, instructions: string) => {
    const workspace = bot.workspace;
    const project = projects.find(
      (entry) =>
        entry.environmentId === workspace?.environmentId && entry.id === workspace.projectId,
    );
    if (workspace === undefined || project === undefined) return;
    await writeFile({
      environmentId: project.environmentId,
      input: { cwd: project.workspaceRoot, relativePath: BOT_FILE, contents: instructions },
    });
  };

  return { resolve, writeInstructions };
}
