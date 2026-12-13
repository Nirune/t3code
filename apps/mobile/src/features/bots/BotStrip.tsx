import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";
import { useAtomValue } from "@effect/atom-react";
import { useGT } from "gt-react-native";
import { useMemo } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { SymbolView } from "../../components/ui/AppSymbol";
import { mobilePreferencesAtom } from "../../state/preferences";
import { AsyncResult } from "effect/reactivity";
import { BotAvatar } from "./BotAvatar";
import { type Bot } from "./bots";
import { useOpenBot } from "./useOpenBot";

function BotChip(props: {
  readonly bot: Bot;
  readonly onOpen: (bot: Bot) => void;
  readonly onEdit: (bot: Bot) => void;
}) {
  const gt = useGT();
  return (
    <View className="flex-row items-center gap-1 rounded-full bg-grouped-card pl-1 pr-1">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={props.bot.name}
        onPress={() => props.onOpen(props.bot)}
        onLongPress={() => props.onEdit(props.bot)}
        className="min-h-9 flex-row items-center gap-2 rounded-full py-1.5 pl-1 pr-2 active:opacity-70"
      >
        <BotAvatar shape={props.bot.avatar} color={props.bot.color} size={26} />
        <Text className="max-w-[120px] text-sm font-t3-medium text-foreground" numberOfLines={1}>
          {props.bot.name}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={gt`Edit ${{ name: props.bot.name }}`}
        onPress={() => props.onEdit(props.bot)}
        className="h-8 w-8 items-center justify-center rounded-full active:opacity-70"
      >
        <SymbolView name="slider.horizontal.3" size={14} className="text-foreground-muted" />
      </Pressable>
    </View>
  );
}

/** The sidebar's Bot strip: one chip per saved bot, plus the chip that adds one. */
export function BotStrip() {
  const gt = useGT();
  const navigation = useNavigation<NativeStackNavigationProp<ReactNavigation.RootParamList>>();
  const openBot = useOpenBot();
  const preferences = useAtomValue(mobilePreferencesAtom);
  const bots = useMemo(
    () => (AsyncResult.isSuccess(preferences) ? (preferences.value.bots ?? []) : []),
    [preferences],
  );
  if (bots.length === 0 && !AsyncResult.isSuccess(preferences)) return null;

  const editBot = (bot: Bot | null) => {
    void navigation.navigate("BotEditor", bot ? { botId: bot.id } : {});
  };

  return (
    <View className="border-b border-border-subtle px-4 pb-2 pt-1">
      <View className="mb-1.5 flex-row items-center justify-between">
        <Text className="text-xs font-t3-medium uppercase tracking-wide text-foreground-muted">
          {gt`Bot`}
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="flex-row items-center gap-2"
      >
        {bots.map((bot) => (
          <BotChip key={bot.id} bot={bot} onOpen={(bot) => void openBot(bot)} onEdit={editBot} />
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={gt`New bot`}
          onPress={() => editBot(null)}
          className="min-h-9 flex-row items-center gap-1.5 rounded-full border border-dashed border-foreground/25 px-3 py-1.5 active:opacity-70"
        >
          <SymbolView name="plus" size={13} className="text-foreground-muted" />
          <Text className="text-sm text-foreground-muted">{gt`New bot`}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
