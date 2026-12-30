import { useTheme } from "../theme";
import React, { useRef, useEffect } from "react";
import { View, AccessibilityInfo } from "react-native";
import { GLView } from "expo-gl";
import { LinearGradient } from "expo-linear-gradient";
import { VERTEX, FRAGMENT } from "./shaders";
export function DeepLight({ draft }) {
  const { c } = useTheme();
  const charge = useRef(1),
    frame = useRef(),
    still = useRef(false),
    disposed = useRef(false);
  useEffect(() => {
    charge.current = Math.min(1, charge.current + 0.38);
  }, [draft]);
  useEffect(() => {
    disposed.current = false;
    AccessibilityInfo.isReduceMotionEnabled().then((x) => (still.current = x));
    return () => {
      disposed.current = true;
      cancelAnimationFrame(frame.current);
    };
  }, []);
  function start(gl) {
    if (disposed.current) return;
    cancelAnimationFrame(frame.current);
    const program = gl.createProgram();
    for (const [type, code] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    const time = gl.getUniformLocation(program, "time"),
      power = gl.getUniformLocation(program, "power");
    gl.uniform3f(
      gl.getUniformLocation(program, "accent"),
      244 / 255,
      62 / 255,
      1 / 255,
    );
    let last = 0,
      t = 0,
      energy = 0;
    function draw(now) {
      if (disposed.current) return;
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      charge.current *= Math.exp(-3.2 * dt);
      energy += (charge.current - energy) * (1 - Math.exp(-12 * dt));
      t += dt * (0.52 + energy * 0.82);
      if (c.dark) gl.clearColor(41 / 255, 38 / 255, 35 / 255, 1);
      else gl.clearColor(1, 1, 1, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(
        gl.SRC_ALPHA,
        gl.ONE_MINUS_SRC_ALPHA,
        gl.ONE,
        gl.ONE_MINUS_SRC_ALPHA,
      );
      gl.uniform1f(time, t);
      gl.uniform1f(power, energy);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.endFrameEXP();
      if (!still.current) frame.current = requestAnimationFrame(draw);
    }
    frame.current = requestAnimationFrame(draw);
  }
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 84 }}
    >
      <GLView style={{ flex: 1 }} onContextCreate={start} />
      <LinearGradient
        colors={["#F43E0100", "#F43E011A"]}
        locations={[0.58, 1]}
        style={{ position: "absolute", inset: 0 }}
      />
    </View>
  );
}
