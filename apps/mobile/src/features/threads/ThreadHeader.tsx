import { useNavigation } from "@react-navigation/native";
import { useGT, useMessages } from "gt-react-native";
import { Pressable, Text } from "react-native";
import { useAtomValue } from "@effect/atom-react";
import { AuthOrchestrationOperateScope, EnvironmentId, ThreadId } from "@t3tools/contracts";
import * as Cause from "effect/Cause";
import { AsyncResult } from "effect/reactivity";

import * as Dialog from "../../components/ui/Dialog";
import { serverEnvironment } from "../../state/server";
import { shellEnvironment } from "../../state/shell";
import { readEnvironmentScope, useEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { previewEnvironment } from "../../state/preview";
import { useOpenNewBrowserTab } from "../browser/useOpenNewBrowserTab";

import { AppBar } from "../../components/ui/AppBar";
import { useScaledTextRole } from "../settings/appearance/useScaledTextRole";
import type { AppBarAction, AppBarMenu } from "../../components/ui/AppBar.types";
import {
  useAdaptiveWorkspaceLayout,
  useWorkspacePaneState,
} from "../layout/AdaptiveWorkspaceLayout";
import type { ThreadInspectorMode } from "./thread-inspector-navigation";
import { scopedThreadKey } from "../../lib/scopedEntities";
import { contextWarningLevel } from "./contextWarning";
import { openThreadFind } from "./threadFind";
import { useThreadContextWindow } from "./useThreadContextWindow";
import { useWorkspaceBackNavigation } from "../layout/workspace/useAndroidWorkspaceNavigation";
import {
  threadTerminalMenu,
  useThreadGitMenuDefinition,
  type ThreadGitControlsProps,
} from "./ThreadGitControls";

export function ThreadHeader(props: {
  readonly title: string;
  readonly subtitle: string;
  readonly subtitleAccent?: boolean;
  readonly gitControls: ThreadGitControlsProps;
  readonly onReturnToThread?: () => void;
  readonly draft?: boolean;
  readonly hasThreadCwd: boolean;
  readonly cwd: string | null;
  readonly inspectorMode: ThreadInspectorMode | null;
  readonly onOpenFilesInspector: () => void;
  readonly hasSubagents?: boolean;
  readonly onOpenAgentsInspector?: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const navigation = useNavigation();
  const titleTypography = useScaledTextRole("title");
  const subtitleTypography = useScaledTextRole("label");
  const goBack = useWorkspaceBackNavigation();
  const { toggleAuxiliaryPane } = useAdaptiveWorkspaceLayout();
  const { panes } = useWorkspacePaneState();
  const gitMenu = useThreadGitMenuDefinition(props.gitControls);
  const terminalMenu = threadTerminalMenu(props.gitControls, m);
  const environmentId = EnvironmentId.make(String(props.gitControls.environmentId));
  const serverConfig = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const openInEditor = useAtomCommand(shellEnvironment.openInEditor, { reportFailure: false });
  const canOpenBrowser = useAtomValue(previewEnvironment.open.permissionAtom(environmentId));
  const openNewBrowserTab = useOpenNewBrowserTab({
    environmentId,
    threadId: ThreadId.make(String(props.gitControls.threadId)),
  });
  const hasThread = !props.draft && props.gitControls.hasThread !== false;
  const contextPercent =
    useThreadContextWindow(
      hasThread
        ? { environmentId, threadId: ThreadId.make(String(props.gitControls.threadId)) }
        : null,
    ).snapshot?.usedPercentage ?? null;
  const contextLevel = contextWarningLevel(contextPercent);
  const subtitle =
    contextLevel === null || contextPercent === null
      ? props.subtitle
      : [props.subtitle, gt`${{ percent: Math.round(contextPercent) }}% context`]
          .filter(Boolean)
          .join(" · ");
  const subtitleAccent = props.subtitleAccent || contextLevel === "critical";
  const filesVisible = props.inspectorMode === "files" && panes.auxiliaryPaneVisible;
  const agentsVisible = props.inspectorMode === "agents" && panes.auxiliaryPaneVisible;
  const actions: AppBarAction[] = [];
  if (props.hasSubagents && props.onOpenAgentsInspector) {
    actions.push({
      accessibilityLabel: gt`Agents`,
      icon: "person.2",
      selected: agentsVisible,
      separateBackground: false,
      onPress: agentsVisible ? toggleAuxiliaryPane : props.onOpenAgentsInspector,
    });
  }
  if (props.hasThreadCwd) {
    actions.push({
      accessibilityLabel: filesVisible ? gt`Close files` : gt`Open files`,
      icon: "folder",
      selected: filesVisible,
      disabled: !props.gitControls.canOpenFiles,
      separateBackground: false,
      onPress: filesVisible ? toggleAuxiliaryPane : props.onOpenFilesInspector,
    });
  }
  if (
    !props.draft &&
    props.gitControls.hasThread !== false &&
    serverConfig?.environment.capabilities.serverBrowser === true
  ) {
    actions.push({
      accessibilityLabel: gt`New tab`,
      icon: { ios: "macwindow", android: "web" },
      disabled: !canOpenBrowser,
      onPress: () => void openNewBrowserTab(),
    });
  }
  if (hasThread) {
    actions.push({
      accessibilityLabel: gt`Find in thread`,
      icon: "magnifyingglass",
      overflowOnly: true,
      onPress: () =>
        openThreadFind(
          scopedThreadKey(environmentId, ThreadId.make(String(props.gitControls.threadId))),
        ),
    });
  }
  if (hasThread) {
    actions.push({
      accessibilityLabel: gt`Export as Markdown`,
      icon: "square.and.arrow.up",
      overflowOnly: true,
      onPress: () =>
        navigation.navigate("ThreadExport", {
          environmentId,
          threadId: ThreadId.make(String(props.gitControls.threadId)),
        }),
    });
  }
  if (props.cwd && serverConfig?.availableEditors.includes("devin")) {
    actions.push({
      accessibilityLabel: gt`Open in ${{ editor: "Devin" }}`,
      icon: "desktopcomputer",
      subtitle: serverConfig.environment.label,
      overflowOnly: true,
      disabled: !canOperate,
      onPress: async () => {
        if (!props.cwd || !readEnvironmentScope(environmentId, AuthOrchestrationOperateScope))
          return;
        const result = await openInEditor({
          environmentId,
          input: { cwd: props.cwd, editor: "devin" },
        });
        if (AsyncResult.isFailure(result)) {
          Dialog.alert(gt`Open in ${{ editor: "Devin" }}`, String(Cause.squash(result.cause)));
        }
      },
    });
  }
  const menus = [gitMenu, terminalMenu].filter((menu): menu is AppBarMenu => menu !== null);

  // Android only: the native bar takes the title as content, so a tap on it can open the info sheet.
  const titleContent =
    props.draft || props.gitControls.hasThread === false ? undefined : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={gt`Thread info`}
        onPress={() =>
          navigation.navigate("ThreadInfo", {
            environmentId,
            threadId: ThreadId.make(String(props.gitControls.threadId)),
          })
        }
      >
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          className="text-header-foreground"
          style={titleTypography}
        >
          {props.title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            className={subtitleAccent ? "text-primary-text" : "text-foreground-muted"}
            style={subtitleTypography}
          >
            {subtitle}
          </Text>
        ) : null}
      </Pressable>
    );

  return (
    <AppBar
      title={props.title}
      titleContent={titleContent}
      subtitle={subtitle}
      subtitleAccent={subtitleAccent}
      onBackToList={goBack}
      backInSplitView={
        props.onReturnToThread
          ? {
              accessibilityLabel: gt`Return to chat`,
              icon: "chevron.left",
              onPress: props.onReturnToThread,
            }
          : undefined
      }
      actions={actions}
      menus={menus}
      hideBottomBorder
    />
  );
}
