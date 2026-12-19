import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import {
  classifyMcpServerGroup,
  configOf,
  gatewayOffImpact,
  groupMcpServers,
  mcpServerNote,
  type McpServerNoteKind,
} from "@t3tools/client-runtime/state/mcp-servers";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
  type AtomCommandResult,
} from "@t3tools/client-runtime/state/runtime";
import {
  AuthSettingsWriteScope,
  type McpGatewayServer,
  type McpServerConfig,
} from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import type { MenuAction } from "@react-native-menu/menu";
import { T, useGT, useMessages } from "gt-react-native";
import { useRef, useState } from "react";
import { TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { AppText as Text } from "../../components/ui/AppText";
import { ControlPill } from "../../components/ui/ControlPill";
import * as Dialog from "../../components/ui/Dialog";
import { ListActionRow as SettingsActionRow } from "../../components/ui/ListActionRow";
import { Menu } from "../../components/ui/Menu";
import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import { tryOpenExternalUrl } from "../../lib/openExternalUrl";
import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentsWithScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { useSettingsEnvironmentMenu } from "./components/SettingsEnvironmentFilterHeader";
import { SettingsScreen } from "./components/SettingsScreen";
import { SettingsSection } from "./components/SettingsSection";
import { useSettingsEnvironmentFilter, type SettingsTarget } from "./settings-environment-filter";

export function SettingsToolsRouteScreen() {
  const gt = useGT();
  const environmentMenu = useSettingsEnvironmentMenu();
  const { selectedTargets } = useSettingsEnvironmentFilter();
  const writable = useEnvironmentsWithScope(selectedTargets, AuthSettingsWriteScope);
  const insets = useSafeAreaInsets();
  return (
    <SettingsScreen title={gt`Tools`} menus={[environmentMenu]}>
      <ScreenScrollView
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="gap-6 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 18) + 18 }}
      >
        {selectedTargets.length === 0 ? (
          <Text className="text-foreground-muted">
            <T>Select a connected environment.</T>
          </Text>
        ) : (
          selectedTargets.map((environment) => (
            <SettingsSection key={environment.environmentId} title={environment.label}>
              <EnvironmentMcpServers
                environment={environment}
                canWriteSettings={writable.has(environment.environmentId)}
              />
            </SettingsSection>
          ))
        )}
      </ScreenScrollView>
    </SettingsScreen>
  );
}

function EnvironmentMcpServers({
  environment,
  canWriteSettings,
}: {
  readonly environment: SettingsTarget;
  readonly canWriteSettings: boolean;
}) {
  const gt = useGT();
  const { environmentId } = environment;
  const query = useEnvironmentQuery(
    serverEnvironment.mcpGatewayServers({ environmentId, input: {} }),
  );
  const settings = useAtomValue(serverEnvironment.settingsValueAtom(environmentId));
  // Changing servers needs the providers permission, like signing one in.
  const canManage = useAtomValue(
    serverEnvironment.mcpGatewaySignInStart.permissionAtom(environmentId),
  );
  const configs = settings?.mcpServers ?? {};
  if (query.data === null) {
    return query.error === null ? (
      <View className="min-h-14 flex-row items-center gap-3 px-4 py-3">
        <AppActivityIndicator colorClassName="accent-icon" />
        <Text className="text-foreground-muted">
          <T>Checking your MCP servers…</T>
        </Text>
      </View>
    ) : (
      <View className="gap-2 p-4">
        <Text className="text-foreground">
          <T>Couldn't check your MCP servers</T>
        </Text>
        <Text className="text-sm text-foreground-muted">{query.error}</Text>
        <SettingsActionRow icon="arrow.clockwise" label={gt`Try again`} onPress={query.refresh} />
      </View>
    );
  }
  if (query.data.servers.length === 0) {
    return (
      <Text className="p-4 text-foreground-muted">
        <T>No MCP servers configured on this environment. Add one in web or desktop Settings.</T>
      </Text>
    );
  }
  const offImpact = gatewayOffImpact(query.data.enabled, query.data.servers);
  const { groups } = groupMcpServers(query.data.servers);
  return (
    <>
      {offImpact === null ? null : (
        <Text className="px-4 pt-3 text-sm text-foreground-muted">
          {offImpact === "sign-in"
            ? gt`The MCP gateway is off, so you can't sign in here. Turn it on in Labs.`
            : offImpact === "use"
              ? gt`The MCP gateway is off, so agents don't use these sign-ins.`
              : gt`The MCP gateway is off. Turn it on in Labs to use sign-ins here.`}
        </Text>
      )}
      {groups
        .flatMap(({ servers }) => servers)
        .map((server, index) => (
          <McpServerRow
            key={server.name}
            environment={environment}
            server={server}
            config={configOf(configs, server.name)}
            canManage={canManage}
            canChange={canManage && canWriteSettings && settings !== null}
            divider={index > 0}
            refreshing={query.isPending}
            onRecheck={query.refresh}
          />
        ))}
    </>
  );
}

function McpServerRow({
  environment,
  server,
  config,
  canManage,
  canChange,
  divider,
  refreshing,
  onRecheck,
}: {
  readonly environment: SettingsTarget;
  readonly server: McpGatewayServer;
  readonly config: McpServerConfig | undefined;
  readonly canManage: boolean;
  readonly canChange: boolean;
  readonly divider: boolean;
  readonly refreshing: boolean;
  readonly onRecheck: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { environmentId } = environment;
  const options = { reportFailure: false, reportDefect: false };
  const start = useAtomCommand(serverEnvironment.mcpGatewaySignInStart, options);
  const complete = useAtomCommand(serverEnvironment.mcpGatewaySignInComplete, options);
  const signOut = useAtomCommand(serverEnvironment.mcpGatewaySignOut, options);
  const save = useAtomCommand(serverEnvironment.updateSettings, options);
  const stacked = useWindowDimensions().fontScale >= 1.5;
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  // Set while the browser approval is open: the address it lands on is pasted back here.
  const [signIn, setSignIn] = useState<{ readonly callbackUrl: string } | null>(null);
  const input = { server: server.name };
  const group = classifyMcpServerGroup(server);
  const offersSignIn = server.signIn === "signed-out" && server.unavailable === undefined;
  const note = mcpServerNote(server, config);

  async function run(command: () => Promise<AtomCommandResult<unknown, unknown>>) {
    if (pendingRef.current) return false;
    pendingRef.current = true;
    setPending(true);
    setError(null);
    const result = await command();
    pendingRef.current = false;
    setPending(false);
    if (result._tag === "Success") return true;
    if (!isAtomCommandInterrupted(result)) {
      const failure = squashAtomCommandFailure(result);
      setError(
        failure instanceof Error
          ? (errorDisplayMessage(failure, m) ?? failure.message)
          : gt`Could not update ${{ server: server.name }}.`,
      );
    }
    return false;
  }
  async function beginSignIn() {
    let url: string | null = null;
    const started = await run(async () => {
      const result = await start({ environmentId, input });
      if (result._tag === "Success") url = result.value.authorizationUrl;
      return result;
    });
    if (!started || url === null) return;
    setSignIn({ callbackUrl: "" });
    if (!(await tryOpenExternalUrl(url, "provider-auth"))) {
      setError(gt`Could not open the sign-in page.`);
    }
  }
  async function finishSignIn(callbackUrl: string) {
    if (await run(() => complete({ environmentId, input: { ...input, callbackUrl } }))) {
      setSignIn(null);
    }
  }
  function remove() {
    if (!config) return;
    void Dialog.confirm({
      title: gt`Remove ${{ server: server.name }}?`,
      message:
        config.transport.type === "http"
          ? gt`T3 Code signs out unless another configuration uses this sign-in.`
          : gt`Agents stop getting it from T3 Code.`,
      confirmText: gt`Remove`,
      destructive: true,
      onConfirm: () => {
        void run(async () => {
          if (config.transport.type === "http") {
            const result = await signOut({
              environmentId,
              input: { ...input, removingFrom: null },
            });
            if (result._tag === "Failure") return result;
          }
          return save({ environmentId, input: { patch: { mcpServers: { [server.name]: null } } } });
        });
      },
    });
  }
  function onMenuAction(id: string) {
    if (id === "signOut") void run(() => signOut({ environmentId, input }));
    else if (id === "recheck") onRecheck();
    else if (id === "remove") remove();
    else if (id === "toggle" && config) {
      void run(() =>
        save({
          environmentId,
          input: {
            patch: {
              mcpServers: { [server.name]: { ...config, enabled: config.enabled === false } },
            },
          },
        }),
      );
    }
  }

  const actions: MenuAction[] = [
    ...(server.signIn === "signed-in"
      ? [{ id: "signOut", title: gt`Sign out`, attributes: { disabled: pending } }]
      : []),
    ...(note?.kind === "unreachable"
      ? [{ id: "recheck", title: gt`Check again`, attributes: { disabled: refreshing } }]
      : []),
    ...(config
      ? [
          {
            id: "toggle",
            title: config.enabled === false ? gt`Turn on` : gt`Turn off`,
            attributes: { disabled: !canChange || pending },
          },
          {
            id: "remove",
            title: gt`Remove`,
            attributes: { destructive: true, disabled: !canChange || pending },
          },
        ]
      : []),
  ];
  const status = note ? noteLabel(note.kind, gt) : null;
  const statusText =
    group === "needs-sign-in"
      ? gt`Needs sign-in`
      : [group === "signed-in" ? gt`Signed in` : null, status].filter(Boolean).join(" · ") || null;
  const trailing = pending ? (
    <View className="h-11 w-11 items-center justify-center">
      <AppActivityIndicator colorClassName="accent-icon" />
    </View>
  ) : !canManage ? null : signIn ? (
    <ControlPill variant="pill" label={gt`Cancel`} onPress={() => setSignIn(null)} />
  ) : group === "needs-sign-in" ? (
    <ControlPill
      variant={offersSignIn ? "primary" : "pill"}
      label={gt`Sign in`}
      accessibilityLabel={gt`Sign in to ${{ server: server.name }}`}
      disabled={!offersSignIn}
      onPress={() => void beginSignIn()}
    />
  ) : actions.length > 0 ? (
    <Menu
      accessible
      accessibilityRole="button"
      accessibilityLabel={gt`${{ server: server.name }} options`}
      title={server.name}
      actions={actions}
      onPressAction={({ nativeEvent }) => onMenuAction(nativeEvent.event)}
    >
      <ControlPill icon="ellipsis" accessibilityLabel={gt`${{ server: server.name }} options`} />
    </Menu>
  ) : null;
  const callbackUrl = signIn?.callbackUrl ?? "";
  return (
    <View className={divider ? "border-t border-border-subtle" : undefined}>
      <View
        className={
          stacked
            ? "min-h-16 items-start gap-3 px-4 py-3"
            : "min-h-16 flex-row items-center gap-3 px-4 py-3"
        }
      >
        <View
          accessible
          accessibilityLabel={[server.name, statusText].filter(Boolean).join(", ")}
          className="min-w-0 shrink grow gap-0.5"
        >
          <Text textRole="body" className="text-foreground" numberOfLines={1}>
            {server.name}
          </Text>
          {statusText ? (
            <Text textRole="footnote" className="text-foreground-muted">
              {statusText}
            </Text>
          ) : null}
          <Text textRole="footnote" className="text-foreground-muted" numberOfLines={1}>
            {server.summary}
          </Text>
        </View>
        {trailing}
      </View>
      {signIn || error ? (
        <View className="gap-2 px-4 pb-3">
          {signIn ? (
            <>
              <Text className="text-sm text-foreground-muted">
                <T>
                  Approve access in your browser. It then opens a page that may not load: copy that
                  page's address and paste it here.
                </T>
              </Text>
              <TextInput
                accessibilityLabel={gt`Address of the page your browser opened`}
                className="rounded-lg border border-border-subtle px-3 py-2 text-base text-foreground"
                placeholderTextColorClassName="accent-foreground-muted"
                placeholder={gt`Address of the page your browser opened`}
                inputMode="url"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!pending}
                maxLength={16_384}
                value={callbackUrl}
                onChangeText={(value) => setSignIn({ callbackUrl: value })}
              />
              <SettingsActionRow
                icon="arrow.right"
                label={gt`Finish sign-in`}
                disabled={pending || callbackUrl.trim().length === 0}
                onPress={() => void finishSignIn(callbackUrl.trim())}
              />
            </>
          ) : null}
          {error ? (
            <Text accessibilityLiveRegion="polite" className="text-sm text-danger-foreground">
              {error}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function noteLabel(kind: McpServerNoteKind, gt: ReturnType<typeof useGT>): string {
  switch (kind) {
    case "signed-in-turned-off":
    case "turned-off":
      return gt({ context: "MCP server status" })`Turned off`;
    case "signed-in-local":
    case "local":
      return gt({ context: "MCP server runs locally as a command" })`Local`;
    case "signed-in-insecure":
    case "insecure":
      return gt({ context: "MCP server uses unencrypted HTTP" })`Plain HTTP`;
    case "unreachable":
      return gt({ context: "MCP server did not answer" })`Unreachable`;
    case "headers":
      return gt({ context: "MCP server authenticates via custom HTTP headers" })`Uses headers`;
    case "no-sign-in":
      return gt({ context: "MCP server needs no OAuth sign-in" })`No sign-in`;
  }
}
