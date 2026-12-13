import { uuidv4 } from "../../lib/uuid";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";
import { BOT_SEED, type Bot } from "./bots";
import { useBotWorkspace } from "./useBotWorkspace";

/** Opens a new thread for a bot in its own project, seeded to read its BOT.md. */
export function useOpenBot() {
  const selectDetail = useSelectWorkspaceDetail();
  const { resolve } = useBotWorkspace();

  return async (bot: Bot) => {
    const workspace = await resolve(bot);
    if (workspace === null) return;
    selectDetail({
      name: "Thread",
      params: {
        draft: {
          requestId: uuidv4(),
          environmentId: workspace.environmentId,
          projectId: workspace.projectId,
          title: bot.name,
          // If BOT.md could not be written, the instructions go in the composer themselves.
          seedText: workspace.botFile ? BOT_SEED : bot.instructions,
        },
      },
    });
  };
}
