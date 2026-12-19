import { msg } from "gt-react-native";

import type { MessageResolver } from "../../i18n/messages";
import type { ThreadAlert } from "./soundEffects";

const BODIES = {
  needsInput: msg("Needs your input"),
  replyDone: msg("Finished"),
  error: msg("Failed"),
};

/** The relay's alert fields for a thread that needs you, in the shape the native module posts. */
export function localAlertData(alert: ThreadAlert, m: MessageResolver): Record<string, string> {
  const { shell, effect } = alert;
  const thread = `${shell.environmentId}:${shell.id}`;
  return {
    alert_id: `${thread}:${shell.latestRun?.runId ?? ""}:${effect}`,
    // One alert per thread: the next replaces this one in the tray.
    alert_group: thread,
    alert_title: shell.title,
    alert_body: m(BODIES[effect]),
    alert_path: `/threads/${encodeURIComponent(shell.environmentId)}/${encodeURIComponent(shell.id)}`,
  };
}
