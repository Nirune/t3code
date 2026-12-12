import { useNavigation } from "@react-navigation/native";
import { FILL_PREVIEW_VIEWPORT, type EnvironmentId, type ThreadId } from "@t3tools/contracts";

import { previewEnvironment, waitForServerBrowserTab } from "../../state/preview";
import { useAtomCommand } from "../../state/use-atom-command";

/**
 * Opens a blank tab streamed from the environment, then shows it full screen. The tab is revealed
 * so closing the full screen leaves it as the floating player.
 */
export function useOpenNewBrowserTab(input: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}) {
  const navigation = useNavigation();
  const open = useAtomCommand(previewEnvironment.open, "browser tab open");
  return async () => {
    const result = await open({
      environmentId: input.environmentId,
      input: {
        threadId: input.threadId,
        runtime: "server",
        viewport: FILL_PREVIEW_VIEWPORT,
        reveal: true,
      },
    });
    if (result._tag !== "Success") return;
    const { tabId } = result.value;
    await waitForServerBrowserTab(input, tabId);
    navigation.navigate("ThreadBrowserPreview", { ...input, tabId });
  };
}
