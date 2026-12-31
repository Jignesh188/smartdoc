import React, { useEffect, useRef, useState } from "react";
import { View, Text, Animated, Easing } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "../theme";
import { Tap, Icon } from "./UI";
import { extractFirstUrl, thinkingStage } from "../services/answer";

function Timer({ start }) {
  const { small } = useTheme();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  const seconds = Math.max(0, now - start) / 1000;
  return (
    <Text style={{ ...small, fontVariant: ["tabular-nums"] }}>
      {seconds >= 60 ? Math.floor(seconds / 60) + "m " : ""}
      {(seconds % 60).toFixed(1)}s
    </Text>
  );
}
function motion(value, link, reduced) {
  if (reduced) {
    value.setValue(0.5);
    return;
  }
  value.setValue(0);
  const animation = Animated.loop(
    Animated.timing(value, {
      toValue: 1,
      duration: link ? 864 : 1600,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    }),
  );
  animation.start();
  return () => animation.stop();
}
function Orbit({ phase }) {
  return (
    <View
      style={{
        width: 19,
        height: 19,
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 2,
      }}
    >
      {[0, 1, 2, 7, null, 3, 6, 5, 4].map((n, i) => {
        if (n === null) return <View key={i} style={{ width: 5, height: 5 }} />;
        const points = [0, 0.18, 0.42, 0.62, 1];
        const brightness = (x) => {
          const t = (x - n / 8 + 1) % 1;
          return Math.max(0, Math.min(1, t / 0.18, (0.62 - t) / 0.2));
        };
        const inputRange = [
          ...new Set([0, 1, ...points.map((x) => (x + n / 8) % 1)]),
        ].sort((a, b) => a - b);
        const pulse = phase.interpolate({
          inputRange,
          outputRange: inputRange.map(brightness),
        });
        return (
          <Animated.View
            key={i}
            style={{
              width: 5,
              height: 5,
              borderRadius: 3,
              backgroundColor: "#F43E01",
              opacity: pulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.15, 1],
              }),
              transform: [
                {
                  scale: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.78, 1],
                  }),
                },
              ],
            }}
          />
        );
      })}
    </View>
  );
}
export default function Thinking({ progress }) {
  const { c, row, small } = useTheme();
  const [open, toggle] = useState(false);
  const [elapsed, setElapsed] = useState(() => Date.now() - progress.start);
  const url = extractFirstUrl(progress.question);
  const { link, label, steps } = thinkingStage(url, elapsed);
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(
    () => motion(phase, link, progress.reduced),
    [link, phase, progress.reduced],
  );
  useEffect(() => {
    const id = setInterval(
      () => setElapsed(Date.now() - progress.start),
      link ? 2500 : 2000,
    );
    return () => clearInterval(id);
  }, [progress.start, link]);
  const Line = link ? View : Tap;
  const trough = c.dark ? 0.82 : 0.55;
  return (
    <View style={{ gap: 7, paddingVertical: 10 }}>
      <Line
        {...(link
          ? {}
          : {
              onPress: () => toggle(!open),
              accessibilityState: { expanded: open },
            })}
        style={{ ...row, gap: 9 }}
      >
        {link ? (
          <Orbit phase={phase} />
        ) : (
          <Animated.View
            style={{
              opacity: phase.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [trough, 1, trough],
              }),
            }}
          >
            <Svg width={20} height={20} viewBox="0 0 24 24">
              <Path
                d="M10 3Q10.8 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 3ZM19 1V8M15.5 4.5H22.5"
                stroke="#F43E01"
                strokeWidth={1.9}
                fill="none"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </Svg>
          </Animated.View>
        )}
        <Animated.Text
          style={{
            fontSize: 14,
            color: c.ink,
            flexShrink: 1,
            opacity: link
              ? 1
              : phase.interpolate({
                  inputRange: [0, 0.09, 0.59, 1],
                  outputRange: [trough + 0.07, trough, 1, trough + 0.07],
                }),
          }}
        >
          {label}
        </Animated.Text>
        <Timer start={progress.start} />
        {!link && (
          <Icon
            name={open ? "chevron-up" : "chevron-down"}
            color={c.muted}
            size={15}
          />
        )}
      </Line>
      {link ? (
        <View style={{ ...row, gap: 6, marginLeft: 28 }}>
          <Icon name="globe" size={13} color={c.muted} />
          <Text numberOfLines={1} style={{ ...small, flex: 1 }}>
            {url}
          </Text>
        </View>
      ) : (
        open &&
        steps.map((step) => (
          <Text key={step} style={{ ...small, marginLeft: 28 }}>
            {step}
          </Text>
        ))
      )}
    </View>
  );
}
