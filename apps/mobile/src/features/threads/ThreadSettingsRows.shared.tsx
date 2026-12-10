import { useGT } from "gt-react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { AppText as Text } from "../../components/ui/AppText";
import { SymbolView } from "../../components/ui/AppSymbol";
import { cn } from "../../lib/cn";
import type { ModelOption } from "../../lib/modelOptions";

export type ModelRowProps = {
  readonly option: ModelOption;
  /** Already empty when the section, group or label names it. */
  readonly subtitle: string;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly isFavorite: boolean;
  readonly favoritesLoaded: boolean;
  /** Edit mode trades the checkmark for the favorite and hide toggles. */
  readonly editing: boolean;
  readonly showFavoriteMark: boolean;
  /** A model inside a router or backend group. */
  readonly nested: boolean;
  readonly onToggleFavorite: () => void;
  readonly onToggleHidden?: () => void;
  readonly hiddenUpdatePending?: boolean;
  readonly isFirst: boolean;
  readonly isLast: boolean;
};

export type ChoiceRowProps = {
  readonly label: string;
  readonly description?: string;
  readonly selected: boolean;
  readonly disabled?: boolean;
  readonly onPress: () => void;
  readonly isLast: boolean;
};

type RowSelectionProps = {
  readonly leadingSelection?: ReactNode;
  readonly trailingSelection?: ReactNode;
  readonly minimumHeight?: number;
};

export function ModelRowContent(props: ModelRowProps & { readonly minimumHeight?: number }) {
  const gt = useGT();
  return (
    <View
      style={props.minimumHeight === undefined ? undefined : { minHeight: props.minimumHeight }}
      className={cn(
        "mx-4 min-h-[44px] flex-row items-center pl-4 pr-1 android:min-h-[48px] android:pr-0.5",
        props.selected ? "bg-thread-selected" : "bg-grouped-card",
        props.nested && "pl-8",
        props.isFirst && "rounded-t-2xl pt-1",
        props.isLast ? "rounded-b-2xl pb-1" : "border-b border-border-subtle",
      )}
    >
      <Pressable
        accessibilityLabel={[props.option.label, props.subtitle].filter(Boolean).join(", ")}
        accessibilityRole="radio"
        accessibilityState={{
          checked: props.selected,
          disabled: props.option.isUnavailable === true || props.option.isHidden === true,
        }}
        className="min-h-[44px] min-w-0 flex-1 flex-row items-center gap-2.5 active:opacity-70 android:min-h-[48px]"
        disabled={props.option.isUnavailable || props.option.isHidden}
        onPress={props.onPress}
      >
        <View className="min-w-0 flex-1 py-1.5">
          <View className="flex-row items-center gap-2">
            <Text
              className="min-w-0 shrink text-base font-t3-medium text-foreground"
              numberOfLines={1}
              // Model ids keep their telling part at the end, such as "(Premium)" or a date.
              ellipsizeMode="middle"
            >
              {props.option.label}
            </Text>
            {props.option.isDefault ? (
              <View className="rounded-md bg-subtle-strong px-1.5 py-0.5">
                <Text className="text-3xs font-t3-bold text-foreground-muted">
                  {gt({ context: "badge on the default model" })`Default`}
                </Text>
              </View>
            ) : null}
            {props.option.isLegacy ? (
              <View className="rounded-md bg-subtle px-1.5 py-0.5">
                <Text className="text-3xs font-t3-bold text-foreground-muted">
                  {gt({ context: "badge on an older model" })`Legacy`}
                </Text>
              </View>
            ) : null}
            {props.option.isHidden ? (
              <Text className="text-xs text-foreground-muted">
                {gt({ context: "model is hidden from the picker" })`Hidden`}
              </Text>
            ) : null}
            {props.option.isUnavailable ? (
              <Text className="text-xs text-foreground">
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
        {!props.editing && props.showFavoriteMark && props.isFavorite ? (
          <SymbolView
            name="star.fill"
            size={12}
            tintColorClassName="accent-icon-subtle"
            type="monochrome"
          />
        ) : null}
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
      {props.editing && props.onToggleHidden ? (
        <Pressable
          accessibilityLabel={
            props.option.isHidden
              ? gt`Show model: ${{ provider: props.option.providerLabel }}, ${{ model: props.option.label }}`
              : gt`Hide model: ${{ provider: props.option.providerLabel }}, ${{ model: props.option.label }}`
          }
          accessibilityRole="button"
          accessibilityState={{ disabled: props.hiddenUpdatePending === true }}
          className="min-h-[44px] min-w-[44px] items-center justify-center android:min-h-[48px] android:min-w-[48px]"
          disabled={props.hiddenUpdatePending}
          onPress={props.onToggleHidden}
        >
          <SymbolView
            name={props.option.isHidden ? "eye.slash" : "eye"}
            size={18}
            tintColorClassName={props.option.isHidden ? "accent-icon-subtle" : "accent-icon"}
            type="monochrome"
          />
        </Pressable>
      ) : null}
      {props.editing ? (
        <Pressable
          accessibilityLabel={
            props.isFavorite
              ? gt`Remove from favorites: ${{ provider: props.option.providerLabel }}, ${{ model: props.option.label }}`
              : gt`Add to favorites: ${{ provider: props.option.providerLabel }}, ${{ model: props.option.label }}`
          }
          accessibilityRole="button"
          accessibilityState={{ disabled: !props.favoritesLoaded, selected: props.isFavorite }}
          className="min-h-[44px] min-w-[44px] items-center justify-center android:min-h-[48px] android:min-w-[48px]"
          disabled={!props.favoritesLoaded}
          onPress={props.onToggleFavorite}
        >
          <SymbolView
            name={props.isFavorite ? "star.fill" : "star"}
            size={18}
            tintColorClassName={props.isFavorite ? "accent-icon" : "accent-icon-subtle"}
            type="monochrome"
          />
        </Pressable>
      ) : null}
    </View>
  );
}

export function ChoiceRowContent(props: ChoiceRowProps & RowSelectionProps) {
  return (
    <Pressable
      accessibilityLabel={props.description ? `${props.label}. ${props.description}` : props.label}
      accessibilityRole="radio"
      accessibilityState={{ checked: props.selected, disabled: props.disabled === true }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={props.minimumHeight === undefined ? undefined : { minHeight: props.minimumHeight }}
      className={cn(
        "min-h-14 flex-row items-center gap-3 bg-grouped-card px-4 py-3 active:bg-subtle",
        !props.isLast && "border-b border-border-subtle",
      )}
    >
      {props.leadingSelection}
      <View className={cn("min-w-0 flex-1 gap-0.5", props.disabled && "opacity-50")}>
        <Text className="text-base font-t3-medium text-foreground">{props.label}</Text>
        {props.description ? (
          <Text className="text-sm leading-5 text-foreground-muted">{props.description}</Text>
        ) : null}
      </View>
      {props.trailingSelection}
    </Pressable>
  );
}
