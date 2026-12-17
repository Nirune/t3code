import { msg, type Msg } from "gt-react-native";

import type { ThreadListV2Status } from "./threadListV2";

/** The chat style's second line: what the thread is doing, or null to show its project. */
export function threadRowPreview(status: ThreadListV2Status, unread: boolean): string | Msg | null {
  switch (status) {
    case "approval":
      return msg({ context: "thread preview line" })`Waiting for your approval`;
    case "input":
      return msg({ context: "thread preview line" })`Needs your answer`;
    case "action":
      return msg({ context: "thread preview line" })`Waiting on you`;
    case "request":
      return msg({ context: "thread preview line" })`A guest request is waiting`;
    case "preparing":
      return msg({ context: "thread preview line" })`Setting up the workspace…`;
    case "working":
      return msg({ context: "thread preview line" })`Working…`;
    case "waiting":
      return msg({ context: "thread preview line" })`Waiting…`;
    case "failed":
      return msg({ context: "thread preview line" })`Something went wrong`;
    case "limited":
      return msg({ context: "thread preview line" })`Hit a usage limit`;
    case "ready":
      return unread ? msg({ context: "thread preview line" })`Done, ready to review` : null;
    default:
      return null;
  }
}
