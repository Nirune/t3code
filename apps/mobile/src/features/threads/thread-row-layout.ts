import { useAtomValue } from "@effect/atom-react";
import {
  MOBILE_DEFAULT_STORED_LAYOUT,
  resolveSidebarRowLayout,
  withoutSidebarRowItem,
} from "@t3tools/client-runtime/thread-row-layout";
import { DEFAULT_THREAD_SWIPES } from "@t3tools/client-runtime/state/thread-list";
import { AsyncResult } from "effect/reactivity";
import { useMemo } from "react";

import { mobilePreferencesAtom } from "../../state/preferences";
import { useIsChatStyle } from "../../state/ui-style";

const EMPTY_LAYOUT = {};

/**
 * Chat style: avatar, one-line title, and the time or status on the right, then the project
 * beneath like a message preview. An edited layout still replaces it.
 */
const CHAT_DEFAULT_STORED_LAYOUT: typeof MOBILE_DEFAULT_STORED_LAYOUT = {
  top: ["projectIcon", "title:truncate", "time"],
  middle: [],
  bottom: ["projectName", "spacer", "pullRequest"],
  hidden: ["environment:wide", "branch:wide", "terminals", "subagents", "issues", "agents"],
  keep: ["bottom"],
};

/** The thread list card layout saved on this device, resolved against mobile's defaults. */
export function useThreadRowLayout() {
  const stored = useAtomValue(mobilePreferencesAtom, (preferences) =>
    AsyncResult.isSuccess(preferences)
      ? (preferences.value.threadRowLayout ?? EMPTY_LAYOUT)
      : EMPTY_LAYOUT,
  );
  const chat = useIsChatStyle();
  // The thread list does not track terminals, so the item never takes a line here.
  return useMemo(
    () =>
      withoutSidebarRowItem(
        resolveSidebarRowLayout(
          stored,
          chat ? CHAT_DEFAULT_STORED_LAYOUT : MOBILE_DEFAULT_STORED_LAYOUT,
        ),
        "terminals",
      ),
    [stored, chat],
  );
}

export function useThreadSwipes() {
  return useAtomValue(mobilePreferencesAtom, (preferences) =>
    AsyncResult.isSuccess(preferences)
      ? (preferences.value.threadSwipes ?? DEFAULT_THREAD_SWIPES)
      : DEFAULT_THREAD_SWIPES,
  );
}
