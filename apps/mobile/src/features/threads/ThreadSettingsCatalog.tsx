import { part, plural, useGT } from "gt-react-native";
import { useRef } from "react";
import { Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";

import { ProviderIcon } from "../../components/ProviderIcon";
import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { Chip } from "../../components/ui/Chip";
import { cn } from "../../lib/cn";
import type { ProviderGroup } from "../../lib/modelOptions";
import { FAVORITES_TAB, type CatalogGroupItem } from "./thread-settings-catalog";

export function ThreadSettingsCatalogTabs(props: {
  readonly providerGroups: ReadonlyArray<ProviderGroup>;
  /** Null while searching, which looks at every provider. */
  readonly selectedTab: string | null;
  /** The provider holding the thread's model, marked with a dot. */
  readonly currentProviderKey: string | null;
  readonly editing: boolean;
  readonly onSelectTab: (tab: string) => void;
}) {
  const gt = useGT();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const tabs = [
    {
      key: FAVORITES_TAB,
      label: gt({ context: "section heading for favorite models" })`Favorites`,
      icon: "star.fill" as const,
    },
    ...props.providerGroups.map((group) => ({
      key: group.providerKey,
      label: group.providerLabel,
      icon: undefined,
    })),
  ];

  return (
    <View className="pb-1">
      <ScrollView
        ref={scrollRef}
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6, paddingHorizontal: 16, paddingVertical: 4 }}
      >
        {tabs.map((tab) => {
          const selected = tab.key === props.selectedTab;
          const holdsModel = tab.key === props.currentProviderKey;
          return (
            <View
              key={tab.key}
              // Opening on a tab past the screen edge scrolls it into view once.
              onLayout={
                selected
                  ? (event) =>
                      scrollRef.current?.scrollTo({
                        x: Math.max(0, event.nativeEvent.layout.x - 16),
                        animated: false,
                      })
                  : undefined
              }
            >
              <Chip
                label={tab.label}
                icon={tab.icon}
                selected={selected}
                trailingIcon={holdsModel ? "circle.fill" : undefined}
                accessibilityLabel={
                  holdsModel ? gt`${{ provider: tab.label }}, current model` : tab.label
                }
                onPress={() => props.onSelectTab(tab.key)}
              />
            </View>
          );
        })}
      </ScrollView>
      {props.editing ? (
        <Text className="mx-5 mt-1 text-xs text-foreground-muted">
          {gt`Star a model to keep it in Favorites. The eye hides it from the list.`}
        </Text>
      ) : null}
    </View>
  );
}

export function ThreadSettingsCatalogRefreshButton(props: {
  readonly refreshing: boolean;
  readonly onPress: () => void;
}) {
  const gt = useGT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={gt`Refresh models`}
      accessibilityState={{ busy: props.refreshing, disabled: props.refreshing }}
      disabled={props.refreshing}
      hitSlop={6}
      onPress={props.onPress}
      className={cn(
        "min-h-7 flex-row items-center gap-1.5 rounded-full border border-border-subtle bg-grouped-card px-2.5 py-1",
        props.refreshing ? "opacity-70" : "active:bg-subtle",
      )}
    >
      {props.refreshing ? (
        <AppActivityIndicator size="small" colorClassName="accent-icon-muted" />
      ) : (
        <SymbolView
          name="arrow.clockwise"
          size={12}
          tintColorClassName="accent-icon-muted"
          type="monochrome"
        />
      )}
      <Text className="text-xs font-t3-medium text-foreground-muted">
        {props.refreshing ? gt`Refreshing…` : gt`Refresh`}
      </Text>
    </Pressable>
  );
}

export function ThreadSettingsCatalogSection(props: {
  readonly provider: ProviderGroup | null;
  readonly count: number;
  readonly refresh?: {
    readonly refreshing: boolean;
    readonly onPress: () => void;
  };
}) {
  const gt = useGT();
  const first = props.provider?.models[0];
  return (
    <View className="mx-4 mt-2 min-h-9 flex-row items-center gap-2 px-1 pb-1.5 pt-2">
      {props.provider ? (
        <ProviderIcon
          iconUrl={first?.providerIconUrl}
          provider={first?.providerDriver ?? props.provider.providerKey}
          size={15}
        />
      ) : null}
      <Text
        accessibilityRole="header"
        className="min-w-0 shrink text-sm font-t3-medium text-foreground-muted"
        numberOfLines={1}
      >
        {props.provider?.providerLabel ??
          gt({ context: "section heading for one provider's model list" })`Models`}
      </Text>
      <View className="flex-1" />
      <Text className="text-2xs font-t3-medium text-foreground-muted">{props.count}</Text>
      {props.refresh ? (
        <ThreadSettingsCatalogRefreshButton
          refreshing={props.refresh.refreshing}
          onPress={props.refresh.onPress}
        />
      ) : null}
    </View>
  );
}

/** A router or backend inside a provider; a signed-out one shows why and stays shut. */
export function ThreadSettingsCatalogGroupRow(props: {
  readonly item: CatalogGroupItem;
  readonly onToggle: () => void;
}) {
  const gt = useGT();
  const { item } = props;
  const expandable = item.detail === undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={gt`${{ provider: item.label }}, ${plural(
        { count: item.count },
        {
          one: part`${{ count: item.count }} model`,
          other: part`${{ count: item.count }} models`,
        },
      )}`}
      accessibilityState={{
        expanded: expandable ? !item.collapsed : undefined,
        disabled: !expandable,
      }}
      disabled={!expandable}
      onPress={props.onToggle}
      className={cn(
        "mx-4 min-h-12 flex-row items-center gap-2 bg-grouped-card px-4 py-2 active:bg-subtle",
        item.isFirst && "rounded-t-2xl",
        item.isLast ? "rounded-b-2xl" : "border-b border-border-subtle",
      )}
    >
      <View className="min-w-0 flex-1">
        <Text className="text-base font-t3-medium text-foreground" numberOfLines={1}>
          {item.label}
        </Text>
        {item.detail ? (
          <Text className="text-xs text-foreground-muted" numberOfLines={2}>
            {item.detail}
          </Text>
        ) : null}
      </View>
      {expandable ? (
        <>
          <Text className="text-sm text-foreground-muted">{item.count}</Text>
          <SymbolView
            name={item.collapsed ? "chevron.right" : "chevron.down"}
            size={12}
            tintColorClassName="accent-icon-subtle"
            type="monochrome"
          />
        </>
      ) : null}
    </Pressable>
  );
}
