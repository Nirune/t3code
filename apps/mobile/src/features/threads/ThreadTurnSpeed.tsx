import { formatDuration } from "@t3tools/shared/orchestrationTimingCopy";
import { useGT, useMessages } from "gt-react-native";
import { memo } from "react";

import { AppText as Text } from "../../components/ui/AppText";
import { useFormattingLocale } from "../../i18n/formattingLocale";
import type { RunSpeed } from "./turnSpeed";

/** How fast a run's final reply was generated, under the reply: model, generating time, tokens per second. */
export const ThreadTurnSpeed = memo(function ThreadTurnSpeed(props: { speed: RunSpeed }) {
  const gt = useGT();
  const messages = useMessages();
  const locale = useFormattingLocale();
  const { speed } = props;
  const rate = speed.tokensPerSecond.toLocaleString(locale, {
    maximumFractionDigits: speed.tokensPerSecond >= 100 ? 0 : 1,
  });
  const parts = [
    speed.model,
    formatDuration(speed.activeMs, messages),
    gt`${{ rate }} tok/s`,
  ].filter((part) => part !== null);
  return (
    <Text className="mt-0.5 text-xs tabular-nums text-foreground-secondary" numberOfLines={1}>
      {parts.join(" · ")}
    </Text>
  );
});
