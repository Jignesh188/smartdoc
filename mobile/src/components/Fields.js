import React, { useRef, useState } from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Icon, Tap } from "./UI";
import { useTheme } from "../theme";
export function Mark({ size = 24 }) {
  const { c, small, title, card, field, row } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Path
        fill="#F43E01"
        d="M5 2h14l8 8v20a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V2z"
      />
      <Path fill="#FFB597" d="M19 2v6a2 2 0 0 0 2 2h6z" />
      <Path
        stroke="#FAFAF8"
        strokeWidth={2.4}
        strokeLinecap="round"
        d="M10 16h12M10 22h8"
      />
    </Svg>
  );
}
export function Field({ placeholder, secureTextEntry, icon, ...props }) {
  const { c, small, title, card, field, row } = useTheme();
  const [focus, setFocus] = useState(false),
    [visible, setVisible] = useState(false);
  const ref = useRef();
  const glyph =
    icon ||
    {
      "Email address": "mail",
      "Full name": "user",
      Password: "lock",
      "New workspace name": "layers",
    }[placeholder] ||
    "search";
  const clearable = glyph === "search" && !!props.value;
  return (
    <View style={{ gap: 6 }}>
      <Text
        style={{
          color: focus ? c.rust : c.ink,
          fontSize: 13,
          fontWeight: "600",
          marginLeft: 3,
        }}
      >
        {placeholder}
      </Text>
      <Pressable
        onPress={() => ref.current?.focus()}
        style={{
          ...field,
          ...row,
          gap: 10,
          paddingVertical: 0,
          borderColor: focus ? c.orange : c.line,
        }}
      >
        <Icon name={glyph} size={18} color={focus ? c.orange : c.muted} />
        <TextInput
          ref={ref}
          accessibilityLabel={placeholder}
          placeholder={placeholder}
          placeholderTextColor={c.muted}
          selectionColor={c.orange}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          style={{ color: c.ink, fontSize: 16, flex: 1, minHeight: 50 }}
          secureTextEntry={!!secureTextEntry && !visible}
          {...props}
        />
        {secureTextEntry ? (
          <Tap
            accessibilityLabel={visible ? "Hide password" : "Show password"}
            onPress={() => setVisible(!visible)}
            style={{ paddingVertical: 12 }}
          >
            <Icon name={visible ? "eye-off" : "eye"} />
          </Tap>
        ) : clearable ? (
          <Tap
            accessibilityLabel="Clear search"
            onPress={() => props.onChangeText("")}
          >
            <Icon name="x" />
          </Tap>
        ) : null}
      </Pressable>
    </View>
  );
}
