import { threadHasUnseenCompletion } from "@t3tools/client-runtime/state/thread-list";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId } from "@t3tools/contracts";
import { useGT } from "gt-react-native";
import { Pressable, ScrollView, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { scopedProjectKey } from "../../lib/scopedEntities";
import type { HomeProjectScope } from "../home/homeThreadList";
import { resolveThreadListV2RowStatus, type ThreadListV2Status } from "./threadListV2";

export type ChatListFilter = "all" | "needsYou" | "working" | "folders" | "snoozed" | "settled";

export type ChatThreadTone = "attention" | "failed" | "working" | "waiting" | "ready" | "idle";

export interface ChatFilterCounts {
  readonly needsYou: number;
  readonly working: number;
  readonly snoozed: number;
  readonly settled: number;
}

export interface ChatFolderSummary {
  readonly total: number;
  readonly needsYou: number;
  readonly working: number;
  readonly ready: number;
}

export function classifyChatThreadTone(
  status: ThreadListV2Status,
  unread: boolean,
): ChatThreadTone {
  switch (status) {
    case "approval":
    case "input":
    case "action":
    case "request":
      return "attention";
    case "failed":
    case "limited":
      return "failed";
    case "working":
    case "preparing":
      return "working";
    case "waiting":
      return "waiting";
    case "ready":
      return unread ? "ready" : "idle";
    default:
      return "idle";
  }
}

function threadIsActiveSnoozed(
  thread: EnvironmentThreadShell,
  now: string,
  snoozeEnvironmentIds: ReadonlySet<EnvironmentId>,
): boolean {
  return snoozeEnvironmentIds.has(thread.environmentId) && effectiveSnoozed(thread, { now });
}

function threadIsSettled(
  thread: EnvironmentThreadShell,
  settlementEnvironmentIds: ReadonlySet<EnvironmentId>,
): boolean {
  return settlementEnvironmentIds.has(thread.environmentId) && thread.settledOverride === "settled";
}

export function computeChatFilterCounts(input: {
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly now: string;
  readonly snoozeEnvironmentIds: ReadonlySet<EnvironmentId>;
  readonly settlementEnvironmentIds: ReadonlySet<EnvironmentId>;
  readonly olderSettledCount?: number;
}): ChatFilterCounts {
  let needsYou = 0;
  let working = 0;
  let snoozed = 0;
  let settled = 0;
  for (const thread of input.threads) {
    if (thread.archivedAt !== null) continue;
    if (threadIsSettled(thread, input.settlementEnvironmentIds)) {
      settled += 1;
      continue;
    }
    if (threadIsActiveSnoozed(thread, input.now, input.snoozeEnvironmentIds)) {
      snoozed += 1;
      continue;
    }
    const status = resolveThreadListV2RowStatus(thread);
    const unread = status === "ready" && threadHasUnseenCompletion(thread);
    const tone = classifyChatThreadTone(status, unread);
    if (tone === "attention" || tone === "failed" || tone === "ready") {
      needsYou += 1;
    } else if (tone === "working" || tone === "waiting") {
      working += 1;
    }
  }
  return { needsYou, working, snoozed, settled: settled + (input.olderSettledCount ?? 0) };
}

export function filterThreadsForChatFilter(input: {
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly filter: ChatListFilter;
  readonly now: string;
  readonly snoozeEnvironmentIds: ReadonlySet<EnvironmentId>;
  readonly settlementEnvironmentIds: ReadonlySet<EnvironmentId>;
}): ReadonlyArray<EnvironmentThreadShell> {
  if (input.filter === "all" || input.filter === "folders") return input.threads;
  return input.threads.filter((thread) => {
    if (thread.archivedAt !== null) return false;
    const settled = threadIsSettled(thread, input.settlementEnvironmentIds);
    if (input.filter === "settled") return settled;
    if (settled) return false;
    const snoozed = threadIsActiveSnoozed(thread, input.now, input.snoozeEnvironmentIds);
    if (input.filter === "snoozed") return snoozed;
    if (snoozed) return false;
    const status = resolveThreadListV2RowStatus(thread);
    const unread = status === "ready" && threadHasUnseenCompletion(thread);
    const tone = classifyChatThreadTone(status, unread);
    if (input.filter === "needsYou") {
      return tone === "attention" || tone === "failed" || tone === "ready";
    }
    return tone === "working" || tone === "waiting";
  });
}

export function computeChatFolderSummaries(input: {
  readonly scopes: ReadonlyArray<HomeProjectScope>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly now: string;
  readonly snoozeEnvironmentIds: ReadonlySet<EnvironmentId>;
  readonly settlementEnvironmentIds: ReadonlySet<EnvironmentId>;
}): ReadonlyMap<string, ChatFolderSummary> {
  const folderKeyByProjectKey = new Map<string, string>();
  for (const scope of input.scopes) {
    for (const ref of scope.projectRefs) {
      folderKeyByProjectKey.set(scopedProjectKey(ref.environmentId, ref.projectId), scope.key);
    }
  }
  const counts = new Map<
    string,
    { total: number; needsYou: number; working: number; ready: number }
  >();
  for (const thread of input.threads) {
    if (threadIsSettled(thread, input.settlementEnvironmentIds)) continue;
    if (threadIsActiveSnoozed(thread, input.now, input.snoozeEnvironmentIds)) continue;
    const folderKey = folderKeyByProjectKey.get(
      scopedProjectKey(thread.environmentId, thread.projectId),
    );
    if (folderKey === undefined) continue;
    let bucket = counts.get(folderKey);
    if (!bucket) {
      bucket = { total: 0, needsYou: 0, working: 0, ready: 0 };
      counts.set(folderKey, bucket);
    }
    bucket.total += 1;
    const status = resolveThreadListV2RowStatus(thread);
    const unread = status === "ready" && threadHasUnseenCompletion(thread);
    const tone = classifyChatThreadTone(status, unread);
    if (tone === "attention" || tone === "failed") bucket.needsYou += 1;
    else if (tone === "working" || tone === "waiting") bucket.working += 1;
    else if (tone === "ready") bucket.ready += 1;
  }
  return counts;
}

export function ChatStatusCircleBadge(props: {
  readonly tone: ChatThreadTone;
  readonly selected?: boolean;
}) {
  if (props.tone === "idle" || props.tone === "working" || props.tone === "waiting") return null;
  const symbol = props.tone === "ready" ? "1" : "!";
  const circleClassName =
    props.tone === "attention"
      ? "bg-warning-foreground"
      : props.tone === "failed"
        ? "bg-danger-foreground"
        : "bg-adaptive-emerald-600-400";
  return (
    <View
      className={cn(
        "size-[20px] shrink-0 items-center justify-center rounded-full",
        props.selected ? "bg-user-bubble-foreground" : circleClassName,
      )}
    >
      <Text
        className={cn(
          "font-t3-bold text-[11px] leading-none tabular-nums",
          props.selected ? "text-user-bubble" : "text-screen",
        )}
      >
        {symbol}
      </Text>
    </View>
  );
}

export function ChatFilterChipsBar(props: {
  readonly selected: ChatListFilter;
  readonly counts: ChatFilterCounts;
  readonly onSelect: (filter: ChatListFilter) => void;
  readonly onOpenArchive: () => void;
}) {
  const gt = useGT();
  const chips: ReadonlyArray<{
    readonly key: ChatListFilter | "archive";
    readonly label: string;
    readonly count?: number;
  }> = [
    { key: "all", label: gt`All` },
    { key: "needsYou", label: gt`Needs you`, count: props.counts.needsYou },
    { key: "working", label: gt`Working`, count: props.counts.working },
    { key: "folders", label: gt`Folder` },
    { key: "snoozed", label: gt`Snoozed`, count: props.counts.snoozed },
    { key: "settled", label: gt`Settled`, count: props.counts.settled },
    { key: "archive", label: gt`Archive` },
  ];

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="flex-row items-center gap-2 px-4 pb-2 pt-1"
    >
      {chips.map((chip) => {
        const active = chip.key !== "archive" && props.selected === chip.key;
        const label =
          chip.count !== undefined && chip.count > 0 ? `${chip.label} ${chip.count}` : chip.label;
        return (
          <Pressable
            key={chip.key}
            accessibilityRole={chip.key === "archive" ? "button" : "tab"}
            accessibilityState={chip.key === "archive" ? undefined : { selected: active }}
            onPress={() => {
              if (chip.key === "archive") props.onOpenArchive();
              else props.onSelect(chip.key);
            }}
            className={cn(
              "min-h-[32px] flex-row items-center justify-center rounded-full border px-3.5 py-1",
              active ? "border-primary/40 bg-primary/15" : "border-border-subtle bg-grouped-card",
            )}
            style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
          >
            <Text
              className={cn(
                "text-xs font-t3-medium tabular-nums",
                active ? "text-primary-text" : "text-foreground-muted",
              )}
              numberOfLines={1}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
