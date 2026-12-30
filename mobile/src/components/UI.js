import * as Haptics from "expo-haptics";
import React from "react";
import {
  Text,
  View,
  Pressable,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
} from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { useTheme } from "../theme";
export function Icon({ name, size = 20, color }) {
  const { c, small, title, card, field, row } = useTheme();
  return <Feather name={name} size={size} color={color || c.ink} />;
}
export function Tap({ children, style, ...props }) {
  const { c, small, title, card, field, row } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={3}
      {...props}
      onPressIn={() => Haptics.selectionAsync().catch(() => {})}
      style={({ pressed }) => [
        style,
        {
          transform: [{ scale: pressed ? 0.96 : 1 }],
          opacity: props.disabled ? 0.5 : pressed ? 0.65 : 1,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}
export function Button({ label, onPress, light, disabled }) {
  const { c, small, title, card, field, row } = useTheme();
  return (
    <Tap
      disabled={disabled}
      onPress={onPress}
      style={{
        backgroundColor: light ? c.surface : c.ink,
        borderRadius: 28,
        borderWidth: 1,
        borderColor: light ? c.line : c.ink,
        padding: 16,
        alignItems: "center",
      }}
    >
      <Text
        style={{
          fontSize: 16,
          fontWeight: "600",
          color: light ? c.ink : c.surface,
        }}
      >
        {label}
      </Text>
    </Tap>
  );
}
export function Item({ icon, label, detail, onPress, selected, action }) {
  const { c, small, title, card, field, row } = useTheme();
  return (
    <Tap
      onPress={onPress}
      style={{
        ...row,
        gap: 13,
        padding: 13,
        borderRadius: 18,
        backgroundColor: selected ? c.peach : c.surface,
      }}
    >
      <View
        style={{
          padding: 11,
          borderRadius: 15,
          backgroundColor: selected ? c.surface : c.paper,
        }}
      >
        <Icon name={icon} color={selected ? c.rust : c.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={2}
          style={{ fontSize: 16, fontWeight: "600", color: c.ink }}
        >
          {label}
        </Text>
        {!!detail && (
          <Text numberOfLines={2} style={small}>
            {detail}
          </Text>
        )}
      </View>
      {action || (
        <Icon
          name={selected ? "check" : "chevron-right"}
          size={17}
          color={c.muted}
        />
      )}
    </Tap>
  );
}
export function Sheet({ heading, close, children }) {
  const { c, small, title, card, field, row } = useTheme();
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior="height"
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "#17141166",
        }}
      >
        <Pressable
          accessibilityLabel="Dismiss"
          style={{ flex: 1 }}
          onPress={close}
        />
        <View
          style={{
            maxHeight: "92%",
            backgroundColor: c.paper,
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            padding: 22,
            paddingBottom: 36,
            gap: 18,
          }}
        >
          <View style={{ ...row, justifyContent: "space-between" }}>
            <Text style={{ ...title, flex: 1, fontSize: 24 }}>{heading}</Text>
            <Tap
              onPress={close}
              accessibilityLabel="Close"
              style={{
                padding: 10,
                backgroundColor: c.surface,
                borderRadius: 24,
              }}
            >
              <Icon name="x" />
            </Tap>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 12, paddingBottom: 10 }}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
