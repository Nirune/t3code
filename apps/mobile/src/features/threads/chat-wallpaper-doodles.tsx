import { StyleSheet } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, Path, Pattern, Rect } from "react-native-svg";

const TILE = 220;

// Our own dev-themed doodles (not WhatsApp's artwork), tiled behind the feed like its chat wallpaper.
const DOODLE_PATHS = [
  "M22 20l-7 7 7 7M38 20l7 7-7 7M33 17l-6 20",
  "M124 21l5 4-5 4M133 30h9",
  "M64 63v24M81 73c-6 4-12 7-14 14",
  "M160 76v20M152 82h-5M168 82h5M152 90h-5M168 90h5M155 74l-3-4M165 74l3-4",
  "M14 126h20v10a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8zM34 129h3a4 4 0 0 1 0 8h-3M20 120c2-2 2-4 0-6M27 120c2-2 2-4 0-6",
  "M96 120c-5 0-6 2-6 6v4c0 3-1 4-4 4 3 0 4 1 4 4v4c0 4 1 6 6 6M110 120c5 0 6 2 6 6v4c0 3 1 4 4 4-3 0-4 1-4 4v4c0 4-1 6-6 6",
  "M180 150l2.5 7.5 7.5 2.5-7.5 2.5-2.5 7.5-2.5-7.5-7.5-2.5 7.5-2.5z",
  "M64 160l-8 13h7l-3 11 10-15h-7l4-9z",
  "M30 62l-3 16M38 62l-3 16M25 67h16M24 73h16",
  "M92 52h22a6 6 0 0 0 0-12 9 9 0 0 0-17-3 6 6 0 0 0-5 15z",
  "M128 182l13 5-6 2-2 6z",
  "M196 40c-4 0-6 3-6 6s3 6 6 6M206 52c4 0 6-3 6-6s-3-6-6-6",
];

export function ChatWallpaperDoodles(props: { readonly color: string }) {
  return (
    <Svg style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id="chat-doodles" width={TILE} height={TILE} patternUnits="userSpaceOnUse">
          <G
            fill="none"
            stroke={props.color}
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <Rect x={118} y={12} width={34} height={24} rx={4} />
            <Ellipse cx={160} cy={86} rx={8} ry={10} />
            <Circle cx={64} cy={60} r={3} />
            <Circle cx={64} cy={90} r={3} />
            <Circle cx={84} cy={70} r={3} />
            {DOODLE_PATHS.map((path) => (
              <Path key={path} d={path} />
            ))}
            <Circle cx={200} cy={110} r={2.5} />
            <Circle cx={12} cy={196} r={2.5} />
            <Circle cx={142} cy={124} r={2} />
            <Circle cx={104} cy={200} r={2} />
          </G>
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#chat-doodles)" />
    </Svg>
  );
}
