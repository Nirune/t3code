import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { useMemo } from "react";

import { mobilePreferencesAtom } from "../../state/preferences";
import { indexBotsByWorkspace } from "./bots";

/** Workspace keys (`environmentId:projectId`) belonging to saved bots, so Chats hides them. */
export function useBotWorkspaceKeys(): ReadonlySet<string> {
  const preferences = useAtomValue(mobilePreferencesAtom);
  return useMemo(() => {
    if (!AsyncResult.isSuccess(preferences) || !preferences.value.bots?.length) {
      return new Set<string>();
    }
    return new Set(indexBotsByWorkspace(preferences.value.bots).keys());
  }, [preferences]);
}
