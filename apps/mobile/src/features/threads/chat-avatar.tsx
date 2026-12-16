import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ProviderInstanceId, RunId } from "@t3tools/contracts";
import type { EnvironmentThread } from "@t3tools/client-runtime/state/models";
import { Image } from "expo-image";
import { AsyncResult } from "effect/reactivity";
import { useMemo, type ReactNode } from "react";
import { View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { ProviderInstanceIcon } from "../../components/ProviderIcon";
import {
  resolveProviderInstanceDisplayName,
  shouldShowInstanceBadge,
} from "@t3tools/client-runtime/state/provider-instance-display";
import { userAvatarUri } from "../../lib/userAvatar";
import { mobilePreferencesAtom } from "../../state/preferences";
import { serverEnvironment } from "../../state/server";
import { botWorkspaceKey, indexBotsByWorkspace } from "../bots/bots";
import { BotAvatar } from "../bots/BotAvatar";
import { CHAT_BUBBLE_TAIL_WIDTH } from "./chat-bubble-tail";

export const CHAT_AVATAR_SIZE = 26;
/** Chat rows indent by this much, beyond the tail, on the side their avatar sits. */
export const CHAT_AVATAR_GUTTER = CHAT_AVATAR_SIZE + 4;

function ChatAvatarSlot(props: { readonly side: "left" | "right"; readonly children: ReactNode }) {
  return (
    <View
      pointerEvents="none"
      className="items-center justify-center rounded-full bg-grouped-card"
      style={{
        position: "absolute",
        top: 0,
        width: CHAT_AVATAR_SIZE,
        height: CHAT_AVATAR_SIZE,
        [props.side]: -(CHAT_AVATAR_GUTTER + CHAT_BUBBLE_TAIL_WIDTH),
      }}
    >
      {props.children}
    </View>
  );
}

export interface ChatAvatars {
  /** The provider that answered `runId`, or the thread's bot. */
  readonly agent: (runId: RunId | null | undefined) => ReactNode;
  readonly user: ReactNode;
}

/** Avatars for the chat style feed; `projection` is the shown thread's. */
export function useChatAvatars(
  environmentId: EnvironmentId,
  thread: EnvironmentThread | null,
): ChatAvatars {
  const providers = useAtomValue(serverEnvironment.providersValueAtom(environmentId));
  const preferences = useAtomValue(mobilePreferencesAtom);
  const value = AsyncResult.isSuccess(preferences) ? preferences.value : null;
  const bots = value?.bots;
  const avatarFile = value?.userAvatarFile;
  const projectId = thread?.projection.thread.projectId;
  const currentInstanceId = thread?.projection.thread.modelSelection.instanceId;
  const runs = thread?.projection.runs;

  return useMemo(() => {
    const bot =
      bots && projectId
        ? indexBotsByWorkspace(bots).get(botWorkspaceKey(String(environmentId), String(projectId)))
        : undefined;
    const agentIcon = (instanceId: ProviderInstanceId | undefined) => {
      if (bot) return <BotAvatar shape={bot.avatar} color={bot.color} size={22} />;
      const entries = (providers ?? []).map((provider) => ({
        ...provider,
        driverKind: provider.driver,
      }));
      const provider = entries.find((candidate) => candidate.instanceId === instanceId);
      return (
        <ProviderInstanceIcon
          provider={provider?.driver ?? instanceId}
          iconUrl={provider?.iconUrl}
          size={16}
          displayName={provider ? resolveProviderInstanceDisplayName(provider) : ""}
          accentColor={provider?.accentColor}
          // shortcut: ignores ACP registry agent ids, so two ACP agents may both show a badge.
          showBadge={provider !== undefined && shouldShowInstanceBadge(provider, entries)}
          surfaceClassName="bg-grouped-card"
        />
      );
    };
    const uri = userAvatarUri(avatarFile);
    return {
      // A handoff or model switch changes later runs only, so old replies keep their icon.
      agent: (runId) => (
        <ChatAvatarSlot side="left">
          {agentIcon(
            runs?.find((run) => run.id === runId)?.providerInstanceId ?? currentInstanceId,
          )}
        </ChatAvatarSlot>
      ),
      user: (
        <ChatAvatarSlot side="right">
          {uri ? (
            <Image
              source={{ uri }}
              style={{ width: CHAT_AVATAR_SIZE, height: CHAT_AVATAR_SIZE, borderRadius: 999 }}
              contentFit="cover"
            />
          ) : (
            <SymbolView
              name="person.crop.circle"
              size={20}
              tintColorClassName="accent-icon-subtle"
              type="monochrome"
            />
          )}
        </ChatAvatarSlot>
      ),
    } satisfies ChatAvatars;
  }, [avatarFile, bots, currentInstanceId, environmentId, projectId, providers, runs]);
}
