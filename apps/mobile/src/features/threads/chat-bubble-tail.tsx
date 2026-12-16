import { View, type ColorValue } from "react-native";

/** Chat rows reserve this much margin on the tail side so every bubble in a group lines up. */
export const CHAT_BUBBLE_TAIL_WIDTH = 8;

export function ChatBubbleTail(props: {
  readonly side: "left" | "right";
  readonly color: ColorValue;
  /** The bubble's border width; absolute offsets start inside it. */
  readonly borderWidth?: number;
}) {
  const borderWidth = props.borderWidth ?? 0;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: -borderWidth,
        width: 0,
        height: 0,
        borderTopWidth: 13,
        borderTopColor: props.color,
        ...(props.side === "right"
          ? {
              right: -CHAT_BUBBLE_TAIL_WIDTH,
              borderRightWidth: CHAT_BUBBLE_TAIL_WIDTH,
              borderRightColor: "transparent",
            }
          : {
              left: -CHAT_BUBBLE_TAIL_WIDTH,
              borderLeftWidth: CHAT_BUBBLE_TAIL_WIDTH,
              borderLeftColor: "transparent",
            }),
      }}
    />
  );
}
