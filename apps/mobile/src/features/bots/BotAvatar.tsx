import { memo } from "react";
import { View } from "react-native";

import { type BotAvatar as BotAvatarShape } from "./bots";

const EYE_COLOR = "rgba(0, 0, 0, 0.4)";

function shapeStyle(shape: BotAvatarShape, size: number) {
  const radius = size / 2;
  switch (shape) {
    case "circle":
      return { borderRadius: radius };
    case "squircle":
      return { borderRadius: size * 0.3 };
    case "pill":
      return { borderRadius: radius, width: size * 1.25 };
    case "diamond":
      return { borderRadius: size * 0.18, transform: [{ rotate: "45deg" }] };
    case "drop":
      return {
        borderRadius: `${radius}px ${radius}px ${radius}px ${size * 0.08}px`,
        transform: [{ rotate: "-45deg" }],
      };
    case "hexagon":
      return { borderRadius: `${size * 0.08}px`, transform: [{ rotate: "0deg" }] };
  }
}

/**
 * A bot's face: a colored shape with two eyes. The face stays upright inside rotated shapes, and
 * the pill and drop shapes draw wider so the name next to them still lines up.
 */
export const BotAvatar = memo(function BotAvatar(props: {
  readonly shape: BotAvatarShape;
  readonly color: string;
  readonly size?: number;
}) {
  const size = props.size ?? 36;
  const rotated = props.shape === "diamond" || props.shape === "drop";
  const faceSize = rotated ? size * 0.72 : size;
  return (
    <View
      style={{
        width: rotated ? size * 1.25 : props.shape === "pill" ? size * 1.25 : size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: props.shape === "pill" ? size * 1.25 : faceSize,
          height: faceSize,
          backgroundColor: props.color,
          ...shapeStyle(props.shape, faceSize),
        }}
      >
        <View
          style={{
            flex: 1,
            ...(rotated
              ? { transform: [{ rotate: props.shape === "drop" ? "45deg" : "-45deg" }] }
              : {}),
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: faceSize * 0.16,
          }}
        >
          <View
            style={{
              width: faceSize * 0.12,
              height: faceSize * 0.18,
              borderRadius: faceSize * 0.06,
              backgroundColor: EYE_COLOR,
            }}
          />
          <View
            style={{
              width: faceSize * 0.12,
              height: faceSize * 0.18,
              borderRadius: faceSize * 0.06,
              backgroundColor: EYE_COLOR,
            }}
          />
        </View>
      </View>
    </View>
  );
});
