import { useNavigation } from "@react-navigation/native";
import type { ThreadCheckpointSummary } from "@t3tools/client-runtime/state/thread-checkpoints";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { part, plural, useGT } from "gt-react-native";
import { memo } from "react";
import { Pressable, View, type ColorValue } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { SymbolView } from "../../components/ui/AppSymbol";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { getReviewSectionIdForCheckpoint } from "../review/reviewModel";
import { setReviewSelectedSectionId } from "../review/reviewState";
import { ThreadDisclosureChevron } from "./thread-work-log";
import { diffDots, TURN_CHANGES_DOT_COUNT, type TurnChangesSummary } from "./turnChangesSummary";

const MAX_LISTED_FILES = 8;

function DiffDots(props: { additions: number; deletions: number }) {
  const { added, removed } = diffDots(props.additions, props.deletions);
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      className="flex-row gap-0.5"
    >
      {Array.from({ length: TURN_CHANGES_DOT_COUNT }, (_, index) => (
        <View
          key={index}
          className={
            index < added
              ? "size-1.5 rounded-full bg-emerald-400"
              : "size-1.5 rounded-full bg-rose-400"
          }
          style={index >= added + removed ? { opacity: 0 } : undefined}
        />
      ))}
    </View>
  );
}

function DiffCounts(props: { additions: number; deletions: number }) {
  return (
    <>
      {props.additions > 0 ? (
        <Text className="font-t3-medium text-xs tabular-nums text-adaptive-emerald-700-300">
          +{props.additions}
        </Text>
      ) : null}
      {props.deletions > 0 ? (
        <Text className="font-t3-medium text-xs tabular-nums text-adaptive-rose-700-300">
          −{props.deletions}
        </Text>
      ) : null}
    </>
  );
}

/** What a turn changed, under its final reply: a count with dots, opening to the files and their diff. */
export const ThreadTurnChanges = memo(function ThreadTurnChanges(props: {
  environmentId: EnvironmentId;
  threadId: ThreadId;
  checkpoint: ThreadCheckpointSummary;
  summary: TurnChangesSummary;
  expanded: boolean;
  onToggle: () => void;
  iconColor: ColorValue;
}) {
  const gt = useGT();
  const navigation = useNavigation();
  const { summary } = props;
  const files = gt`${plural(
    { count: summary.fileCount },
    {
      one: part`${{ count: summary.fileCount }} file`,
      other: part`${{ count: summary.fileCount }} files`,
    },
  )}`;
  const openDiff = () => {
    setReviewSelectedSectionId(
      scopedThreadKey(props.environmentId, props.threadId),
      getReviewSectionIdForCheckpoint(props.checkpoint),
    );
    navigation.navigate("ThreadReview", {
      environmentId: props.environmentId,
      threadId: props.threadId,
    });
  };
  const listed = summary.files.slice(0, MAX_LISTED_FILES);
  const hiddenCount = summary.fileCount - listed.length;

  return (
    <View className="mt-1 min-w-0">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: props.expanded }}
        accessibilityLabel={gt`${{ files }}, ${{ additions: summary.additions }} additions, ${{ deletions: summary.deletions }} deletions`}
        onPress={props.onToggle}
        hitSlop={4}
        className="min-h-9 flex-row items-center gap-2"
      >
        <SymbolView name="doc.text" size={14} tintColor={props.iconColor} />
        <Text className="font-t3-medium text-sm text-foreground-secondary">{files}</Text>
        <DiffCounts additions={summary.additions} deletions={summary.deletions} />
        <DiffDots additions={summary.additions} deletions={summary.deletions} />
        <ThreadDisclosureChevron
          expanded={props.expanded}
          collapsedDirection="right"
          size={14}
          tintColor={props.iconColor}
        />
      </Pressable>
      {props.expanded ? (
        <View className="ml-1.5 border-l border-border-subtle pl-3">
          {listed.map((file) => (
            <Pressable
              key={file.path}
              accessibilityRole="button"
              onPress={openDiff}
              className="min-h-9 flex-row items-center gap-2"
            >
              <Text
                numberOfLines={1}
                ellipsizeMode="head"
                className="min-w-0 flex-1 font-t3-medium text-xs text-foreground-secondary"
              >
                {file.path}
              </Text>
              <DiffCounts additions={file.additions} deletions={file.deletions} />
              <DiffDots additions={file.additions} deletions={file.deletions} />
            </Pressable>
          ))}
          {hiddenCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={openDiff}
              className="min-h-9 justify-center"
            >
              <Text className="text-xs text-foreground-muted">
                {gt`and ${{ count: hiddenCount }} more, open diff`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});
