import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";

import { mobilePreferencesAtom } from "./preferences";

export function useIsChatStyle() {
  return useAtomValue(
    mobilePreferencesAtom,
    (preferences) => AsyncResult.isSuccess(preferences) && preferences.value.uiStyle === "chat",
  );
}
