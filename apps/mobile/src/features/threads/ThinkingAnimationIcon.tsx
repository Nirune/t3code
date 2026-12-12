import { useIsFocused } from "@react-navigation/native";
import { Atom, AsyncResult } from "effect/reactivity";
import { msg, useMessages } from "gt-react-native";
import { useEffect, useId, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View, useAnimatedValue } from "react-native";
import Svg, { Circle, G, Line, Mask, Path, Rect } from "react-native-svg";
import { useResolveClassNames } from "uniwind";

import { useAppActive, useReduceMotionEnabled } from "../../lib/appState";
import { mobilePreferencesAtom } from "../../state/preferences";

export const THINKING_ANIMATIONS = [
  "shimmer",
  "pixel",
  "lightbulb",
  "brain",
  "star",
  "spark",
] as const;
export type ThinkingAnimation = (typeof THINKING_ANIMATIONS)[number];

export function resolveThinkingAnimation(value: string | undefined): ThinkingAnimation {
  return THINKING_ANIMATIONS.find((animation) => animation === value) ?? "shimmer";
}

export const thinkingAnimationAtom = Atom.make((get): ThinkingAnimation => {
  const preferences = get(mobilePreferencesAtom);
  return resolveThinkingAnimation(
    AsyncResult.isSuccess(preferences) ? preferences.value.thinkingAnimation : undefined,
  );
});

/** Whether a reasoning row shows the animation's icon instead of the plain brain. */
export function thinkingAnimationShowsIcon(animation: ThinkingAnimation, live: boolean): boolean {
  return animation !== "shimmer" && (live || animation !== "pixel");
}

const SPARK_WORDS = [
  msg({ context: "thinking indicator word" })`Pondering…`,
  msg({ context: "thinking indicator word" })`Cooking…`,
  msg({ context: "thinking indicator word" })`Noodling…`,
  msg({ context: "thinking indicator word" })`Brewing…`,
  msg({ context: "thinking indicator word" })`Puzzling…`,
];
const SPARK_WORD_MS = 2_500;

/** A word that changes every few seconds while `enabled`, for the Spark animation's label. */
export function useThinkingWord(enabled: boolean): string | null {
  const m = useMessages();
  const [index, setIndex] = useState(() => Math.floor(Math.random() * SPARK_WORDS.length));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a timer swaps the word while the label is on screen
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(
      () => setIndex((current) => (current + 1) % SPARK_WORDS.length),
      SPARK_WORD_MS,
    );
    return () => clearInterval(timer);
  }, [enabled]);
  return enabled ? m(SPARK_WORDS[index]!) : null;
}

const VIEWBOX = 24;
const POP_MS = 600;

// Stepped like the work shimmer (work-shimmer-steps.ts): a native value set about ten times a
// second, so a live row never repaints every frame.
const CYCLES: Record<Exclude<ThinkingAnimation, "shimmer">, { ms: number; steps: number }> = {
  pixel: { ms: 1_200, steps: 12 },
  lightbulb: { ms: 1_000, steps: 10 },
  brain: { ms: 1_200, steps: 12 },
  star: { ms: 1_600, steps: 16 },
  spark: { ms: 1_400, steps: 10 },
};

type Cycle = { readonly value: Animated.Value; readonly steps: number };

/** Interpolates `fn` of the cycle's phase exactly at every step the cycle can land on. */
function stepped(
  cycle: Cycle,
  fn: (phase: number) => number,
): Animated.AnimatedInterpolation<number> {
  const inputRange = Array.from({ length: cycle.steps + 1 }, (_, step) => step / cycle.steps);
  return cycle.value.interpolate({ inputRange, outputRange: inputRange.map(fn) });
}

/** Rises from `floor` to 1 by `peak` of a cycle, then falls back over the rest. */
function pulse(phase: number, peak: number, floor: number): number {
  const level = phase < peak ? phase / peak : 1 - (phase - peak) / (1 - peak);
  return Math.min(1, Math.max(0, floor + (1 - floor) * level));
}

const wrap = (phase: number) => ((phase % 1) + 1) % 1;

/**
 * The icon of a Thinking row in the chosen animation. It moves only while `live`, the app is in
 * front and Reduce Motion is off. The lightbulb, brain, star and spark stay lit once reasoning
 * ends, and pop when it ends while the icon is mounted.
 */
export function ThinkingAnimationIcon(props: {
  readonly animation: ThinkingAnimation;
  readonly live: boolean;
  readonly size?: number;
}) {
  const size = props.size ?? 16;
  const line = String(useResolveClassNames("text-icon-subtle").color);
  const accent = String(useResolveClassNames("text-primary-text").color);
  const appIsActive = useAppActive();
  const reducedMotion = useReduceMotionEnabled();
  const screenIsFocused = useIsFocused();
  const moves = props.live && appIsActive && !reducedMotion && screenIsFocused;
  const { ms, steps } = CYCLES[props.animation === "shimmer" ? "brain" : props.animation];
  const value = useAnimatedValue(0, { useNativeDriver: true });
  const pop = useAnimatedValue(props.live ? 0 : 1, { useNativeDriver: true });
  const wasLive = useRef(props.live);
  const maskId = `thinking-${useId().replaceAll(":", "")}`;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- steps the native cycle value on a timer while the icon moves, and stops it on cleanup
  useEffect(() => {
    value.setValue(0);
    if (!moves) return;
    let step = 0;
    const timer = setInterval(() => {
      step = (step + 1) % steps;
      value.setValue(step / steps);
    }, ms / steps);
    return () => clearInterval(timer);
  }, [moves, ms, steps, value]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- runs the one-shot native pop when reasoning ends on screen
  useEffect(() => {
    const ended = wasLive.current && !props.live;
    wasLive.current = props.live;
    if (props.live) {
      pop.setValue(0);
      return;
    }
    if (!ended || reducedMotion) {
      pop.setValue(1);
      return;
    }
    const animation = Animated.timing(pop, {
      toValue: 1,
      duration: POP_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [pop, props.live, reducedMotion]);

  const cycle: Cycle = { value, steps };
  const litStyle = {
    opacity: pop.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
    transform: [
      {
        scale: pop.interpolate({
          inputRange: [0, 0.4, 0.7, 1],
          outputRange: [0.6, 1.15, 1, 1],
        }),
      },
    ],
  };
  const box = { width: size, height: size };

  switch (props.animation) {
    case "shimmer":
      return null;
    case "pixel": {
      const gap = 1.5;
      const pixel = size * 0.8;
      const cell = (pixel - gap * 2) / 3;
      return (
        <View accessible={false} style={[box, styles.center]}>
          <View style={{ width: pixel, height: pixel }}>
            {PIXEL_CELLS.map(({ id, order, row, column }) => (
              <Animated.View
                key={id}
                style={{
                  position: "absolute",
                  left: column * (cell + gap),
                  top: row * (cell + gap),
                  width: cell,
                  height: cell,
                  backgroundColor: line,
                  opacity: moves
                    ? stepped(cycle, (phase) => pulse(wrap(phase - order / 8), 0.4, 0.15))
                    : 0.45,
                }}
              />
            ))}
          </View>
        </View>
      );
    }
    case "lightbulb":
      return (
        <View accessible={false} style={box}>
          {props.live ? null : (
            <Animated.View style={[StyleSheet.absoluteFill, litStyle]}>
              <Svg width={size} height={size} viewBox="0 0 24 24">
                <Path d={BULB_BODY} fill={accent} />
                {BULB_RAYS.map((ray) => (
                  <Path key={ray} d={ray} {...stroke(accent)} />
                ))}
              </Svg>
            </Animated.View>
          )}
          {moves
            ? BULB_RAYS.map((ray, index) => (
                <Animated.View
                  key={ray}
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      opacity: stepped(cycle, (phase) =>
                        pulse(wrap(phase - BULB_RAY_DELAYS[index]!), 0.3, 0.1),
                      ),
                    },
                  ]}
                >
                  <Svg width={size} height={size} viewBox="0 0 24 24">
                    <Path d={ray} {...stroke(accent)} />
                  </Svg>
                </Animated.View>
              ))
            : null}
          <Svg width={size} height={size} viewBox="0 0 24 24" style={StyleSheet.absoluteFill}>
            <Path d={BULB_GLASS} {...stroke(line)} />
          </Svg>
        </View>
      );
    case "brain":
      return (
        <View accessible={false} style={box}>
          {props.live ? (
            <>
              {moves
                ? BRAIN_HALVES.map((half, index) => (
                    <Animated.View
                      key={half}
                      style={[
                        StyleSheet.absoluteFill,
                        {
                          opacity: stepped(cycle, (phase) => {
                            const shifted = wrap(phase + index * 0.5);
                            return shifted < 0.5 ? 0.8 * Math.sin(shifted * 2 * Math.PI) : 0;
                          }),
                        },
                      ]}
                    >
                      <Svg width={size} height={size} viewBox="0 0 24 24">
                        <Path d={half} fill={accent} />
                      </Svg>
                    </Animated.View>
                  ))
                : null}
              <Svg width={size} height={size} viewBox="0 0 24 24" style={StyleSheet.absoluteFill}>
                {BRAIN_HALVES.map((half) => (
                  <Path key={half} d={half} {...stroke(line)} />
                ))}
                <Path d={BRAIN_FOLDS} {...stroke(line)} />
              </Svg>
            </>
          ) : (
            <Animated.View style={[StyleSheet.absoluteFill, litStyle]}>
              <Svg width={size} height={size} viewBox="0 0 24 24">
                <Mask
                  id={maskId}
                  maskUnits="userSpaceOnUse"
                  x="0"
                  y="0"
                  width={VIEWBOX}
                  height={VIEWBOX}
                >
                  <Rect x="0" y="0" width={VIEWBOX} height={VIEWBOX} fill="white" />
                  <Path d={BRAIN_FOLDS} {...stroke("black")} />
                  <Path d={BRAIN_SEAM} {...stroke("black")} />
                </Mask>
                <G mask={`url(#${maskId})`}>
                  {BRAIN_HALVES.map((half) => (
                    <Path key={half} d={half} {...stroke(accent, accent)} />
                  ))}
                </G>
              </Svg>
            </Animated.View>
          )}
        </View>
      );
    case "star": {
      const glow = (phase: number) => Math.sin(phase * Math.PI);
      if (!moves) {
        return (
          <View accessible={false} style={box}>
            <Animated.View style={[StyleSheet.absoluteFill, props.live ? null : litStyle]}>
              <Svg width={size} height={size} viewBox="0 0 24 24">
                <Path
                  d={STAR_SHAPE}
                  fill={props.live ? line : accent}
                  opacity={props.live ? STAR_DIM_ALPHA : 1}
                />
              </Svg>
            </Animated.View>
          </View>
        );
      }
      return (
        <View accessible={false} style={box}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                transform: [
                  {
                    rotate: value.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["0deg", "180deg"],
                    }),
                  },
                  {
                    scale: stepped(
                      cycle,
                      (phase) => STAR_MIN_SCALE + (1 - STAR_MIN_SCALE) * glow(phase),
                    ),
                  },
                ],
              },
            ]}
          >
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { opacity: stepped(cycle, (phase) => 1 - glow(phase)) },
              ]}
            >
              <Svg width={size} height={size} viewBox="0 0 24 24">
                <Path d={STAR_SHAPE} fill={line} opacity={STAR_DIM_ALPHA} />
              </Svg>
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: stepped(cycle, glow) }]}>
              <Svg width={size} height={size} viewBox="0 0 24 24">
                <Path d={STAR_SHAPE} fill={accent} />
              </Svg>
            </Animated.View>
          </Animated.View>
        </View>
      );
    }
    case "spark": {
      const last = SPARK_FRAMES.length - 1;
      if (!moves) {
        return (
          <View accessible={false} style={box}>
            <Animated.View style={[StyleSheet.absoluteFill, props.live ? null : litStyle]}>
              <SparkFrameView
                frame={SPARK_FRAMES[last]!}
                color={props.live ? line : accent}
                size={size}
              />
            </Animated.View>
          </View>
        );
      }
      return (
        <View accessible={false} style={box}>
          {SPARK_FRAMES.map((frame, index) => (
            <Animated.View
              key={frame.id}
              style={[
                StyleSheet.absoluteFill,
                {
                  opacity: stepped(cycle, (phase) =>
                    SPARK_SEQUENCE[Math.round(phase * steps) % steps] === index ? 1 : 0,
                  ),
                },
              ]}
            >
              <SparkFrameView frame={frame} color={accent} size={size} />
            </Animated.View>
          ))}
        </View>
      );
    }
  }
}

function SparkFrameView(props: {
  readonly frame: SparkFrame;
  readonly color: string;
  readonly size: number;
}) {
  const { rays, length, width } = props.frame;
  return (
    <Svg width={props.size} height={props.size} viewBox="0 0 24 24">
      {rays === 0 ? (
        <Circle cx={12} cy={12} r={length} fill={props.color} />
      ) : (
        Array.from({ length: rays }, (_, index) => {
          const angle = (2 * Math.PI * index) / rays;
          return (
            <Line
              key={angle.toFixed(3)}
              x1={12}
              y1={12}
              x2={12 + length * Math.sin(angle)}
              y2={12 - length * Math.cos(angle)}
              stroke={props.color}
              strokeWidth={width}
              strokeLinecap="round"
            />
          );
        })
      )}
    </Svg>
  );
}

function stroke(color: string, fill = "none") {
  return {
    fill,
    stroke: color,
    strokeWidth: 1.6,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
});

/** Each cell's step around the ring, row by row; the centre lights with the first. */
const PIXEL_CELLS = [0, 1, 2, 7, 0, 3, 6, 5, 4].map((order, index) => ({
  id: `r${Math.floor(index / 3)}c${index % 3}`,
  order,
  row: Math.floor(index / 3),
  column: index % 3,
}));

const BULB_BODY =
  "M12 3a6 6 0 0 0-3.6 10.8c.5.4.6 1 .6 1.7v.5h6v-.5c0-.7.1-1.3.6-1.7A6 6 0 0 0 12 3Z";
const BULB_GLASS = `M9 18h6M10 21h4${BULB_BODY}`;
const BULB_RAYS = ["M12 .2v1.2", "M20 3.5l-1 1", "M23 9.5h-1.6", "M4 3.5l1 1", "M1 9.5h1.6"];
/** Clockwise from the left, as shares of a cycle. */
const BULB_RAY_DELAYS = [0.4, 0.6, 0.8, 0.2, 0];

/** Lucide's `brain` icon (ISC). */
const BRAIN_HALVES = [
  "M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z",
  "M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z",
];
const BRAIN_FOLDS = "M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4";
const BRAIN_SEAM = "M12 5v13";

const STAR_SHAPE = "M12 2Q13.5 10.5 22 12Q13.5 13.5 12 22Q10.5 13.5 2 12Q10.5 10.5 12 2Z";
const STAR_MIN_SCALE = 0.55;
const STAR_DIM_ALPHA = 0.45;

/** `rays` arms of `length` and `width`; with none, a dot of radius `length`. */
type SparkFrame = {
  readonly id: string;
  readonly rays: number;
  readonly length: number;
  readonly width: number;
};
const SPARK_FRAMES: ReadonlyArray<SparkFrame> = [
  { id: "f0", rays: 0, length: 2, width: 0 },
  { id: "f1", rays: 4, length: 6, width: 2.2 },
  { id: "f2", rays: 6, length: 7.5, width: 1.8 },
  { id: "f3", rays: 6, length: 9, width: 2.8 },
  { id: "f4", rays: 8, length: 9.5, width: 2.2 },
  { id: "f5", rays: 8, length: 10.5, width: 3 },
];
/** Out to the widest frame and back, one frame per step. */
const SPARK_SEQUENCE = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1];
