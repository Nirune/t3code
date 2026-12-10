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
import {
  PROFILES_TAB,
  type CatalogGroupItem,
  type CatalogProfileItem,
} from "./thread-settings-catalog";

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
      key: PROFILES_TAB,
      label: gt({ context: "section heading for saved model profiles" })`Profiles`,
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
          {gt`Tap a profile's pencil to edit pins, or star a model to add a quick profile. The eye hides models.`}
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
  readonly sectionKind: "profiles" | "models";
  readonly count: number;
  readonly refresh?: {
    readonly refreshing: boolean;
    readonly onPress: () => void;
  };
}) {
  const gt = useGT();
  const first = props.provider?.models[0];
  const heading =
    props.provider?.providerLabel ??
    (props.sectionKind === "profiles"
      ? gt({ context: "section heading for saved model profiles" })`Profiles`
      : gt({ context: "section heading for one provider's model list" })`Models`);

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
        {gt`${{ heading }}: ${{ count: props.count }}`}
      </Text>
      <View className="flex-1" />
      {props.refresh ? (
        <ThreadSettingsCatalogRefreshButton
          refreshing={props.refresh.refreshing}
          onPress={props.refresh.onPress}
        />
      ) : null}
    </View>
  );
}

export function ThreadSettingsProfileRow(props: {
  readonly item: CatalogProfileItem;
  readonly subtitle: string;
  readonly selected: boolean;
  readonly editing: boolean;
  readonly onPress: () => void;
  readonly onEdit: () => void;
  readonly onDelete: () => void;
}) {
  const gt = useGT();
  const { item } = props;
  const disabled = item.disabledReason !== null;

  return (
    <View
      className={cn(
        "mx-4 min-h-[48px] flex-row items-center pl-4 pr-1 android:min-h-[52px] android:pr-0.5",
        props.selected ? "bg-thread-selected" : "bg-grouped-card",
        item.isFirst && "rounded-t-2xl pt-1",
        item.isLast ? "rounded-b-2xl pb-1" : "border-b border-border-subtle",
      )}
    >
      <Pressable
        accessibilityLabel={[item.profile.name, props.subtitle].filter(Boolean).join(", ")}
        accessibilityRole="radio"
        accessibilityState={{ checked: props.selected, disabled }}
        className={cn(
          "min-h-[48px] min-w-0 flex-1 flex-row items-center gap-3 active:opacity-70 android:min-h-[52px]",
          disabled && "opacity-55",
        )}
        disabled={disabled && !props.editing}
        onPress={props.editing ? props.onEdit : props.onPress}
        onLongPress={props.onEdit}
      >
        <ProviderIcon
          iconUrl={item.option?.providerIconUrl}
          provider={item.option?.providerDriver ?? item.profile.provider}
          size={16}
        />
        <View className="min-w-0 flex-1 py-1.5">
          <View className="flex-row items-center gap-2">
            <Text
              className="min-w-0 shrink text-base font-t3-medium text-foreground"
              numberOfLines={1}
              ellipsizeMode="middle"
            >
              {item.profile.name}
            </Text>
            {item.disabledReason === "locked" ? (
              <View className="rounded-md bg-subtle px-1.5 py-0.5">
                <Text className="text-3xs font-t3-bold text-foreground-muted">
                  {gt({
                    context: "profile belongs to another provider in a locked thread",
                  })`Locked`}
                </Text>
              </View>
            ) : item.disabledReason === "unavailable" ? (
              <Text className="text-xs text-foreground-muted">
                {gt({ context: "model cannot be used" })`Unavailable`}
              </Text>
            ) : null}
          </View>
          {props.subtitle ? (
            <Text className="text-xs text-foreground-muted" numberOfLines={1}>
              {props.subtitle}
            </Text>
          ) : null}
        </View>
        {props.editing ? null : (
          <View className="w-8 items-center">
            {props.selected ? (
              <SymbolView
                name="checkmark"
                size={16}
                tintColorClassName="accent-icon"
                type="monochrome"
                weight="semibold"
              />
            ) : null}
          </View>
        )}
      </Pressable>
      {props.editing ? (
        <>
          <Pressable
            accessibilityLabel={gt`Edit profile: ${{ name: item.profile.name }}`}
            accessibilityRole="button"
            className="min-h-[44px] min-w-[44px] items-center justify-center android:min-h-[48px] android:min-w-[48px]"
            onPress={props.onEdit}
          >
            <SymbolView
              name="pencil"
              size={18}
              tintColorClassName="accent-icon"
              type="monochrome"
            />
          </Pressable>
          <Pressable
            accessibilityLabel={gt`Delete profile: ${{ name: item.profile.name }}`}
            accessibilityRole="button"
            className="min-h-[44px] min-w-[44px] items-center justify-center android:min-h-[48px] android:min-w-[48px]"
            onPress={props.onDelete}
          >
            <SymbolView
              name="trash"
              size={18}
              tintColorClassName="accent-danger-foreground"
              type="monochrome"
            />
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

export function ThreadSettingsSaveProfileRow(props: { readonly onPress: () => void }) {
  const gt = useGT();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      className="mx-4 mt-3 min-h-[44px] flex-row items-center justify-center gap-2 rounded-2xl bg-grouped-card px-4 py-2.5 active:bg-subtle android:min-h-[48px]"
    >
      <SymbolView
        name="plus"
        size={15}
        tintColorClassName="accent-primary"
        type="monochrome"
        weight="semibold"
      />
      <Text className="text-sm font-t3-medium text-primary-text">
        {gt`Save current as profile`}
      </Text>
    </Pressable>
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
