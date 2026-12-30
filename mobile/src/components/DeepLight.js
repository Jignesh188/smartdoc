import React, { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";

// Reuse the same gradient renderer as the home screen. No GL surface is
// created or destroyed while the depth selector is closing.
export function DeepLight() {
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let live = true;
    const move = (toValue) =>
      Animated.timing(phase, {
        toValue,
        duration: 3200,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
        isInteraction: false,
      });
    const cycle = Animated.loop(Animated.sequence([move(1), move(0)]));
    function update(reduced) {
      if (!live) return;
      cycle.stop();
      cycle.reset();
      if (!reduced) cycle.start();
    }
    const listener = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      update,
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(update)
      .catch(() => {});
    return () => {
      live = false;
      listener.remove();
      cycle.stop();
    };
  }, [phase]);
  const translateX = phase.interpolate({
    inputRange: [0, 1],
    outputRange: [-55, 55],
  });
  return (
    <View pointerEvents="none" style={styles.glow}>
      <LinearGradient
        colors={["#F43E0100", "#F43E0110", "#F43E0148"]}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View style={[styles.band, { transform: [{ translateX }] }]}>
        <LinearGradient
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.22 }}
          colors={[
            "#F43E0100",
            "#F43E0144",
            "#FFAE6A55",
            "#F43E0100",
            "#F43E0144",
            "#FFB27A55",
            "#F43E0100",
          ]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}
const styles = StyleSheet.create({
  glow: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 84,
    overflow: "hidden",
  },
  band: {
    position: "absolute",
    left: -65,
    right: -65,
    bottom: -28,
    height: 46,
    borderRadius: 80,
    overflow: "hidden",
  },
});
