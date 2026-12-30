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
import { c, row, title, small } from "../theme";
export const Icon = ({ name, size = 20, color = c.ink }) => (
  <Feather name={name} size={size} color={color} />
);
export function Tap({ children, style, ...props }) {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={3}
      {...props}
      style={({ pressed }) => [
        style,
        { opacity: props.disabled ? 0.5 : pressed ? 0.65 : 1 },
      ]}
    >
      {children}
    </Pressable>
  );
}
export function Button({ label, onPress, light, disabled }) {
  return (
    <Tap
      disabled={disabled}
      onPress={onPress}
      style={{
        backgroundColor: light ? "white" : c.ink,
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
          color: light ? c.ink : "white",
        }}
      >
        {label}
      </Text>
    </Tap>
  );
}
export function Item({ icon, label, detail, onPress, selected }) {
  return (
    <Tap
      onPress={onPress}
      style={{
        ...row,
        gap: 13,
        padding: 13,
        borderRadius: 18,
        backgroundColor: selected ? c.peach : "white",
      }}
    >
      <View
        style={{
          padding: 11,
          borderRadius: 15,
          backgroundColor: selected ? "white" : c.paper,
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
      <Icon
        name={selected ? "check" : "chevron-right"}
        size={17}
        color={c.muted}
      />
    </Tap>
  );
}
export function Sheet({ heading, close, children }) {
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
                backgroundColor: "white",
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
